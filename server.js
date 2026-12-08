// Pennant Maker server: serves the app and proxies logo/data lookups so images from
// ESPN / TheSportsDB / Wikipedia / Wikimedia / Logopedia / pasted links can be exported (no CORS issues).
// Nothing fetched through the proxy is written to disk.
//
// Safe to run on a public domain:
//  - data (JSON/HTML) is only fetched from a short list of known lookup services;
//  - any other site may only return images, up to MAX_BYTES;
//  - private / local network addresses are refused (no reaching into the host's network);
//  - only this app's own pages may use the proxy (browser Sec-Fetch-Site check);
//  - each visitor is rate-limited.
// Environment: PORT (default 5178), HOST (default 127.0.0.1; use 0.0.0.0 on a server).
const http = require('http');
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');

const ROOT = path.join(__dirname, 'app');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.csv': 'text/csv', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};
// Lookup services the app reads data from (any content type allowed).
const DATA_HOSTS = new Set([
  'site.api.espn.com', 'sports.core.api.espn.com', 'www.thesportsdb.com',
  'commons.wikimedia.org', 'en.wikipedia.org', 'www.wikidata.org', 'logos.fandom.com',
]);
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const RATE = { windowMs: 60_000, max: Number(process.env.PROXY_RATE_PER_MIN) || 240 };
// Caps for the whole server, whoever is asking: protects memory and the lookup services' goodwill
// even if someone fakes many different visitors.
const GLOBAL = { perMin: Number(process.env.PROXY_GLOBAL_PER_MIN) || 6000, inflight: Number(process.env.PROXY_MAX_INFLIGHT) || 32, maxVisitors: 20000 };

// ---------- safety helpers ----------
// Addresses the proxy must never reach. Node's BlockList also matches IPv4 written in IPv6 form
// (::ffff:127.0.0.1), and the IPv6 ranges below cover the other ways of tunnelling to an IPv4 address.
const BLOCKED = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3]]) BLOCKED.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::', 96], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 32], ['2001:db8::', 32],
  ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]]) BLOCKED.addSubnet(a, p, 'ipv6');
function isPrivateIp(ip) {
  const fam = net.isIP(ip);
  return !fam || BLOCKED.check(ip, fam === 4 ? 'ipv4' : 'ipv6');
}
async function assertPublic(u) {
  if (!/^https?:$/.test(u.protocol)) throw Object.assign(new Error('only http(s) links'), { code: 400 });
  if (u.port && !['80', '443'].includes(u.port)) throw Object.assign(new Error('port not allowed'), { code: 400 });
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw Object.assign(new Error('address not allowed'), { code: 403 });
}
// Who is asking. pennantmaker.com sits behind Cloudflare, which sets CF-Connecting-IP to the real visitor.
// Otherwise use the last X-Forwarded-For entry: the one our own host added, not one the visitor typed.
function clientIp(req) {
  const cf = String(req.headers['cf-connecting-ip'] || '').trim();
  if (net.isIP(cf)) return cf;
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return xff[xff.length - 1] || req.socket.remoteAddress || '?';
}
const hits = new Map();
const totals = { start: 0, n: 0, inflight: 0 };
function rateLimited(req) {
  const now = Date.now();
  if (now - totals.start > RATE.windowMs) { totals.start = now; totals.n = 0; }
  if (++totals.n > GLOBAL.perMin) return true;
  const ip = clientIp(req);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start > RATE.windowMs) hits.delete(k);
  if (!hits.has(ip) && hits.size >= GLOBAL.maxVisitors) return true; // flood of made-up visitors: don't grow memory
  const h = hits.get(ip) || { start: now, n: 0 };
  if (now - h.start > RATE.windowMs) { h.start = now; h.n = 0; }
  h.n++; hits.set(ip, h);
  return h.n > RATE.max;
}

async function proxy(req, res, target) {
  const fail = (code, msg) => { res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(msg); };
  // only this app's own pages (browsers send Sec-Fetch-Site; the desktop app is same-origin too)
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return fail(403, 'proxy is only for this app');
  if (rateLimited(req)) return fail(429, 'too many requests, slow down');
  if (totals.inflight >= GLOBAL.inflight) return fail(503, 'busy, try again in a moment');
  let u;
  try { u = new URL(target); } catch { return fail(400, 'bad url'); }
  totals.inflight++;
  try {
    // follow redirects by hand so every hop is checked
    let r;
    for (let hop = 0; ; hop++) {
      await assertPublic(u);
      r = await fetch(u, { headers: { 'User-Agent': /(^|\.)(wikipedia|wikimedia|wikidata)\.org$/.test(u.hostname) ? 'PennantMaker/1.0 (+https://pennantmaker.com)' : 'PennantMaker/1.0' }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
        if (hop >= MAX_REDIRECTS) return fail(508, 'too many redirects');
        u = new URL(r.headers.get('location'), u); continue;
      }
      break;
    }
    const type = r.headers.get('content-type') || 'application/octet-stream';
    if (!DATA_HOSTS.has(u.hostname) && !/^image\//i.test(type)) return fail(415, 'that link is not an image');
    const len = Number(r.headers.get('content-length') || 0);
    if (len > MAX_BYTES) return fail(413, 'file too large');
    const chunks = []; let size = 0;
    for await (const c of r.body) { size += c.length; if (size > MAX_BYTES) return fail(413, 'file too large'); chunks.push(c); }
    res.writeHead(r.status, {
      'Content-Type': type, 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff',
      // Fetched files come from other sites. If someone opens one directly (an SVG with a script in it, say),
      // the browser treats it as a locked-down sandbox, not as a page of pennantmaker.com.
      'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    res.end(Buffer.concat(chunks));
  } catch (e) {
    if (!res.headersSent) fail(e.code && Number.isInteger(e.code) ? e.code : 502, 'fetch failed: ' + e.message);
  } finally {
    totals.inflight--;
  }
}

// One bad request must never take the whole site down: anything unexpected becomes a 500 for that request only.
function guarded(handler) {
  const oops = (res, e) => { console.error(e); if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end(); };
  return (req, res) => {
    try { const p = handler(req, res); if (p && p.catch) p.catch((e) => oops(res, e)); } catch (e) { oops(res, e); }
  };
}

function start(port = 5178, host = '127.0.0.1') {
  const server = http.createServer(guarded((req, res) => {
    let url;
    try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400, { 'Content-Type': 'text/plain' }); return res.end('bad request'); }
    if (url.pathname === '/proxy') return proxy(req, res, url.searchParams.get('url') || '');
    if (url.pathname === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
    if (p === '/') p = '/index.html';
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT + path.sep) || path.basename(file).startsWith('_')) { res.writeHead(404); return res.end('not found'); }
    // big data files (the school list) ship with a pre-compressed .gz copy; send it to browsers that take gzip
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && fs.existsSync(file + '.gz');
    fs.readFile(gz ? file + '.gz' : file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      const ext = path.extname(file);
      res.writeHead(200, {
        'Content-Type': TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ['.html', '.js', '.css', '.webmanifest'].includes(ext) ? 'no-cache' : 'public, max-age=3600', // code always fresh after a deploy
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
        // other sites may not show the app inside a frame (stops click-tricking people into buttons)
        ...(ext === '.html' ? { 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "frame-ancestors 'self'" } : {}),
        ...(gz ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
      });
      res.end(data);
    });
  }));
  return new Promise((resolve) => server.listen(port, host, () => resolve(server)));
}

module.exports = { start };

if (require.main === module) {
  const port = Number(process.env.PORT) || 5178;
  const host = process.env.HOST || '127.0.0.1';
  start(port, host).then(() => console.log(`Pennant Maker running at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
}
