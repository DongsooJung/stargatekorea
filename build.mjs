import { buyingHelpPage } from './journey.mjs';
// Static build for stargatekorea.net.
// Markdown in content/ -> HTML in dist/, using WordPress-style URLs (/post-slug/, /category/slug/)
// so the site can move to WordPress later without breaking links.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { marked } from 'marked';
import site from './site.config.mjs';
import { homePage, customGuidePage, essentialsSection, postCta, pageCta, landingCta, crossCta, monthIndexBlock } from './travel.mjs';
import { booksPage, book } from './books.mjs';
import { renderUpdates } from './updates.mjs';
import { koreaDay } from './static/update-state.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const travelPages = [
  { slug: 'book-help', title: 'English Buying & PDF Download Help', excerpt: 'Read the sample, understand the Korean store buttons, and find help with payment or your PDF download.', body: () => buyingHelpPage(book) },
  { slug: 'custom-guide', title: 'Custom Digital Seoul Guide', excerpt: 'Enquire about a paid custom Seoul travel brief. Scope, fee and delivery are agreed by email before ordering.', body: customGuidePage },
  { slug: 'travel-essentials', title: 'Seoul Travel Essentials', excerpt: 'Compare airport rail, visitor SIM options, neighborhoods and Seoul experiences before you book.', body: () => essentialsSection(true) },
  { slug: 'books', title: book.title, excerpt: 'An original 24-page English Seoul PDF guide. Read the free 6-page sample and buy for US$7.07 / ₩9,900 through our digital-download store. USD display rate: ₩1,400 per US$1.', body: booksPage },
];

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' });
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/g;
const readingTime = (text, lang = 'en') => {
  if ((lang ?? 'en') !== 'en') {
    const cjk = (text.match(CJK) || []).length;
    const words = text.replace(CJK, ' ').split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(cjk / 400 + words / 220));
  }
  return Math.max(1, Math.round(text.split(/\s+/).length / 220));
};

export function loadContent() {
  const read = (dir) =>
    fs
      .readdirSync(path.join(ROOT, 'content', dir))
      .filter((f) => f.endsWith('.md'))
      .map((f) => {
        const raw = fs.readFileSync(path.join(ROOT, 'content', dir, f), 'utf8');
        const { data, content } = matter(raw);
        const lang = data.lang ?? 'en';
        return { ...data, lang, body: content, html: marked.parse(content), minutes: readingTime(content, lang) };
      });
  const posts = read('posts')
    .filter((p) => !p.draft)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const pages = read('pages');
  const econDir = path.join(ROOT, 'content', 'economy');
  const reports = fs.existsSync(econDir)
    ? read('economy')
        .filter((r) => !r.draft)
        .sort((a, b) => new Date(b.date) - new Date(a.date))
    : [];
  return { posts, pages, reports };
}

// Sections that have no published content are not built, linked or listed in the sitemap.
// set by build(): which categories have posts and whether /economy/ has any reports.
const live = { cats: new Set(site.categories.map((c) => c.slug)), economy: true };
const isLive = (href) => {
  if (href.startsWith('/economy/')) return live.economy;
  const m = href.match(/^\/category\/([^/]+)\//);
  return m ? live.cats.has(m[1]) : true;
};
const liveCategories = () => site.categories.filter((c) => live.cats.has(c.slug));

const catOf = (slug) => site.categories.find((c) => c.slug === slug) || { slug, name: slug, icon: '•' };

// Locale settings per content language. English is the site default; zh-tw posts
// under the /zh-tw/ path carry Traditional Chinese language signals.
const LOCALES = {
  en: { htmlLang: 'en', ogLocale: 'en_US' },
  'zh-tw': { htmlLang: 'zh-Hant-TW', ogLocale: 'zh_TW' },
};
const HREFLANG = { en: 'en', 'zh-tw': 'zh-Hant-TW' };
const localeOf = (lang = 'en') => LOCALES[lang] ?? { htmlLang: lang, ogLocale: String(lang).replace('-', '_') };
const langOf = (p) => p.lang ?? 'en';
const ZH_CATEGORY = { 'travel-korea': '韓國旅行', 'living-in-korea': '韓國生活', 'study-in-korea': '韓國留學', 'korean-culture': '韓國文化', books: '書籍與指南' };
const zhCategoryName = (c) => ZH_CATEGORY[c.slug] ?? c.name;
const fmtDateZh = (d) =>
  new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' }).format(new Date(d));

// A translation lives under its language prefix (zh-tw/...). Pair it with the
// English post sharing the rest of the slug so both pages link each other via hreflang.
function alternatesFor(post, allPosts) {
  const isEn = langOf(post) === 'en';
  const enSlug = isEn ? post.slug : post.slug.replace(/^zh-tw\//, '');
  const en = isEn ? post : allPosts.find((x) => langOf(x) === 'en' && x.slug === enSlug);
  const zh = isEn ? allPosts.find((x) => langOf(x) === 'zh-tw' && x.slug === `zh-tw/${post.slug}`) : post;
  if (!en || !zh) return [];
  return [
    { hreflang: HREFLANG.en, href: `${site.url}/${en.slug}/` },
    { hreflang: HREFLANG[langOf(zh)] ?? langOf(zh), href: `${site.url}/${zh.slug}/` },
    { hreflang: 'x-default', href: `${site.url}/${en.slug}/` },
  ];
}

const postCtaZhTw = `<aside class="post-cta"><p class="eyebrow">下一步</p><h2>把這份指南變成你的首爾行程。</h2><p>用你的日期、步調與興趣規劃免費行程，也可以查看英文 PDF 指南或詢問客製化數位簡報。</p><div class="cta"><a class="btn" href="/#plan" data-conversion="page_plan_open">建立免費行程 →</a><a class="text-link" href="/books/" data-conversion="page_book_open">查看 PDF 指南 →</a><a class="text-link" href="/custom-guide/" data-conversion="page_custom_open">詢問客製化簡報 →</a></div></aside>`;

function layout({ title, description, pathname, body, type = 'website', jsonld, date, head = '', lang = 'en', locale, alternates = [] }) {
  const url = site.url + pathname;
  const ogImage = site.url + (site.ogImage || '/images/stargate-korea-og.png');
  const ogImageAlt = `${site.title} — ${site.tagline}`;
  const loc = localeOf(lang);
  const ogLocale = locale ?? loc.ogLocale;
  const fullTitle = pathname === '/' ? `${site.title} — ${site.tagline}` : `${title} | ${site.title}`;
  const ads = site.adsenseClient
    ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${site.adsenseClient}" crossorigin="anonymous"></script>`
    : '';
  const ga = site.gaId
    ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${site.gaId}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${site.gaId}');</script>`
    : '';
  const nav = site.nav
    .filter((n) => isLive(n.href))
    .map((n) => `<a href="${n.href}"${pathname.startsWith(n.href) ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`)
    .join('');
  return `<!doctype html>
<html lang="${esc(loc.htmlLang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="naver-site-verification" content="2a0043cee1ff978f2bde90cc34a86f780f5f2684">
<meta name="p:domain_verify" content="7e141e0d936a99ff31e21fe1751060aa"/>
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
${alternates.map((alt) => `<link rel="alternate" hreflang="${esc(alt.hreflang)}" href="${esc(alt.href)}">`).join('\n')}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(site.title)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${esc(ogLocale)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(ogImageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImage)}">
${date ? `<meta property="article:published_time" content="${new Date(date).toISOString()}">` : ''}
${head}
<link rel="alternate" type="application/rss+xml" title="${esc(site.title)}" href="${site.url}/feed.xml">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/travel.css?v=20261122-analytics1">
<link rel="stylesheet" href="/personalization.css?v=20261122-analytics1">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
${ads}${ga}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap bar">
    <a class="brand" href="/"><span class="star">✦</span><span>STARGATE <b>KOREA</b></span></a>
    <button class="menu-btn" aria-expanded="false" aria-controls="site-nav" onclick="const n=document.getElementById('site-nav');const o=n.classList.toggle('open');this.setAttribute('aria-expanded',o)">Menu</button>
    <nav id="site-nav" class="site-nav" aria-label="Main">${nav}</nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap foot">
    <div>
      <a class="brand" href="/"><span class="star">✦</span><span>STARGATE <b>KOREA</b></span></a>
      <p class="muted">${esc(site.tagline)}.</p>
    </div>
    <nav aria-label="Topics"><h2>Topics</h2>${liveCategories().map((c) => `<a href="/category/${c.slug}/">${esc(c.name)}</a>`).join('')}</nav>
    <nav aria-label="Site"><h2>Site</h2>${site.footerPages.map((p) => `<a href="${p.href}">${esc(p.label)}</a>`).join('')}${live.economy ? '<a href="/economy/">Economy</a>' : ''}<a href="/feed.xml">RSS</a></nav>
  </div>
  <div class="wrap legal muted"><span>© ${new Date().getFullYear()} ${esc(site.publisher)} · Seoul, Republic of Korea</span><span id="visitor-summary" class="visits" hidden><span aria-hidden="true">👥</span> Visitors · Today <b id="visitor-today-count" data-visitor-today>–</b> · Total <b id="visitor-total-count" data-visitor-total>–</b></span></div>
</footer>
<script src="/visitor-counter.js?v=20261114b" defer></script>
<script type="module" src="/travel.js?v=20261122-analytics1"></script>
</body>
</html>`;
}

const card = (p) => {
  const c = catOf(p.category);
  return `<article class="card">
  <a class="cat-chip" href="/category/${c.slug}/">${c.icon} ${esc(c.name)}</a>
  <h3><a href="/${p.slug}/">${esc(p.title)}</a></h3>
  <p>${esc(p.excerpt)}</p>
  <p class="meta"><time datetime="${new Date(p.date).toISOString()}">${fmtDate(p.date)}</time> · ${p.minutes} min read</p>
</article>`;
};

// ---------- /economy/ ----------
const E = site.economy;
const secOf = (slug) => E.sections.find((x) => x.slug === slug) || { slug, name: slug, icon: '•', blurb: '' };
const verdictBadge = (v) => {
  const d = E.verdicts[v];
  return d ? `<span class="verdict v-${d.tone}">${esc(d.label)}</span>` : '';
};
const econCard = (r) => {
  const s = secOf(r.section);
  return `<article class="card">
  <div class="card-top"><a class="cat-chip" href="/economy/${s.slug}/">${s.icon} ${esc(s.name)}</a>${verdictBadge(r.verdict)}</div>
  <h3><a href="/economy/${r.slug}/">${esc(r.title)}</a></h3>
  <p>${esc(r.excerpt)}</p>
  <p class="meta"><time datetime="${new Date(r.date).toISOString()}">${fmtDate(r.date)}</time> · ${r.minutes} min read</p>
</article>`;
};
const econEmpty = `<p class="empty">The first data-checked reports are being verified. Until then, read <a href="/economy/methodology/">how we check the numbers</a>.</p>`;

function buildEconomy(reports) {
  if (!reports.length) return; // nothing published yet: no hub, no empty section pages
  const counts = Object.fromEntries(E.sections.map((s) => [s.slug, reports.filter((r) => r.section === s.slug).length]));
  const sectionTiles = E.sections
    .filter((s) => counts[s.slug])
    .map(
      (s) => `<a class="topic" href="/economy/${s.slug}/"><span class="ti">${s.icon}</span><strong>${esc(s.name)}</strong><span class="muted">${esc(s.blurb)}</span><span class="count">${counts[s.slug] || 0} ${counts[s.slug] === 1 ? 'report' : 'reports'}</span></a>`
    )
    .join('');
  const scale = Object.entries(E.verdicts)
    .map(([, d]) => `<span class="verdict v-${d.tone}">${esc(d.label)}</span>`)
    .join('');

  // Hub
  write(
    'economy/index.html',
    layout({
      title: E.title,
      description: E.description,
      pathname: '/economy/',
      body: `
<section class="hero econ"><div class="wrap">
  <p class="eyebrow">Economy · Written from Seoul</p>
  <h1>${esc(E.tagline)}.</h1>
  <p class="lead">${esc(E.description)}</p>
  <div class="scale" aria-label="Verdict scale">${scale}</div>
  <div class="cta"><a class="btn" href="#reports">Latest reports</a><a class="btn ghost" href="/economy/methodology/">Methodology</a></div>
</div></section>
<section id="sections" class="wrap section">
  <div class="section-head"><p class="eyebrow">Sections</p><h2>Browse by section</h2></div>
  <div class="topics">${sectionTiles}</div>
</section>
<section id="reports" class="wrap section">
  <div class="section-head"><p class="eyebrow">Latest</p><h2>Reports</h2></div>
  ${reports.length ? `<div class="grid">${reports.slice(0, 12).map(econCard).join('')}</div>` : econEmpty}
</section>`,
      jsonld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: E.title, url: `${site.url}/economy/`, description: E.description },
    })
  );

  // Section listings
  for (const s of E.sections) {
    const list = reports.filter((r) => r.section === s.slug);
    if (!list.length) continue;
    write(
      `economy/${s.slug}/index.html`,
      layout({
        title: `${s.name} — ${E.title}`,
        description: `${s.name}: ${s.blurb}. ${E.tagline}.`,
        pathname: `/economy/${s.slug}/`,
        body: `
<section class="wrap section">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/economy/">Economy</a></nav>
  <div class="section-head"><p class="eyebrow">${s.icon} Section</p><h1>${esc(s.name)}</h1><p class="lead">${esc(s.blurb)}.</p></div>
  ${list.length ? `<div class="grid">${list.map(econCard).join('')}</div>` : econEmpty}
</section>`,
      })
    );
  }

  // Reports
  for (const r of reports) {
    const s = secOf(r.section);
    const figures = (r.figures || [])
      .map(
        (f) => `<tr><th scope="row">${esc(f.label)}</th><td>${esc(f.value)}</td><td><span class="conf c-${esc(f.confidence || 'reference')}" title="${esc(E.confidence[f.confidence] || '')}">${esc(f.confidence || 'reference')}</span></td><td>${f.source ? `<a href="${esc(f.source)}" rel="noopener">source</a>` : '—'}</td></tr>`
      )
      .join('');
    const sources = (r.sources || [])
      .map((x) => `<li><a href="${esc(x.url)}" rel="noopener">${esc(x.title)}</a>${x.accessed ? ` <span class="muted">(accessed ${esc(x.accessed)})</span>` : ''}</li>`)
      .join('');
    const related = reports.filter((x) => x.slug !== r.slug).slice(0, 3);
    const altKo = r.korean_original ? `<link rel="alternate" hreflang="ko" href="${esc(r.korean_original)}">` : '';
    write(
      `economy/${r.slug}/index.html`,
      layout({
        title: r.title,
        description: r.excerpt,
        pathname: `/economy/${r.slug}/`,
        type: 'article',
        date: r.date,
        head: altKo,
        body: `
<article class="wrap narrow post">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/economy/">Economy</a> / <a href="/economy/${s.slug}/">${esc(s.name)}</a></nav>
  <h1>${esc(r.title)}</h1>
  <p class="meta">By ${esc(site.author.name)} · <time datetime="${new Date(r.date).toISOString()}">${fmtDate(r.date)}</time> · ${r.minutes} min read${r.data_as_of ? ` · Data as of ${esc(r.data_as_of)}` : ''}</p>
  ${r.verdict ? `<p class="verdict-row">Verdict: ${verdictBadge(r.verdict)}</p>` : ''}
  <p class="dek">${esc(r.excerpt)}</p>
  ${figures ? `<div class="figures"><h2>Key numbers</h2><table><thead><tr><th>Indicator</th><th>Value</th><th>Status</th><th>Source</th></tr></thead><tbody>${figures}</tbody></table></div>` : ''}
  <!-- ad-slot: post-top -->
  <div class="prose">${r.html}</div>
  <!-- ad-slot: post-bottom -->
  ${sources ? `<section class="sources"><h2>Sources</h2><ol>${sources}</ol></section>` : ''}
  ${r.korean_original ? `<p class="muted">Korean version: <a href="${esc(r.korean_original)}" hreflang="ko" rel="noopener">read the original</a></p>` : ''}
  <p class="muted small">Found an error? See our <a href="/economy/methodology/#corrections">corrections policy</a>.</p>
</article>
${related.length ? `<section class="wrap section"><div class="section-head"><h2>More reports</h2></div><div class="grid">${related.map(econCard).join('')}</div></section>` : ''}`,
        jsonld: {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: r.title,
          description: r.excerpt,
          datePublished: new Date(r.date).toISOString(),
          dateModified: new Date(r.updated || r.date).toISOString(),
          author: { '@type': 'Person', name: site.author.name },
          publisher: { '@type': 'Organization', name: site.publisher },
          mainEntityOfPage: `${site.url}/economy/${r.slug}/`,
          articleSection: s.name,
        },
      })
    );
  }
}

function write(rel, content) {
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

// A dated roundup is "expired" once its Korea-time week is over. The page stays
// online as an archive, but it is no longer promoted, listed in the feed or
// advertised in the sitemap.
export const expiryDay = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);
export const isExpiredPost = (post, today = koreaDay()) => {
  const day = expiryDay(post.expires);
  return Boolean(day) && day < today;
};

export function build() {
  const { posts, pages, reports } = loadContent();
  const today = koreaDay();
  const isExpired = (post) => isExpiredPost(post, today);
  const livePosts = posts.filter((post) => !isExpired(post));
  // English listings (home Field notes, categories, related posts, RSS) only see
  // English posts. Translations such as zh-tw stay out of them.
  const enPosts = livePosts.filter((post) => langOf(post) === 'en');
  const zhPosts = livePosts.filter((post) => langOf(post) !== 'en');
  live.cats = new Set(posts.map((p) => p.category));
  live.economy = reports.length > 0;
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  fs.cpSync(path.join(ROOT, 'static'), DIST, { recursive: true });
  fs.mkdirSync(path.join(DIST,'vendor'), {recursive:true});
  fs.copyFileSync(path.join(ROOT,'node_modules/pdf-lib/dist/pdf-lib.esm.min.js'),path.join(DIST,'vendor/pdf-lib.esm.min.js'));
  fs.copyFileSync(path.join(ROOT,'node_modules/pdf-lib/LICENSE.md'),path.join(DIST,'vendor/pdf-lib-LICENSE.md'));

  // Home
  const snapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/data/seoul-events.json'), 'utf8'));
  const notices = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/data/travel-notices.json'), 'utf8'));
  const currentWeek = enPosts.find((post) => post.weekStart && post.weekEnd && post.weekStart <= today && today <= post.weekEnd);
  const month = site.months[Number(today.slice(5, 7)) - 1];
  const monthPage = month ? pages.find((page) => page.slug === `seoul-in-${month.key}`) : null;
  const links = { weekSlug: currentWeek?.slug ?? null, monthSlug: monthPage?.slug ?? null, monthLabel: month?.label ?? null };
  const home = homePage(enPosts, card, renderUpdates(snapshot, notices, new Date(), links), site.months);
  write(
    'index.html',
    layout({
      title: site.title,
      description: site.description,
      pathname: '/',
      body: home,
      jsonld: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: site.title,
        url: site.url + '/',
        description: site.description,
        publisher: { '@type': 'Organization', name: site.publisher },
      },
    })
  );

  // Posts
  for (const p of posts) {
    const c = catOf(p.category);
    const isEn = langOf(p) === 'en';
    const related = isEn
      ? enPosts.filter((x) => x.slug !== p.slug).slice(0, 3)
      : zhPosts.filter((x) => x.slug !== p.slug).slice(0, 3);
    const expired = isExpired(p);
    const expiredNotice = expired
      ? `<aside class="post-expired"><p><strong>This roundup has passed.</strong> It covered ${esc(p.weekStart)} – ${esc(p.weekEnd)}. Check <a href="/#seoul-this-week">this week's listings</a> or browse the <a href="/seoul-weekly/">weekly archive</a>.</p></aside>`
      : '';
    const body = isEn
      ? `
<article class="wrap narrow post">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/category/${c.slug}/">${esc(c.name)}</a></nav>
  ${expiredNotice}
  <h1>${esc(p.title)}</h1>
  <p class="meta">By ${esc(site.author.name)} · <time datetime="${new Date(p.date).toISOString()}">${fmtDate(p.date)}</time> · ${p.minutes} min read</p>
  <p class="dek">${esc(p.excerpt)}</p>
  <!-- ad-slot: post-top -->
  <div class="prose">${p.html}</div>
  <!-- ad-slot: post-bottom -->
  ${p.category === 'travel-korea' ? postCta : crossCta}
  ${p.tags?.length ? `<p class="tags">${p.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}</p>` : ''}
  <aside class="campus-trips-cta">
    <p><strong>Campus Trips</strong> are small-group weekend trips for international students. Dates are not open for booking yet. Email <a href="mailto:${esc(site.email)}?subject=Campus%20Trips">${esc(site.email)}</a> with the subject "Campus Trips", or <a href="/campus-trips/">register your interest</a>.</p>
  </aside>
</article>
${related.length ? `<section class="wrap section"><div class="section-head"><h2>Keep reading</h2></div><div class="grid">${related.map(card).join('')}</div></section>` : ''}`
      : `
<article class="wrap narrow post">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">首頁</a> / ${esc(zhCategoryName(c))}</nav>
  ${expiredNotice}
  <h1>${esc(p.title)}</h1>
  <p class="meta">${esc(site.author.name)} · <time datetime="${new Date(p.date).toISOString()}">${fmtDateZh(p.date)}</time> · ${p.minutes} 分鐘</p>
  <p class="dek">${esc(p.excerpt)}</p>
  <!-- ad-slot: post-top -->
  <div class="prose">${p.html}</div>
  <!-- ad-slot: post-bottom -->
  ${postCtaZhTw}
  ${p.tags?.length ? `<p class="tags">${p.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}</p>` : ''}
</article>
${related.length ? `<section class="wrap section"><div class="section-head"><h2>繼續閱讀</h2></div><div class="grid">${related.map(card).join('')}</div></section>` : ''}`;
    write(
      `${p.slug}/index.html`,
      layout({
        title: p.title,
        description: p.excerpt,
        pathname: `/${p.slug}/`,
        body,
        type: 'article',
        date: p.date,
        head: expired ? '<meta name="robots" content="noindex,follow">' : '',
        lang: langOf(p),
        alternates: alternatesFor(p, livePosts),
        jsonld: {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: p.title,
          description: p.excerpt,
          datePublished: new Date(p.date).toISOString(),
          dateModified: new Date(p.updated || p.date).toISOString(),
          author: { '@type': 'Person', name: site.author.name },
          publisher: { '@type': 'Organization', name: site.publisher },
          mainEntityOfPage: `${site.url}/${p.slug}/`,
          articleSection: isEn ? c.name : zhCategoryName(c),
        },
      })
    );
  }

  // Traditional Chinese landing (/zh-tw/). The translated posts are written above.
  if (zhPosts.length) {
    const zhCards = zhPosts
      .map((p) => {
        const c = catOf(p.category);
        return `<article class="card">
  <a class="cat-chip" href="/category/${c.slug}/">${esc(zhCategoryName(c))}</a>
  <h3><a href="/${p.slug}/">${esc(p.title)}</a></h3>
  <p>${esc(p.excerpt)}</p>
  <p class="meta"><time datetime="${new Date(p.date).toISOString()}">${fmtDateZh(p.date)}</time> · ${p.minutes} 分鐘</p>
</article>`;
      })
      .join('');
    const zhEnglishLinks = zhPosts
      .map((p) => {
        const en = livePosts.find((x) => langOf(x) === 'en' && x.slug === p.slug.replace(/^zh-tw\//, ''));
        return en ? `<a href="/${en.slug}/">${esc(en.title)}</a>` : '';
      })
      .filter(Boolean)
      .join(' · ');
    const body = `
<section class="wrap section">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">首頁</a> / 繁體中文</nav>
  <div class="section-head"><p class="eyebrow">繁體中文</p><h1>首爾旅遊指南</h1><p class="lead">以官方資料查證的首爾旅遊指南。更多英文指南請看 <a href="/">Stargate Korea 英文首頁</a>。</p></div>
  <div class="grid">${zhCards}</div>
  ${zhEnglishLinks ? `<p class="muted">English version: ${zhEnglishLinks} · <a href="/">English home</a></p>` : ''}
  ${postCtaZhTw}
</section>`;
    write(
      'zh-tw/index.html',
      layout({
        title: '首爾旅遊指南',
        description: '以官方資料查證的首爾旅遊指南（繁體中文）：首爾地鐵票價、T-money 交通卡、氣候同行卡，以及付款與換匯資訊。',
        pathname: '/zh-tw/',
        body,
        lang: 'zh-tw',
      })
    );
  }

  // Categories
  for (const c of liveCategories()) {
    const list = enPosts.filter((p) => p.category === c.slug);
    const body = `
<section class="wrap section">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / Topics</nav>
  <div class="section-head"><p class="eyebrow">${c.icon} Topic</p><h1>${esc(c.name)}</h1><p class="lead">${esc(c.blurb)}.</p></div>
  ${list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<p class="empty">New guides in this topic are on the way. In the meantime, <a href="/#latest">browse the latest posts</a>.</p>`}
  ${landingCta}
</section>`;
    write(`category/${c.slug}/index.html`, layout({ title: c.name, description: `${c.name}: ${c.blurb}. Guides from ${site.title}.`, pathname: `/category/${c.slug}/`, body }));
  }

  // Pages
  for (const pg of pages) {
    // Travel guides carry the offer so a reader who lands on one can act without hunting.
    const wantsCta = pg.cta === true || /^seoul-/.test(pg.slug);
    // A month guide also links to the other eleven so the twelve guides reinforce each other.
    const monthKey = /^seoul-in-([a-z]+)$/.exec(pg.slug)?.[1] ?? null;
    const monthIndex = monthKey ? monthIndexBlock(monthKey, site.months) : '';
    const body = `<article class="wrap narrow post"><h1>${esc(pg.title)}</h1><div class="prose">${pg.html}</div>${wantsCta ? pageCta : ''}${monthIndex}</article>`;
    write(`${pg.slug}/index.html`, layout({ title: pg.title, description: pg.excerpt, pathname: `/${pg.slug}/`, body }));
  }

  // Economy
  buildEconomy(reports);

  // Travel landing pages have distinct templates and remain in the sitemap.
  for (const pg of travelPages) {
    write(`${pg.slug}/index.html`, layout({ title: pg.title, description: pg.excerpt, pathname: `/${pg.slug}/`, body: pg.body() }));
  }
  // 404
  write('404.html', layout({ title: 'Page not found', description: 'This page could not be found.', pathname: '/404.html', head: '<meta name="robots" content="noindex">', body: `<section class="wrap narrow section"><h1>Page not found</h1><p>The page you are looking for does not exist. <a href="/">Go to the homepage</a>.</p></section>` }));

  // Feed, sitemap, robots, ads.txt
  // Pinterest reads the Pin image from each item's <enclosure>. A post keeps its own
  // 1000x1500 card at static/images/pins/<slug>.jpg; anything else uses the site OG image.
  const pinEnclosure = (slug) => {
    const own = path.join(ROOT, 'static', 'images', 'pins', `${slug}.jpg`);
    if (fs.existsSync(own)) {
      return `<enclosure url="${site.url}/images/pins/${slug}.jpg" length="${fs.statSync(own).size}" type="image/jpeg"/>`;
    }
    const fallback = path.join(ROOT, 'static', 'images', 'stargate-korea-og.png');
    return `<enclosure url="${site.url}/images/stargate-korea-og.png" length="${fs.statSync(fallback).size}" type="image/png"/>`;
  };
  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${esc(site.title)}</title><link>${site.url}/</link><description>${esc(site.description)}</description><language>en-us</language>
<atom:link href="${site.url}/feed.xml" rel="self" type="application/rss+xml"/>
${enPosts
  .map(
    (p) => `<item><title>${esc(p.title)}</title><link>${site.url}/${p.slug}/</link><guid>${site.url}/${p.slug}/</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate><category>${esc(catOf(p.category).name)}</category><description>${esc(p.excerpt)}</description>${pinEnclosure(p.slug)}</item>`
  )
  .join('\n')}
${pages
  .filter((pg) => pg.feed === true)
  .map(
    (pg) => `<item><title>${esc(pg.title)}</title><link>${site.url}/${pg.slug}/</link><guid>${site.url}/${pg.slug}/</guid><pubDate>${new Date(pg.updated || '2026-01-01').toUTCString()}</pubDate><category>${esc(catOf(pg.category || 'travel-korea').name)}</category><description>${esc(pg.excerpt)}</description>${pinEnclosure(pg.slug)}</item>`
  )
  .join('\n')}
${reports
  .map(
    (r) => `<item><title>${esc(r.title)}</title><link>${site.url}/economy/${r.slug}/</link><guid>${site.url}/economy/${r.slug}/</guid><pubDate>${new Date(r.date).toUTCString()}</pubDate><category>${esc(secOf(r.section).name)}</category><description>${esc(r.excerpt)}</description>${pinEnclosure(r.slug)}</item>`
  )
  .join('\n')}
</channel></rss>`;
  write('feed.xml', feed);

  const urls = [
    { loc: '/', lastmod: enPosts[0]?.date },
    ...livePosts.map((p) => ({ loc: `/${p.slug}/`, lastmod: p.updated || p.date })),
    ...(zhPosts.length ? [{ loc: '/zh-tw/', lastmod: zhPosts[0].updated || zhPosts[0].date }] : []),
    ...liveCategories().map((c) => ({ loc: `/category/${c.slug}/` })),
    ...pages.map((pg) => ({ loc: `/${pg.slug}/`, lastmod: pg.updated || pg.date })),
    ...travelPages.map((pg) => ({ loc: `/${pg.slug}/`, lastmod: '2026-11-13T16:30:00+09:00' })),
    ...(reports.length ? [{ loc: '/economy/', lastmod: reports[0].date }] : []),
    ...E.sections.filter((x) => reports.some((r) => r.section === x.slug)).map((x) => ({ loc: `/economy/${x.slug}/` })),
    ...reports.map((r) => ({ loc: `/economy/${r.slug}/`, lastmod: r.updated || r.date })),
  ];
  write(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `<url><loc>${site.url}${u.loc}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`)
      .join('\n')}\n</urlset>\n`
  );
  write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);
  if (site.adsenseClient) write('ads.txt', `google.com, ${site.adsenseClient.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`);

  console.log(`Built ${posts.length} posts, ${reports.length} economy reports, ${pages.length} pages, ${live.cats.size}/${site.categories.length} categories (empty ones skipped) -> dist/`);
  return { posts, pages, reports };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
