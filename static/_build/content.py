"""All site content in one place. Edit here, then run:  python3 _build/build.py

Seedform, a 3D visualization studio. Client and material fields are kept in
the data (for a later architectural practice) but are not shown on the pages.
Text in headlines may use *asterisks* to set a word in the light weight.
Page texts may use {founded}, {year}, {yy}, {experience} and {experience_words}:
they are filled in with the founding year, the current year, its last two digits
and the years since founding (as a number, or as a word such as "six"), and keep
themselves up to date in the browser.
"""

SITE = {
    "name": "Seedform",
    "full_name": "Seedform",
    "descriptor": "3D Visualization",
    "tagline": "We give your idea form.",
    "based": "Sri Lanka",
    "description": "Seedform is an independent 3D visualization studio based in Sri Lanka. Since 2020 we have handled local and international projects, from small houses to large infrastructure.",
    "email": "hello@seedform.lk",  # placeholder address
    "phone": "",  # left empty until the studio gives a number; shown only when filled in
    "founded": 2020,
    "year": 2026,
    "nav": [("archive.html", "Index", "archive"), ("studio.html", "Studio", "studio"), ("contact.html", "Contact", "contact")],
    # Behance, Instagram and Facebook links are shown with their icons.
    "social": [("https://www.behance.net/", "Behance", "BE"), ("https://www.instagram.com/", "Instagram", "IG"), ("https://www.facebook.com/", "Facebook", "FB")],
}

HOME = {
    "kicker": "3D visualization studio, Sri Lanka",
    "headline": ["See it", "*before*", "you build it."],
    # The line under the headline, between the circling renders.
    "lead": "Stills, film and interactive tours for local and international projects, from small houses to large infrastructure.",
    # The statement that holds while three lines light up, one render in each.
    "statement_kicker": "How we work",
    "statement": ["Drawings first", "Light before detail", "Materials as built"],
    "facts_label": "Services",
    "facts": "Stills, film, interactive tours",
    "chapter_word": "Works.",
    "chapter_number": "/{yy}",
    "chapter_text": "A selection from {experience_words} years of work.",
    "marquee": "Selected work / {founded} – {year} / Local & international / Small houses to large infrastructure /",
    "end_text": "Every commission since {founded}, local and international, built or still on paper.",
}

WORKS = {
    "intro": "Every commission since {founded}, local and international, from small houses to large infrastructure.",
}

STUDIO = {
    "headline": ["We picture", "*places* before", "they exist."],
    "paragraphs": [
        "Seedform was founded in {founded} and is based in Sri Lanka. In {experience} years we have handled local and international projects, from small private houses to large infrastructure, for architects, engineers, developers and public clients.",
        "We make still images, films and interactive walkthroughs. The tools change; the questions stay the same: where the light comes from, how a material feels, and how a place will be used.",
    ],
    "close_heading": "Commissions for architects and developers",
    "close_text": "Send drawings or a model, the views you need and your deadline, and we will reply with a proposal.",
    "figures": [
        ("studio-1.jpg", 1600, 2000, "The studio"),
        ("studio-2.jpg", 2000, 1334, "Lighting tests, winter"),
    ],
}

CONTACT_PAGE = {
    "headline": ["Begin with", "*a conversation.*"],
    "based_note": "Working with clients in Sri Lanka and abroad, across time zones.",
    "intro": "We take on a small number of commissions each month. Send drawings or a model, the views you need and your deadline, and we will reply with a proposal.",
}

# image tuple: (file, width, height, caption)
PROJECTS = [
    {
        "slug": "the-monolithic-void", "index": "01", "title": "The Monolithic Void",
        "typology": "Private Residence", "city": "Sintra", "country": "Portugal", "year": 2024,
        "status": "Delivered", "area": "412 m²", "client": "Private", "team": "M. Sørensen, J. Pires",
        "lead": "Stills and a short film for a concrete house above the Atlantic, built around a single cut of light.",
        "narrative": [
            "The architects needed images of an idea most clients find hard to picture: a house made almost entirely of one material, with a single opening on its entrance façade.",
            "We modelled the board-formed concrete from the shuttering drawings, plank by plank, and spent most of the commission working out where the nine-metre slot of light falls at each hour of the day.",
            "The final set is eight stills and a ninety-second film that follows the blade of light from the hall to the dining table, from morning to dusk.",
        ],
        "materials": [("Board-formed concrete", "Pine shuttering, 120 mm boards", "#9a958d"), ("Honed basalt", "Floors and thresholds", "#2f2d2b"), ("Oiled oak", "Joinery and window frames", "#a88763")],
        "figures": [("monolith-1.jpg", 1600, 2000, "Entrance hall, the nine-metre light slot"), ("monolith-2.jpg", 1600, 2000, "Stair void, late afternoon"), ("monolith-3.jpg", 2000, 1334, "The house from the lower terrace")],
    },
    {
        "slug": "timber-pavilion", "index": "02", "title": "Timber Pavilion",
        "typology": "Cultural Pavilion", "city": "Vejle", "country": "Denmark", "year": 2023,
        "status": "Delivered", "area": "260 m²", "client": "Vejle Fjord Foundation", "team": "L. Kragh, T. Ono",
        "lead": "Interior stills and a walkthrough film for a sixty-metre gallery of spruce fins beside a fjord.",
        "narrative": [
            "The pavilion is a single long room whose character comes from rhythm: two hundred and forty fins that open and close as you walk along it.",
            "Still images could not show that, so the centrepiece of the commission is a slow walkthrough film, timed to a visitor's pace, with the fjord light shifting through the fins.",
            "Six stills accompany the film. They were used in the planning application and later in the foundation's fundraising campaign.",
        ],
        "materials": [("Cross-laminated spruce", "Primary structure and fins", "#cfae86"), ("Douglas fir", "Floor boards, 220 mm widths", "#b0855c"), ("Lime plaster", "End walls, hand-trowelled", "#ece6db")],
        "figures": [("timber-1.jpg", 1600, 2000, "The gallery, looking east"), ("timber-2.jpg", 2000, 1334, "Reading room toward the fjord"), ("timber-3.jpg", 1600, 2000, "North elevation, fin rhythm")],
    },
    {
        "slug": "house-of-clay", "index": "03", "title": "House of Clay",
        "typology": "Rural Retreat", "city": "Évora", "country": "Portugal", "year": 2022,
        "status": "Delivered", "area": "188 m²", "client": "Private", "team": "J. Pires",
        "lead": "A series of quiet interior images for a rammed-earth house on the Alentejo plain.",
        "narrative": [
            "Rammed earth is hard to render convincingly. Its layers, colour shifts and soft edges give away any shortcut.",
            "We photographed test walls on site with the builder and built the material from those references, so the images show the walls the house will actually have.",
            "The commission ended with five stills at different hours, from the cool blue of early morning to the warm light of late afternoon.",
        ],
        "materials": [("Rammed earth", "Site-excavated soil, 500 mm", "#b98d72"), ("Natural clay plaster", "Interior walls, unsealed", "#dcc2b0"), ("Terracotta", "Handmade floor tiles", "#9d5f45")],
        "figures": [("clay-1.jpg", 1600, 2000, "Living room, morning light on clay"), ("clay-2.jpg", 2000, 1334, "Approach across the plain"), ("clay-3.jpg", 1600, 2000, "Courtyard passage")],
    },
    {
        "slug": "basalt-archive", "index": "04", "title": "Basalt Archive",
        "typology": "Library &amp; Archive", "city": "Reykjavík", "country": "Iceland", "year": 2025,
        "status": "In production", "area": "3,400 m²", "client": "City of Reykjavík", "team": "M. Sørensen, E. Gunnarsdóttir",
        "lead": "Competition and design-stage images for a public archive wrapped in a screen of basalt fins.",
        "narrative": [
            "The archive began as a competition entry. Our first image was made in nine days and helped the design team win.",
            "Since then we have followed the design through each stage, updating the façade study as the fins changed depth and spacing to suit the low northern sun.",
            "The final film and street-level stills are in production for the building's opening in 2027.",
        ],
        "materials": [("Cast basalt", "Façade fins, recycled aggregate", "#4c5253"), ("Polished concrete", "Reading hall floor", "#a5a9a8"), ("Birch plywood", "Shelving and carrels", "#d9c9a8")],
        "figures": [("basalt-1.jpg", 1600, 2000, "West façade, basalt screen"), ("basalt-2.jpg", 1600, 2000, "Stack corridor"), ("basalt-3.jpg", 2000, 1334, "Site study, Faxaflói bay")],
    },
    {
        "slug": "chapel-of-still-light", "index": "05", "title": "Chapel of Still Light",
        "typology": "Sacred Space", "city": "Ticino", "country": "Switzerland", "year": 2021,
        "status": "Delivered", "area": "96 m²", "client": "Parish of Valle Maggia", "team": "R. Bianchi",
        "lead": "Two images and a year-long light study for a small stone chapel lit only from above.",
        "narrative": [
            "The brief was modest: one exterior and one interior image for the parish's fundraising leaflet.",
            "The interior became a study of its own. We tested the roof glazing in every month of the year to show how light would slide down the dry-laid stone, and the architects used the results to adjust the width of the glass band.",
        ],
        "materials": [("Maggia gneiss", "Dry-laid walls", "#b0aa9f"), ("White concrete", "Roof plate", "#e2dfd8"), ("Chestnut", "Benches and door", "#6f4e35")],
        "figures": [("chapel-1.jpg", 1600, 2000, "Light falling along the north wall"), ("chapel-2.jpg", 2000, 1334, "The perimeter glass band"), ("chapel-3.jpg", 1600, 2000, "Nave at dusk")],
    },
    {
        "slug": "courtyard-houses", "index": "06", "title": "Courtyard Houses",
        "typology": "Housing", "city": "Palma", "country": "Spain", "year": 2020,
        "status": "Delivered", "area": "2,150 m²", "client": "IBAVI Housing Institute", "team": "L. Kragh, C. Ferrer",
        "lead": "Aerial and courtyard views for eighteen social homes arranged around walled gardens.",
        "narrative": [
            "Housing images are often bright, busy and generic. The brief asked for the opposite: calm views that show what daily life in a shaded courtyard would feel like.",
            "We produced one aerial of the whole carpet of courtyards and a set of eye-level views, each planted with the single tree its future residents will inherit.",
        ],
        "materials": [("Marès sandstone", "Load-bearing walls", "#d8cdb8"), ("Lime render", "Courtyard faces", "#efebe3"), ("Pine pergolas", "Shared lanes", "#b8946b")],
        "figures": [("courtyard-1.jpg", 1600, 2000, "A private courtyard"), ("courtyard-2.jpg", 2000, 1334, "Lane elevation"), ("courtyard-3.jpg", 1600, 2000, "Covered passage between houses")],
    },
]

PRINCIPLES = [
    ("Start from the drawings", "Every image is built from the architect's own plans, sections and models. We do not invent what has not been designed."),
    ("Light before detail", "We set the sun, the sky and the hour before placing a single object. Most of an image is decided by its light."),
    ("A few precise images", "Each view should say one thing about the building. We would rather deliver a short set than pad it with near-copies."),
    ("Materials as they will be built", "Concrete, timber and stone keep their real grain, weathering and imperfection, so a design is judged on the surfaces it will really have."),
]

PEOPLE = [
    ("Mads Sørensen", "Partner, Lighting"), ("Joana Pires", "Lead 3D Artist"),
    ("Lea Kragh", "Film &amp; Animation"), ("Takeshi Ono", "3D Artist"), ("Eva Gunnarsdóttir", "Technical Director"),
]

# Placeholder recognition: replace with the studio's real awards and press.
RECOGNITION = [
    ("2025", "Architectural Image of the Year — shortlist", "Basalt Archive"),
    ("2024", "Visualization Film Award — winner", "Timber Pavilion"),
    ("2023", "Interior Image Award — honourable mention", "House of Clay"),
    ("2022", "Competition Image Prize", "Basalt Archive"),
    ("2021", "Emerging Studio of the Year", "Seedform"),
]

# Secondary contact columns on the Contact page: (label, email, note)
CONTACTS = [
    ("Press", "press@seedform.lk", "Images, films and project texts for publication."),
    ("Careers", "careers@seedform.lk", "Showreels and portfolios of up to 10 pages, as a single link or PDF."),
]
