#!/usr/bin/env node
/*
  Avilo site build. No dependencies.

  Reads  src/pages/**\/*.html   page bodies with a <!--meta ... --> block and an optional <!--head ... --> block
         src/partials/*.html     head, nav, footer
  Writes <root>/<path>.html      finished pages (committed; Hostinger deploys the root as-is)
         sitemap.xml, llms.txt   generated from the page list

  Page meta keys: title, description, path, robots (optional), og_image (optional), og_type (optional),
                  nav (optional: "none"), footer (optional: "none"), main (optional: "none": the page supplies its own <main>), legacy (optional: "yes" loads the pre-v4 stylesheets)
*/
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const PAGES = path.join(SRC, 'pages');
const PARTIALS = path.join(SRC, 'partials');
const SITE = 'https://avilo.com.au';

const RETIRED = [
  'AI front desk', 'Your AI front desk', 'front desk handled', 'Officially integrated',
  'Real clinics, real numbers', 'Notifications plan', 'Abby', 'Lyngo', 'Aeva', 'BookedSolid', 'Cliniq',
  // claims the legal review found to be untrue of production (14 Nov 2026)
  'within 60 seconds', 'web chat', 'not offshore', 'escalation threshold',
  'Export or delete everything', 'in one click', 'patient database kept anywhere else',
  'two-factor', 'two-step sign-in',
];
// Terms §4 reserves the right to require two-step sign-in. That is a contractual
// reservation, not a claim that the feature is live, so it is allowed there only.
const RETIRED_EXEMPT = { 'terms.html': ['two-factor', 'two-step sign-in'] };

// BreadcrumbList, generated from meta.path. Skipped when the page already
// supplies its own, and on the home page (a one-item trail says nothing).
function breadcrumbFor(meta, headExtra, modified) {
  const nodes = [];
  // WebPage carries the freshness date, so a reader can tell how current the page is
  if (modified) {
    nodes.push({
      '@type': 'WebPage',
      '@id': SITE + meta.path + '#webpage',
      url: SITE + meta.path,
      name: meta.title,
      description: meta.description,
      dateModified: modified,
      inLanguage: 'en-AU',
      isPartOf: { '@id': SITE + '/#website' },
      about: { '@id': SITE + '/#organization' },
    });
  }
  const crumb = breadcrumbNode(meta, headExtra);
  if (crumb) nodes.push(crumb);
  if (!nodes.length) return '';
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes })}</script>`;
}

function breadcrumbNode(meta, headExtra) {
  if (headExtra && headExtra.includes('BreadcrumbList')) return null;
  const path = meta.path;
  if (!path || path === '/') return null;
  const items = [{ name: 'Home', item: SITE + '/' }];
  if (path.startsWith('/blog/')) items.push({ name: 'Learn', item: SITE + '/learn' });
  const slug = path.replace(/\/$/, '').split('/').pop();
  const name = meta.crumb || slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  items.push({ name, item: SITE + path });
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.item })),
  };
}

// Cache busting. Browsers kept running old CSS and JS after a deploy, which
// made fixed bugs look unfixed. Every local .css/.js reference gets ?v=<hash
// of that file's contents>, so a changed file is a new URL and an unchanged
// one still comes from cache.
const assetHashes = new Map();
function assetVersion(file) {
  if (!assetHashes.has(file)) {
    const abs = path.join(ROOT, file);
    let v = '0';
    try { v = crypto.createHash('sha1').update(fs.readFileSync(abs)).digest('hex').slice(0, 8); } catch (e) {}
    assetHashes.set(file, v);
  }
  return assetHashes.get(file);
}
function versionAssets(html) {
  return html.replace(/(src|href)="\/([A-Za-z0-9._-]+\.(?:css|js))"/g,
    (m, attr, file) => `${attr}="/${file}?v=${assetVersion(file)}"`);
}

function read(p) { return fs.readFileSync(p, 'utf8'); }
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.html') && !e.name.startsWith('_')) out.push(p);
  }
  return out;
}
function block(src, name) {
  const re = new RegExp(`<!--${name}\\n([\\s\\S]*?)\\n-->`);
  const m = src.match(re);
  return m ? { text: m[1], src: src.replace(m[0], '') } : { text: null, src };
}
function parseMeta(text) {
  const meta = {};
  for (const line of text.split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return meta;
}
function outPathFor(p) {
  if (p === '/') return 'index.html';
  if (p.endsWith('/')) return p.slice(1) + 'index.html';
  return p.slice(1) + '.html';
}
function gitDate(file) {
  try {
    const d = execSync(`git log -1 --format=%cs -- "${file}"`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (d) return d;
  } catch (_) { /* untracked */ }
  return new Date().toISOString().slice(0, 10);
}
function render(tpl, vars) {
  return tpl
    .replace(/\{\{active:([^}]+)\}\}/g, (_, p) => {
      const cur = vars.path;
      const hit = p === '/' ? cur === '/' : (cur === p || cur.startsWith(p + '/'));
      return hit ? ' aria-current="page"' : '';
    })
    .replace(/\{\{(\w+)\}\}/g, (_, k) => (k in vars ? vars[k] : ''));
}

const partials = {
  head: read(path.join(PARTIALS, 'head.html')),
  nav: read(path.join(PARTIALS, 'nav.html')),
  footer: read(path.join(PARTIALS, 'footer.html')),
  tail: read(path.join(PARTIALS, 'tail.html')),
};

const pages = [];
const errors = [];

for (const file of walk(PAGES)) {
  const rel = path.relative(PAGES, file);
  let src = read(file);
  const m = block(src, 'meta'); src = m.src;
  const h = block(src, 'head'); src = h.src;
  if (!m.text) { errors.push(`${rel}: missing <!--meta--> block`); continue; }
  const meta = parseMeta(m.text);
  for (const k of ['title', 'description', 'path']) if (!meta[k]) errors.push(`${rel}: meta.${k} missing`);
  if (meta.title && meta.title.length > 60) errors.push(`${rel}: title is ${meta.title.length} chars (max 60)`);
  if (meta.description && meta.description.length > 160) errors.push(`${rel}: description is ${meta.description.length} chars (max 160)`);
  if (!meta.path) continue;

  const vars = {
    title: meta.title,
    description: meta.description,
    path: meta.path,
    canonical: SITE + meta.path,
    robots: meta.robots ? `<meta name="robots" content="${meta.robots}" />` : '',
    og_image: meta.og_image || `${SITE}/brand/avilo_og_v2.png`,
    og_type: meta.og_type || 'website',
    legacy_css: meta.legacy === 'yes'
      ? '<link rel="stylesheet" href="/avilo.css" />\n<link rel="stylesheet" href="/aether-blend.css" />\n<link rel="stylesheet" href="/components.css" />'
      : '',
    breadcrumb: breadcrumbFor(meta, h.text || '', gitDate(file)),
    // Most pages now open on a pale hero, so the nav is dark by default and
    // only the navy-hero pages ask for white. Getting this wrong makes the
    // nav invisible until the visitor scrolls.
    nav_class: meta.hero === 'dark' ? ' nv-on-dark' : '',
    head_extra: h.text || '',
    year: String(new Date().getFullYear()),
  };
  const nav = meta.nav === 'none' ? '' : render(partials.nav, vars);
  const footer = meta.footer === 'none' ? '' : render(partials.footer, vars);
  const body = meta.main === 'none' ? src.trim() + '\n' : '<main id="main">\n' + src.trim() + '\n</main>\n';
  let html = render(partials.head, vars) + nav + body + footer + render(partials.tail, vars);

  // guards on output
  if (html.includes('\u2014')) errors.push(`${rel}: contains an em dash`);
  // an en dash is fine between digits ("20\u201330%"), not in prose
  if (/(^|[^0-9])\u2013|\u2013([^0-9]|$)/.test(html)) errors.push(`${rel}: contains an en dash outside a number range`);
  const badHref = html.match(/href="(?!https?:)[^"]*\.html"/g);
  if (badHref) errors.push(`${rel}: internal .html link(s): ${badHref.slice(0, 3).join(', ')}`);
  // /solutions: only call answering needs a calls plan. Everything else in
  // Avilo AI is on Automate at $99, so a bare $139 anchor overprices it.
  if (meta.path === '/solutions') {
    for (const m of html.matchAll(/From \$139\/month/g)) {
      const after = html.slice(m.index, m.index + 320).replace(/<[^>]*>/g, ' ');
      if (!/Calls answered and booked/.test(after)) {
        errors.push(`${rel}: "From $139/month" on a feature that works on texts alone (use $99)`);
      }
    }
  }

  const exempt = RETIRED_EXEMPT[path.basename(rel)] || [];
  for (const phrase of RETIRED) {
    if (html.includes(phrase) && !exempt.includes(phrase)) errors.push(`${rel}: retired phrase "${phrase}"`);
  }
  // Relative asset paths break on any page below the root. The design handoff
  // relies on <base href="/">, which the build does not emit.
  for (const m of html.matchAll(/(?:src|href)="(?!https?:|mailto:|tel:|data:|#|\/)([^"]+)"/g)) {
    errors.push(`${rel}: relative path "${m[1]}" (use a root-relative /path)`);
  }
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) errors.push(`${rel}: must have exactly one <h1>`);

  // The design tool writes pseudo-element and state styles as style-after,
  // style-hover and friends. They are not real HTML: left in place they do
  // nothing at all, and the design quietly loses a piece (the red line
  // through the old 10c rate went missing exactly this way). Lift them into
  // offer-5c.css or avilo-v4.css as a real rule.
  for (const m of html.matchAll(/\sstyle-([a-z-]+)="/g)) {
    errors.push(`${rel}: inert "style-${m[1]}" attribute (lift it into a real CSS rule)`);
  }

  // site-v4.js submits every form[data-form] itself. A page with its own form
  // handler must not also carry data-form, or Formspree gets the lead twice:
  // once labelled, once as a bare "Website form". Two handoffs have shipped
  // this, and a duplicate lead is invisible until someone counts the emails.
  for (const m of html.matchAll(/<form\b[^>]*>/g)) {
    const tag = m[0];
    if (/\sdata-form=/.test(tag) && /\sdata-offer-form\b/.test(tag)) {
      errors.push(`${rel}: form has both data-form and data-offer-form, so site-v4.js and the page would each post it`);
    }
  }

  html = versionAssets(html);
  pages.push({ rel, file, meta, html, out: outPathFor(meta.path) });
}

if (errors.length) {
  console.error('Build failed:\n  ' + errors.join('\n  '));
  process.exit(1);
}

for (const p of pages) {
  const dest = path.join(ROOT, p.out);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, p.html);
}

// sitemap: indexable pages only
const indexable = pages.filter(p => !(p.meta.robots || '').includes('noindex'));
const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
  .concat(indexable.map(p => `  <url><loc>${SITE}${p.meta.path}</loc><lastmod>${gitDate(p.file)}</lastmod></url>`))
  .concat(['</urlset>', ''])
  .join('\n');
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);

// llms.txt: static template plus the generated page list
const llmsTpl = read(path.join(SRC, 'llms.txt'));
const pageList = indexable
  .filter(p => !p.meta.path.startsWith('/blog/') || p.meta.path === '/blog/')
  .map(p => `- [${p.meta.title.replace(/ \| Avilo$/, '')}](${SITE}${p.meta.path}): ${p.meta.description}`)
  .join('\n');
fs.writeFileSync(path.join(ROOT, 'llms.txt'), llmsTpl.replace('{{pages}}', pageList));

console.log(`Built ${pages.length} pages, sitemap (${indexable.length} urls), llms.txt`);
