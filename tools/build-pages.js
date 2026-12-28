/* =============================================================================
   Writes one page for each search in assets/js/landing.js, its links on the
   home, search and price pages, and its lines in sitemap.xml.

       node tools/build-pages.js

   Run it after data.js or facts.js changes (build-data.py runs it by itself).
   The frame of the pages, their header and footer, is prices.html's own, so a
   change to the menu there reaches them the next time this runs.
   ========================================================================== */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), SITE = 'https://darakmadinaty.com/';
const w = require('../tests/engine')(['landing']), L = w.DARAK_LANDING, esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
w.location.href = SITE;
const read = f => fs.readFileSync(path.join(R, f), 'utf8').replace(/\r\n/g, '\n');
let wrote = 0; const write = (f, s) => { const p = path.join(R, f), old = fs.existsSync(p) ? read(f) : ''; if (old === s) return; fs.writeFileSync(p, s); wrote++; };
const swap = (s, re, to) => { if (!re.test(s)) throw new Error('prices.html no longer has ' + re); return s.replace(re, () => to); };
const frame = read('prices.html'), both = f => { w.I18N.lang = 'en'; const e = f(); w.I18N.lang = 'ar'; return [f(), e]; };

const live = L.LIST.filter(s => w.DARAK.search(Object.assign({}, s.f)).length >= 6);
for (const s of live) {
  const url = SITE + s.id + '.html', [t, te] = both(() => L.title(s)), [d, de] = both(() => L.lede(s)); let h = frame;
  h = swap(h, /<title[^>]*>[\s\S]*?<\/title>/, '<title data-en="' + esc(te) + '">' + esc(t) + '</title>');
  h = swap(h, /<meta name="description"[^>]*>/, '<meta name="description" content="' + esc(s.h[0] + ': ' + d + ' أسعار حسب المساحة وعدد الغرف، والمطلوب الآن والأقساط المتبقية مكتوبة على كل وحدة.') + '">');
  h = h.split(SITE + 'prices.html').join(url);
  h = swap(h, /<meta property="og:title"[^>]*>/, '<meta property="og:title" content="' + esc(s.h[0] + ' | دارك') + '">');
  h = swap(h, /<meta property="og:description"[^>]*>/, '<meta property="og:description" content="' + esc(d) + '">');
  h = swap(h, /"name": "الأسعار"/, '"name": ' + JSON.stringify(s.h[0]));
  h = swap(h, /<main id="main">[\s\S]*<\/main>/, '<main id="main">\n  <div class="pagehead">\n    <div class="container">\n      <nav class="breadcrumb" aria-label="مسار الصفحة" data-en-aria-label="Breadcrumb">\n        <a href="index.html" data-en="Home">الرئيسية</a><span class="sep">/</span>\n        <a href="properties.html" data-en="Properties">العقارات</a><span class="sep">/</span>\n        <span data-en="' + esc(s.h[1]) + '">' + esc(s.h[0]) + '</span>\n      </nav>\n      <h1 data-en="' + esc(s.h[1]) + '">' + esc(s.h[0]) + '</h1>\n      <p id="land-lede">' + esc(d) + '</p>\n    </div>\n  </div>\n  <section class="section">\n    <!-- Written by tools/build-pages.js, drawn again from the live inventory by landing.js -->\n    <div class="container land" id="land" data-land="' + s.id + '">' + L.html(s, true) + '</div>\n  </section>\n</main>');
  h = swap(h, /<script src="assets\/js\/prices\.js(\?v=[^"]*)?"><\/script>/, '@@'); const v = (/prices\.js(\?v=[^"]*)/.exec(frame) || ['', ''])[1];
  h = h.replace('@@', () => ['shortlist', 'landing'].map(x => '<script src="assets/js/' + x + '.js' + v + '"></script>').join('\n'));
  write(s.id + '.html', h);
}
/* A page that no longer has enough units to be worth reading is taken away. */
L.LIST.filter(s => !live.includes(s) && fs.existsSync(path.join(R, s.id + '.html'))).forEach(s => { fs.unlinkSync(path.join(R, s.id + '.html')); console.log('taken away: ' + s.id); });

const links = '<!-- land:start, written by tools/build-pages.js --><section class="section section--sand land-links"><div class="container"><h2 data-en="Go straight to what you are looking for">ادخل مباشرة على ما تبحث عنه</h2><div class="chips"><a class="chip chip--ask" href="prices.html#suit" data-en="Which group suits me?">أي مجموعة تناسبني؟</a>' + live.map(s => '<a class="chip" href="' + s.id + '.html" data-en="' + esc(s.h[1]) + '">' + esc(s.h[0]) + '</a>').join('') + '</div></div></section><!-- land:end -->';
for (const f of ['index.html', 'properties.html', 'prices.html']) {
  const s = read(f), crlf = /\r\n/.test(fs.readFileSync(path.join(R, f), 'utf8'));
  const out = /<!-- land:start[\s\S]*?land:end -->/.test(s) ? s.replace(/<!-- land:start[\s\S]*?land:end -->/, () => links) : s.replace(/\n<\/main>/, () => '\n' + links + '\n</main>');
  if (out !== s) { fs.writeFileSync(path.join(R, f), crlf ? out.replace(/\n/g, '\r\n') : out); wrote++; }
}
{
  let m = read('sitemap.xml').split('\n').filter(l => !L.LIST.some(s => l.includes('<loc>' + SITE + s.id + '.html</loc>')));
  const at = m.findIndex(l => l.includes('property.html?code=')), day = w.DARAK.today();
  m.splice(at, 0, ...live.map(s => { const u = SITE + s.id + '.html'; return '  <url><loc>' + u + '</loc><xhtml:link rel="alternate" hreflang="ar" href="' + u + '?lang=ar"/><xhtml:link rel="alternate" hreflang="en" href="' + u + '?lang=en"/><xhtml:link rel="alternate" hreflang="x-default" href="' + u + '"/><lastmod>' + day + '</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>'; }));
  write('sitemap.xml', m.join('\n'));
}
console.log(live.length + ' pages, ' + wrote + ' files changed'); live.forEach(s => console.log('  ' + s.id.padEnd(34) + L.title(s)));
