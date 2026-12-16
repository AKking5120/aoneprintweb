from html import escape as e
from pathlib import Path
from urllib.parse import quote, urlencode
import json
import os
import re

ROOT = Path('dist')
ORIGIN = os.getenv('AONE_SITE_URL', 'https://aoneprints.in')
EMAIL = 'aoneprints1810@gmail.com'
ADDRESS = 'B-17, Harsh Vihar, Tanki Road, Meethapur, Badarpur, New Delhi – 110044'
MAP = 'https://www.google.com/maps/dir/?' + urlencode({'api': 1, 'destination': ADDRESS})
MAP_LISTING = 'https://www.google.com/maps?cid=7055376464439663649'
MAP_EMBED = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1753.1575592499507!2d77.32855683768122!3d28.50016546142216!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x390ce7201e4d77d5%3A0x61e9bb836f93dc21!2sA-one%20Prints!5e0!3m2!1sen!2sin!4v1796200851973!5m2!1sen!2sin'
HEADLINE = 'Printing & Home Décor in Badarpur, New Delhi.'
TAGLINE = 'Complete Solution for Printing & Home Decor'
LABELS = {'printing': 'Printing', 'home-decor': 'Home Décor'}
urls = []

def slug(value):
    return re.sub('[^a-z0-9]+', '-', value.lower()).strip('-')

def quote_url(title):
    return '/quote/?product=' + quote(title)

def button(label, url, variant=''):
    return f'<a class="btn {variant}" href="{e(url, quote=True)}">{e(label)}</a>'

def directions():
    return f'<a href="{e(MAP, quote=True)}">Get directions</a>'

def brand():
    return '<a class="brand" href="/"><img class="shop-logo" src="/assets/aone.svg" alt="A-One Prints" width="100" height="76"></a>'

def page(path, title, description, content):
    nav = ''.join(f'<a href="{url}"{" aria-current=page" if path == url else ""}>{name}</a>' for url, name in [
        ('/', 'Home'), ('/printing/', 'Printing'), ('/home-decor/', 'Home Décor'), ('/contact/', 'Contact'), ('/faq/', 'FAQ'), ('/track/', 'Track Order')])
    intro_script = ''
    if path == '/':
        intro_script = '<script>if (matchMedia("(prefers-reduced-motion: no-preference)").matches) { try { if (!sessionStorage.getItem("aone-intro")) { sessionStorage.setItem("aone-intro", "seen"); document.documentElement.classList.add("play-intro"); } } catch {} }</script>'
    html = f'''<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} | Aone Prints</title><link rel="icon" href="/assets/aone.svg" type="image/svg+xml"><meta name="description" content="{e(description, quote=True)}"><meta name="theme-color" content="#181816">
<link rel="canonical" href="{e(ORIGIN + path)}"><link rel="stylesheet" href="/assets/site.css">
{intro_script}<script defer src="/assets/config.js"></script><script defer src="/assets/site.js"></script></head>
<body><a class="skip" href="#main">Skip to content</a><header class="site-head"><div class="wrap head-inner">{brand()}
<nav class="nav" aria-label="Main">{nav}</nav>{button('Request a Quote', '/quote/', 'small')}</div></header>
<main id="main">{content}</main>
<footer class="footer"><div class="wrap footer-inner"><div>{brand()}<p>{e(TAGLINE)}</p><p>Meethapur, Badarpur, New Delhi</p></div>
<div class="footer-links"><a href="mailto:{EMAIL}">Email us</a><a href="/contact/">Contact</a><a href="/faq/">FAQ</a><a href="/track/">Track Order</a><a href="/terms/">Terms &amp; Conditions</a>{directions()}<a href="#" data-whatsapp hidden>WhatsApp</a></div></div></footer></body></html>'''
    output = ROOT / path.strip('/') / 'index.html'
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html, encoding='utf-8')
    urls.append(ORIGIN + path)

groups = {}
for line in Path('catalog.txt').read_text().splitlines():
    if line.startswith('#'):
        category = line[1:]
        groups[category] = []
    else:
        title, desc, *aliases = line.split('|')
        groups[category].append((title, desc, ' '.join(aliases)))

page('/', HEADLINE, 'Explore printing, signage, business stationery, wall panels and more from Aone Prints in Meethapur, Badarpur. Request a quote for your project.', f'''
<div class="brand-intro" aria-hidden="true"><div class="intro-lockup"><img class="shop-logo" src="/assets/aone.svg" alt="A-One Prints" width="100" height="76"><span class="intro-line"></span></div></div>
<section class="hero"><div class="wrap hero-grid"><div class="hero-copy">
<div class="eyebrow">Aone Prints · Badarpur</div>
<h1>Printing &amp; Home Décor <span>in Badarpur, New Delhi.</span></h1><p>{e(TAGLINE)}</p>
<div class="actions">{button('Explore Printing', '/printing/')}{button('Explore Home Décor', '/home-decor/', 'outline')}</div>
<div class="hero-links"><a href="/quote/">Request a Quote</a></div></div>
<div class="hero-art"><img src="/assets/studio.webp" width="1200" height="800" fetchpriority="high" alt="Illustrative studio still life of yellow print materials and textured wall finishes"></div>
</div></section>
<div class="location"><div class="wrap"><div><span>Visit the shop</span><strong>{e(ADDRESS)}</strong></div>{directions()}</div></div>
<section class="wrap section catalog-home"><header class="section-head" data-reveal><div><h2>Explore our catalog</h2></div><p>Find a product and request a quote for your project.</p></header>
<div class="collection">
<article data-reveal><div class="collection-image"><img src="/assets/demos/visiting-cards.webp" width="500" height="500" loading="lazy" alt=""><span>Demo image</span></div><div class="collection-copy"><h3>Printing</h3><p>Banners, shop signage, business stationery, marketing materials, wedding invitations and personalised prints.</p>{button('Browse Printing', '/printing/', 'dark')}</div></article>
<article data-reveal><div class="collection-image"><img src="/assets/demos/wpc-fluted-panels.webp" width="500" height="500" loading="lazy" alt=""><span>Demo image</span></div><div class="collection-copy"><h3>Interior &amp; Exterior Décor</h3><p>Wall panels, decorative finishes, wallpapers, flooring and roofing.</p>{button('Browse Home Décor', '/home-decor/', 'dark')}</div></article>
</div></section>
<section class="callout"><div class="wrap" data-reveal><div><h2>Have a project in mind?</h2><p>Tell us what you need and share your project details.</p></div>{button('Request a Quote', '/quote/', 'dark')}</div></section>
''')

def breadcrumb(section=None, label=None):
    links = ['<a href="/">Home</a>']
    if section:
        links.append(f'<a href="/{section}/">{LABELS[section]}</a>')
    links.append(e(label))
    return f'<nav class="crumb" aria-label="Breadcrumb">{" / ".join(links)}</nav>'

products = []
product_index = {}
for section, names in [('printing', list(groups)[:5]), ('home-decor', list(groups)[5:])]:
    sections = []
    for category in names:
        cards = []
        for title, desc, aliases in groups[category]:
            path = f'/{section}/{slug(title)}/'
            terms = e(f'{title} {desc} {category} {aliases}'.lower(), quote=True)
            product_id = slug(title)
            product_index[product_id] = dict(title=title, description=desc, section=section, category=category, search=terms)
            filename = product_id + '.webp'
            photo = ROOT / 'assets' / 'products' / filename
            demo = ROOT / 'assets' / 'demos' / filename
            is_demo = not photo.is_file() and demo.is_file()
            if is_demo:
                photo = demo
            media = thumbnail = ''
            if photo.is_file():
                src = '/' + photo.relative_to(ROOT).as_posix()
                alt = e(f'Illustrative example of {title}' if is_demo else title, quote=True)
                label = 'Demo image' if is_demo else 'Product photo'
                thumbnail = f'<a class="card-photo" href="{path}" aria-label="View {e(title, quote=True)}"><img src="{src}" alt="" loading="lazy" decoding="async"><span>{label}</span></a>'
                media = f'''<figure class="product-figure"><button class="product-photo" type="button" aria-haspopup="dialog" aria-label="Enlarge {e(title, quote=True)} image"><img src="{src}" alt="{alt}"></button>
<figcaption>{label} · Tap or click to enlarge.</figcaption></figure><dialog id="photo-preview" aria-label="{label} preview"><form method="dialog"><button class="btn small">Close preview</button></form><img alt=""></dialog>'''
            cards.append(f'<article class="card" data-search="{terms}" data-product="{product_id}"><div class="image-slot">{thumbnail}</div><h3><a href="{path}">{e(title)}</a></h3><p data-description>{e(desc)}</p>{button("Request a Quote", quote_url(title), "small dark")}</article>')
            page(path, f'{title} in Badarpur', desc, f'''<section class="wrap section">{breadcrumb(section, title)}
<article class="detail" data-product="{product_id}"><div class="eyebrow">{e(category)}</div><h1>{e(title)}</h1><p data-description>{e(desc)}</p><div class="image-slot">{media}</div>
<div class="actions">{button('Request a Quote', quote_url(title))}{button('Back to ' + LABELS[section], '/' + section + '/', 'outline')}</div></article></section>''')
            products.append((section, title))
        sections.append(f'<section class="catalog-group" data-group="{slug(category)}"><h2>{e(category)}</h2><div class="cards">{"".join(cards)}</div></section>')
    heading = 'Printing Catalog' if section == 'printing' else 'Interior & Exterior Décor Catalog'
    desc = ('Find banners, signage, stationery, marketing materials and personalised printing.' if section == 'printing'
            else 'Explore wall panels, surface finishes, flooring and roofing for your project.')
    categories = ''.join(f'<option value="{slug(name)}">{e(name)}</option>' for name in names)
    page(f'/{section}/', heading, desc, f'''<section class="wrap section intro">{breadcrumb(label=LABELS[section])}
<h1 class="page-title">{e(heading)}</h1><p>{e(desc)}</p>
<div class="toolbar"><label>Search products<input type="search" id="catalog-search" placeholder="Search {LABELS[section].lower()}"></label>
<label>Category<select id="category-filter"><option value="">All categories</option>{categories}</select></label></div>
<output id="results" aria-live="polite"></output></section><div class="wrap section" style="padding-top:0"><!--catalog-start-->{"".join(sections)}<!--catalog-end--></div>''')

def field(name, markup):
    return f'<label class="field">{e(name)}{markup}</label>'

def select(name, values):
    options = ''.join(f'<option>{e(value)}</option>' for value in values)
    return f'<select name="{name}" required><option value="">Choose an option</option>{options}</select>'

printing = ''.join([
    field('Quantity', '<input name="Quantity" type="number" min="1" step="1" required>'),
    field('Size', '<input name="Size" placeholder="e.g. A4 or 3 × 2 ft" required>'),
    field('Required date', '<input name="Required date" type="date" required>'),
    field('Is your artwork ready?', select('Artwork ready', ['Yes', 'No', 'In progress'])),
])
decor = ''.join([
    field('Dimensions or estimated area', '<input name="Dimensions or estimated area" placeholder="e.g. 120 sq ft" required>'),
    field('Preferred finish', '<input name="Preferred finish" placeholder="e.g. matte or undecided" required>'),
    field('Project location', '<input name="Project location" placeholder="Area and city" required>'),
    field('Is installation required?', select('Installation required', ['Yes', 'No', 'Unsure'])),
])
options = ''
for section, label in LABELS.items():
    options += f'<optgroup label="{label}">' + ''.join(f'<option data-type="{section}">{e(title)}</option>' for kind, title in products if kind == section) + '</optgroup>'

page('/quote/', 'Request a Quote', 'Send Aone Prints the details of your printing or décor project for a quote.', f'''
<section class="wrap section">{breadcrumb(label='Request a Quote')}<h1>Request a Quote</h1><p>Choose a product and add your project details. Send your request to Aone Prints or open a prefilled email draft.</p>
<form id="quote-form" class="form">
<label class="field">Product<select name="product" required><option value="">Choose a product</option>{options}</select></label>
<fieldset data-type="printing" hidden disabled><legend>Printing details</legend><div class="fields">{printing}</div></fieldset>
<fieldset data-type="home-decor" hidden disabled><legend>Décor details</legend><div class="fields">{decor}</div></fieldset>
<div class="fields">{field('Your name', '<input name="Name" autocomplete="name" required>')}{field('Your email', '<input name="Email" type="email" autocomplete="email" required>')}</div>
{field('Additional details (optional)', '<textarea rows="3" name="Additional details"></textarea>')}
<button class="btn" type="submit">Send Quote Request</button>
<button class="btn outline" type="submit" value="email">Open Email Draft Instead</button>
<p class="quote-help">See our <a href="/terms/">Terms &amp; Conditions</a> or <a href="/faq/">quote FAQs</a>.</p>
<p id="quote-status" role="status"></p><a id="draft" hidden href="mailto:{EMAIL}">Reopen email draft</a>
<noscript><p>Send your request directly to <a href="mailto:{EMAIL}">{EMAIL}</a>.</p></noscript>
</form></section>''')

page('/contact/', 'Contact & Directions', 'Contact Mayank Roy or Gaurav Singh at Aone Prints in Meethapur, Badarpur, New Delhi. Get Google Maps directions to the shop.', f'''
<section class="wrap section">{breadcrumb(label='Contact')}<h1>Contact Aone Prints</h1>
<div class="contact-grid">
<article><h2>Visit the shop</h2><address>{e(ADDRESS)}</address>{button('Get directions', MAP)}</article>
<article><h2>Call or email</h2><p><strong>Mayank Roy</strong><br><a href="tel:+917808426784">+91 78084 26784</a> · <a href="https://wa.me/917808426784">WhatsApp Mayank</a></p>
<p><strong>Gaurav Singh</strong><br><a href="tel:+919205977357">+91 92059 77357</a> · <a href="https://wa.me/919205977357">WhatsApp Gaurav</a></p>
<p><a href="mailto:{EMAIL}">{EMAIL}</a></p><p><a data-whatsapp hidden href="#">WhatsApp</a></p></article>
</div>
<section class="shop-map" aria-labelledby="shop-map-title">
<div class="section-head"><h2 id="shop-map-title">Find us on Google Maps</h2>{button('View listing & photos', MAP_LISTING, 'outline')}</div>
<iframe title="Google Maps location for A-one Prints" src="{e(MAP_EMBED, quote=True)}" width="600" height="450" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
</section></section>''')

faq_items = [
    ('How do I request a quote?', 'Choose a product from the <a href="/printing/">printing catalog</a> or <a href="/home-decor/">décor catalog</a> and select Request a Quote. Fill in the project details and send your request through the site or open a prefilled email draft.'),
    ('What should I include for a printing quote?', 'Include the product, quantity, size, required date, and whether your artwork is ready. For wedding invitations, add your wording and ask to see available designs.'),
    ('What should I include for a décor quote?', 'Share the product, dimensions or estimated area, preferred finish, and project location. Tell us whether you need installation so the shop can confirm availability.'),
    ('How do I confirm prices and turnaround times?', 'Ask for a quote based on your requirements. Confirm the final price, specifications, and expected completion or delivery date with Aone Prints before ordering.'),
    ('Can I arrange delivery or installation?', 'Include your location and what you need in the quote request. Ask the shop to confirm availability, charges, and timing for your project.'),
    ('How should I share my artwork?', 'Tell us whether your artwork is ready when requesting a quote. <a href="/contact/">Contact the shop</a> to confirm the file format and how to send it.'),
    ('What does “Demo image” mean?', 'Demo images illustrate a product type or design idea. Ask the shop about available designs, materials, colours, or finishes for your order.'),
    ('Where is Aone Prints?', f'Visit us at {e(ADDRESS)}. {directions()} or <a href="/contact/">contact the shop</a>.'),
]
faq_cards = ''.join(f'<details><summary>{e(question)}</summary><p>{answer}</p></details>' for question, answer in faq_items)
page('/faq/', 'Frequently Asked Questions', 'Find answers about printing and décor quotes, artwork, samples, delivery, installation and directions to Aone Prints.', f'''
<section class="wrap section">{breadcrumb(label='FAQ')}<h1>Frequently Asked Questions</h1>
<div class="faq-list">{faq_cards}</div>
<div class="actions help-actions">{button('Request a Quote', '/quote/')}{button('Contact Aone Prints', '/contact/', 'outline')}</div></section>''')

terms = [
    ('Quotes and order confirmation', 'A quote request starts an enquiry. Before placing an order, confirm the price, quantity, measurements, materials, finish, applicable charges, and payment arrangements with Aone Prints.'),
    ('Artwork and approvals', 'Share artwork you own or have permission to use. Review the spelling, dimensions, layout, and other details in any proof provided before approving production.'),
    ('Product images and samples', 'Images labelled Demo image are illustrative. Confirm the final design, colour, material, or finish with the shop. Screen colours can appear different from printed or physical samples.'),
    ('Timelines, delivery and installation', 'Confirm the expected completion date and any pickup, delivery, or installation arrangements with the shop. Share accurate site measurements and access details when requesting installation.'),
    ('Changes, cancellations and returns', 'Ask the shop to confirm the terms that apply to your order before approving work or making a payment. If you need a change or cancellation, or notice an issue with your order, contact Aone Prints promptly. Applicable consumer rights still apply.'),
    ('Quote information', 'The details you send through the quote form are stored in the Aone Prints quote inbox so the shop can review and respond to your enquiry. Share only contact and project details relevant to your request.'),
]
term_sections = ''.join(f'<section><h2>{e(heading)}</h2><p>{e(copy)}</p></section>' for heading, copy in terms)
page('/terms/', 'Terms & Conditions', 'Read Aone Prints terms for enquiries, artwork approval, pricing confirmation, delivery, installation and order changes.', f'''
<section class="wrap section">{breadcrumb(label='Terms & Conditions')}<h1>Terms &amp; Conditions</h1>
<div class="terms-copy"><p>These terms apply to website enquiries for Aone Prints printing and home décor services. Confirm the details of your specific order with the shop.</p>
{term_sections}
<p>For questions about an enquiry or order, <a href="/contact/">contact Aone Prints</a>.</p></div></section>''')

(ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + ''.join(f'  <url><loc>{e(url)}</loc></url>\n' for url in sorted(urls)) + '</urlset>\n', encoding='utf-8')
(ROOT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\nSitemap: {ORIGIN}/sitemap.xml\n')

Path('worker/products.json').write_text(json.dumps(product_index, ensure_ascii=False), encoding='utf-8')
