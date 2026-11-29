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
const secure = r => { if (r.status >= 300 && r.status < 400) return r; const o = new Response(r.body, r); for (const k in SEC) if (!o.headers.has(k)) o.headers.set(k, SEC[k]); return o; };
export default {
  async fetch(req, env) { return secure(await route(req, env)); }
};
async function route(req, env) {
    const u = new URL(req.url);
    // one address for search engines: www and plain http go to https://sijalwar.com
    if ((u.hostname === 'www.sijalwar.com' || u.protocol === 'http:') && !u.hostname.endsWith('.workers.dev') && u.hostname !== 'localhost') return Response.redirect('https://sijalwar.com' + u.pathname + u.search, 301);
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
    if (u.pathname.startsWith('/api/')) return json({ ok: false, why: 'nope' }, 404);
    return env.ASSETS.fetch(req);
}
