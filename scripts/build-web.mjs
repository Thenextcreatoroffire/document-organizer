/**
 * Собирает сайт для iPhone и компьютера в папку dist-web.
 *   npm run web:build                        — для https://<логин>.github.io/document-organizer/
 *   WEB_BASE=/другое-имя npm run web:build   — если репозиторий называется иначе
 *   WEB_BASE= npm run web:build              — если сайт открывается с корня домена
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const base = (process.env.WEB_BASE ?? '/document-organizer').replace(/\/$/, '');
const out = 'dist-web';

execSync(`npx expo export -p web --output-dir ${out} --clear`, { stdio: 'inherit', env: { ...process.env, WEB_BASE: base } });

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(out).map((p) => relative(out, p).split('\\').join('/')).filter((p) => !p.endsWith('.map') && p !== 'metadata.json');

// Значок, полноэкранный режим с экрана «Домой», служебный файл для работы без интернета
const head = [
  `<link rel="manifest" href="${base}/manifest.webmanifest">`,
  `<link rel="apple-touch-icon" href="${base}/apple-touch-icon.png">`,
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="Документы">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
  '<meta name="theme-color" content="#F2F2EF" media="(prefers-color-scheme: light)">',
  '<meta name="theme-color" content="#1D1E22" media="(prefers-color-scheme: dark)">',
  '<style>html,body{background:#F2F2EF}@media (prefers-color-scheme: dark){html,body{background:#1D1E22}}</style>',
  `<script>if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('${base}/sw.js',{scope:'${base}/'}).catch(function(){})})</script>`,
].join('');
let html = readFileSync(join(out, 'index.html'), 'utf8')
  .replace(/<html[^>]*>/, '<html lang="ru">')
  .replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">')
  .replace(/<title>[^<]*<\/title>/, '<title>Документы</title>')
  .replace(/<meta name="theme-color" content="[^"]*"\s*\/?>\s*/, '')
  .replace('</head>', `${head}</head>`);
writeFileSync(join(out, 'index.html'), html);
// GitHub Pages открывает 404.html для любых адресов внутри сайта, например /doc/123
writeFileSync(join(out, '404.html'), html);
// Без этого GitHub Pages прячет папку _expo
writeFileSync(join(out, '.nojekyll'), '');

writeFileSync(join(out, 'manifest.webmanifest'), JSON.stringify({
  name: 'Document Organizer',
  short_name: 'Документы',
  lang: 'ru',
  start_url: `${base}/`,
  scope: `${base}/`,
  display: 'standalone',
  background_color: '#F2F2EF',
  theme_color: '#F2F2EF',
  icons: [
    { src: `${base}/icon-192.png`, sizes: '192x192', type: 'image/png' },
    { src: `${base}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
}, null, 2));

const list = [...files.filter((f) => f !== 'index.html' && f !== '404.html'), 'manifest.webmanifest'].map((f) => `${base}/${f}`);
const version = createHash('sha256').update(files.map((f) => f + readFileSync(join(out, f)).length).join()).digest('hex').slice(0, 12);
writeFileSync(join(out, 'sw.js'), `// Работа без интернета: сайт сохраняется в телефоне после первого открытия
const CACHE = 'archive-${version}';
const HOME = '${base}/';
const FILES = ${JSON.stringify([`${base}/`, ...list])};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('archive-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(HOME)) return;
  if (req.mode === 'navigate') {
    // Страница: сначала свежая из сети, без сети — сохранённая
    e.respondWith(fetch(req).catch(() => caches.match(HOME)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
`);
console.log(`\nГотово: ${out} (${files.length} файлов), адрес сайта начинается с ${base || '/'}`);
