// Builds the whole blog into the folder `_site/` as plain HTML files. No npm packages needed.
//
//   node build.mjs            → builds _site/ (fails loudly if a post is broken)
//   node build.mjs --serve    → builds, then shows the site at http://localhost:8080
//
// Inputs: site.json (title, tagline, language, footer), theme.css (the look),
// content/posts/*.md (blog posts), content/pages/*.md (menu pages), content/images/ (photos).
// BASE_PATH (env) is the folder the site lives under, e.g. "/traian-blog" on a github.io address;
// ignored when site.json has a "domain". The publish workflow sets it automatically.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { strings } from './i18n.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, '_site');
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
const BASE = site.domain ? '' : (process.env.BASE_PATH || '').replace(/\/+$/, '');
const tr = strings[site.lang] || strings.ro;

// ---------- reading content ----------
const unquote = (v) => /^(['"]).*\1$/.test(v) ? v.slice(1, -1) : v;
function parseDoc(raw, file) {
  const m = raw.replace(/\r/g, '').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${file}: must start with a "---" block (title, date)`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = unquote(line.slice(i + 1).trim());
  }
  return { meta, body: m[2] };
}
const slugOf = (file) => file.slice(0, -3).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function readDir(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full).filter((f) => f.endsWith('.md')).map((f) => {
    const { meta, body } = parseDoc(fs.readFileSync(path.join(full, f), 'utf8'), `${dir}/${f}`);
    if (!meta.title) throw new Error(`${dir}/${f}: missing "title:"`);
    return { slug: slugOf(f), meta, body };
  });
}
const isTrue = (v) => v === true || v === 'true';
const posts = readDir('content/posts')
  .filter((p) => !isTrue(p.meta.draft))
  .sort((a, b) => String(b.meta.date || '').localeCompare(String(a.meta.date || '')) || b.slug.localeCompare(a.slug));
const pages = readDir('content/pages').sort((a, b) => Number(a.meta.order || 99) - Number(b.meta.order || 99));
for (const p of posts) if (p.meta.date && !/^\d{4}-\d{2}-\d{2}/.test(p.meta.date)) throw new Error(`post ${p.slug}: date must look like 2026-12-24`);

// ---------- rendering ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const url = (u) => (u.startsWith('/') && !u.startsWith('//') ? BASE + u : u);
const imgTag = (alt, src) => `<img src="${esc(url(src))}" alt="${esc(alt)}" loading="lazy">`;
// Markdown backslash escapes (\- \* \[ …) the online editor writes: hide the escaped character
// from the formatting rules below, then put it back.
const ESCAPED = (c) => `\u0000${c.charCodeAt(0)}\u0000`;
function inline(s) {
  return esc(String(s).replace(/\\$/, '').replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, (_, c) => ESCAPED(c)))
    .replace(/!\[([^\]]*)\]\(([^)\s]+)(?: &quot;[^)]*&quot;)?\)/g, (_, alt, src) => imgTag(alt, src))
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])_([^_\s][^_]*)_(?=$|[\s).,;:!?])/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*|mailto:[^\s)]+)\)/g, (_, text, href) => `<a href="${esc(url(href))}">${text}</a>`)
    .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2">$2</a>')
    .replace(/\u0000(\d+)\u0000/g, (_, n) => esc(String.fromCharCode(Number(n))));
}
// A small Markdown: blank line = new paragraph, "## " = heading, "- " or "1. " = list,
// a line that is only ![caption](/images/x.jpg) = a photo with its caption,
// a block that starts with "<" is kept as HTML (the online editor may write some).
function renderBody(body) {
  return body.trim().split(/\n\s*\n/).map((block) => {
    const b = block.trim();
    const lines = b.split('\n');
    const photos = lines.map((l) => l.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)(?: "([^"]*)")?\)$/));
    if (photos.every(Boolean)) return photos.map((m) => { const cap = m[3] || m[1]; return `<figure>${imgTag(m[1], m[2])}${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`; }).join('\n');
    if (b.startsWith('<')) return b.replace(/(src|href)="(\/[^"]*)"/g, (_, a, u) => `${a}="${esc(url(u))}"`);
    if (/^#{1,6} /.test(b)) return `<h2>${inline(b.replace(/^#{1,6} /, ''))}</h2>`;
    if (lines.every((l) => /^\s*[-*] /.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`;
    if (lines.every((l) => /^\s*\d+[.)] /.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)] /, ''))}</li>`).join('')}</ol>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('\n');
}
const firstImage = (body) => (body.match(/!\[[^\]]*\]\(([^)\s]+)/) || body.match(/<img[^>]+src="([^"]+)"/) || [])[1];
function excerpt(body) {
  const text = body.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/<[^>]+>/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(#{1,6}|[-*]|\d+[.)]) /gm, '').replace(/\*+/g, '').replace(/(^|\W)_+|_+(?=\W|$)/g, '$1').replace(/\\(.)/g, '$1').replace(/\s+/g, ' ').trim();
  return text.length > 180 ? text.slice(0, 180).replace(/\s\S*$/, '') + '…' : text;
}
function fmtDate(d) {
  if (!d) return '';
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number);
  return `${day} ${tr.months[m - 1]} ${y}`;
}
const cssVersion = String(fs.statSync(path.join(ROOT, 'theme.css')).size) + '-' + Date.now().toString(36);
const exampleBadge = (meta) => isTrue(meta.example) ? `<span class="badge">${esc(tr.exampleBadge)}</span>` : '';

function layout(title, main) {
  const nav = [`<a href="${url('/')}">${esc(tr.home)}</a>`, ...pages.map((p) => `<a href="${url(`/pagina/${p.slug}/`)}">${esc(p.meta.title)}</a>`)].join('');
  return `<!doctype html><html lang="${esc(site.lang)}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title ? `${title} — ${site.title}` : site.title)}</title>
<link rel="stylesheet" href="${url('/theme.css')}?v=${cssVersion}">
</head><body>
<header class="site-header"><div class="wrap">
<a class="site-title" href="${url('/')}">${esc(site.title)}</a>
${site.tagline ? `<p class="tagline">${esc(site.tagline)}</p>` : ''}
<nav class="site-nav">${nav}</nav>
</div></header>
<main class="wrap">${main}</main>
<footer class="site-footer"><div class="wrap">${esc(site.footer || '')}</div></footer>
</body></html>`;
}

function homePage() {
  const items = posts.map((p) => {
    const img = firstImage(p.body);
    const href = url(`/p/${p.slug}/`);
    return `<article class="card">
${img ? `<a href="${href}"><img class="card-img" src="${esc(url(img))}" alt="" loading="lazy"></a>` : ''}
<div class="card-body"><p class="date">${fmtDate(p.meta.date)} ${exampleBadge(p.meta)}</p>
<h2><a href="${href}">${esc(p.meta.title)}</a></h2>
<p>${esc(excerpt(p.body))}</p></div></article>`;
  }).join('\n');
  return layout('', posts.length ? `<div class="post-list">${items}</div>` : `<p class="empty">${esc(tr.noPosts)}</p>`);
}
const postPage = (p) => layout(p.meta.title, `<article class="post">
<p class="date">${fmtDate(p.meta.date)} ${exampleBadge(p.meta)}</p>
<h1>${esc(p.meta.title)}</h1>
<div class="post-body">${renderBody(p.body)}</div>
<p class="back"><a href="${url('/')}">← ${esc(tr.allPosts)}</a></p></article>`);
const menuPage = (p) => layout(p.meta.title, `<article class="post page"><h1>${esc(p.meta.title)}</h1><div class="post-body">${renderBody(p.body)}</div></article>`);

// ---------- writing _site/ ----------
fs.rmSync(OUT, { recursive: true, force: true });
const write = (rel, html) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
write('index.html', homePage());
write('404.html', layout('404', `<p class="empty">${esc(tr.notFound)}</p>`));
for (const p of posts) write(`p/${p.slug}/index.html`, postPage(p));
for (const p of pages) write(`pagina/${p.slug}/index.html`, menuPage(p));
fs.copyFileSync(path.join(ROOT, 'theme.css'), path.join(OUT, 'theme.css'));
if (fs.existsSync(path.join(ROOT, 'content/images'))) fs.cpSync(path.join(ROOT, 'content/images'), path.join(OUT, 'images'), { recursive: true });
if (fs.existsSync(path.join(ROOT, 'public'))) fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true });
if (site.domain) fs.writeFileSync(path.join(OUT, 'CNAME'), site.domain + '\n');
// The online editor's settings: point it at this repository and address, wherever they are now.
const adminConfig = path.join(OUT, 'admin/config.yml');
if (fs.existsSync(adminConfig)) {
  const siteUrl = site.domain ? `https://${site.domain}/` : process.env.SITE_URL;
  let cfg = fs.readFileSync(adminConfig, 'utf8');
  if (process.env.GITHUB_REPOSITORY) cfg = cfg.replace(/^(  repo: ).*$/m, `$1${process.env.GITHUB_REPOSITORY}`);
  if (siteUrl) cfg = cfg.replace(/^((?:site|display)_url: ).*$/gm, `$1${siteUrl}`);
  fs.writeFileSync(adminConfig, cfg);
}

// Check every link and photo points at something that exists, so a broken page never goes live.
const missing = [];
for (const file of fs.readdirSync(OUT, { recursive: true }).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(OUT, file), 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="(\/[^"?#]*)/g)) {
    const rel = decodeURIComponent(ref.slice(BASE.length)).replace(/^\//, '');
    const target = path.join(OUT, rel);
    if (!fs.existsSync(target) || (fs.statSync(target).isDirectory() && !fs.existsSync(path.join(target, 'index.html')))) missing.push(`${file} → ${ref}`);
  }
}
if (missing.length) { console.error('Broken links or missing photos:\n  ' + [...new Set(missing)].join('\n  ')); process.exit(1); }
console.log(`Built ${posts.length} posts and ${pages.length} pages into _site/`);

if (process.argv.includes('--serve')) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
  http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(BASE.length);
    let f = path.join(OUT, rel);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f.startsWith(OUT) || !fs.existsSync(f)) { res.writeHead(404, { 'content-type': MIME['.html'] }); return res.end(fs.readFileSync(path.join(OUT, '404.html'))); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(Number(process.env.PORT || 8080), () => console.log(`Preview: http://localhost:${process.env.PORT || 8080}${BASE}/`));
}
