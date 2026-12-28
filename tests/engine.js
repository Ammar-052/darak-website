/* The site's own engine without a browser, for tests and for the tools that
   write pages: const w = require('./engine')(['ask']); w.DARAK.search({...}) */
const fs = require('fs'), vm = require('vm'), path = require('path'), R = path.join(__dirname, '..');
module.exports = function (more) {
  const el = () => new Proxy(function () {}, { get: (t, k) => (k === 'length' ? 0 : k === Symbol.iterator ? [][Symbol.iterator] : k === Symbol.toPrimitive ? () => '' : k === 'forEach' ? () => {} : el()), apply: () => el(), set: () => true });
  const store = { getItem: () => null, setItem() {}, removeItem() {} };
  const w = { console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, URL, URLSearchParams, localStorage: store, sessionStorage: store, navigator: { language: 'ar', onLine: true }, location: { href: 'https://x.test/index.html', pathname: '/index.html', search: '', hash: '' }, history: { replaceState() {} }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), CustomEvent: function () {}, fetch: () => new Promise(() => {}),
    document: { documentElement: el(), body: el(), head: el(), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: () => el(), addEventListener() {}, dispatchEvent() {}, readyState: 'loading' } };
  w.window = w; w.self = w; vm.createContext(w);
  for (const f of ['config', 'content', 'data', 'facts', 'i18n', 'arabic', 'zones', 'ui'].concat(more || [])) {
    const p = path.join(R, 'assets/js', f + '.js'); if (!fs.existsSync(p)) continue;
    vm.runInContext(fs.readFileSync(p, 'utf8').replace(/^(?:const|let) (DARAK\w*|I18N) =/m, 'var $1 = window.$1 ='), w, { filename: f + '.js' });
  }
  return w;
};
