#!/usr/bin/env python3
"""Generates the static HTML pages from _build/content.py.

    python3 _build/build.py

Output (relative to the static/ folder):
    index.html, archive.html, studio.html, contact.html, 404.html,
    projects/<slug>.html
The HTML it writes is plain, readable and safe to edit by hand; just note that
re-running this script overwrites it.
"""
from pathlib import Path

import re
from datetime import date

from content import CONTACT_PAGE, CONTACTS, HOME, PRINCIPLES, PROJECTS, SITE, STUDIO, WORKS

OUT = Path(__file__).resolve().parent.parent
FONTS = "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,900;1,400&family=Inter:wght@400;600&family=IBM+Plex+Mono:wght@500&display=swap"


# ---------------------------------------------------------------- helpers
# Seedform logo, edition 2 (from the design system's master files), set as live
# text: "seed" in Inter SemiBold + "form" in Playfair Display Black, and the full
# stop is the seed, in the seed colour.
#   oneline     the primary logo, on one line          (side column, menus)
#   stacked     a small "seed" above a large "form."   (loading screen)
#   monogram    "sf."                                  (small spaces)
#   responsive  one line that collapses to "sf." on very narrow screens: the
#               letters after s and f are hidden, so one piece of markup fits both.
def wordmark(root="", alt="Seedform", variant="oneline"):
    """The Seedform logo as live text (alt="" marks a decorative copy)."""
    a11y = f'role="img" aria-label="{alt}"' if alt else 'aria-hidden="true"'
    stop = '<span class="sf-logo__seed">.</span>'
    if variant == "stacked":
        inner = ('<span class="sf-logo__light">seed</span>'
                 f'<span class="sf-logo__row"><span class="sf-logo__bold">form</span>{stop}</span>')
    elif variant == "monogram":
        inner = f'<span class="sf-logo__light">s</span><span class="sf-logo__bold">f</span>{stop}'
    else:  # oneline / responsive
        inner = ('<span class="sf-logo__light">s<span class="sf-logo__tail">eed</span></span>'
                 f'<span class="sf-logo__bold">f<span class="sf-logo__tail">orm</span></span>{stop}')
    classes = "sf-logo sf-logo--oneline sf-logo--responsive" if variant == "responsive" else f"sf-logo sf-logo--{variant}"
    return f'<span class="{classes}" {a11y}>{inner}</span>'


THIS_YEAR = date.today().year

# Monochrome social icons (24px grid, currentColor), chosen by the link's site.
SOCIAL_ICONS = {
    "behance.net": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.2 5.5c.7 0 1.3.1 1.9.2.6.1 1 .3 1.4.6.4.3.7.6.9 1.1.2.5.3 1 .3 1.7 0 .7-.2 1.3-.5 1.8-.3.5-.8.9-1.4 1.2.9.3 1.5.7 1.9 1.3.4.6.6 1.3.6 2.2 0 .7-.1 1.3-.4 1.8-.3.5-.6.9-1.1 1.2-.5.3-1 .6-1.6.7-.6.2-1.2.2-1.8.2H1V5.5h6.2zm-.4 5.3c.5 0 1-.1 1.3-.4.3-.3.5-.7.5-1.2 0-.3-.1-.6-.2-.8-.1-.2-.3-.4-.5-.5-.2-.1-.4-.2-.7-.2-.3-.1-.5-.1-.8-.1H3.8v3.2h3zm.2 5.5c.3 0 .6 0 .8-.1.3-.1.5-.2.7-.3.2-.1.4-.3.5-.5.1-.2.2-.5.2-.9 0-.7-.2-1.2-.6-1.5-.4-.3-.9-.4-1.6-.4H3.8v3.7H7zm9.6 0c.4.4 1 .6 1.7.6.5 0 1-.1 1.4-.4.4-.3.6-.6.7-.9h2.4c-.4 1.2-1 2-1.8 2.6-.8.5-1.8.8-2.9.8-.8 0-1.5-.1-2.1-.4-.6-.3-1.2-.6-1.6-1.1-.4-.5-.8-1-1-1.6-.2-.6-.4-1.3-.4-2.1 0-.7.1-1.4.4-2.1.2-.6.6-1.2 1-1.6.5-.5 1-.8 1.6-1.1.6-.3 1.3-.4 2-.4.8 0 1.6.2 2.2.5.6.3 1.1.8 1.5 1.3.4.6.7 1.2.9 1.9.2.7.2 1.4.2 2.2h-7.2c0 .8.3 1.5.7 1.8zm3.1-5.2c-.3-.3-.8-.5-1.5-.5-.4 0-.8.1-1 .2-.3.1-.5.3-.6.5-.2.2-.3.4-.3.6-.1.2-.1.4-.1.6h4.4c-.2-.6-.5-1.1-.9-1.4zm-4.3-4.7h5.6v1.4h-5.6V6.4z"/></svg>',
    "instagram.com": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.2" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="17.3" cy="6.7" r="1.25" fill="currentColor"/></svg>',
    "facebook.com": '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.4 21.5v-8.2h2.8l.4-3.2h-3.2v-2c0-.9.3-1.6 1.6-1.6h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.2v3.2H10v8.2h3.4z"/></svg>',
}


def social_icon(url, short):
    for host, svg in SOCIAL_ICONS.items():
        if host in url:
            return svg
    return f'<span class="label">{short}</span>'


NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
                "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen",
                "nineteen", "twenty"]


def number_word(n):
    return NUMBER_WORDS[n] if 0 <= n < len(NUMBER_WORDS) else str(n)



def tok(text):
    """Fill {founded}, {year}, {yy}, {experience}, {experience_words}; escape bare "&".

    The year values are wrapped in spans that js/main.js refreshes in the
    browser, so the static pages stay current without a rebuild.
    """
    founded = int(SITE["founded"])
    text = re.sub(r"&(?![a-zA-Z]+;|#\d+;)", "&amp;", str(text))
    return (text.replace("{founded}", str(founded))
                .replace("{year}", f'<span data-now-year>{THIS_YEAR}</span>')
                .replace("{yy}", f'<span data-now-yy>{str(THIS_YEAR)[-2:]}</span>')
                .replace("{experience_words}", f'<span data-years-since="{founded}" data-words>{number_word(max(1, THIS_YEAR - founded))}</span>')
                .replace("{experience}", f'<span data-years-since="{founded}">{max(1, THIS_YEAR - founded)}</span>'))


def tok_plain(text):
    """tok() without the live spans, for <meta> text."""
    return re.sub(r"<[^>]+>", "", tok(text)).replace('"', "&quot;")


def rich(text):
    """tok() plus *word* -> light-weight accent."""
    return re.sub(r"\*(.+?)\*", r"<em>\1</em>", tok(text))


def reveal(lines, delay=0.0, tag="span", seed_stop=False):
    """Masked line reveal. seed_stop=True sets the headline's closing full stop in
    the seed colour (the brand allows this once per layout, on a cover headline)."""
    out = [rich(l) for l in lines]
    if seed_stop and out and out[-1].endswith("."):
        out[-1] = out[-1][:-1] + '<span class="seed-stop">.</span>'
    # A space between the lines, so the headline reads as words to screen readers and search.
    inner = " ".join(f'<span class="line"><span style="--i:{i}">{l}</span></span>' for i, l in enumerate(out))
    return f'<{tag} class="reveal" data-reveal style="--d:{delay}s">{inner}</{tag}>'


def img_tag(root, file, w, h, alt="", eager=False, sizes="100vw"):
    """<img> with an 800px copy (images/800/) in its srcset, so phones load the small file."""
    loading = 'fetchpriority="high"' if eager else 'loading="lazy"'
    srcset = f'{root}images/800/{file} 800w, {root}images/{file} {w}w'
    return (f'<img src="{root}images/{file}" srcset="{srcset}" sizes="{sizes}" width="{w}" height="{h}" '
            f'alt="{alt}" {loading} decoding="async">')


def frame(root, file, w, h, alt="", cls="", eager=False, sizes="100vw"):
    classes = f"frame {cls}".strip()
    return f'<div class="{classes}">{img_tag(root, file, w, h, alt, eager, sizes)}</div>'


def proj_href(root, p):
    return f"{root}projects/{p['slug']}.html"


def splash(root, clear=False):
    """First visit of a session: a ring draws itself around the count. On the home
    page the ground stays clear, so the renders can be seen arriving behind it."""
    cls = ' class="splash--clear"' if clear else ''
    return f"""
<div id="splash"{cls} role="status" aria-label="Loading {SITE['full_name']}">
  <div class="loader">
    <svg class="loader__ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="loader__track" cx="50" cy="50" r="49"/><circle class="loader__arc" cx="50" cy="50" r="49" pathLength="100"/></svg>
    <p class="loader__num" aria-hidden="true"><span data-count>0</span>%</p>
    <p class="label">Loading</p>
  </div>
</div>"""


def start_button(root, cls=""):
    """The main action, "Start a project": the dark button with the curtain and the label roll."""
    c = f"btn-dark {cls}".strip()
    return (f'<a class="{c}" href="{root}contact.html"><span class="btn-roll"><span data-label="Start a project">Start a project</span></span>'
            '<i class="btn-arrow" aria-hidden="true">→</i></a>')


def rail(root, current):
    items = ""
    for i, (href, label, key) in enumerate(SITE["nav"]):
        cur = key == current
        items += (
            f'<li class="{"is-current" if cur else ""}" data-animate style="--d:{0.1 + i * 0.07:.2f}s">'
            f'<span class="tick"></span><a href="{root}{href}"{" aria-current=\"page\"" if cur else ""}>{label}</a></li>\n'
        )
    social = "".join(
        f'<li><a class="social-link" href="{h}" target="_blank" rel="noreferrer" aria-label="{n}" title="{n}">{social_icon(h, s)}</a></li>'
        for h, n, s in SITE["social"]
    )
    return f"""
<aside class="rail">
  <div class="rail__brand" data-animate>
    <a href="{root}index.html" aria-label="{SITE['full_name']}, home">{wordmark(root, alt='')}</a>
    <p class="label">{SITE['descriptor']}</p>
  </div>
  <nav class="rail__nav" aria-label="Primary">
    <ul>
{items}    </ul>
    {start_button(root)}
  </nav>
  <div>
    <div class="rail__theme"><button class="theme-toggle" type="button" aria-pressed="false" data-theme-toggle><span class="dot" aria-hidden="true"></span><span data-theme-label>Dark mode</span></button></div>
    <div class="rail__foot"><ul>{social}</ul><span class="label">© {tok('{year}')}</span></div>
  </div>
</aside>"""


def mobile(root):
    links = [("index.html", "Home")] + [(h, l) for h, l, _ in SITE["nav"]]
    items = "".join(
        f'<li><a href="{root}{h}"><span class="serif">{l}</span></a></li>'
        for h, l in links
    )
    return f"""
<header class="mobile-bar">
  <a href="{root}index.html" aria-label="{SITE['full_name']}, home">{wordmark(root, alt='', variant='responsive')}</a>
  <button class="menu-btn" type="button" aria-expanded="false" aria-controls="mobile-menu" data-menu-toggle>
    <span data-menu-label>Menu</span><span class="bars"><i></i><i></i></span>
  </button>
</header>
<div class="mobile-menu" id="mobile-menu">
  <nav aria-label="Primary"><ul>{items}</ul></nav>
  <div class="mobile-menu__foot">
    <button class="theme-toggle" type="button" aria-pressed="false" data-theme-toggle><span class="dot" aria-hidden="true"></span><span data-theme-label>Dark mode</span></button>
    <a href="mailto:{SITE['email']}">{SITE['email']}</a>
  </div>
</div>"""


def page(filename, *, title, description, body, current="", root="", scripts=(), image="images/share.jpg"):
    full_title = f"{SITE['name']}: {SITE['descriptor'].lower()} studio in {SITE['based']}" if not title else f"{title} – {SITE['name']}"
    js = "\n".join(f'<script src="{root}js/{s}" defer></script>' for s in ("main.js", *scripts))
    html = f"""<!doctype html>
<html lang="en" data-type="service">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{full_title}</title>
<meta name="description" content="{description}">
<meta name="page-type" content="service">
<meta name="site-kind" content="other">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{SITE['name']}">
<meta property="og:title" content="{full_title}">
<meta property="og:description" content="{description}">
<meta property="og:image" content="{root}{image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F0EEE9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#123524" media="(prefers-color-scheme: dark)">
<link rel="icon" href="{root}favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="{root}apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{FONTS}">
<link rel="stylesheet" href="{root}css/style.css">
<script>
  /* Skip the splash for the rest of the session once seen (runs before paint). */
  try {{ if (sessionStorage.getItem("seedform:splash")) document.documentElement.setAttribute("data-splash-seen", ""); }} catch (e) {{}}
  /* Apply a saved light/dark choice before paint; otherwise the system setting applies. */
  try {{ var t = localStorage.getItem("seedform:theme"); if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t); }} catch (e) {{}}
</script>
{js}
<noscript><style>#splash, #curtain, .orbit {{ display: none !important; }} [data-animate], .reveal .line > span, .p-panel__media {{ opacity: 1 !important; transform: none !important; filter: none !important; clip-path: none !important; }} .statement__line {{ color: var(--heading) !important; }} .badge {{ opacity: 1 !important; scale: 1 !important; }}</style></noscript>
</head>
<body data-page="{current or 'home'}">
<a class="skip-link" href="#main">Skip to content</a>
{splash(root, not current)}
<div id="curtain" aria-hidden="true"></div>
{rail(root, current)}
{mobile(root)}
<main id="main" class="page">
{body}
</main>
<div class="cursor-label" aria-hidden="true"></div>
</body>
</html>
"""
    path = OUT / filename
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(html, encoding="utf-8")
    print("wrote", path.relative_to(OUT))


# ---------------------------------------------------------------- pages
def small_img(root, file, w, h, alt="", eager=False):
    """The 800px copy only: for small pictures such as the circling renders."""
    loading = 'loading="eager"' if eager else 'loading="lazy"'
    sh = round(h * 800 / w)
    return f'<img src="{root}images/800/{file}" width="800" height="{sh}" alt="{alt}" {loading} decoding="async">'


# Where the circling renders sit: (ring, angle in degrees, tilt in degrees, size)
ORBIT = [(0, a, t, z) for a, t, z in zip(range(18, 360, 45), (-14, 9, -6, 16, -11, 7, -18, 12), (1, .9, 1.1, .95, 1, 1.1, .9, 1.05))] + \
        [(1, a, t, z) for a, t, z in zip(range(0, 360, 30), (10, -16, 6, -9, 18, -5, 13, -20, 8, -12, 15, -7), (1.1, 1, 1.2, .95, 1.1, 1.25, 1, 1.15, .95, 1.2, 1.05, 1.1))]


def home():
    P = PROJECTS
    # Every render, the second and third of each project first.
    pool = [(p, p["figures"][r]) for r in (1, 2, 0) for p in P if len(p["figures"]) > r]

    cards = ""
    for n, (ring, ang, tilt, size) in enumerate(ORBIT):
        p, (f, w, h, cap) = pool[n % len(pool)]
        cards += (f'<span class="orbit__card" data-ring="{ring}" data-a="{ang}" data-tilt="{tilt}" style="--i:{n};--s:{size}">'
                  f'{small_img("", f, w, h, eager=True)}</span>')

    badges = [pool[0], (P[4], P[4]["figures"][0]), (P[2], P[2]["figures"][0])]
    lines = ""
    for i, line in enumerate(HOME["statement"]):
        first, _, rest = line.partition(" ")
        p, (f, w, h, cap) = badges[i % len(badges)]
        badge = f'<span class="badge" aria-hidden="true">{small_img("", f, w, h)}</span>'
        lines += f'<span class="statement__line" data-line>{first} {badge}{" " + rest if rest else ""}</span>'

    panels = ""
    for i, p in enumerate(P):
        f, w, h, _ = p["figures"][0]
        panels += f"""
        <a class="p-panel{' is-active' if i == 0 else ''}" href="{proj_href('', p)}" data-snap data-cursor="View project">
          <div class="p-panel__media" aria-hidden="true">{frame('', f, w, h, sizes="75vh")}</div>
          <div class="p-panel__body">
            <div class="p-panel__num"><strong>{p['index']}</strong><small>’{str(p['year'])[2:]}</small></div>
            <div class="p-panel__meta"><b>{p['city']} / {p['country']}</b><br>{p['typology']}<br>{p['year']}</div>
            <h3 class="p-panel__title">{p['title']}</h3>
            <div class="p-panel__foot">
              <span class="p-panel__status">{p['status']}</span>
              <span class="p-panel__cta">See project <i>→</i></span>
            </div>
          </div>
        </a>"""

    cards_m = ""
    for p in P:
        f, w, h, _ = p["figures"][0]
        cards_m += f"""
    <a class="card" href="{proj_href('', p)}">
      <div class="frame" style="aspect-ratio:4/5">{img_tag('', f, w, h, alt=p['title'], sizes="(min-width: 640px) 50vw, 100vw")}</div>
      <div class="card__head"><h3 class="serif">{p['title']}</h3><span class="label">{p['year']}</span></div>
      <p class="label">{p['typology']}, {p['city']}, {p['country']}</p>
    </a>"""

    strip = "".join(f'<span class="strip__item">{small_img("", f, w, h)}</span>' for p, (f, w, h, cap) in pool)
    run = (tok(HOME["marquee"]).rstrip() + " ") * 3
    body = f"""
<section class="hero" data-hero aria-labelledby="hero-title">
  <div class="orbit" data-orbit aria-hidden="true">{cards}</div>
  <div class="hero__copy">
    <p class="label" data-animate style="--d:.5s">{tok(HOME['kicker'])}</p>
    <h1 class="display hero__title" id="hero-title">{reveal(HOME["headline"], 0.15, seed_stop=True)}</h1>
    <p class="hero__lead" data-animate style="--d:.7s">{tok(HOME['lead'])}</p>
    <div class="hero__actions" data-animate style="--d:.85s">{start_button('')}<a class="label label--ink hairline-link hero__more" href="#work">View the work</a></div>
  </div>
</section>

<section class="statement" data-statement aria-labelledby="statement-title">
  <div class="statement__stick">
    <p class="label">{HOME['statement_kicker']}</p>
    <h2 class="display statement__lines" id="statement-title">{lines}</h2>
  </div>
</section>

<section class="works" id="work" data-works aria-label="Selected work">
  <div class="works__stick">
    <div class="works__track" data-works-track>
      <div class="panel chapter" data-snap>
        <div class="chapter__run"><p class="sr-only">{tok(HOME['marquee'])}</p><div class="marquee marquee--l" style="--dur:40s" aria-hidden="true"><span class="label">{run}</span><span class="label">{run}</span></div></div>
        <div class="chapter__body">
          <h2 class="chapter__big">{HOME['chapter_word']}</h2>
          <div class="chapter__row">
            <p class="chapter__num">{tok(HOME['chapter_number'])}</p>
            <p>{tok(HOME['chapter_text'])}</p>
          </div>
        </div>
        <div class="chapter__foot"><span class="label">{len(P)} projects</span></div>
      </div>
      <div class="panels" data-panels>{panels}
      </div>
      <div class="panel end" data-snap>
        <p class="label">Continue</p>
        <a class="serif" href="archive.html" data-cursor="Open index">The full<br><em>index</em><span class="arrow">→</span></a>
        <p class="tiny">{tok(HOME['end_text'])}</p>
      </div>
    </div>
    <div class="track-foot">
      <span class="label">Keep scrolling</span>
      <div class="progress"><i data-progress></i></div>
      <div class="track-foot__btns">
        <button class="round-btn" type="button" aria-label="Previous project" data-prev>←</button>
        <button class="round-btn" type="button" aria-label="Next project" data-next>→</button>
      </div>
    </div>
  </div>
  <div class="cards">{cards_m}
  </div>
</section>

<section class="closing" aria-labelledby="closing-title">
  <h2 class="display closing__title" id="closing-title">{rich(SITE['tagline'])}</h2>
  <p class="closing__text">{tok(STUDIO['close_text'])}</p>
  <div class="closing__actions">{start_button('')}<a class="label label--ink hairline-link" href="mailto:{SITE['email']}">{SITE['email']}</a></div>
  <div class="strip" aria-hidden="true"><div class="strip__run">{strip}{strip}</div></div>
</section>"""
    page("index.html", title="", description=tok_plain(SITE["description"]), body=body, scripts=("home.js",))


def archive():
    typologies = list(dict.fromkeys(p["typology"] for p in PROJECTS))
    filters = '<li><button type="button" class="hairline-link" data-filter="" aria-pressed="true">All</button></li>' + "".join(
        f'<li><button type="button" class="hairline-link" data-filter="{t}" aria-pressed="false">{t}</button></li>' for t in typologies
    )
    rows = ""
    for i, p in enumerate(sorted(PROJECTS, key=lambda p: -p["year"])):
        rows += f"""
    <li style="--i:{i}" data-typology="{p['typology']}" data-year="{p['year']}" data-title="{p['title']}" data-city="{p['city']}">
      <a class="row" href="{proj_href('', p)}" data-preview="{p['slug']}">
        <span class="label row__no tabular">{p['index']}</span>
        <span class="row__title">{p['title']}</span>
        <span class="row__type">{p['typology']}</span>
        <span class="row__loc">{p['city']}, {p['country']}</span>
        <span class="row__status">{p['status']}</span>
        <span class="row__year tabular">{p['year']}</span>
      </a>
    </li>"""
    previews = "".join(
        f'<img src="images/800/{p["figures"][0][0]}" alt="" data-slug="{p["slug"]}" loading="lazy">' for p in PROJECTS
    )
    body = f"""
<div class="container">
  <header class="archive-head">
    <div>
      <p class="label">Index of works</p>
      <h1 class="display">{reveal(["Index."], 0.4)}</h1>
    </div>
    <div class="archive-head__aside">
      <p>{tok(WORKS['intro'])}</p>
      <span class="label tabular" data-count>{len(PROJECTS):02d} / {len(PROJECTS):02d} entries</span>
    </div>
  </header>

  <div class="archive-tools">
    <ul aria-label="Filter by typology">{filters}</ul>
    <div class="archive-sort">
      <span class="label">Sort</span>
      <button type="button" data-sort="title" aria-pressed="false">Name</button>
      <button type="button" data-sort="year" aria-pressed="true">Year</button>
      <button type="button" data-sort="typology" aria-pressed="false">Project</button>
    </div>
  </div>

  <div class="archive-cols grid-12 label">
    <span>No.</span><span>Name</span><span>Project</span><span>Location</span><span>Status</span><span>Year</span>
  </div>

  <ul class="rows" data-rows>{rows}
  </ul>
</div>
<div class="preview" aria-hidden="true" data-preview-box>{previews}</div>"""
    page("archive.html", title="Index of works", description=tok_plain(f"All {SITE['name']} commissions since {{founded}}, from small houses to large infrastructure, sorted by name, year or project."), body=body, current="archive", scripts=("archive.js",))


def case_parts(paragraphs):
    """Group the project text under headings: the commission first, the images delivered last, the process between."""
    n = len(paragraphs)
    heads = ["The commission"] if n == 1 else ["The commission"] + ["The process"] + [None] * (n - 3) + ["The images"] if n >= 3 else ["The commission", "The images"]
    parts = []
    for head, text in zip(heads, paragraphs):
        if head or not parts:
            parts.append((head or "The commission", []))
        parts[-1][1].append(text)
    return parts


def project(i, p):
    root = "../"
    nxt = PROJECTS[(i + 1) % len(PROJECTS)]
    words = p["title"].split()
    lines = [" ".join(words[j:j + 2]) for j in range(0, len(words), 2)]
    # Year and type sit beside the title; the rest of the facts follow the text.
    # Client and materials stay in content.py but are not shown (visualization studio).
    specs = [("Location", f"{p['city']}, {p['country']}"), ("Area", p["area"]), ("Status", p["status"])]
    spec_html = "".join(f'<div><dt class="label">{k}</dt><dd>{v}</dd></div>' for k, v in specs)
    parts = "".join(
        f'\n      <section class="case__part"><h2 class="label label--ink">{head}</h2>{"".join(f"<p>{t}</p>" for t in texts)}</section>'
        for head, texts in case_parts(p["narrative"]))
    plates = ""
    # No captions under the renders: what each one shows is in its alt text.
    for n, (f, w, h, cap) in enumerate(p["figures"]):
        plates += f"""
      <div class="plate">
        <div class="frame frame--hover" style="aspect-ratio:{w}/{h}">{img_tag(root, f, w, h, alt=f"{p['title']}: {cap}", eager=n == 0, sizes="(min-width: 1024px) 50vw, 100vw")}</div>
      </div>"""
    nf = nxt["figures"][0]
    body = f"""
<article class="case">
  <header class="case__hero">
    <div class="case__top">
      <a class="label hairline-link" href="{root}archive.html">← Index</a>
      <span class="label tabular">{p['index']} / {len(PROJECTS):02d}</span>
    </div>
    <div class="case__headline">
      <h1 class="display case__title">{reveal(lines, 0.45)}</h1>
      <p class="label label--ink case__meta" data-animate style="--d:.7s"><span>{p['typology']}</span><span>{p['year']}</span></p>
    </div>
    <p class="serif case__lead" data-animate style="--d:.8s">{p['lead']}</p>
  </header>

  <div class="case__body">
    <div class="case__text">{parts}
      <dl class="case__specs">{spec_html}</dl>
      <a class="label label--ink hairline-link case__link" href="{root}contact.html">Discuss a similar project →</a>
    </div>
    <div class="case__plates">{plates}
    </div>
  </div>

  <a class="next" href="{proj_href(root, nxt)}" data-cursor="Next project">
    <span class="label label--ink next__label">Next project</span>
    <div class="next__pair">
      <div class="next__img">{frame(root, nf[0], nf[1], nf[2], sizes="(min-width: 1024px) 25vw, 100vw")}</div>
      <div class="next__text">
        <span class="display next__title">{nxt['title']}</span>
        <span class="next__lead">{nxt['lead']}</span>
        <span class="label label--ink next__go">View project <i aria-hidden="true">→</i></span>
      </div>
    </div>
  </a>
</article>"""
    page(f"projects/{p['slug']}.html", title=p["title"], description=p["lead"], body=body, current="archive", root=root)


def studio():
    principles = "".join(
        f'<li class="principle"><div><h3>{t}</h3><p>{b}</p></div></li>'
        for t, b in PRINCIPLES
    )
    # People and Recognition stay in content.py but are not shown for now.
    f1, f2 = STUDIO["figures"]
    body = f"""
<div class="container">
  <header class="studio-head">
    <div>
      <p class="label">The studio</p>
      <h1 class="display">{reveal(STUDIO["headline"], 0.4)}</h1>
    </div>
    <div class="studio-head__text" data-animate style="--d:.7s">
      {"".join(f"<p>{tok(t)}</p>" for t in STUDIO["paragraphs"])}
    </div>
  </header>

  <section class="studio-sec">
    <div class="plate">
      <div class="frame" style="aspect-ratio:{f1[1]}/{f1[2]}">{img_tag('', f1[0], f1[1], f1[2], alt=f1[3], sizes="(min-width: 1024px) 40vw, 100vw")}</div>
    </div>
    <div><h2 class="label">Principles</h2><ol class="list">{principles}</ol></div>
  </section>


  <div class="plate">
    <div class="frame" style="aspect-ratio:{f2[1]}/{f2[2]}">{img_tag('', f2[0], f2[1], f2[2], alt=f2[3], sizes="(min-width: 1024px) 80vw, 100vw")}</div>
  </div>

  <section class="studio-close">
    <h2 class="serif">{STUDIO['close_heading']}</h2>
    <div class="studio-close__body">
      <p>{tok(STUDIO['close_text'])}</p>
      {start_button('')}
    </div>
  </section>
</div>"""
    page("studio.html", title="Studio", description=tok_plain(f"{SITE['name']} is a {SITE['descriptor'].lower()} studio founded in {{founded}} in {SITE['based']}: stills, films and walkthroughs built from the architect's own drawings."), body=body, current="studio")


def contact():
    extra = "".join(
        f'<div><p class="label">{label}</p><p class="serif">{mail}</p><p class="small" style="margin-top:8px">{note}</p></div>'
        for label, mail, note in CONTACTS
    )
    social = "".join(f'<li><a class="social-link social-link--named" href="{h}" target="_blank" rel="noreferrer">{social_icon(h, s)}<span>{n}</span></a></li>' for h, n, s in SITE["social"])
    body = f"""
<div class="container contact">
  <div>
    <p class="label">Contact</p>
    <h1 class="display">{reveal(CONTACT_PAGE["headline"], 0.4)}</h1>
  </div>
  <div class="contact__grid" data-animate style="--d:.7s">
    <div>
      <p class="label">New projects</p>
      <a class="contact__mail hairline-link" href="mailto:{SITE['email']}">{SITE['email']}</a>
      {f'<p class="small" style="margin-top:12px">{SITE["phone"]}</p>' if SITE.get("phone") else ""}
      <p class="small" style="margin-top:24px;max-width:360px">{tok(CONTACT_PAGE['intro'])}</p>
    </div>
    <div><p class="label">Studio</p><p class="serif contact__based">{SITE['based']}</p><p class="small" style="margin-top:8px">{CONTACT_PAGE['based_note']}</p></div>
    {extra}
    <div class="contact__foot">
      <p class="label">© {tok('{year}')} {SITE['full_name']}</p>
      <ul>{social}</ul>
    </div>
  </div>
</div>"""
    page("contact.html", title="Contact", description=tok_plain(CONTACT_PAGE['intro']), body=body, current="contact")


def not_found():
    body = """
<div class="container notfound">
  <p class="label">404</p>
  <h1 class="display">This room <em>was never built.</em></h1>
  <a class="hairline-link small" href="/archive.html">Return to the index →</a>
</div>"""
    page("404.html", title="Not found", description="Page not found.", body=body)


if __name__ == "__main__":
    home()
    archive()
    for i, p in enumerate(PROJECTS):
        project(i, p)
    studio()
    contact()
    not_found()
