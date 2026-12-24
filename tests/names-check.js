/* Every function a file calls must exist somewhere: in that file, or in the
   browser. A missing one crashes only when somebody reaches that line, which
   is how allWell() stayed broken for months.      node tests/names-check.js */
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../assets/js');
const KNOWN = new Set(('if for while switch catch function return typeof void delete await async new in of do else case throw instanceof yield super import let const var ' +
  'Object Array String Number Boolean Date Math JSON Promise RegExp Error TypeError Map Set WeakMap WeakSet Symbol Proxy Reflect Intl BigInt parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent encodeURI escape unescape ' +
  'fetch setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame requestIdleCallback queueMicrotask structuredClone alert confirm prompt atob btoa getComputedStyle matchMedia getSelection scrollTo ' +
  'URL URLSearchParams Blob File FileReader FormData Headers Request Response Image Audio Option Event CustomEvent MouseEvent KeyboardEvent MutationObserver IntersectionObserver ResizeObserver TextEncoder TextDecoder Uint8Array Uint16Array Float32Array ArrayBuffer DataView ' +
  'WebSocket BroadcastChannel RTCPeerConnection RTCSessionDescription RTCIceCandidate MediaStream MediaRecorder AudioContext OffscreenCanvas Path2D DOMParser XMLSerializer AbortController Notification SpeechRecognition ClipboardItem createImageBitmap Worker crypto performance VideoFrame').split(' '));
/* strip what is not code: comments, strings, templates (keeping their ${}), regexes */
function code(s) {
  let o = '', i = 0; const stack = [];
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (c === '/' && n === '*') { i = s.indexOf('*/', i) + 2; continue; }
    if (c === '/' && n === '/') { i = s.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === "'" || c === '"') { i++; while (s[i] !== c) i += s[i] === '\\' ? 2 : 1; i++; o += '""'; continue; }
    if (c === '`') { i++; while (s[i] !== '`') { if (s[i] === '\\') i += 2; else if (s[i] === '$' && s[i + 1] === '{') { let d = 1, j = i + 2; while (d) { if (s[j] === '{') d++; if (s[j] === '}') d--; j++; } o += '(' + code(s.slice(i + 2, j - 1)) + ')'; i = j; } else i++; } i++; continue; }
    if (c === '/' && /(^|[=(,:;!&|?{}\[\n]|return|=>)\s*$/.test(o.slice(-12))) { i++; let cls = false; while (s[i] !== '/' || cls) { if (s[i] === '\\') i++; else if (s[i] === '[') cls = true; else if (s[i] === ']') cls = false; i++; } i++; while (/[a-z]/.test(s[i])) i++; o += '/r/'; continue; }
    o += c; i++;
  }
  return o;
}
let bad = 0;
for (const f of fs.readdirSync(dir).filter(f => /\.js$/.test(f) && !/^(data|extras)\.js$/.test(f))) {
  const s = code(fs.readFileSync(path.join(dir, f), 'utf8'));
  const has = new Set();
  /* anything ever bound: names after let/const/var/function/class, parameters, destructuring, assignments */
  for (const m of s.matchAll(/\b(?:function|class)\s*\*?\s+([\w$]+)/g)) has.add(m[1]);
  for (const m of s.matchAll(/(?:\b(?:let|const|var)\s+|,\s*|\(\s*|\{\s*|\[\s*)([\w$]+)\s*(?==[^=>]|,|\)|\}|\]|;|\bof\b|\bin\b|\n)/g)) has.add(m[1]);
  for (const m of s.matchAll(/([\w$]+)\s*=>/g)) has.add(m[1]);
  for (const m of s.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
    const name = m[1];
    if (KNOWN.has(name) || has.has(name)) continue;
    if (/^[\w$]+\s*\([^()]*\)\s*\{/.test(s.slice(m.index, m.index + 200))) continue;   // a method written short
    bad++; has.add(name);
    console.log(f + ': ' + name + '() is called and is not anywhere in the file');
  }
}
console.log(bad ? bad + ' missing' : 'every function that is called exists');
process.exit(bad ? 1 : 0);
