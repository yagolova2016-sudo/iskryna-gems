// Builds the static site from content/ into dist/. Run: npm run build
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { marked } from 'marked';

const OUT = 'dist';
const site = JSON.parse(fs.readFileSync('content/settings.json', 'utf8'));
const base = (site.url || '').trim().replace(/\/+$/, '');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const slugify = (s) => s.toLowerCase().replace(/\.md$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const abs = (u) => (base && u && u.startsWith('/') ? base + u : u);
const date = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d || '').slice(0, 10));

function load(dir) {
  if (!fs.existsSync(dir)) return [];
  const seen = new Set();
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((file) => {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    const data = (m ? yaml.load(m[1]) : {}) || {};
    const slug = slugify(file);
    if (!slug || seen.has(slug)) throw new Error(`Bad or duplicate file name (use English letters): ${dir}/${file}`);
    seen.add(slug);
    return { ...data, file, slug, title: data.title || slug, html: marked.parse(m ? m[2] : raw) };
  });
}

const allCategories = load('content/categories').sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
const products = load('content/products').filter((p) => p.status !== 'hidden')
  .sort((a, b) => (a.status === 'sold') - (b.status === 'sold') || (a.order ?? 99) - (b.order ?? 99));
const articles = load('content/articles').filter((a) => !a.draft).sort((a, b) => date(b.date).localeCompare(date(a.date)));
const pages = load('content/pages');
const allForms = load('content/forms').sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
const formOf = (p) => allForms.find((c) => c.slug === slugify(path.basename(String(p.form || ''))));
const forms = allForms.filter((c) => products.some((p) => formOf(p) === c));
const shippingNote = site.shipping_note || 'Shipped from Ukraine by air mail with tracking, carefully packaged.';
const youtubeId = (u) => String(u || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/))([\w-]{11})/)?.[1];
const socials = [['Etsy', site.etsy_url], ['eBay', site.ebay_url], ['Instagram', site.instagram_url], ['YouTube', site.youtube_url], ['Pinterest', site.pinterest_url]].filter(([, u]) => /^https?:\/\//.test(u || ''));
// A category appears on the site once it has at least one product.
const categories = allCategories.filter((c) => products.some((p) => slugify(path.basename(String(p.category || ''))) === c.slug));
const urls = [];

const catOf = (p) => categories.find((c) => c.slug === slugify(path.basename(String(p.category || ''))));
const images = (p) => [].concat(p.images || []).filter(Boolean);
const market = (u) => (/etsy\./i.test(u) ? 'Etsy' : /ebay\./i.test(u) ? 'eBay' : 'the seller page');

function write(url, { title, description, body, image, schema = [], type = 'website', noindex = false }) {
  const full = `${title} | ${site.name}`;
  const hidden = noindex || !base;
  const nav = [['/shop/', 'Shop'], ...categories.map((c) => [`/collections/${c.slug}/`, c.title]), ['/journal/', 'Journal'], ['/about/', 'About']];
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
${hidden ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(base + url)}">`}
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:site_name" content="${esc(site.name)}">
${base ? `<meta property="og:url" content="${esc(base + url)}">` : ''}
${image ? `<meta property="og:image" content="${esc(abs(image))}">` : ''}
${site.google_verification ? `<meta name="google-site-verification" content="${esc(site.google_verification)}">` : ''}
<link rel="stylesheet" href="/style.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${schema.map(ld).join('\n')}
</head>
<body>
<header class="wrap top">
<a class="logo" href="/">${esc(site.name)}</a>
<button class="burger" type="button" aria-label="Menu" aria-expanded="false" aria-controls="menu"><span></span><span></span><span></span></button>
<nav id="menu">${nav.map(([h, t]) => `<a href="${h}"${h === url ? ' aria-current="page"' : ''}>${esc(t)}</a>`).join('')}</nav>
</header>
<main class="wrap">
${body}
</main>
<footer class="wrap">
<p class="links">${[['/shipping-returns/', 'Shipping &amp; returns'], ['/faq/', 'FAQ'], ['/privacy/', 'Privacy']].filter(([h]) => pages.some((p) => `/${p.slug}/` === h)).map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}${socials.map(([n, u]) => `<a href="${esc(u)}" rel="noopener me" target="_blank">${n}</a>`).join('')}</p>
<p>© ${new Date().getFullYear()} ${esc(site.name)}</p>
</footer>
<script>document.documentElement.classList.add('js');var b=document.querySelector('.burger');b.addEventListener('click',function(){b.setAttribute('aria-expanded',document.getElementById('menu').classList.toggle('open'))})
document.querySelectorAll('.gallery').forEach(function(g){var t=g.querySelector('.track'),c=g.querySelector('.count');if(!c)return;var n=t.children.length,at=function(){return Math.round(t.scrollLeft/t.clientWidth)};
g.querySelectorAll('[data-step]').forEach(function(x){x.addEventListener('click',function(){t.scrollTo({left:((at()+Number(x.dataset.step)+n)%n)*t.clientWidth,behavior:'smooth'})})});
t.addEventListener('scroll',function(){c.textContent=(at()+1)+' / '+n})});
</script>
</body>
</html>
`;
  const file = url.endsWith('/') ? path.join(OUT, url, 'index.html') : path.join(OUT, url);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  if (!noindex) urls.push(url);
}

const picture = (src, alt, eager) => src
  ? `<img src="${esc(src)}" alt="${esc(alt)}"${eager ? '' : ' loading="lazy"'}>`
  : '<span class="nophoto">Photo coming soon</span>';

const card = (p) => `<li><a href="/products/${p.slug}/">
<span class="frame">${picture(images(p)[0], p.title)}</span>
<span class="name">${esc(p.title)}</span>
<span class="meta">${p.status === 'sold' ? 'Sold' : p.price ? `$${esc(p.price)}` : ''}</span></a></li>`;
const grid = (list) => list.length ? `<ul class="grid">${list.map(card).join('')}</ul>` : '<p>New pieces are coming soon.</p>';

const postList = (list) => `<ul class="posts">${list.map((a) => `<li><a href="/journal/${a.slug}/">${esc(a.title)}</a><p>${esc(a.description)}</p></li>`).join('')}</ul>`;

const crumbs = (items) => ({
  schema: { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(base ? { item: base + url } : {}) })) },
  html: `<p class="crumbs">${items.map(([n, u]) => `<a href="${u}">${esc(n)}</a>`).join(' / ')}</p>`,
});

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync('static', OUT, { recursive: true });
// Fonts are served from this site, so visitors are not sent to a third party.
fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true });
for (const [pkg, file] of [['cormorant-garamond', 'cormorant-garamond-latin-500-normal.woff2'], ['inter', 'inter-latin-400-normal.woff2'], ['inter', 'inter-latin-500-normal.woff2']]) {
  fs.copyFileSync(`node_modules/@fontsource/${pkg}/files/${file}`, path.join(OUT, 'fonts', file));
}

const heroImage = site.hero_image || images(products.find((p) => p.status !== 'sold' && images(p).length) || {})[0];

write('/', {
  title: site.home_title,
  description: site.description,
  schema: [{ '@context': 'https://schema.org', '@type': 'Organization', name: site.name, ...(base ? { url: base } : {}), sameAs: socials.map(([, u]) => u) }],
  image: heroImage,
  body: `${site.hero_image ? `<img class="banner" src="${esc(site.hero_image)}" alt="${esc(site.headline)}">` : ''}
<h1 class="home">${esc(site.headline)}</h1>
${grid(products.filter((p) => p.status !== 'sold').slice(0, 8))}
<p class="all"><a class="button" href="/shop/">View all stones</a></p>
<p class="about-line">${esc(site.intro)}</p>
${forms.length ? `<h2>Shop by type</h2><ul class="grid tiles">${forms.map((c) => `<li><a href="/types/${c.slug}/"><span class="name">${esc(c.title)}</span><span class="meta">${esc(c.description)}</span></a></li>`).join('')}</ul>` : ''}
<h2>Collections</h2><ul class="grid tiles">${categories.map((c) => {
    const pic = images(products.find((p) => catOf(p) === c && images(p).length) || {})[0];
    return `<li><a href="/collections/${c.slug}/">${pic ? `<span class="frame">${picture(pic, c.title)}</span>` : ''}<span class="name">${esc(c.title)}</span><span class="meta">${esc(c.description)}</span></a></li>`;
  }).join('')}</ul>
<section class="split">
<div><h2>From the Volyn region</h2><p>The pegmatites near Khoroshiv, formerly Volodarsk-Volynskyi, are known for topaz, beryl and quartz crystals.</p>${articles.some((a) => a.slug === 'topaz-from-volyn-ukraine') ? '<a href="/journal/topaz-from-volyn-ukraine/">Read about the origin</a>' : ''}</div>
<div><h2>For collectors and jewellery makers</h2><p>Raw crystals for mineral collections, polished and faceted stones for jewellers, silversmiths and independent designers.</p><a href="/shop/">Browse the stones</a></div>
</section>
<p class="reviews"><a href="${esc(site.etsy_url)}" rel="noopener">Read buyer reviews on our Etsy shop</a></p>
<h2>From the journal</h2>${postList(articles.slice(0, 3))}`,
});

write('/shop/', { title: 'All stones', description: site.description, body: `<h1>All stones</h1>${grid(products)}` });

function gallery(p) {
  const slides = images(p).map((src, i) => picture(src, `${p.title}, photo ${i + 1}`, i === 0));
  const link = /^https?:\/\//.test(p.video_url || '') ? p.video_url : '';
  const id = youtubeId(link);
  // The video is the second slide, right after the main photo.
  if (id) slides.splice(1, 0, `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${esc(p.title)} video" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`);
  if (!slides.length) slides.push(picture());
  return `<div class="gallery"><div class="track">${slides.map((x) => `<div class="frame slide">${x}</div>`).join('')}</div>
${slides.length > 1 ? `<div class="controls"><button type="button" data-step="-1" aria-label="Previous">‹</button><span class="count">1 / ${slides.length}</span><button type="button" data-step="1" aria-label="Next">›</button></div>` : ''}
${link ? `<p class="small"><a href="${esc(link)}" rel="noopener" target="_blank">${id ? 'Watch on YouTube' : 'Watch the video of this stone'}</a></p>` : ''}</div>`;
}

for (const c of categories) {
  const url = `/collections/${c.slug}/`;
  const b = crumbs([['Home', '/'], [c.title, url]]);
  write(url, { title: c.seo_title || c.title, description: c.description, schema: [b.schema],
    body: `${b.html}<h1>${esc(c.title)}</h1>${grid(products.filter((p) => catOf(p) === c))}<div class="text">${c.html}</div>` });
}

for (const c of forms) {
  const url = `/types/${c.slug}/`;
  const b = crumbs([['Home', '/'], [c.title, url]]);
  write(url, { title: c.seo_title || c.title, description: c.description, schema: [b.schema],
    body: `${b.html}<h1>${esc(c.title)}</h1>${grid(products.filter((p) => formOf(p) === c))}<div class="text">${c.html}</div>` });
}

for (const p of products) {
  const url = `/products/${p.slug}/`;
  const cat = catOf(p);
  const b = crumbs([['Home', '/'], cat ? [cat.title, `/collections/${cat.slug}/`] : ['Shop', '/shop/'], [p.title, url]]);
  const pics = images(p);
  const sold = p.status === 'sold';
  const description = p.description || `${p.title}. ${p.origin || ''}`.trim();
  const facts = [['Type', formOf(p)?.title], ['Mineral', p.mineral], ['Weight', p.weight], ['Size', p.size], ['Colour', p.colour], ['Origin', p.origin], ['Treatment', p.treatment], ['Condition', p.condition], ['Inclusions and flaws', p.inclusions]].filter(([, v]) => v);
  const related = products.filter((x) => x !== p && x.status !== 'sold' && catOf(x) === cat).slice(0, 3);
  const schema = { '@context': 'https://schema.org', '@type': 'Product', name: p.title, description,
    ...(pics.length && base ? { image: pics.map(abs) } : {}),
    ...(p.price ? { offers: { '@type': 'Offer', price: p.price, priceCurrency: 'USD', availability: `https://schema.org/${sold ? 'SoldOut' : 'InStock'}`, ...(base ? { url: base + url } : {}) } } : {}) };
  const buy = sold ? '<p class="soldmark">Sold. See similar pieces below.</p>'
    : p.buy_url ? `<a class="button" href="${esc(p.buy_url)}" rel="noopener">Buy on ${market(p.buy_url)}</a><p class="small">Payment and checkout take place on ${market(p.buy_url)}.</p>` : '';
  write(url, { title: p.title, description, image: pics[0], schema: [schema, b.schema], type: 'product',
    body: `${b.html}<article class="product">
${gallery(p)}
<div><p class="eyebrow">${[p.one_of_a_kind ? 'One of a kind' : '', esc(p.origin)].filter(Boolean).join(' · ')}</p><h1>${esc(p.title)}</h1>${p.price && !sold ? `<p class="price">$${esc(p.price)} USD</p>` : ''}
${buy}<div class="text">${p.html}</div>
<h2 class="details">Stone details</h2><dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
<p class="small">${esc(shippingNote)} <a href="/shipping-returns/">Shipping and returns</a></p></div></article>
${related.length ? `<h2>Similar pieces</h2>${grid(related)}` : ''}` });
}

write('/journal/', { title: 'Journal', description: 'Notes on topaz and quartz from Ukraine.', body: `<h1>Journal</h1>${postList(articles)}` });
for (const a of articles) {
  const url = `/journal/${a.slug}/`;
  const b = crumbs([['Home', '/'], ['Journal', '/journal/'], [a.title, url]]);
  write(url, { title: a.title, description: a.description, image: a.cover, type: 'article',
    schema: [{ '@context': 'https://schema.org', '@type': 'Article', headline: a.title, datePublished: date(a.date), author: { '@type': 'Organization', name: site.name } }, b.schema],
    body: `${b.html}<article class="text"><h1>${esc(a.title)}</h1>${a.cover ? `<img src="${esc(a.cover)}" alt="${esc(a.title)}">` : ''}${a.html}</article>` });
}

for (const p of pages) {
  write(`/${p.slug}/`, { title: p.title, description: p.description || p.title, body: `<article class="text"><h1>${esc(p.title)}</h1>${p.html}${p.slug === 'shipping-returns' ? `<h2>Delivery</h2><p>${esc(shippingNote)}</p>` : ''}${p.slug === 'privacy' && products.some((x) => youtubeId(x.video_url)) ? '<h2>Embedded video</h2><p>Some product pages include a YouTube player. Loading it connects your browser to YouTube, which processes data under Google\'s privacy policy.</p>' : ''}</article>` });
}

write('/404.html', { title: 'Page not found', description: 'Page not found', noindex: true, body: '<h1>Page not found</h1><p><a href="/shop/">Browse the stones</a></p>' });

fs.writeFileSync(path.join(OUT, 'robots.txt'), base ? `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n` : 'User-agent: *\nAllow: /\n');
if (base) {
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(base + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
}
console.log(`Built ${urls.length} pages${base ? '' : ' (site URL is empty: search engines are told not to index)'}`);
