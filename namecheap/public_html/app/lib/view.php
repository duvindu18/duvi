<?php
/**
 * Public-site templating: page shell (head, splash, rail, menus) and small
 * markup helpers shared by the views in app/views/.
 */
defined('SEEDFORM') || exit;

const SOCIAL_ICONS = [
    'behance.net' => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.2 5.5c.7 0 1.3.1 1.9.2.6.1 1 .3 1.4.6.4.3.7.6.9 1.1.2.5.3 1 .3 1.7 0 .7-.2 1.3-.5 1.8-.3.5-.8.9-1.4 1.2.9.3 1.5.7 1.9 1.3.4.6.6 1.3.6 2.2 0 .7-.1 1.3-.4 1.8-.3.5-.6.9-1.1 1.2-.5.3-1 .6-1.6.7-.6.2-1.2.2-1.8.2H1V5.5h6.2zm-.4 5.3c.5 0 1-.1 1.3-.4.3-.3.5-.7.5-1.2 0-.3-.1-.6-.2-.8-.1-.2-.3-.4-.5-.5-.2-.1-.4-.2-.7-.2-.3-.1-.5-.1-.8-.1H3.8v3.2h3zm.2 5.5c.3 0 .6 0 .8-.1.3-.1.5-.2.7-.3.2-.1.4-.3.5-.5.1-.2.2-.5.2-.9 0-.7-.2-1.2-.6-1.5-.4-.3-.9-.4-1.6-.4H3.8v3.7H7zm9.6 0c.4.4 1 .6 1.7.6.5 0 1-.1 1.4-.4.4-.3.6-.6.7-.9h2.4c-.4 1.2-1 2-1.8 2.6-.8.5-1.8.8-2.9.8-.8 0-1.5-.1-2.1-.4-.6-.3-1.2-.6-1.6-1.1-.4-.5-.8-1-1-1.6-.2-.6-.4-1.3-.4-2.1 0-.7.1-1.4.4-2.1.2-.6.6-1.2 1-1.6.5-.5 1-.8 1.6-1.1.6-.3 1.3-.4 2-.4.8 0 1.6.2 2.2.5.6.3 1.1.8 1.5 1.3.4.6.7 1.2.9 1.9.2.7.2 1.4.2 2.2h-7.2c0 .8.3 1.5.7 1.8zm3.1-5.2c-.3-.3-.8-.5-1.5-.5-.4 0-.8.1-1 .2-.3.1-.5.3-.6.5-.2.2-.3.4-.3.6-.1.2-.1.4-.1.6h4.4c-.2-.6-.5-1.1-.9-1.4zm-4.3-4.7h5.6v1.4h-5.6V6.4z"/></svg>',
    'instagram.com' => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.2" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="17.3" cy="6.7" r="1.25" fill="currentColor"/></svg>',
    'facebook.com' => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.4 21.5v-8.2h2.8l.4-3.2h-3.2v-2c0-.9.3-1.6 1.6-1.6h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.2v3.2H10v8.2h3.4z"/></svg>',
];

/** Icon for a social link (Behance, Instagram, Facebook), or its short label. */
function social_icon(array $s): string
{
    foreach (SOCIAL_ICONS as $host => $svg) {
        if (stripos($s['url'], $host) !== false) {
            return $svg;
        }
    }
    return '<span class="label">' . e($s['short']) . '</span>';
}

const FONTS_URL = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,900;1,400&family=Inter:wght@400;600&family=IBM+Plex+Mono:wght@500&display=swap';

/** Render app/views/<name>.php with variables and return the HTML. */
function render(string $view, array $vars = []): string
{
    extract($vars, EXTR_SKIP);
    ob_start();
    include APP_DIR . '/views/' . $view . '.php';
    return (string) ob_get_clean();
}

function nav_items(): array
{
    return [
        ['works', 'Index', 'works'],
        ['studio', 'Studio', 'studio'],
        ['contact', 'Contact', 'contact'],
    ];
}

function project_url(array $p): string
{
    return url('projects/' . rawurlencode($p['slug']));
}

/** Value of site.logo.src that means "use the built-in Seedform logo" (live text). */
const BUILTIN_LOGO = 'builtin';

/**
 * The Seedform logo, edition 2 (from the design system's master files), as live
 * text: "seed" in Inter SemiBold + "form" in Playfair Display Black, and the full
 * stop is the seed, in the seed colour. Variants:
 *   oneline     the primary logo, on one line             (side column, menus, admin)
 *   stacked     a small "seed" above a large "form."      (loading screen)
 *   monogram    "sf."
 *   responsive  one line that collapses to "sf." on very narrow screens
 */
function logo_text(string $alt = '', string $variant = 'oneline'): string
{
    $a11y = $alt !== '' ? 'role="img" aria-label="' . e($alt) . '"' : 'aria-hidden="true"';
    $stop = '<span class="sf-logo__seed">.</span>';
    switch ($variant) {
        case 'stacked':
            $inner = '<span class="sf-logo__light">seed</span><span class="sf-logo__row"><span class="sf-logo__bold">form</span>' . $stop . '</span>';
            break;
        case 'monogram':
            $inner = '<span class="sf-logo__light">s</span><span class="sf-logo__bold">f</span>' . $stop;
            break;
        default:
            $inner = '<span class="sf-logo__light">s<span class="sf-logo__tail">eed</span></span>'
                . '<span class="sf-logo__bold">f<span class="sf-logo__tail">orm</span></span>' . $stop;
    }
    $classes = $variant === 'responsive' ? 'sf-logo sf-logo--oneline sf-logo--responsive' : 'sf-logo sf-logo--' . $variant;
    return '<span class="' . $classes . '" ' . $a11y . '>' . $inner . '</span>';
}

/**
 * The studio logo. The built-in Seedform logo is live text (it follows light and
 * dark mode and scales with its space); an uploaded replacement is shown as an
 * image. $alt = '' marks a decorative copy, e.g. inside a link that has a label.
 */
function logo_img(?string $alt = null, string $variant = 'oneline'): string
{
    $site = content()['site'];
    $logo = $site['logo'];
    $alt = $alt ?? $site['name'];
    $src = (string) ($logo['src'] ?? '');
    if ($src === BUILTIN_LOGO || $src === '' || strpos($src, 'images/seedform-') === 0) {
        return logo_text($alt, $variant);
    }
    $cls = $variant === 'stacked' ? 'logo logo--image logo--large' : 'logo logo--image';
    return '<img class="' . $cls . '" src="' . e(url($src)) . '" width="' . (int) $logo['w'] . '" height="' . (int) $logo['h'] . '" alt="' . e($alt) . '">';
}

/**
 * Masked line-by-line reveal. Lines are plain text; *word* becomes the italic accent.
 * $seedStop sets the closing full stop in the seed colour (the brand allows this
 * once per layout, on a cover headline).
 */
function reveal(array $lines, float $delay = 0.0, bool $seedStop = false): string
{
    $html = '';
    $lines = array_values($lines);
    $last = count($lines) - 1;
    foreach ($lines as $i => $line) {
        $out = rich($line);
        if ($seedStop && $i === $last && substr($out, -1) === '.') {
            $out = substr($out, 0, -1) . '<span class="seed-stop">.</span>';
        }
        // A space between the lines, so the headline reads as words to screen readers and search.
        $html .= ($i ? ' ' : '') . '<span class="line"><span style="--i:' . $i . '">' . $out . '</span></span>';
    }
    return '<span class="reveal" data-reveal style="--d:' . $delay . 's">' . $html . '</span>';
}

/** The 800px copy of an image (beside it in an 800/ folder), or null when there is none. */
function small_src(string $src): ?string
{
    $small = dirname($src) . '/800/' . basename($src);
    return is_file(PUBLIC_DIR . '/' . $small) ? $small : null;
}

/** <img> for a figure; phones get the 800px copy through srcset when it exists. */
function img_tag(array $fig, string $alt = '', bool $eager = false, string $sizes = '100vw'): string
{
    $loading = $eager ? 'fetchpriority="high"' : 'loading="lazy"';
    $srcset = '';
    $small = small_src($fig['src']);
    if ($small && (int) $fig['w'] > 800) {
        $srcset = ' srcset="' . e(url($small)) . ' 800w, ' . e(url($fig['src'])) . ' ' . (int) $fig['w'] . 'w" sizes="' . e($sizes) . '"';
    }
    return '<img src="' . e(url($fig['src'])) . '"' . $srcset . ' width="' . (int) $fig['w'] . '" height="' . (int) $fig['h'] . '" alt="' . e($alt) . '" ' . $loading . ' decoding="async">';
}

function frame(array $fig, string $alt = '', string $cls = '', string $sizes = '100vw', bool $eager = false): string
{
    return '<div class="' . e(trim('frame ' . $cls)) . '">' . img_tag($fig, $alt, $eager, $sizes) . '</div>';
}

/** The main action, "Start a project": the dark button with the curtain and the label roll. */
function start_button(string $cls = ''): string
{
    return '<a class="' . e(trim('btn-dark ' . $cls)) . '" href="' . e(url('contact')) . '"><span class="btn-roll"><span data-label="Start a project">Start a project</span></span><i class="btn-arrow" aria-hidden="true">→</i></a>';
}

/** Full HTML document around a page body. */
function layout(string $body, array $meta): string
{
    $c = content();
    $site = $c['site'];
    $title = ($meta['title'] ?? '') !== '' ? $meta['title'] . ' – ' . $site['name']
        : $site['name'] . ($site['descriptor'] !== '' ? ': ' . strtolower($site['descriptor']) . ' studio' . ($site['based'] !== '' ? ' in ' . $site['based'] : '') : '');
    $description = tokens($meta['description'] ?? $site['description']);
    $current = $meta['current'] ?? '';
    $scripts = array_merge(['js/main.js'], $meta['scripts'] ?? []);
    $ogImage = $meta['image'] ?? null;
    $canonical = abs_url($meta['path'] ?? '');
    $admin = is_admin();

    ob_start(); ?>
<!doctype html>
<html lang="en" data-type="service">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($title) ?></title>
<meta name="description" content="<?= e($description) ?>">
<meta name="page-type" content="service">
<meta name="site-kind" content="other">
<link rel="canonical" href="<?= e($canonical) ?>">
<meta property="og:type" content="website">
<meta property="og:site_name" content="<?= e($site['name']) ?>">
<meta property="og:title" content="<?= e($title) ?>">
<meta property="og:description" content="<?= e($description) ?>">
<meta property="og:url" content="<?= e($canonical) ?>">
<?php if ($ogImage): ?>
<meta property="og:image" content="<?= e(abs_url($ogImage['src'])) ?>">
<meta name="twitter:card" content="summary_large_image">
<?php endif; ?>
<?php if (!empty($meta['noindex'])): ?>
<meta name="robots" content="noindex">
<?php endif; ?>
<meta name="theme-color" content="#F0EEE9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#123524" media="(prefers-color-scheme: dark)">
<link rel="icon" href="<?= e(asset('favicon-32.png')) ?>" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="<?= e(asset('apple-touch-icon.png')) ?>">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="<?= e(FONTS_URL) ?>">
<link rel="stylesheet" href="<?= e(asset('css/style.css')) ?>">
<script>
  /* Skip the splash for the rest of the session once seen (runs before paint). */
  try { if (sessionStorage.getItem("seedform:splash")) document.documentElement.setAttribute("data-splash-seen", ""); } catch (e) {}
  /* Apply a saved light/dark choice before paint; otherwise the system setting applies. */
  try { var t = localStorage.getItem("seedform:theme"); if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t); } catch (e) {}
</script>
<?php foreach ($scripts as $s): ?>
<script src="<?= e(asset($s)) ?>" defer></script>
<?php endforeach; ?>
<noscript><style>#splash, #curtain { display: none !important; } [data-animate], .reveal .line > span, .plate .frame, .mosaic, .p-panel__media { opacity: 1 !important; transform: none !important; clip-path: none !important; }</style></noscript>
</head>
<body data-page="<?= e($current ?: 'home') ?>">
<a class="skip-link" href="#main">Skip to content</a>
<?= splash_html() ?>
<div id="curtain" aria-hidden="true"></div>
<?= rail_html($current) ?>
<?= mobile_html() ?>
<main id="main" class="page">
<?= $body ?>
</main>
<div class="cursor-label" aria-hidden="true"></div>
<?php if ($admin): ?>
<div class="admin-bar">
  <?php if (!empty($meta['draft'])): ?><span class="admin-bar__draft">Draft: only you can see this page</span><?php endif; ?>
  <a href="<?= e($meta['edit'] ?? url('admin/')) ?>">Edit in admin</a>
</div>
<?php endif; ?>
</body>
</html>
<?php
    return (string) ob_get_clean();
}

function splash_html(): string
{
    $c = content();
    $site = $c['site'];
    $bands = '';
    for ($i = 0; $i < 3; $i++) {
        $marks = str_repeat('<span>' . logo_img('') . '</span>', 10);
        $bands .= '<div class="band' . ($i === 1 ? ' band--light' : '') . '" style="--i:' . $i . '">'
            . '<div class="marquee marquee--' . ($i === 1 ? 'r' : 'l') . '" style="--dur:' . (18 + $i * 4) . 's">' . $marks . '</div></div>' . "\n";
    }
    $strip = '';
    for ($n = 0; $n < 10; $n++) {
        $strip .= '<span>' . $n . '</span>';
    }
    $digits = str_repeat('<span class="digit"><span class="strip">' . $strip . '</span></span>', 3);
    $place = $site['based'] !== '' ? '<br>' . e($site['based']) : ($site['founded'] !== '' ? '<br>Est. ' . e($site['founded']) : '');

    return '
<div id="splash" role="status" aria-label="Loading ' . e($site['name']) . '">
' . $bands . '  <div class="splash-foot">
    <div><p class="label">Loading</p><p class="label">' . txt($c['home']['kicker']) . '</p></div>
    <div class="counter" aria-hidden="true">' . $digits . '<i class="counter-seed"></i></div>
  </div>
  <div class="splash-resolved">
    ' . logo_img(null, 'stacked') . '
    <p class="label">' . txt($site['tagline']) . $place . '</p>
  </div>
  <div class="splash-meta"><span class="label">' . e($site['name']) . '</span><span class="label">' . e($site['descriptor']) . '</span></div>
</div>';
}

function theme_toggle(): string
{
    return '<button class="theme-toggle" type="button" aria-pressed="false" data-theme-toggle><span class="dot" aria-hidden="true"></span><span data-theme-label>Dark mode</span></button>';
}

function rail_html(string $current): string
{
    $site = content()['site'];
    $items = '';
    foreach (nav_items() as $i => [$path, $label, $key]) {
        $cur = $key === $current;
        $items .= '<li class="' . ($cur ? 'is-current' : '') . '" data-animate style="--d:' . number_format(0.1 + $i * 0.07, 2) . 's">'
            . '<span class="tick"></span><a href="' . e(url($path)) . '"' . ($cur ? ' aria-current="page"' : '') . '>' . e($label) . "</a></li>\n";
    }
    $social = '';
    foreach ($site['social'] as $s) {
        $social .= '<li><a class="social-link" href="' . e($s['url']) . '" target="_blank" rel="noreferrer" aria-label="' . e($s['label']) . '" title="' . e($s['label']) . '">' . social_icon($s) . '</a></li>';
    }
    return '
<aside class="rail">
  <div class="rail__brand" data-animate>
    <a href="' . e(url()) . '" aria-label="' . e($site['name']) . ', home">' . logo_img('') . '</a>
    <p class="label">' . e($site['descriptor']) . '</p>
  </div>
  <nav class="rail__nav" aria-label="Primary">
    <ul>
' . $items . '    </ul>
    ' . start_button() . '
  </nav>
  <div>
    <div class="rail__theme">' . theme_toggle() . '</div>
    <div class="rail__foot"><ul>' . $social . '</ul><span class="label">© ' . date('Y') . '</span></div>
  </div>
</aside>';
}

function mobile_html(): string
{
    $site = content()['site'];
    $links = array_merge([['', 'Home']], array_map(function ($n) {
        return [$n[0], $n[1]];
    }, nav_items()));
    $items = '';
    foreach ($links as [$path, $label]) {
        $items .= '<li><a href="' . e(url($path)) . '"><span class="serif">' . e($label) . '</span></a></li>';
    }
    $mail = $site['email'] !== '' ? '<a href="mailto:' . e($site['email']) . '">' . e($site['email']) . '</a>' : '';
    return '
<header class="mobile-bar">
  <a href="' . e(url()) . '" aria-label="' . e($site['name']) . ', home">' . logo_img('', 'responsive') . '</a>
  <button class="menu-btn" type="button" aria-expanded="false" aria-controls="mobile-menu" data-menu-toggle>
    <span data-menu-label>Menu</span><span class="bars"><i></i><i></i></span>
  </button>
</header>
<div class="mobile-menu" id="mobile-menu">
  <nav aria-label="Primary"><ul>' . $items . '</ul></nav>
  <div class="mobile-menu__foot">
    ' . theme_toggle() . '
    ' . $mail . '
  </div>
</div>';
}

/** Send a page with an HTTP status. */
function send_page(string $html, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    echo $html;
}
