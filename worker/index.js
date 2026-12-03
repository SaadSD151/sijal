// Sijal's small server on Cloudflare: serves the game and unlocks the Season Zero pass after a real PayPal payment.
// Secrets (set in Cloudflare → the "sijal" worker → Settings → Variables and Secrets, never in this file):
//   PAYPAL_CLIENT_ID, PAYPAL_SECRET  – from a PayPal REST app (developer.paypal.com)
//   PAYPAL_ENV                       – "sandbox" while testing, "live" for real money
//   FIREBASE_DB_SECRET               – Firebase → Project settings → Service accounts → Database secrets
const DB = 'https://sijal-fa367-default-rtdb.firebaseio.com';
const FB_KEY = 'AIzaSyABuacot7I8S6r-7bsTHbYgMWhQC7OHXi4';
const PRICE = 3; // the pass, in US dollars

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const ppBase = env => env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

async function ppToken(env) {
  const r = await fetch(ppBase(env) + '/v1/oauth2/token', { method: 'POST', headers: { authorization: 'Basic ' + btoa(env.PAYPAL_CLIENT_ID + ':' + env.PAYPAL_SECRET), 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
  const j = await r.json(); if (!j.access_token) throw new Error('paypal auth'); return j.access_token;
}
// who is asking: Firebase checks the player's sign-in token and tells us the account id
async function whoIs(idToken) {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FB_KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }) });
  const j = await r.json(); return j && j.users && j.users[0] ? j.users[0].localId : null;
}
const db = (env, path, init) => fetch(DB + path + '.json?auth=' + encodeURIComponent(env.FIREBASE_DB_SECRET), init).then(r => r.ok ? r.json() : Promise.reject(new Error('db ' + r.status)));
// banned accounts (set by the owner in the game's panel) can't buy or pay for anything
const banned = (env, uid) => db(env, '/bans/' + uid).then(b => !!b).catch(() => false);

// the game asks: this order is paid, please unlock my pass
export async function claimPass(env, body) {
  const order = String(body.order || ''), tok = String(body.tok || '');
  if (!/^[A-Z0-9]{8,40}$/.test(order) || !tok) return json({ ok: false, why: 'bad' }, 400);
  const uid = await whoIs(tok); if (!uid) return json({ ok: false, why: 'auth' }, 401);
  const used = await db(env, '/paid/' + order); if (used) return json({ ok: used === uid, why: used === uid ? 'done' : 'used' }, used === uid ? 200 : 409);
  const at = await ppToken(env), H = { authorization: 'Bearer ' + at, 'content-type': 'application/json' };
  let o = await (await fetch(ppBase(env) + '/v2/checkout/orders/' + order, { headers: H })).json();
  // approved by the buyer but not collected yet: collect it now (once; PayPal refuses a second capture)
  if (o && o.status === 'APPROVED') o = await (await fetch(ppBase(env) + '/v2/checkout/orders/' + order + '/capture', { method: 'POST', headers: H, body: '{}' })).json();
  const pu = o && o.purchase_units && o.purchase_units[0], cap = pu && pu.payments && pu.payments.captures && pu.payments.captures[0];
  // the order must be completed, captured, for the full price in dollars, and made for this very account
  if (!o || o.status !== 'COMPLETED' || !cap || cap.status !== 'COMPLETED') return json({ ok: false, why: 'unpaid' }, 402);
  if (cap.amount.currency_code !== 'USD' || +cap.amount.value < PRICE - 0.001) return json({ ok: false, why: 'amount' }, 402);
  // after a capture PayPal puts the account id on the capture itself, otherwise on the purchase unit
  if ((pu.custom_id || cap.custom_id) !== uid) return json({ ok: false, why: 'owner' }, 403);
  await db(env, '/paid/' + order, { method: 'PUT', body: JSON.stringify(uid) });
  await db(env, '/grants/' + uid, { method: 'PUT', body: JSON.stringify({ by: 'paypal', order, ts: { '.sv': 'timestamp' } }) });
  await db(env, '/pass/' + uid, { method: 'PUT', body: JSON.stringify(20) }).catch(() => 0);
  return json({ ok: true });
}

// the game asks for an order: the price and the account it is for are set here, never by the browser
export async function makeOrder(env, body) {
  const uid = await whoIs(String(body.tok || '')); if (!uid) return json({ ok: false, why: 'auth' }, 401); if (await banned(env, uid)) return json({ ok: false, why: 'banned' }, 403);
  const at = await ppToken(env);
  const r = await fetch(ppBase(env) + '/v2/checkout/orders', { method: 'POST', headers: { authorization: 'Bearer ' + at, 'content-type': 'application/json' },
    body: JSON.stringify({ intent: 'CAPTURE', purchase_units: [{ amount: { currency_code: 'USD', value: PRICE.toFixed(2) }, custom_id: uid, description: 'Sijal - Season Zero pass' }] }) });
  const j = await r.json(); return j && j.id ? json({ ok: true, id: j.id }) : json({ ok: false, why: 'paypal' }, 502);
}

// ── gems (جواهر), the store's currency: bought with PayPal; only this server writes a player's balance (gems/<uid>) ──
// fixed packs give a bonus; any other whole amount from $1 to $100 gives 100 gems a dollar
const GEM_PACKS = { 5: 500, 10: 1050, 20: 2300, 50: 6300, 100: 15800 };
export const gemsFor = usd => Math.max(GEM_PACKS[usd] || 0, usd * 100);
const okUsd = v => Number.isInteger(v) && v >= 1 && v <= 100;
export async function gemOrder(env, body) {
  const usd = +body.usd; if (!okUsd(usd)) return json({ ok: false, why: 'amount' }, 400);
  const uid = await whoIs(String(body.tok || '')); if (!uid) return json({ ok: false, why: 'auth' }, 401); if (await banned(env, uid)) return json({ ok: false, why: 'banned' }, 403);
  const at = await ppToken(env);
  const r = await fetch(ppBase(env) + '/v2/checkout/orders', { method: 'POST', headers: { authorization: 'Bearer ' + at, 'content-type': 'application/json' },
    body: JSON.stringify({ intent: 'CAPTURE', purchase_units: [{ amount: { currency_code: 'USD', value: usd.toFixed(2) }, custom_id: uid, description: 'Sijal - ' + gemsFor(usd) + ' gems' }] }) });
  const j = await r.json(); return j && j.id ? json({ ok: true, id: j.id }) : json({ ok: false, why: 'paypal' }, 502);
}
export async function gemClaim(env, body) {
  const order = String(body.order || ''), tok = String(body.tok || '');
  if (!/^[A-Z0-9]{8,40}$/.test(order) || !tok) return json({ ok: false, why: 'bad' }, 400);
  const uid = await whoIs(tok); if (!uid) return json({ ok: false, why: 'auth' }, 401);
  const used = await db(env, '/paid/' + order); if (used) return json({ ok: used === uid, why: used === uid ? 'done' : 'used' }, used === uid ? 200 : 409);
  const at = await ppToken(env), H = { authorization: 'Bearer ' + at, 'content-type': 'application/json' };
  let o = await (await fetch(ppBase(env) + '/v2/checkout/orders/' + order, { headers: H })).json();
  if (o && o.status === 'APPROVED') o = await (await fetch(ppBase(env) + '/v2/checkout/orders/' + order + '/capture', { method: 'POST', headers: H, body: '{}' })).json();
  const pu = o && o.purchase_units && o.purchase_units[0], cap = pu && pu.payments && pu.payments.captures && pu.payments.captures[0];
  if (!o || o.status !== 'COMPLETED' || !cap || cap.status !== 'COMPLETED') return json({ ok: false, why: 'unpaid' }, 402);
  const usd = Math.round(+cap.amount.value);
  if (cap.amount.currency_code !== 'USD' || !okUsd(usd) || Math.abs(+cap.amount.value - usd) > 0.001) return json({ ok: false, why: 'amount' }, 402);
  if ((pu.custom_id || cap.custom_id) !== uid) return json({ ok: false, why: 'owner' }, 403);
  const n = gemsFor(usd);
  await db(env, '/paid/' + order, { method: 'PUT', body: JSON.stringify(uid) });
  await db(env, '/gems/' + uid, { method: 'PUT', body: JSON.stringify({ '.sv': { increment: n } }) });
  await db(env, '/gemlog/' + uid + '/' + order, { method: 'PUT', body: JSON.stringify({ usd, n, ts: { '.sv': 'timestamp' } }) });
  return json({ ok: true, n });
}

// spending gems: the price list lives here; the balance changes only if nobody else changed it in between (ETag)
// the premium skins sell for a limited time (20 days from launch) unless the owner sets another end
const SHOP_UNTIL = Date.UTC(2026, 11, 18, 21);
const SHOP = { lux_gold: 300, lux_night: 300, pf_emperor: 100, pf_shadow: 100 };
export async function buyItem(env, body) {
  const item = String(body.item || ''); if (!SHOP[item]) return json({ ok: false, why: 'item' }, 400);
  // the owner can change a price or take an item off sale from the owner panel (shop/<item> = {p, off})
  const cfg = await db(env, '/shop/' + item).catch(() => null), until = cfg && Number.isFinite(cfg.until) ? cfg.until : SHOP_UNTIL;
  if ((cfg && cfg.off) || Date.now() > until) return json({ ok: false, why: 'off' }, 409);
  const price = cfg && Number.isInteger(cfg.p) && cfg.p > 0 ? cfg.p : SHOP[item];
  const uid = await whoIs(String(body.tok || '')); if (!uid) return json({ ok: false, why: 'auth' }, 401); if (await banned(env, uid)) return json({ ok: false, why: 'banned' }, 403);
  const own = await db(env, '/owned/' + uid + '/' + item); if (own) return json({ ok: true, why: 'owned', gems: (await db(env, '/gems/' + uid)) | 0 });
  const url = DB + '/gems/' + uid + '.json?auth=' + encodeURIComponent(env.FIREBASE_DB_SECRET);
  for (let k = 0; k < 3; k++) {
    const r = await fetch(url, { headers: { 'X-Firebase-ETag': 'true' } }), tag = r.headers.get('ETag'), have = (await r.json()) | 0;
    if (have < price) return json({ ok: false, why: 'poor', gems: have }, 402);
    const w = await fetch(url, { method: 'PUT', headers: { 'if-match': tag }, body: JSON.stringify(have - price) });
    if (w.ok) { await spent(env, uid, cost); await db(env, '/owned/' + uid + '/' + item, { method: 'PUT', body: JSON.stringify({ '.sv': 'timestamp' }) }); return json({ ok: true, gems: have - price }); }
    if (w.status !== 412) break;
  }
  return json({ ok: false, why: 'busy' }, 409);
}

// spending coins: the balance lives in users/<uid>/xp; the server checks it, takes the price and records the item
export async function buyWithCoins(env, body) {
  const item = String(body.item || ''); if (!SHOP[item]) return json({ ok: false, why: 'item' }, 400);
  const uid = await whoIs(String(body.tok || '')); if (!uid) return json({ ok: false, why: 'auth' }, 401); if (await banned(env, uid)) return json({ ok: false, why: 'banned' }, 403);
  const cfg = await db(env, '/shop/' + item).catch(() => null), until = cfg && Number.isFinite(cfg.until) ? cfg.until : SHOP_UNTIL;
  if ((cfg && cfg.off) || Date.now() > until) return json({ ok: false, why: 'off' }, 409);
  const cost = (cfg && Number.isInteger(cfg.p) && cfg.p > 0 ? cfg.p : SHOP[item]) * COIN_RATE;
  if (await db(env, '/owned/' + uid + '/' + item)) return json({ ok: true, why: 'owned' });
  const url = DB + '/users/' + uid + '/xp.json?auth=' + encodeURIComponent(env.FIREBASE_DB_SECRET);
  for (let k = 0; k < 3; k++) {
    const r = await fetch(url, { headers: { 'X-Firebase-ETag': 'true' } }), tag = r.headers.get('ETag'), have = (await r.json()) | 0;
    if (have < cost) return json({ ok: false, why: 'poor', coins: have }, 402);
    const w = await fetch(url, { method: 'PUT', headers: { 'if-match': tag }, body: JSON.stringify(have - cost) });
    if (w.ok) { await db(env, '/owned/' + uid + '/' + item, { method: 'PUT', body: JSON.stringify({ '.sv': 'timestamp' }) }); await db(env, '/coinlog/' + uid + '/' + Date.now(), { method: 'PUT', body: JSON.stringify({ item, cost }) }).catch(() => 0); return json({ ok: true, coins: have - cost }); }
    if (w.status !== 412) break;
  }
  return json({ ok: false, why: 'busy' }, 409);
}
const COIN_RATE = 100;
// coins that were spent still count toward the player's level
const spent = (env, uid, cost) => db(env, '/users/' + uid, { method: 'PATCH', body: JSON.stringify({ xs: { '.sv': { increment: cost } } }) }).catch(() => 0);

// ── Season Zero pass: the tier lives in pass/<uid>, which only this server writes ──
const PASS_N = 20, PASS_AT = 10000, PASS_STEP = 1000;
// the current tier (-1 = not opened); the first time, old progress is carried over once, and a gift or PayPal purchase opens every tier
async function passTier(env, uid) {
  let n = await db(env, '/pass/' + uid).catch(() => null);
  const gift = await db(env, '/grants/' + uid).catch(() => null);
  if (!Number.isInteger(n)) { const old = await db(env, '/users/' + uid + '/pt').catch(() => null); n = Number.isInteger(old) ? Math.max(-1, Math.min(PASS_N, old)) : -1; await db(env, '/pass/' + uid, { method: 'PUT', body: JSON.stringify(n) }); }
  if (gift && n < PASS_N) { n = PASS_N; await db(env, '/pass/' + uid, { method: 'PUT', body: JSON.stringify(n) }); }
  return { n, gift: !!gift };
}
// one-time repair: store items bought with coins before the fix went live were not counted as spent, so the buyer's level dropped
const XS_FIX_BEFORE = 1795982098000 + 90000;
async function fixSpent(env, uid) {
  if (await db(env, '/fixxs/' + uid).catch(() => 1) != null) return 0;
  const log = await db(env, '/coinlog/' + uid).catch(() => null) || {};
  let add = 0; for (const k in log) if (+k < XS_FIX_BEFORE && log[k] && !String(log[k].item).startsWith('pass')) add += log[k].cost | 0;
  if (add) await spent(env, uid, add);
  await db(env, '/fixxs/' + uid, { method: 'PUT', body: JSON.stringify(add) });
  return add;
}
export async function passGet(env, body) {
  const uid = await whoIs(String(body.tok || '')); if (!uid) return json({ ok: false, why: 'auth' }, 401);
  const fixed = await fixSpent(env, uid).catch(() => 0);
  let { n, gift } = await passTier(env, uid);
  // a guest who just made an account brings the pass they opened as a guest
  const g = body.gtok ? await whoIs(String(body.gtok)) : null;
  if (g && g !== uid) { const gn = await db(env, '/pass/' + g).catch(() => null); if (Number.isInteger(gn) && gn > n) { n = Math.min(PASS_N, gn); await db(env, '/pass/' + uid, { method: 'PUT', body: JSON.stringify(n) }); } await db(env, '/pass/' + g, { method: 'DELETE' }).catch(() => 0); }
  return json({ ok: true, tier: n, gift, fixed });
}
export async function passBuy(env, body) {
  const uid = await whoIs(String(body.tok || '')); if (!uid) return json({ ok: false, why: 'auth' }, 401); if (await banned(env, uid)) return json({ ok: false, why: 'banned' }, 403);
  const { n } = await passTier(env, uid); if (n >= PASS_N) return json({ ok: true, tier: n, why: 'full' });
  const cost = n < 0 ? PASS_AT : PASS_STEP, url = DB + '/users/' + uid + '/xp.json?auth=' + encodeURIComponent(env.FIREBASE_DB_SECRET);
  for (let k = 0; k < 3; k++) {
    const r = await fetch(url, { headers: { 'X-Firebase-ETag': 'true' } }), tag = r.headers.get('ETag'), have = (await r.json()) | 0;
    if (have < cost) return json({ ok: false, why: 'poor', coins: have }, 402);
    const w = await fetch(url, { method: 'PUT', headers: { 'if-match': tag }, body: JSON.stringify(have - cost) });
    if (w.ok) { await spent(env, uid, cost); await db(env, '/pass/' + uid, { method: 'PUT', body: JSON.stringify(n + 1) }); await db(env, '/coinlog/' + uid + '/' + Date.now(), { method: 'PUT', body: JSON.stringify({ item: 'pass' + (n + 1), cost }) }).catch(() => 0); return json({ ok: true, tier: n + 1, coins: have - cost }); }
    if (w.status !== 412) break;
  }
  return json({ ok: false, why: 'busy' }, 409);
}

// the same security headers as dist/site/_headers, for the answers this worker gives itself
const SEC = { 'strict-transport-security': 'max-age=31536000; includeSubDomains', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'", 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=(), geolocation=(), payment=(self "https://www.paypal.com"), usb=()', 'cross-origin-opener-policy': 'same-origin-allow-popups' };
const secure = r => { if ((r.status >= 300 && r.status < 400) || r.status === 101 || r.webSocket) return r; const o = new Response(r.body, r); for (const k in SEC) if (!o.headers.has(k)) o.headers.set(k, SEC[k]); return o; };
export default {
  async fetch(req, env) { return secure(await route(req, env)); }
};
async function route(req, env) {
    const u = new URL(req.url);
    // one address for search engines: www and plain http go to https://sijalwar.com
    if ((u.hostname === 'www.sijalwar.com' || u.protocol === 'http:') && !u.hostname.endsWith('.workers.dev') && u.hostname !== 'localhost') return Response.redirect('https://sijalwar.com' + u.pathname + u.search, 301);
    // short links for each place the game is shared, so the owner's stats can tell them apart: sijalwar.com/tt -> /?r=tt
    { const m = /^\/(tt|sc|ig|yt|x|wa|tg|dc|fb|cg|pk)\/?$/.exec(u.pathname); if (m) return Response.redirect('https://sijalwar.com/?r=' + m[1], 302); }
    if (u.pathname === '/api/pay-config') return json({ clientId: env.PAYPAL_CLIENT_ID || '', env: env.PAYPAL_ENV || 'sandbox', price: PRICE });
    if (u.pathname === '/api/order' && req.method === 'POST') {
      if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET) return json({ ok: false, why: 'setup' }, 503);
      try { return await makeOrder(env, await req.json()); } catch (e) { return json({ ok: false, why: 'error' }, 500); }
    }
    if (u.pathname === '/api/pass' && req.method === 'POST') {
      if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET || !env.FIREBASE_DB_SECRET) return json({ ok: false, why: 'setup' }, 503);
      try { return await claimPass(env, await req.json()); } catch (e) { return json({ ok: false, why: 'error' }, 500); }
    }
    if ((u.pathname === '/api/pass-get' || u.pathname === '/api/pass-buy') && req.method === 'POST') {
      if (!env.FIREBASE_DB_SECRET) return json({ ok: false, why: 'setup' }, 503);
      try { const b = await req.json(); return await (u.pathname === '/api/pass-get' ? passGet(env, b) : passBuy(env, b)); } catch (e) { return json({ ok: false, why: 'error' }, 500); }
    }
    if (u.pathname === '/api/buy-coins' && req.method === 'POST') {
      if (!env.FIREBASE_DB_SECRET) return json({ ok: false, why: 'setup' }, 503);
      try { return await buyWithCoins(env, await req.json()); } catch (e) { return json({ ok: false, why: 'error' }, 500); }
    }
    if (u.pathname === '/api/buy' && req.method === 'POST') {
      if (!env.FIREBASE_DB_SECRET) return json({ ok: false, why: 'setup' }, 503);
      try { return await buyItem(env, await req.json()); } catch (e) { return json({ ok: false, why: 'error' }, 500); }
    }
    if ((u.pathname === '/api/gem-order' || u.pathname === '/api/gem-claim') && req.method === 'POST') {
      if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_SECRET || (u.pathname === '/api/gem-claim' && !env.FIREBASE_DB_SECRET)) return json({ ok: false, why: 'setup' }, 503);
      try { const b = await req.json(); return await (u.pathname === '/api/gem-order' ? gemOrder(env, b) : gemClaim(env, b)); } catch (e) { return json({ ok: false, why: 'error' }, 500); }
    }
    // a public game: the player's socket goes to that game's room (one room per game and per game version); a plain GET reads how many joined
    if (u.pathname === '/api/pub') {
      if (!env.GAME) return json({ ok: false, why: 'setup' }, 503);
      const kind = pubKind(u.searchParams.get('kind')), slot = Math.floor(+u.searchParams.get('slot')), every = kind === 'b' ? BIG_EVERY : kind === 'q' ? Q_EVERY : PUB_EVERY, now = Math.floor(Date.now() / every), v = String(u.searchParams.get('v') || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
      if (!(slot >= now - 1 && slot <= now + 2) || !v) return json({ ok: false, why: 'slot' }, 400);
      // most players are in the Gulf: ask Cloudflare to create each game's room in the Middle East (a hint it follows when it can)
      const res = await env.GAME.get(env.GAME.idFromName(kind + slot + ':' + v), { locationHint: 'me' }).fetch(req);
      // the CrazyGames copy of the game asks for the counts from its own address
      if (res.webSocket || res.status === 101) return res;
      const o = new Response(res.body, res); o.headers.set('access-control-allow-origin', '*'); return o;
    }
    if ((u.pathname === '/api/invite' || u.pathname === '/api/inv-me') && req.method === 'POST') {
      if (!env.FIREBASE_DB_SECRET) return json({ ok: false, why: 'setup' }, 503);
      try { const b = await req.json(); return await (u.pathname === '/api/invite' ? inviteDone(env, b) : invMe(env, b)); } catch (e) { return json({ ok: false, why: 'error' }, 500); }
    }
    if (u.pathname.startsWith('/api/')) return json({ ok: false, why: 'nope' }, 404);
    return env.ASSETS.fetch(req);
}

// ── public games: one Durable Object per game; it plays the host's part for every player ──
// The schedule comes from the clock (the game's src/net.js has the same function to list upcoming games):
//  small games ('s'): a new one every 2 minutes, open for 2 minutes, 10 to 30 players, a random real-world region
//  the big battle ('b'): every 20 minutes, open for 5 minutes, 50 players on the whole world map
const PUB_EVERY = 120000, BIG_EVERY = 1200000, BIG_OPEN = 300000, Q_EVERY = 180000;
// the 5-minute battle uses the generated world shapes only: the real-world maps have a fixed, bigger size
const Q_TYPES = ['continents', 'pangaea', 'islands', 'inner', 'twin', 'shores', 'crescent', 'straits', 'lakes'], qType = k => Q_TYPES[pubHash(k, 0x51ed270b) % Q_TYPES.length];
const pubKind = k => k === 'b' || k === 'q' ? k : 's';
const PUB_TYPES = ['europe', 'asia', 'africa', 'namerica', 'samerica', 'arab'];
const PUB_SIZES = [[420, 264], [540, 340], [680, 428], [840, 528]];
// (hashing uses 32-bit multiplies: a plain multiply of the slot number loses its low bits and made every game alike)
const pubHash = (k, salt) => { let h = Math.imul(k | 0, 2654435761) ^ salt; h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return h >>> 0; };
// each small game starts at a random moment inside its 2-minute step, and opens when the one before it starts (so lobbies last 1 to 3 minutes and never open together)
const pubStart = k => k * PUB_EVERY + pubHash(k, 0x2545f491) % 60000, qStart = k => k * Q_EVERY + pubHash(k, 0x7f4a7c15) % 60000;
// maps: every 6 games go through all 6 regions in a shuffled order, and a group never starts with the map the last one ended on
function pubPerm(b) { let h = pubHash(b, 0x1b873593); const r = () => (h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0) / 4294967296, a = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function pubType(slot) { const b = Math.floor(slot / 6), a = pubPerm(b); if (a[0] === pubPerm(b - 1)[5]) [a[0], a[1]] = [a[1], a[0]]; return PUB_TYPES[a[slot - b * 6]]; }
function pubCfg(kind, slot) {
  const h = pubHash(slot, kind === 'b' ? 0x6b43a9b5 : 0);
  if (kind === 'b') { const at = slot * BIG_EVERY + 45000; return { kind, slot, big: true, maxP: 50, type: 'world', size: 2, bots: 60, seed: h & 0x7fffffff, startAt: at, openAt: at - BIG_OPEN }; }
  // the 5-minute battle: a small map, the clock and the faster pace live in the game itself (opt.rush)
  if (kind === 'q') { const hq = pubHash(slot, 0x3c6ef372); return { kind, slot, big: false, rush: true, maxP: 10, type: qType(slot), size: 0, bots: 14, seed: hq & 0x7fffffff, startAt: qStart(slot), openAt: qStart(slot - 1) }; }
  return { kind, slot, big: false, maxP: 10 + (h % 5) * 5, type: pubType(slot), size: 2, bots: 25, seed: h & 0x7fffffff, startAt: pubStart(slot), openAt: pubStart(slot - 1) };
}
// lobby companions: bots with player-style names that join while the countdown runs (10 to 16 per game),
// then take the field as bot realms under those same names
// player-style names, built from parts in many patterns (thousands of possibilities), so the same names rarely come back
const AR_NAMES = ['فهد', 'سلطان', 'نواف', 'تركي', 'خالد', 'بدر', 'مشعل', 'ناصر', 'فيصل', 'عبدالله', 'محمد', 'سعود', 'ماجد', 'راكان', 'عبدالعزيز', 'يزيد', 'زياد', 'حمد', 'سامي', 'عمر', 'علي', 'يوسف', 'مازن', 'ريان', 'هشام', 'وليد', 'طلال', 'منصور', 'سلمان', 'بندر', 'نايف', 'متعب', 'عادل', 'جاسم', 'حمود', 'غازي', 'مساعد', 'ثامر', 'عزام', 'هادي', 'صالح', 'إبراهيم', 'أنس', 'معاذ', 'باسل', 'مهند', 'رائد', 'شادي', 'فارس', 'عمار', 'إياد', 'سيف', 'ليث', 'تميم', 'قصي', 'مشاري', 'دحيم', 'عزوز', 'حمدان', 'جراح'];
const AR_BEAST = ['ذيب', 'صقر', 'ليث', 'نمر', 'شاهين', 'عقاب', 'أسد', 'فهد', 'برق', 'رعد', 'سهم', 'سيف', 'جمر', 'إعصار', 'بركان', 'شبح', 'فارس', 'قناص', 'زعيم', 'وحش'];
const AR_PLACE = ['نجد', 'الشمال', 'الجنوب', 'الصحراء', 'الحجاز', 'الشرقية', 'الديرة', 'البر', 'الليل', 'الفجر', 'العرب', 'الجزيرة', 'طويق', 'الربع الخالي', 'القصيم', 'الخليج', 'الوادي', 'الجبل', 'الرياض', 'المعركة'];
const EN_ADJ = ['Dark', 'Silent', 'Red', 'Black', 'Iron', 'Wild', 'Mad', 'Lone', 'Crazy', 'Royal', 'Desert', 'Night', 'Storm', 'Ghost', 'Shadow', 'Golden', 'Frozen', 'Savage', 'Swift', 'Grim', 'Lucky', 'Toxic', 'Hidden', 'Brave'];
const EN_NOUN = ['Wolf', 'Falcon', 'Hawk', 'Tiger', 'Viper', 'King', 'Knight', 'Sniper', 'Hunter', 'Rider', 'Lion', 'Eagle', 'Fox', 'Blade', 'Titan', 'Raven', 'Cobra', 'Phantom', 'Warrior', 'Sultan', 'Nomad', 'Ranger', 'Reaper', 'Dragon', 'Scorpion', 'Jaguar', 'Spartan', 'Legend', 'Storm', 'Ace'];
// the CrazyGames copy of the game has its own rooms (its version ends in 'cg'): players from everywhere, so names from everywhere, a few Arabic
const AR_LATIN = ['Fahad', 'Sultan', 'Nawaf', 'Turki', 'Khalid', 'Badr', 'Mishal', 'Nasser', 'Faisal', 'Saud', 'Majid', 'Rakan', 'Abdullah', 'Saad', 'Ziyad', 'Hamad', 'Yazeed', 'Rayan', 'AbuFahad', 'Thamer', 'Naif', 'Bandar', 'Hazza', 'Sami'];
const W_NAMES = ['Lucas', 'Mateo', 'Leo', 'Noah', 'Liam', 'Emma', 'Mia', 'Sofia', 'Yuki', 'Hiro', 'Kenji', 'Chen', 'Wei', 'Minho', 'Ivan', 'Dmitri', 'Oleg', 'Pierre', 'Luca', 'Marco', 'Diego', 'Carlos', 'Pablo', 'Jonas', 'Finn', 'Erik', 'Lars', 'Raj', 'Arjun', 'Priya', 'Ali', 'Omar', 'Ahmed', 'Yusuf', 'Emre', 'Mehmet', 'Kofi', 'Tunde', 'Jamal', 'Malik', 'Zara', 'Lena', 'Anna', 'Nina', 'Max', 'Ben', 'Sam', 'Alex', 'Jack', 'Tom', 'Hugo', 'Felix', 'Oscar', 'Ana', 'Ines', 'Joao', 'Thiago', 'Rafael', 'Kai', 'Aiko', 'Sven', 'Mikael', 'Tariq', 'Bilal', 'Nikos', 'Stefan', 'Milan', 'Pavel', 'Jan', 'Tomas'];
function fakeNameW(r) {
  const pick = a => a[Math.floor(r() * a.length)], num = () => { const D = '0123690', n = 1 + Math.floor(r() * 3); let o = String('12369'[Math.floor(r() * 5)]); for (let i = 1; i < n; i++) o += D[Math.floor(r() * D.length)]; return o; }, k = r();
  if (k < .30) { const n = pick(W_NAMES), st = r(); return st < .45 ? n : st < .75 ? n + '_' + num() : n.toLowerCase() + num(); }
  if (k < .64) { const a = pick(EN_ADJ), n = pick(EN_NOUN), st = r(); return st < .4 ? a + n : st < .7 ? a + '_' + n : (a + n).toLowerCase() + num(); }
  if (k < .78) return pick(EN_NOUN) + (r() < .5 ? '_' : '') + num();
  if (k < .88) return (r() < .5 ? 'xX' : r() < .5 ? 'The' : 'Pro') + pick(EN_NOUN) + (r() < .5 ? '' : num());
  // Arabic names in Latin letters, so the English game shows no Arabic script
  const n = pick(AR_LATIN); return r() < .4 ? n + '_' + num() : n;
}
function fakeName(r) {
  // numbers only from digits that are not read as letters (4 5 7 8 can spell rude words), so a name never trips the filter
  const pick = a => a[Math.floor(r() * a.length)], num = () => { const D = '0123690', n = 1 + Math.floor(r() * 3); let o = String('12369'[Math.floor(r() * 5)]); for (let i = 1; i < n; i++) o += D[Math.floor(r() * D.length)]; return o; }, k = r();
  if (k < .17) return pick(AR_NAMES) + (r() < .3 ? '_' + num() : '');
  if (k < .30) return 'ابو ' + pick(AR_NAMES);
  if (k < .45) return pick(AR_BEAST) + ' ' + pick(AR_PLACE);
  if (k < .55) return pick(AR_BEAST) + ' ' + pick(AR_NAMES);
  if (k < .72) { const a = pick(EN_ADJ), n = pick(EN_NOUN), st = r(); return st < .4 ? a + n : st < .7 ? a + '_' + n : (a + n).toLowerCase() + num(); }
  if (k < .84) return pick(EN_NOUN) + (r() < .5 ? '_' : '') + num();
  if (k < .92) return (r() < .5 ? 'KSA_' : 'xX') + pick(EN_NOUN) + (r() < .5 ? '' : num());
  return pick(AR_BEAST) + num();
}
function fakeOf(cfg) { let h = (cfg.seed ^ 0x5bd1e995) >>> 0; const r = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0) >>> 8) / 16777216;
  const n = 10 + Math.floor(r() * 7), used = new Set(), out = []; while (out.length < n) { const nm = (cfg.intl ? fakeNameW : fakeName)(r).slice(0, 15); if (!used.has(nm)) { used.add(nm); out.push(nm); } }
  // when each one joins, spread over the countdown (the last ones a little before the start)
  const span = cfg.startAt - cfg.openAt; return out.map((name, i) => ({ name, at: cfg.openAt + Math.floor(span * (.05 + .85 * (i + r() * .8) / n)) })); }
const fakeNow = (cfg, real) => (cfg.fakes || (cfg.fakes = fakeOf(cfg))).filter(f => Date.now() >= f.at).slice(0, Math.max(0, cfg.maxP - 1 - (real | 0)));
// ── invite reward: a friend counts once, when they are new, came from your link and finished a whole battle ──
// site: sijalwar.com/?inv=<username> → invites/<uid> {n}; CrazyGames: SDK invite link with inv=<CrazyGames user id> → invcg/<id> {n}
const cors = r => { r.headers.set('access-control-allow-origin', '*'); return r; };
export async function inviteDone(env, body) {
  if (body.cg) {
    const me = await cgWho(String(body.cg)), by = String(body.inv || '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
    if (!me || !by || me === by) return cors(json({ ok: false, why: 'who' }, 400));
    if (await db(env, '/invdcg/' + me).catch(() => null)) return cors(json({ ok: true, why: 'done' }));
    await db(env, '/invdcg/' + me, { method: 'PUT', body: JSON.stringify(by) });
    await db(env, '/invcg/' + by, { method: 'PATCH', body: JSON.stringify({ n: { '.sv': { increment: 1 } }, t: { '.sv': 'timestamp' } }) });
    return cors(json({ ok: true }));
  }
  const inv = String(body.inv || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 16), tok = String(body.tok || '');
  if (!inv || !tok) return json({ ok: false, why: 'bad' }, 400);
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FB_KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: tok }) });
  const U = ((await r.json()) || {}).users, me = U && U[0]; if (!me) return json({ ok: false, why: 'auth' }, 401);
  const uid = me.localId;
  // a new player: the account was made in the last two weeks, and it has finished at least one battle
  if (Date.now() - (+me.createdAt || 0) > 14 * 864e5) return json({ ok: false, why: 'old' });
  const [by, done, g] = await Promise.all([db(env, '/names/' + inv), db(env, '/invd/' + uid), db(env, '/users/' + uid + '/g')].map(p => p.catch(() => null)));
  if (!by || by === uid) return json({ ok: false, why: 'who' }); if (done) return json({ ok: true, why: 'done' }); if ((g | 0) < 1) return json({ ok: false, why: 'play' });
  if (await banned(env, uid) || await banned(env, by)) return json({ ok: false, why: 'banned' }, 403);
  await db(env, '/invd/' + uid, { method: 'PUT', body: JSON.stringify(by) });
  await db(env, '/invites/' + by, { method: 'PATCH', body: JSON.stringify({ n: { '.sv': { increment: 1 } }, t: { '.sv': 'timestamp' } }) });
  return json({ ok: true });
}
// the CrazyGames copy asks who it is (its CrazyGames user id, for its invite link) and how many friends it brought
export async function invMe(env, body) {
  const id = await cgWho(String(body.cg || '')); if (!id) return cors(json({ ok: false, why: 'auth' }, 401));
  const v = await db(env, '/invcg/' + id).catch(() => null); return cors(json({ ok: true, id, n: v && v.n | 0 }));
}

// ── ranked and the weekly tournament: only this server writes them, from results that the players' screens agree on ──
// rating per account: rk/<uid> (site) or rkcg/<CrazyGames user id>, starting at 1000; the week's points: tw/<week>/<uid> or twcg/<week>/<id>
const RK0 = 1000, RK_K = 32;
// a week runs Saturday to Friday, Saudi time (UTC+3); its key is the day number of its Saturday
export const weekOf = ms => { const d = Math.floor((ms + 3 * 3600e3) / 864e5); return d - ((d + 5) % 7); };
let CGK = null;
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function cgKey() {
  if (CGK && Date.now() - CGK.at < 6 * 3600e3) return CGK.k;
  const j = await (await fetch('https://sdk.crazygames.com/publicKey.json')).json(), pem = String(j.publicKey || '');
  const k = await crypto.subtle.importKey('spki', b64u(pem.replace(/-----[^-]+-----|\s/g, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  CGK = { k, at: Date.now() }; return k;
}
// a CrazyGames user token is a JWT signed by CrazyGames: check the signature and the expiry, then read the user id
async function cgWho(tok) {
  try { const [h, p, sg] = String(tok || '').split('.'); if (!sg) return null;
    if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await cgKey(), b64u(sg), new TextEncoder().encode(h + '.' + p))) return null;
    const j = JSON.parse(new TextDecoder().decode(b64u(p))); if (j.exp && j.exp * 1000 < Date.now()) return null;
    return j.userId ? String(j.userId).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) : null; } catch (e) { return null; }
}
const cleanTxt = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);

export class GameRoom {
  constructor(state, env) { this.state = state; this.env = env; this.players = []; this.phase = 'lobby'; this.q = []; this.turn = 0; this.cfg = null; this.timer = null; this.sums = {}; }
  async fetch(req) {
    const u = new URL(req.url), slot = Math.floor(+u.searchParams.get('slot')), kind = pubKind(u.searchParams.get('kind')), ver = cleanTxt(u.searchParams.get('v'), 24);
    if (!this.cfg) { this.cfg = pubCfg(kind, slot); this.ver = ver; this.cfg.intl = /cg$/.test(ver); }
    // which Cloudflare data centre this room runs in (asked once), so we can see how far it is from players
    if (!this.colo) this.colo = fetch('https://www.cloudflare.com/cdn-cgi/trace').then(r => r.text()).then(t => (t.match(/colo=(\w+)/) || [])[1] || '?').catch(() => '?');
    if (req.headers.get('Upgrade') !== 'websocket') return new Response(JSON.stringify({ n: this.players.length + (this.phase === 'lobby' ? fakeNow(this.cfg, this.players.length).length : 0), phase: this.phase, colo: await this.colo }), { headers: { 'content-type': 'application/json' } });
    const pair = new WebSocketPair(), c = pair[0], s = pair[1]; s.accept(); this.onSock(s);
    return new Response(null, { status: 101, webSocket: c });
  }
  send(p, d) { try { p.sock.send(JSON.stringify(d)); } catch (e) { p.gone = true; } }
  all(d) { const m = JSON.stringify(d); for (const p of this.players) if (!p.gone) try { p.sock.send(m); } catch (e) { p.gone = true; } }
  lobby() { const F = fakeNow(this.cfg, this.players.length); this.nf = F.length; const list = this.players.map(p => ({ name: p.name, fac: p.fac, badge: p.badge, rk: p.rk | 0, cr: p.cr ? 1 : 0 })).concat(F.map(f => ({ name: f.name, fac: '', badge: 0 }))); this.players.forEach((p, i) => this.send(p, { t: 'lobby', room: '', players: list, you: i, pub: { startAt: this.cfg.startAt, max: this.cfg.maxP, type: this.cfg.type, big: this.cfg.big, rush: !!this.cfg.rush, realms: this.cfg.bots + this.players.length } })); }
  onSock(s) {
    let me = { sock: s, gone: false, pid: 0, n: 0, win: 0 };
    s.addEventListener('message', ev => {
      if (typeof ev.data !== 'string' || ev.data.length > 4000) return; let d; try { d = JSON.parse(ev.data); } catch (e) { return; } if (!d || typeof d !== 'object') return;
      if (d.t === 'hi') {
        if (this.players.includes(me)) return;
        if (this.phase !== 'lobby' || Date.now() > this.cfg.startAt || Date.now() < this.cfg.openAt - 5000) return this.send({ sock: s }, { t: 'started' });
        if (cleanTxt(d.v, 24) !== this.ver) return this.send({ sock: s }, { t: 'ver' });
        if (this.players.length >= this.cfg.maxP) return this.send({ sock: s }, { t: 'full' });
        Object.assign(me, { name: cleanTxt(d.name, 15) || '?', fac: cleanTxt(d.fac, 12), pat: cleanTxt(d.pat, 16), bld: cleanTxt(d.bld, 16), lux: cleanTxt(d.lux, 16), badge: d.badge ? 1 : 0, pass: d.pass ? 1 : 0 });
        this.players.push(me); this.lobby(); this.arm(); this.ident(me, d); return;
      }
      // a player whose connection dropped comes back: same place in the battle, with every frame it missed
      if (d.t === 're') { const P = this.phase === 'play' && this.players.find(p => p.tok && p.tok === String(d.tok || '')); if (!P) return this.send({ sock: s }, { t: 'gone' }); try { if (P.sock !== s) P.sock.close(); } catch (e) {} P.sock = s; P.gone = false; me = P; return this.send(P, { t: 'catch', f: this.log.slice(Math.max(0, d.n | 0)) }); }
      if (d.t === 'ping') return this.send(me, { t: 'pong', ts: d.ts });
      if ((d.t === 'out' || d.t === 'end') && this.phase === 'play' && me.pid && this.went) return this.report(me, d);
      if (d.t === 'skin' && this.phase === 'lobby') { me.pat = cleanTxt(d.pat, 16); me.bld = cleanTxt(d.bld, 16); me.lux = cleanTxt(d.lux, 16); return; }
      if (d.t === 'c' && this.phase === 'play' && me.pid && d.c && typeof d.c === 'object') {
        // at most 20 orders a second from one player
        const now = Date.now(); if (now - me.win > 1000) { me.win = now; me.n = 0; } if (++me.n > 20) return;
        if (d.c.k === 'go' || d.c.k === 'hop') return; this.q.push([me.pid, d.c]); if (d.c.k === 'spawn') me.spawned = true; return;
      }
      if (d.t === 'sum' && this.phase === 'play' && me.pid) {
        // every screen should compute the same world; if one differs, tell that player
        const k = d.k | 0, v = d.v | 0, S = this.sums; if (S[k] == null) S[k] = v; else if (S[k] !== v) this.send(me, { t: 'desync' }); delete S[k - 1000]; return;
      }
    });
    const bye = () => { if (me.sock !== s) return; me.gone = true; me.leftAt = Date.now(); if (this.phase === 'lobby') { this.players = this.players.filter(p => p !== me); this.lobby(); if (!this.players.length) this.idle(); return; } if (!this.players.some(p => !p.gone)) this.stop(); };
    s.addEventListener('close', bye); s.addEventListener('error', bye);
  }
  // start on time, even if only one player came: bots fill the rest
  arm() { if (this.startT) return; this.startT = setTimeout(() => this.start(), Math.max(0, this.cfg.startAt - Date.now()));
    this.lobT = setInterval(() => { if (this.phase !== 'lobby') return clearInterval(this.lobT); if (fakeNow(this.cfg, this.players.length).length !== this.nf) this.lobby(); }, 2000); }
  start() {
    const P = this.players.filter(p => !p.gone); if (!P.length) return this.stop(); this.players = P; this.all0 = P.slice(); this.phase = 'play';
    const c = this.cfg, real = c.type === 'world', sz = PUB_SIZES[c.size], opt = { w: sz[0], h: sz[1], seed: c.seed, type: c.type, bots: Math.max(6, c.bots - (real ? 0 : Math.floor(P.length / 2))), xpm: 1.25, minors: 'auto', diff: 1, mp: true, pub: 1, rush: c.rush ? 1 : 0,
      players: P.map(p => ({ name: p.name, fac: p.fac, pat: p.pat, bld: p.bld, lux: p.lux, badge: p.badge, pass: p.pass })), names: fakeOf(c).map(f => f.name) };
    // a fixed time to pick a capital (longer on the world map, which takes a few seconds to load); then the battle starts and anyone who did not pick gets a random spot
    const SPAWN = c.big ? 35000 : 20000;
    this.log = [];P.forEach((p, i) => { p.pid = i + 1; p.tok = crypto.randomUUID(); this.send(p, { t: 'start', opt, me: i, spawnMs: SPAWN, tok: p.tok }); });
    const t0 = Date.now(); let go = false;
    this.timer = setInterval(() => {
      if (!go) {
        if (++this.turn % 10 === 0) this.q.push([1, { k: 'hop' }]);
        if (Date.now() - t0 >= SPAWN) { go = true; this.went = true; this.q.push([1, { k: 'go' }]); }
        if (this.q.length) { const f = { t: 'f', c: this.q, r: 0 }; this.log.push(f); this.all(f); this.q = []; } return;
      }
      { const f = { t: 'f', c: this.q, r: 1 }; this.log.push(f); this.all(f); } this.q = [];
      if (Date.now() - t0 > 3 * 3600e3) this.stop();
    }, 100);
  }
  idle() { if (this.lobT) clearInterval(this.lobT); if (this.startT) clearTimeout(this.startT); this.lobT = this.startT = null; }
  // who a player is: a CrazyGames token in the CrazyGames copy, otherwise the site's sign-in token; then their rating and the crown
  async ident(me, d) {
    try {
      if (this.cfg.intl) { const id = d.cg && await cgWho(cleanTxt(d.cg, 3000)); if (id) Object.assign(me, { id, rkP: 'rkcg/' + id, twP: 'twcg' }); }
      else { const uid = d.au && await whoIs(cleanTxt(d.au, 3000)); if (uid && !await banned(this.env, uid)) Object.assign(me, { id: uid, rkP: 'rk/' + uid, twP: 'tw' }); }
      if (!me.id) return;
      const [r, ch] = await Promise.all([db(this.env, '/' + me.rkP).catch(() => null), this.champ(me.twP)]);
      const wk = weekOf(Date.now()), tw = await db(this.env, '/' + me.twP + '/' + wk + '/' + me.id).catch(() => null); me.twT = tw && tw.p | 0;
      me.rk = r && Number.isFinite(r.r) ? r.r : RK0; me.cr = ch === me.id; this.send(me, { t: 'rk', r: me.rk, id: me.id, twT: me.twT, wk }); if (this.phase === 'lobby') this.lobby();
    } catch (e) {}
  }
  // last week's winner wears the crown this week
  champ(tw) { const k = tw + (weekOf(Date.now()) - 7); this.ch = this.ch || {};
    return this.ch[k] || (this.ch[k] = db(this.env, '/' + tw + '/' + (weekOf(Date.now()) - 7), { headers: {} }).then(j => { let b = null, bp = 0; for (const [id, v] of Object.entries(j || {})) if (v && (v.p | 0) > bp) { bp = v.p | 0; b = id; } return b; }).catch(() => null)); }
  // a realm falling: trusted when it is your own, or when two screens saw it; the end: when two screens agree, or the only human reports it
  report(me, d) {
    const R = this.res || (this.res = { out: {}, ends: {}, ks: {} }), H = this.players.length;
    if (Array.isArray(d.ks)) d.ks.slice(0, H).forEach((v, i) => { v = Math.max(0, Math.min(500, v | 0)); const m = R.ks[i + 1] || (R.ks[i + 1] = {}); (m[v] || (m[v] = new Set())).add(me.pid); });
    if (d.t === 'out') { const pid = d.pid | 0; if (pid < 1 || pid > H) return; const o = R.out[pid] || (R.out[pid] = { by: new Set(), at: Date.now() }); o.by.add(me.pid); if (pid === me.pid || o.by.size >= 2) o.ok = true;
      if (H >= 2 && Object.values(R.out).filter(x => x.ok).length >= H - 1) this.rkElo(); return; }
    const al = Array.isArray(d.al) ? d.al.map(x => x | 0).filter(x => x >= 1 && x <= H).slice(0, 60) : [], key = (d.w | 0) + ':' + al.join(','), e = R.ends[key] || (R.ends[key] = new Set());
    e.add(me.pid); if (!R.endOk && (e.size >= 2 || H === 1)) { R.endOk = { w: d.w | 0, al }; this.rkElo(); this.rkTw(); }
  }
  // the players in order: alive at the end first (by land), then the fallen, the last to fall (or leave) placed highest
  rkOrder() { const R = this.res || { out: {}, ks: {} }, E = R.endOk, P = this.all0 || this.players, al = E ? E.al : [];
    const sc = p => { const i = al.indexOf(p.pid); if (i >= 0) return 1e15 - i; const o = R.out[p.pid]; if (o && o.ok) return o.at; if (p.gone && p.leftAt && !E) return p.leftAt; return E ? (o ? o.at : 0) : 1e14; };
    return P.slice().sort((a, b) => sc(b) - sc(a)); }
  kills(pid) { const R = this.res || { ks: {} }, m = R.ks[pid] || {}, H = (this.all0 || this.players).length; let b = 0; for (const [v, set] of Object.entries(m)) if ((set.size >= 2 || H === 1) && +v > b) b = +v; return b; }
  // Elo between the real players only (bots never count): each pair is a win for the one placed higher
  rkElo() { if (this.eloDone || !this.went) return; this.eloDone = true; const O = this.rkOrder(), H = O.length; if (H < 2) return;
    const job = Promise.all(O.map((p, i) => { if (!p.rkP) return null; const Rp = p.rk || RK0; let s = 0, e = 0;
      O.forEach((q, j) => { if (q === p) return; s += i < j ? 1 : 0; e += 1 / (1 + Math.pow(10, ((q.rk || RK0) - Rp) / 400)); });
      const r = Math.max(0, Math.round(Rp + RK_K * (s - e) / (H - 1))); p.rk = r; this.send(p, { t: 'rk', r });
      return db(this.env, '/' + p.rkP, { method: 'PATCH', body: JSON.stringify({ r, n: p.name, g: { '.sv': { increment: 1 } }, t: { '.sv': 'timestamp' } }) }).catch(() => 0); }));
    if (this.state.waitUntil) this.state.waitUntil(job); }
  // the week's points: a win 10, otherwise a top-3 place among 4+ real players 5, and 1 for each realm you toppled
  rkTw() { if (this.twDone || !this.went) return; this.twDone = true; const O = this.rkOrder(), H = O.length, E = (this.res || {}).endOk, wk = weekOf(Date.now());
    const job = Promise.all(O.map((p, i) => { if (!p.twP) return null; const win = E && E.w === p.pid, pts = (win ? 10 : H >= 4 && i < 3 ? 5 : 0) + this.kills(p.pid); if (pts <= 0) return null;
      p.twT = (p.twT | 0) + pts; this.send(p, { t: 'rk', tw: pts, twT: p.twT, wk });
      return db(this.env, '/' + p.twP + '/' + wk + '/' + p.id, { method: 'PATCH', body: JSON.stringify({ p: { '.sv': { increment: pts } }, w: { '.sv': { increment: win ? 1 : 0 } }, n: p.name, t: { '.sv': 'timestamp' } }) }).catch(() => 0); }));
    if (this.state.waitUntil) this.state.waitUntil(job); }
  stop() { if (this.phase === 'play' && this.went) { this.rkElo(); this.rkTw(); } if (this.lobT) clearInterval(this.lobT); if (this.timer) clearInterval(this.timer); if (this.startT) clearTimeout(this.startT); this.timer = this.startT = null; this.phase = 'over'; for (const p of this.players) try { p.sock.close(1000, 'over'); } catch (e) {} this.players = []; }
}
