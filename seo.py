"""SEO, analytics and front-end delivery helpers for the public site.

Everything here is wired in by ``init_seo(app, ...)`` at the end of app.py:

* Owner settings from environment variables (all optional):
    PUBLIC_BASE_URL / SITE_URL     canonical origin (default https://done-wellcleaninglimited.org)
    GOOGLE_SITE_VERIFICATION       content of Google Search Console's <meta name="google-site-verification">
    BING_SITE_VERIFICATION         content of Bing Webmaster Tools' <meta name="msvalidate.01">
    GA4_MEASUREMENT_ID             Google Analytics 4 id (G-XXXXXXXXXX); loads with Consent Mode v2, all storage denied
                                   until the consent banner grants it
    TERMLY_WEBSITE_UUID            Termly consent-banner (resource blocker) id; the script is omitted when unset
    INDEXNOW_KEY                   IndexNow key (8-128 chars a-z A-Z 0-9 -); served at /<key>.txt and used to ping Bing/Yandex
* Template helpers: ``seo`` (settings), ``jsonld()`` and the ``seo_*`` structured-data builders, ``cld`` image filters.
* Static files: only web asset types are served from the app root, versioned URLs (?v=<hash>) get a one-year
  immutable cache, text responses are gzip-compressed.
"""
import gzip
import hashlib
import html as _html
import json
import logging
import os
import re
import threading
import time
from datetime import datetime, date

from flask import Response, abort, redirect, request
from markupsafe import Markup

log = logging.getLogger(__name__)

DEFAULT_SITE_URL = 'https://done-wellcleaninglimited.org'
BRAND = 'Done-Well Cleaning'
LEGAL_NAME = 'Done-Well Cleaning Limited'
DEFAULT_ADDRESS = {
    'streetAddress': '319 Ripon Road',
    'addressLocality': 'Stevenage',
    'postalCode': 'SG1 4LT',
    'addressRegion': 'Hertfordshire',
    'addressCountry': 'GB',
}
DEFAULT_GEO = (51.9255709, -0.1817847)  # Stevenage office
DEFAULT_AREAS = ['Stevenage', 'Hitchin', 'Letchworth Garden City', 'Welwyn Garden City', 'Hatfield', 'Hertford',
                 'Ware', 'St Albans', 'Watford', 'Luton', 'Enfield', 'Cheshunt', 'Barnet', 'Potters Bar']
# Values the app writes as placeholders on a fresh database; never publish them in structured data.
_PLACEHOLDER_VALUES = {'+233 24 000 0000', 'hello@cleanco.com', 'accra, ghana'}

# File types the app may serve from its root folder (static_folder='.'). Everything else (source code,
# requirements.txt, Procfile, templates, logs, dotfiles) is answered with 404.
STATIC_ALLOWED_EXTENSIONS = {
    'css', 'js', 'mjs', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'ico', 'bmp',
    'woff', 'woff2', 'ttf', 'otf', 'eot', 'pdf', 'mp4', 'webm', 'mp3', 'webmanifest',
}
COMPRESSIBLE_MIMETYPES = {
    'text/html', 'text/css', 'text/plain', 'text/xml', 'text/javascript', 'application/javascript',
    'application/json', 'application/xml', 'application/ld+json', 'image/svg+xml', 'application/manifest+json',
}
ONE_YEAR = 31536000


def _env(name, default=''):
    return (os.environ.get(name) or default).strip()


def _clean_token(value, pattern=r'[^A-Za-z0-9_\-]'):
    return re.sub(pattern, '', value or '')


class SeoSettings:
    """Owner-configurable SEO/analytics settings (read from the environment at call time)."""

    @property
    def site_url(self):
        return (_env('PUBLIC_BASE_URL') or _env('SITE_URL') or DEFAULT_SITE_URL).rstrip('/')

    @property
    def google_verification(self):
        return _clean_token(_env('GOOGLE_SITE_VERIFICATION'))

    @property
    def bing_verification(self):
        return _clean_token(_env('BING_SITE_VERIFICATION'))

    @property
    def ga4_id(self):
        value = _env('GA4_MEASUREMENT_ID').upper()
        return value if re.fullmatch(r'G-[A-Z0-9]{4,20}', value) else ''

    @property
    def termly_id(self):
        value = _env('TERMLY_WEBSITE_UUID').lower()
        return value if re.fullmatch(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', value) else ''

    @property
    def indexnow_key(self):
        value = _env('INDEXNOW_KEY')
        return value if re.fullmatch(r'[A-Za-z0-9\-]{8,128}', value) else ''

    brand = BRAND
    legal_name = LEGAL_NAME

    def url(self, path='/'):
        return self.site_url + '/' + str(path or '').lstrip('/')


seo_settings = SeoSettings()


# ── Small helpers ─────────────────────────────────────────────────────────────

def _strip_tags(value, limit=None):
    text = re.sub(r'<[^>]+>', ' ', str(value or ''))
    text = _html.unescape(re.sub(r'\s+', ' ', text)).strip()
    if limit and len(text) > limit:
        cut = text[:limit - 1].rsplit(' ', 1)[0]
        text = cut.rstrip(' ,.;:-') + '…'
    return text


def _iso(value):
    if isinstance(value, datetime):
        return value.replace(microsecond=0).isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if value:
        return str(value).replace(' ', 'T', 1)
    return None


def _iso_date(value):
    iso = _iso(value)
    return iso.split('T')[0] if iso else None


def _real(value):
    value = (value or '').strip() if isinstance(value, str) else value
    if not value or str(value).strip().lower() in _PLACEHOLDER_VALUES:
        return ''
    return value


def _uk_phone(raw):
    phone = _real((raw or '').split('/')[0].strip())
    digits = re.sub(r'[^\d+]', '', phone)
    if digits.startswith('0') and len(digits) >= 10:
        return '+44' + digits[1:]
    return digits or ''


_POSTCODE_RE = re.compile(r'\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b', re.I)
_REGIONS = {'hertfordshire', 'herts', 'london', 'greater london', 'bedfordshire', 'essex', 'middlesex'}


def parse_uk_address(text):
    """'319 Ripon Road, Stevenage, SG1 4LT, Hertfordshire' -> schema.org PostalAddress fields."""
    text = (text or '').strip()
    if not text:
        return None
    match = _POSTCODE_RE.search(text)
    postcode = match.group(1).upper() if match else ''
    parts = [p.strip() for p in (text.replace(match.group(1), '') if match else text).split(',')]
    parts = [p for p in parts if p]
    region = ''
    for part in list(parts):
        if part.lower() in _REGIONS:
            region = part
            parts.remove(part)
    address = {'@type': 'PostalAddress', 'addressCountry': 'GB'}
    if parts:
        address['streetAddress'] = parts[0]
    if len(parts) > 1:
        address['addressLocality'] = parts[1]
    if postcode:
        address['postalCode'] = postcode
    address['addressRegion'] = region or 'Hertfordshire'
    return address if address.get('addressLocality') else None


_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']


def _to_24h(hour, minute, ampm):
    hour = int(hour) % 12 + (12 if ampm.lower() == 'pm' else 0)
    return f"{hour:02d}:{int(minute or 0):02d}"


def parse_opening_hours(text):
    """'Monday – Friday, 8:00am to 7:00pm. …' -> [OpeningHoursSpecification]; [] when not parseable."""
    text = text or ''
    day_re = r'(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*'
    m = re.search(day_re + r'\s*(?:-|–|—|to)\s*' + day_re + r'[^0-9]{0,12}(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)', text, re.I)
    if not m:
        return []
    names = [d[:3].lower() for d in _DAYS]
    start, end = names.index(m.group(1)[:3].lower()), names.index(m.group(2)[:3].lower())
    if end < start:
        return []
    return [{
        '@type': 'OpeningHoursSpecification',
        'dayOfWeek': _DAYS[start:end + 1],
        'opens': _to_24h(m.group(3), m.group(4), m.group(5)),
        'closes': _to_24h(m.group(6), m.group(7), m.group(8)),
    }]


def cloudinary_resize(url, width):
    """Add a width limit to a Cloudinary delivery URL (keeps f_auto,q_auto); other URLs are returned unchanged."""
    if not url or 'res.cloudinary.com' not in url or '/upload/' not in url:
        return url
    if 'f_auto' not in url:
        url = url.replace('/upload/', '/upload/f_auto,q_auto/', 1)
    url = re.sub(r'(/upload/[^/]*?),w_\d+(,c_limit)?', r'\1', url, count=1)
    return url.replace('f_auto,q_auto', f'f_auto,q_auto,w_{int(width)},c_limit', 1)


def cloudinary_srcset(url, widths=(480, 768, 1080, 1440, 1920)):
    if not url or 'res.cloudinary.com' not in url:
        return ''
    return ', '.join(f"{cloudinary_resize(url, w)} {w}w" for w in widths)


def render_jsonld(data):
    """<script type="application/ld+json"> for a dict/list; '' for empty data. Safe against </script> injection."""
    if not data:
        return Markup('')
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':'), default=str)
    payload = payload.replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')
    return Markup('<script type="application/ld+json">' + payload + '</script>')


# ── Initialisation ────────────────────────────────────────────────────────────

def init_seo(app, *, get_db_connection, fetch_site_settings, fetch_footer_info, fetch_site_content,
             fetch_contact_info, fetch_operating_bases, fetch_services, fetch_job_positions):
    media_url = app.jinja_env.filters.get('media_url', lambda v: v or '')
    s = seo_settings

    def _abs(url):
        if not url:
            return ''
        return url if url.startswith(('http://', 'https://')) else s.url(url)

    # ── Business facts (cached: they change rarely and are needed on every page) ──
    _business_cache = {'at': 0.0, 'value': None}
    _business_lock = threading.Lock()

    def _safe(fn, *args, **kwargs):
        try:
            return fn(*args, **kwargs) or {}
        except Exception:
            log.exception('SEO: %s failed', getattr(fn, '__name__', fn))
            return {}

    def business_facts():
        now = time.time()
        with _business_lock:
            if _business_cache['value'] is not None and now - _business_cache['at'] < 300:
                return _business_cache['value']
        settings = _safe(fetch_site_settings)
        footer = _safe(fetch_footer_info)
        content = _safe(fetch_site_content)
        contact = _safe(fetch_contact_info)
        try:
            bases = fetch_operating_bases(include_inactive=False) or []
        except Exception:
            log.exception('SEO: fetch_operating_bases failed')
            bases = []

        address = None
        offices = content.get('office_addresses') if isinstance(content, dict) else None
        if isinstance(offices, dict) and offices:
            entries = [(o.get('name', ''), o.get('address', '')) if isinstance(o, dict) else ('', str(o)) for o in offices.values()]
            preferred = [e for e in entries if 'stevenage' in (e[0] + e[1]).lower()] or entries
            address = parse_uk_address(preferred[0][1])
        if not address:
            address = dict(DEFAULT_ADDRESS, **{'@type': 'PostalAddress'})

        geo = DEFAULT_GEO
        for base in bases:
            if str(base.get('name', '')).lower().startswith(address.get('addressLocality', '').lower()[:5]) \
                    and base.get('latitude') is not None and base.get('longitude') is not None:
                geo = (float(base['latitude']), float(base['longitude']))
                break

        areas = []
        areas_text = content.get('areas_covered') if isinstance(content, dict) else ''
        if isinstance(areas_text, str) and areas_text.strip():
            areas.extend(a.strip().rstrip('.') for a in re.split(r',|\band\b', areas_text) if a.strip().rstrip('.'))
        areas.extend(str(b.get('name') or '').strip() for b in bases)
        seen, unique_areas = set(), []
        for area in areas or DEFAULT_AREAS:
            key = area.lower().replace('.', '')
            if area and key not in seen and 'surrounding' not in key:
                seen.add(key)
                unique_areas.append(area)

        logo = _abs(media_url(settings.get('logo_path'))) if settings.get('logo_path') else ''
        same_as = [u for u in (footer.get('facebook'), footer.get('instagram'), footer.get('twitter'))
                   if isinstance(u, str) and u.startswith('http')]
        facts = {
            'name': _real(settings.get('company_name')) or LEGAL_NAME,
            'logo': logo or s.url('/android-chrome-512x512.png'),
            'telephone': _uk_phone(footer.get('phone') or contact.get('phone') or settings.get('company_phone')),
            'email': _real(footer.get('email') or contact.get('email')),
            'address': address,
            'geo': geo,
            'areas': unique_areas or DEFAULT_AREAS,
            'opening_hours': parse_opening_hours(contact.get('operating_hours')),
            'same_as': same_as,
        }
        with _business_lock:
            _business_cache.update(at=now, value=facts)
        return facts

    business_id = lambda: s.url('/#business')
    website_id = lambda: s.url('/#website')

    def business_ref():
        return {'@type': 'CleaningService', '@id': business_id(), 'name': business_facts()['name'], 'url': s.url('/')}

    def area_served():
        facts = business_facts()
        return [{'@type': 'City', 'name': a} for a in facts['areas']] + \
               [{'@type': 'AdministrativeArea', 'name': 'Hertfordshire'},
                {'@type': 'AdministrativeArea', 'name': 'North London'}]

    def business_node(services=None, image=None):
        facts = business_facts()
        node = {
            '@type': 'CleaningService',
            '@id': business_id(),
            'name': facts['name'],
            'alternateName': BRAND,
            'url': s.url('/'),
            'logo': facts['logo'],
            'image': image or facts['logo'],
            'description': ('Professional, DBS-checked and insured cleaners in Stevenage, Hertfordshire and North London: '
                            'domestic, deep, end of tenancy, Airbnb, office and commercial cleaning.'),
            'address': facts['address'],
            'geo': {'@type': 'GeoCoordinates', 'latitude': facts['geo'][0], 'longitude': facts['geo'][1]},
            'areaServed': area_served(),
            'priceRange': '££',
            'currenciesAccepted': 'GBP',
        }
        if facts['telephone']:
            node['telephone'] = facts['telephone']
        if facts['email']:
            node['email'] = facts['email']
        if facts['opening_hours']:
            node['openingHoursSpecification'] = facts['opening_hours']
        if facts['same_as']:
            node['sameAs'] = facts['same_as']
        if services:
            node['hasOfferCatalog'] = {
                '@type': 'OfferCatalog',
                'name': 'Cleaning services',
                'itemListElement': [
                    {'@type': 'Offer', 'itemOffered': {'@type': 'Service', 'name': svc.get('name'),
                                                       'url': s.url(f"/services/{svc.get('id')}")}}
                    for svc in services if svc.get('id') and svc.get('name')
                ],
            }
        return node

    def breadcrumbs(*crumbs):
        """crumbs: (name, path) pairs after Home."""
        items = [('Home', '/')] + [c for c in crumbs if c and c[0]]
        return {
            '@type': 'BreadcrumbList',
            'itemListElement': [
                {'@type': 'ListItem', 'position': i + 1, 'name': name, 'item': s.url(path)}
                for i, (name, path) in enumerate(items)
            ],
        }

    def graph(*nodes):
        nodes = [n for n in nodes if n]
        return {'@context': 'https://schema.org', '@graph': nodes} if nodes else None

    def offer_for(svc):
        options = [o.get('from_price') for o in (svc.get('price_options') or []) if o.get('from_price') is not None]
        low = svc.get('from_price')
        if low is None:
            return None
        common = {'priceCurrency': 'GBP', 'availability': 'https://schema.org/InStock',
                  'url': s.url(f"/services/{svc.get('id')}"), 'seller': {'@id': business_id()}}
        if len(options) > 1 and max(options) > low:
            return dict(common, **{'@type': 'AggregateOffer', 'lowPrice': f"{low:.2f}",
                                   'highPrice': f"{max(options):.2f}", 'offerCount': len(options)})
        return dict(common, **{'@type': 'Offer', 'price': f"{low:.2f}",
                               'priceSpecification': {'@type': 'PriceSpecification', 'minPrice': f"{low:.2f}",
                                                      'priceCurrency': 'GBP'}})

    # ── Page graphs (called from templates) ──
    def seo_graph_home(services=None, faqs=None, image=None):
        website = {'@type': 'WebSite', '@id': website_id(), 'url': s.url('/'), 'name': BRAND,
                   'alternateName': LEGAL_NAME, 'inLanguage': 'en-GB', 'publisher': {'@id': business_id()}}
        faq_node = None
        faq_items = [f for f in (faqs or []) if f.get('question') and f.get('answer')]
        if faq_items:
            faq_node = {'@type': 'FAQPage', '@id': s.url('/#faqs'), 'mainEntity': [
                {'@type': 'Question', 'name': _strip_tags(f['question']),
                 'acceptedAnswer': {'@type': 'Answer', 'text': _strip_tags(f['answer'])}}
                for f in faq_items]}
        return graph(business_node(services, image=_abs(image) if image else None), website, faq_node)

    def seo_graph_services(services=None):
        services = [svc for svc in (services or []) if svc.get('id')]
        item_list = {'@type': 'ItemList', 'name': 'Cleaning services', 'itemListElement': [
            {'@type': 'ListItem', 'position': i + 1, 'url': s.url(f"/services/{svc['id']}"), 'name': svc.get('name')}
            for i, svc in enumerate(services)]} if services else None
        return graph(breadcrumbs(('Services', '/services')), item_list)

    def seo_graph_service(svc):
        if not svc:
            return None
        image = media_url(svc.get('image_path')) if svc.get('image_path') else ''
        node = {
            '@type': 'Service',
            '@id': s.url(f"/services/{svc.get('id')}#service"),
            'name': svc.get('name'),
            'serviceType': svc.get('name'),
            'description': _strip_tags(svc.get('description') or svc.get('short_description'), 500) or None,
            'url': s.url(f"/services/{svc.get('id')}"),
            'provider': business_ref(),
            'areaServed': area_served(),
            'image': _abs(cloudinary_resize(image, 1200)) if image else None,
            'offers': offer_for(svc),
        }
        node = {k: v for k, v in node.items() if v}
        return graph(node, breadcrumbs(('Services', '/services'), (svc.get('name'), f"/services/{svc.get('id')}")))

    def _job_row(job_id):
        try:
            conn = get_db_connection()
            cur = conn.cursor(dictionary=True)
            cur.execute('SELECT * FROM job_positions WHERE id = %s', (job_id,))
            row = cur.fetchone()
            cur.close()
            conn.close()
            return row or {}
        except Exception:
            log.exception('SEO: job row lookup failed')
            return {}

    _EMPLOYMENT_TYPES = {'full': 'FULL_TIME', 'part': 'PART_TIME', 'contract': 'CONTRACTOR', 'contractor': 'CONTRACTOR',
                         'temp': 'TEMPORARY', 'temporary': 'TEMPORARY', 'intern': 'INTERN', 'volunteer': 'VOLUNTEER',
                         'day': 'PER_DIEM', 'zero': 'PART_TIME', 'casual': 'PART_TIME', 'flexible': 'PART_TIME'}

    def seo_graph_job(job):
        if not job or not job.get('id'):
            return None
        row = dict(_job_row(job['id']))
        row.update({k: v for k, v in job.items() if v not in (None, '')})
        facts = business_facts()
        description = row.get('description') or ''
        extra = [row.get(k) for k in ('responsibilities', 'requirements', 'benefits') if isinstance(row.get(k), str) and row.get(k).strip()]
        description_html = ''.join(f"<p>{_html.escape(_strip_tags(part))}</p>" for part in [description] + extra if part)
        node = {
            '@type': 'JobPosting',
            'title': row.get('title'),
            'description': description_html or f"<p>{_html.escape(row.get('title') or '')}</p>",
            'datePosted': _iso_date(row.get('posted_at') or row.get('created_at')) or date.today().isoformat(),
            'hiringOrganization': {'@type': 'Organization', 'name': facts['name'], 'sameAs': s.url('/'), 'logo': facts['logo']},
            'jobLocation': {'@type': 'Place', 'address': facts['address']},
            'url': s.url(f"/jobs/{row.get('id')}"),
            'identifier': {'@type': 'PropertyValue', 'name': facts['name'], 'value': str(row.get('id'))},
            'directApply': True,
        }
        valid = row.get('valid_through') or row.get('closing_date') or row.get('expires_at') or row.get('deadline')
        if _iso_date(valid):
            node['validThrough'] = _iso(valid)
        emp = str(row.get('employment_type') or row.get('job_type') or '').lower()
        types = sorted({v for k, v in _EMPLOYMENT_TYPES.items() if re.search(r'\b' + k, emp)})
        if types:
            node['employmentType'] = types if len(types) > 1 else types[0]
        low = row.get('salary_min') or row.get('pay_min') or row.get('hourly_rate')
        high = row.get('salary_max') or row.get('pay_max')
        unit = str(row.get('salary_unit') or row.get('pay_unit') or ('HOUR' if row.get('hourly_rate') else 'YEAR')).upper()
        try:
            if low not in (None, ''):
                value = {'@type': 'QuantitativeValue', 'unitText': unit if unit in ('HOUR', 'DAY', 'WEEK', 'MONTH', 'YEAR') else 'HOUR'}
                if high not in (None, '') and float(high) > float(low):
                    value.update(minValue=float(low), maxValue=float(high))
                else:
                    value['value'] = float(low)
                node['baseSalary'] = {'@type': 'MonetaryAmount', 'currency': 'GBP', 'value': value}
        except (TypeError, ValueError):
            pass
        return graph(node, breadcrumbs(('Careers', '/#careers'), (row.get('title'), f"/jobs/{row.get('id')}")))

    def _post_image(post):
        path = post.get('image_path') if post else ''
        if not path:
            return ''
        return _abs(path if str(path).startswith(('http://', 'https://', '/')) else '/' + str(path))

    def seo_graph_blog_index(posts=None):
        blog = {'@type': 'Blog', '@id': s.url('/blog#blog'), 'name': f"{BRAND} Blog", 'url': s.url('/blog'),
                'inLanguage': 'en-GB', 'publisher': {'@id': business_id()},
                'blogPost': [{'@type': 'BlogPosting', 'headline': p.get('title'), 'url': s.url(f"/blog/{p.get('slug')}"),
                              'datePublished': _iso(p.get('published_at'))} for p in (posts or []) if p.get('slug')][:20]}
        return graph(blog, breadcrumbs(('Blog', '/blog')))

    def seo_graph_blog_post(post):
        if not post:
            return None
        facts = business_facts()
        url = s.url(f"/blog/{post.get('slug')}")
        node = {
            '@type': 'BlogPosting',
            'headline': (post.get('title') or '')[:110],
            'description': _strip_tags(post.get('meta_description') or post.get('excerpt'), 300) or None,
            'url': url,
            'mainEntityOfPage': {'@type': 'WebPage', '@id': url},
            'image': _post_image(post) or facts['logo'],
            'datePublished': _iso(post.get('published_at') or post.get('created_at')),
            'dateModified': _iso(post.get('updated_at') or post.get('published_at') or post.get('created_at')),
            'author': {'@type': 'Organization', 'name': facts['name'], 'url': s.url('/')},
            'publisher': {'@type': 'Organization', 'name': facts['name'],
                          'logo': {'@type': 'ImageObject', 'url': facts['logo']}},
            'inLanguage': 'en-GB',
            'keywords': post.get('tags') or None,
        }
        node = {k: v for k, v in node.items() if v}
        return graph(node, breadcrumbs(('Blog', '/blog'), (post.get('title'), f"/blog/{post.get('slug')}")))

    def seo_graph_page(name, path):
        return graph(breadcrumbs((name, path)))

    def meta_description(text, limit=158):
        return _strip_tags(text, limit)

    _small_words = {'and', 'or', 'of', 'in', 'on', 'to', 'for', 'the', 'a', 'an', 'with', '&'}

    def clean_service_name(service):
        """Tidy a service name for titles: no trailing dots, title case, and a qualifier that
        tells same-named services apart (regular contract plans, survey-quoted work)."""
        name = re.sub(r'\s+', ' ', str((service or {}).get('name') or '')).strip().rstrip('.').strip()
        name = re.sub(r'\s*-\s*\(', ' (', name)
        words = name.split(' ')
        name = ' '.join(w if (w[:1].isupper() or (i and w.lower() in _small_words)) else w[:1].upper() + w[1:]
                        for i, w in enumerate(words) if w)
        is_contract = bool((service or {}).get('is_contract')) or (service or {}).get('service_category') == 'contract'
        if is_contract and not re.match(r'(?i)(regular|recurring|contract)\b', name):
            name = 'Regular ' + name
        if (service or {}).get('pricing_type') == 'survey' and 'survey' not in name.lower():
            name += ' (Survey & Quote)'
        return name

    def service_title(service):
        """Page title under ~60 characters so Google shows it whole."""
        name = clean_service_name(service)
        for candidate in (f'{name} in Stevenage & Herts | Done-Well Cleaning',
                          f'{name} in Stevenage | Done-Well Cleaning',
                          f'{name}, Stevenage | Done-Well Cleaning',
                          f'{name} | Done-Well Cleaning'):
            if len(candidate) <= 60:
                return candidate
        return f'{name} | Done-Well Cleaning'

    @app.context_processor
    def _seo_context():
        return {
            'seo': s,
            'jsonld': render_jsonld,
            'seo_graph_home': seo_graph_home,
            'seo_graph_services': seo_graph_services,
            'seo_graph_service': seo_graph_service,
            'seo_graph_job': seo_graph_job,
            'seo_graph_blog_index': seo_graph_blog_index,
            'seo_graph_blog_post': seo_graph_blog_post,
            'seo_graph_page': seo_graph_page,
            'seo_meta_description': meta_description,
            'seo_service_title': service_title,
        }

    app.jinja_env.filters['cld_w'] = cloudinary_resize
    app.jinja_env.filters['cld_srcset'] = cloudinary_srcset

    # ── Static files: allow-list, cache-busting, long caching ──
    _version_cache = {}

    def _static_version(filename):
        path = os.path.join(app.static_folder, filename)
        try:
            st = os.stat(path)
        except OSError:
            return None
        key = (path, st.st_mtime_ns, st.st_size)
        version = _version_cache.get(key)
        if version is None:
            with open(path, 'rb') as fh:
                version = hashlib.sha1(fh.read()).hexdigest()[:10]
            _version_cache[key] = version
        return version

    @app.url_defaults
    def _static_cache_bust(endpoint, values):
        if endpoint == 'static' and values.get('filename') and 'v' not in values:
            version = _static_version(values['filename'])
            if version:
                values['v'] = version

    @app.before_request
    def _seo_before_request():
        path = request.path or '/'
        # IndexNow key file
        key = s.indexnow_key
        if key and path == f'/{key}.txt':
            return Response(key, mimetype='text/plain')
        # One URL per page: /services/ -> /services (301), keeping the query string. (The catch-all static
        # rule matches 'services/', so this runs before the static allow-list below.)
        if request.method in ('GET', 'HEAD') and len(path) > 1 and path.endswith('/') \
                and request.endpoint in (None, 'static') and not path.startswith(('/admin', '/api')):
            target = path.rstrip('/')
            endpoint = None
            if target:
                try:
                    endpoint, _ = app.create_url_adapter(request).match(target, method='GET')
                except Exception:
                    endpoint = None
            if endpoint and endpoint != 'static':
                qs = request.query_string.decode('latin-1')
                return redirect(target + ('?' + qs if qs else ''), code=301)
        if request.endpoint == 'static':
            filename = (request.view_args or {}).get('filename', '')
            parts = filename.replace('\\', '/').split('/')
            ext = parts[-1].rsplit('.', 1)[-1].lower() if '.' in parts[-1] else ''
            if ext not in STATIC_ALLOWED_EXTENSIONS or any(p.startswith('.') for p in parts):
                abort(404)

    # ── Compression + caching headers ──
    _gzip_cache = {}

    def _gzip_bytes(data):
        return gzip.compress(data, compresslevel=6, mtime=0)

    @app.after_request
    def _seo_after_request(response):
        try:
            endpoint = request.endpoint or ''
            if endpoint == 'static' and response.status_code in (200, 304):
                if request.args.get('v'):
                    response.headers['Cache-Control'] = f'public, max-age={ONE_YEAR}, immutable'
                else:
                    response.headers['Cache-Control'] = 'public, max-age=86400'
            elif endpoint in ('favicon', 'favicon_asset', 'favicon_android_192', 'favicon_android_512',
                              'favicon_apple_touch_icon') and response.status_code in (200, 304):
                response.headers['Cache-Control'] = 'public, max-age=604800'
            elif endpoint in ('sitemap_xml', 'robots_txt'):
                response.headers['Cache-Control'] = 'public, max-age=3600'

            if response.mimetype not in COMPRESSIBLE_MIMETYPES:
                return response
            response.vary.add('Accept-Encoding')
            if (response.status_code != 200 or 'Content-Encoding' in response.headers
                    or 'gzip' not in (request.headers.get('Accept-Encoding') or '').lower()
                    or request.method == 'HEAD'):
                return response
            if endpoint == 'static' and response.direct_passthrough:
                filename = (request.view_args or {}).get('filename', '')
                path = os.path.join(app.static_folder, filename)
                st = os.stat(path)
                if st.st_size < 1024:
                    return response
                cache_key = (path, st.st_mtime_ns, st.st_size)
                payload = _gzip_cache.get(cache_key)
                if payload is None:
                    with open(path, 'rb') as fh:
                        payload = _gzip_bytes(fh.read())
                    if len(_gzip_cache) > 64:
                        _gzip_cache.clear()
                    _gzip_cache[cache_key] = payload
                response.direct_passthrough = False
                try:
                    response.response.close()
                except Exception:
                    pass
            else:
                if response.is_streamed or response.direct_passthrough:
                    return response
                data = response.get_data()
                if len(data) < 1024:
                    return response
                payload = _gzip_bytes(data)
            response.set_data(payload)
            response.headers['Content-Encoding'] = 'gzip'
            response.headers['Content-Length'] = str(len(payload))
            etag, weak = response.get_etag()
            if etag:
                response.set_etag(etag + '-gz', weak=True)
        except Exception:
            log.exception('SEO after_request failed')
        return response

    # ── IndexNow (Bing, Yandex, Seznam, Naver): ping when public content changes ──
    _indexnow_state = {'timer': None}
    _indexnow_lock = threading.Lock()

    def public_urls():
        urls = [s.url('/'), s.url('/services'), s.url('/blog'), s.url('/tri-zonal')]
        try:
            urls += [s.url(f"/services/{svc['id']}") for svc in (fetch_services(include_inactive=False) or []) if svc.get('id')]
        except Exception:
            log.exception('IndexNow: services lookup failed')
        try:
            urls += [s.url(f"/jobs/{job['id']}") for job in (fetch_job_positions() or []) if job.get('id')]
        except Exception:
            log.exception('IndexNow: jobs lookup failed')
        try:
            conn = get_db_connection()
            cur = conn.cursor(dictionary=True)
            cur.execute('SELECT slug FROM blog_posts WHERE is_published = TRUE')
            urls += [s.url(f"/blog/{row['slug']}") for row in (cur.fetchall() or []) if row.get('slug')]
            cur.close()
            conn.close()
        except Exception:
            log.exception('IndexNow: blog lookup failed')
        return urls

    def submit_indexnow(urls=None):
        key = s.indexnow_key
        if not key:
            return False
        import requests as _requests
        urls = urls or public_urls()
        host = re.sub(r'^https?://', '', s.site_url).split('/')[0]
        try:
            resp = _requests.post('https://api.indexnow.org/indexnow', timeout=10, json={
                'host': host, 'key': key, 'keyLocation': s.url(f'/{key}.txt'), 'urlList': urls[:10000]})
            log.info('IndexNow: submitted %d URLs -> HTTP %s', len(urls), resp.status_code)
            return resp.status_code in (200, 202)
        except Exception as exc:
            log.warning('IndexNow submission failed: %s', exc)
            return False

    def schedule_indexnow(delay=90):
        if not s.indexnow_key:
            return
        with _indexnow_lock:
            if _indexnow_state['timer'] is not None:
                return  # one batched submission per burst of edits
            def _run():
                with _indexnow_lock:
                    _indexnow_state['timer'] = None
                with app.app_context():
                    submit_indexnow()
            timer = threading.Timer(delay, _run)
            timer.daemon = True
            _indexnow_state['timer'] = timer
            timer.start()

    _CONTENT_PREFIXES = ('/admin/api/blog', '/api/services/', '/api/job-positions/')

    @app.after_request
    def _indexnow_on_change(response):
        if (s.indexnow_key and request.method in ('POST', 'PUT', 'DELETE') and 200 <= response.status_code < 300
                and request.path.startswith(_CONTENT_PREFIXES)):
            schedule_indexnow()
        return response

    app.extensions['seo'] = {'submit_indexnow': submit_indexnow, 'public_urls': public_urls,
                             'business_facts': business_facts}
    return app.extensions['seo']
