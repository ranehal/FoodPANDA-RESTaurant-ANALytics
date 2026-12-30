/* GOD kit: GroceryGOD's deal tools for every store page.
   Source of truth: GroceryGOD-code/godkit/god-kit.js, copied into each repo by sync.py. Do not edit the copies.
   Usage: <script src="god-kit.js" data-store="pickaboo" defer></script> */
(() => {
'use strict';
const DAY = 864e5;
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const day = v => {
  if (v == null || v === '') return '';
  if (typeof v === 'number') return new Date(v + 6 * 36e5).toISOString().slice(0, 10); // the day in Dhaka
  const m = /^\d{4}-\d\d-\d\d/.exec(String(v));
  return m ? m[0] : '';
};
const ts = d => Date.parse(d + 'T00:00:00Z');
const addDays = (d, n) => new Date(ts(d) + n * DAY).toISOString().slice(0, 10);

/* ---------- price rules: the same as GroceryGOD's ---------- */

/** hist: [[date, price], ...]; price <= 0 means out of stock. `end`: the last day the current price was seen. */
function priceStats(hist, end) {
  const byDay = new Map();
  for (const [d, p] of hist || []) { const k = day(d); if (k) byDay.set(k, num(p)); }
  const all = [...byDay].sort((a, b) => a[0] < b[0] ? -1 : 1);
  const pts = all.filter(x => x[1] > 0);
  if (!pts.length) return { n: 0, pts: all };
  let min = Infinity, max = 0, sum = 0, weight = 0, prev = 0, changed = pts[0][0];
  const last = end && end > pts[pts.length - 1][0] ? end : pts[pts.length - 1][0];
  pts.forEach(([d, p], i) => {
    if (p < min) min = p;
    if (p > max) max = p;
    // Weighted by days: some stores record every day, others only the changes
    const w = i + 1 < pts.length ? (ts(pts[i + 1][0]) - ts(d)) / DAY : (ts(last) - ts(d)) / DAY + 1;
    sum += p * w; weight += w;
    if (i && Math.abs(p - pts[i - 1][1]) >= 0.01) { prev = pts[i - 1][1]; changed = d; }
  });
  return { n: pts.length, min, max, avg: sum / weight, prev, changed, first: pts[0][0], last, pts: all };
}
/** Did the price ever really move? At least 3% and 1 taka between low and high. */
const moved = s => s.n >= 2 && s.max >= s.min * 1.03 && s.max - s.min >= 1;
/** All-time low: a real low, never a price that simply has not changed. */
const isLow = (price, s) => price > 0 && moved(s) && price <= s.min * 1.005;

const FRESH_DAYS = 3;
function classify(p, newest) {
  const s = p.s, price = p.price;
  p.fresh = !p.last || !newest || p.last >= addDays(newest, -FRESH_DAYS);
  const live = p.inStock && p.fresh && price > 0;
  p.low = live && isLow(price, s);
  p.vsAvg = s.avg ? (price - s.avg) / s.avg * 100 : 0;
  p.chg = s.prev ? (price - s.prev) / s.prev * 100 : 0;
  p.great = live && moved(s) && price <= s.avg * 0.85;
  p.good = live && moved(s) && price <= s.avg * 0.95;
  p.wait = live && moved(s) && price > s.avg * 1.05;
  p.isNew = Boolean(s.first && newest && p.tracked && s.first > p.tracked && s.first >= addDays(newest, -7));
  p.recent = Boolean(s.changed && newest && s.prev && s.changed >= addDays(newest, -7));
  return p;
}
const tk = v => '৳' + num(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
const nice = d => d ? new Date(ts(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
function verdict(p) {
  const s = p.s;
  if (!p.inStock) return ['off', 'Out of stock.'];
  if (!p.fresh) return ['off', `Not seen since ${nice(p.last)}, so this price may be out of date.`];
  if (s.n < 1) return ['off', 'No price history yet.'];
  if (!moved(s)) return ['off', s.max - s.min < 0.01
    ? `The price has not changed since tracking began on ${nice(s.first)}. Not a deal, not a low.`
    : `The price has barely moved since ${nice(s.first)} (${tk(s.min)} to ${tk(s.max)}).`];
  if (p.low) return ['low', `Lowest price since tracking began on ${nice(s.first)}. The average is ${tk(s.avg)}, the high ${tk(s.max)}.`];
  if (p.great) return ['good', `Great deal: ${Math.abs(p.vsAvg).toFixed(0)}% below its average of ${tk(s.avg)}.`];
  if (p.good) return ['good', `Good buy: ${Math.abs(p.vsAvg).toFixed(0)}% below its average of ${tk(s.avg)}.`];
  if (p.wait) return ['wait', `Wait if you can: ${p.vsAvg.toFixed(0)}% above its average of ${tk(s.avg)}. It has been ${tk(s.min)}.`];
  return ['off', `Normal price. The average is ${tk(s.avg)}, the low ${tk(s.min)}.`];
}

/* ---------- pictures: the same rules as GroceryGOD's picture_health.py ---------- */

/** Stand-ins the shops serve when they have no photo. */
const FAKE = /default-product|default-image|default_img|othoba-loader|sold_out\.png|placehold|plholder|NO_SIGNAL|\/itemTagImage\/|S0yfFSyLWxuMLSyC7a3eK1LNSLWGmDJVLwKlXD3f/i;
/** A photo address that loads from any website, or '' when the shop has no photo. */
function picture(u) {
  u = String(u || '').trim();
  if (!/^https?:\/\//i.test(u) || FAKE.test(u)) return '';
  return u.replace(/^https?:\/\/(?:images|cdn)\.othoba\.com\//i, 'https://s3-ap-southeast-1.amazonaws.com/images.othoba.com/'); // that server refuses other websites
}
const hostOf = u => { try { return new URL(u).hostname; } catch { return ''; } };
/** A thumbnail-sized copy. Daraz originals reach 2 MB; its 300 px copy is about 15 KB. */
function small(u) {
  const h = hostOf(u);
  if (/(^|\.)(slatic\.net|alicdn\.com|daraz\.com\.bd)$/.test(h)) return /_\d+x\d+q\d+/.test(u) ? u : u + '_300x300q80.jpg_.webp';
  if (/(^|\.)(deliveryhero|dhmedia)\.io$/.test(h)) return u.includes('?') ? u : u + '?width=300';
  if (/(^|\.)(foodibd\.com|sharedealnow\.com)$/.test(h)) return `https://wsrv.nl/?url=${encodeURIComponent(u)}&w=300&output=webp`;
  return u;
}

/* ---------- dates ---------- */

/** Products listed on each day: [[day, listed, new], ...]. A product counts from the first to the last day it was seen. */
function itemsPerDay(list, newest) {
  const step = new Map(); let first = '9999';
  const at = d => step.get(d) || step.set(d, [0, 0]).get(d);
  for (const p of list) {
    const a = p.s.first, b = p.last || newest;
    if (!a || !b || b < a) continue;
    if (a < first) first = a;
    const s = at(a); s[0]++; s[1]++;
    at(addDays(b, 1))[0]--;
  }
  const out = [];
  if (first !== '9999') for (let d = first, n = 0; d <= newest; d = addDays(d, 1)) { const s = step.get(d) || [0, 0]; n += s[0]; out.push([d, n, s[1]]); }
  return out;
}
/** Did something happen to the product between two days? what: chg (price changed), new (first seen), seen. */
function inRange(p, what, from, to) {
  const a = from || '0000', b = to || '9999', s = p.s, hit = d => Boolean(d) && d >= a && d <= b;
  if (what === 'new') return hit(s.first);
  if (what === 'seen') return Boolean(s.first) && s.first <= b && (p.last || s.last) >= a;
  if (!s.pts) return Boolean(s.prev) && hit(s.changed); // only the latest change is known before the history is opened
  let prev = 0;
  for (const [d, v] of s.pts) { if (v <= 0) continue; if (prev && Math.abs(v - prev) >= 0.01 && hit(d)) return true; prev = v; }
  return false;
}
/** The points to draw between two days; the price already standing on the first day is carried in. */
function slice(pts, from, to) {
  const out = []; let before = null;
  for (const [d, v] of pts) { if (from && d < from) before = v; else if (!to || d <= to) out.push([d, v]); }
  if (before != null && (!out.length || out[0][0] > from)) out.unshift([from, before]);
  return out;
}

if (typeof module !== 'undefined' && module.exports) { module.exports = { priceStats, isLow, moved, classify, verdict, picture, small, itemsPerDay, inRange, slice }; return; }

/* ---------- one adapter per store ---------- */

const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.json(); };
/** Wait for data the page itself is loading (saves downloading it twice). */
const until = async (get, ms = 90000) => {
  for (const t0 = Date.now(); Date.now() - t0 < ms;) {
    let v; try { v = get(); } catch { v = null; }
    if (v) return v;
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('the page did not finish loading its data');
};
/** Summary columns written by the exporters, for stores whose history sits in one file per product. */
const summary = r => ({ n: num(r.hist_days), min: num(r.min_price), max: num(r.max_price), avg: num(r.avg_price),
  prev: num(r.prev_price), changed: day(r.changed_at), first: day(r.first_seen), last: day(r.last_seen), pts: null });
const compact = str => String(str || '').split(',').filter(Boolean).map(x => { const i = x.lastIndexOf(':'); return [x.slice(0, i), num(x.slice(i + 1))]; });

const ADAPTERS = {
  pickaboo: async () => (await json('data/products.json')).map(r => ({
    id: r.id, name: r.name, cat: r.category_name, img: r.product_img, url: r.slug ? 'https://www.pickaboo.com/product-detail/' + r.slug : '',
    price: num(r.special_price) || num(r.price), old: num(r.price), inStock: r.stock_available === 1, s: summary(r),
    load: async () => (await json(`data/products/${encodeURIComponent(r.id)}.json`)).history.map(h => [h.scraped_at, num(h.special_price) || num(h.price)]) })),
  daraz: async () => (await until(() => typeof allProductsCache !== 'undefined' && allProductsCache)).map(r => ({
    id: r.item_id, name: r.name, cat: r.category_name, img: r.image, url: r.url, price: num(r.price), old: num(r.original), inStock: r.in_stock !== 0, s: summary(r),
    load: async () => (await json(`data/products/${encodeURIComponent(r.item_id)}.json`)).history.map(h => [h.scraped_at, h.price]) })),
  cookups: async () => {
    let all; // one 27 MB file: only fetched when a chart is opened
    return (await json('data/dishes.json')).map(r => ({
      id: r.id, name: String(r.name || '').trim(), cat: r.category_name, img: r.image_url, url: '', sub: r.cook_name,
      price: num(r.current_price), old: 0, inStock: true, s: summary(r),
      load: async () => { all = all || json('data/history.json'); return ((await all)[r.id] || []).map(h => [h.date_str, h.price]); } }));
  },
  cartup: async () => {
    const [items, hist, meta] = await Promise.all([json('data/products.json'), json('data/history.json'), json('data/meta.json')]);
    return items.map(r => ({ id: r.i, name: r.n, cat: r.c, img: r.img && window.cartupImg ? window.cartupImg(r.img) : '',
      url: r.sl ? 'https://cartup.com/product/' + r.sl : '', price: num(r.p), old: num(r.m), inStock: r.st !== false, last: day(meta.day), hist: compact(hist[r.i]) }));
  },
  chaldal: async () => {
    const S = await until(() => typeof State !== 'undefined' && State.products && State.priceHistory && Object.keys(State.priceHistory).length && State);
    const cats = Object.fromEntries((S.categories || []).map(c => [c.Id, c.Name]));
    return Object.values(S.products).map(r => ({ id: r.id, name: r.name, cat: cats[(r.categories || [])[0]] || '', img: r.imageUrl,
      url: r.slug ? 'https://chaldal.com/' + r.slug : '', price: num(r.price), old: num(r.mrp), inStock: r.inStock !== false,
      hist: (S.priceHistory[r.id] || []).map(h => [h.d, h.s === false ? -1 : h.p]) }));
  },
  foodimart: async () => {
    const [d, hist] = await Promise.all([json('data/products_export.json'), json('data/history_compact.json')]);
    return d.products.map(r => ({ id: r.product_id, name: r.name, cat: r.category_name, img: r.image_path ? 'https://cdn.foodibd.com' + r.image_path : '', url: '',
      sub: r.uom, price: num(r.discounted_price), old: num(r.base_price), inStock: Boolean(r.has_stock), last: d.stats.as_of, hist: compact(hist[r.product_id]) }));
  },
  foodirest: async () => {
    const S = await until(() => typeof state !== 'undefined' && state.dishes && state.dishes.length && state);
    const go = d => () => { closeDishViewer(); openRestaurant(d.restKey); };
    return dedupe(S.dishes.map(d => ({ more: ['Open restaurant', go(d)], id: String(d.restKey).split(':').pop() + '-' + d.id, name: d.name, cat: d.primaryCuisine, sub: d.restaurantName, img: d.image || d.banner, url: '',
      price: d.price, old: d.oldPrice, inStock: true, last: day(S.data.scrapedAt), hist: d.history.map(h => [h.date, h.price]) })));
  },
  foodpanda: async () => {
    const D = await until(() => typeof allDishes !== 'undefined' && allDishes.length && allDishes[0]._history && allDishes);
    return dedupe(D.map(d => ({ more: d._restaurant ? ['Open restaurant', () => openRestaurant(d._restaurant.id)] : null, id: (d._restaurant ? d._restaurant.id : d.restaurantId) + '-' + d.id, name: d.name, cat: d.category, sub: d.restaurantName, img: d.image, url: '',
      price: num(d.price), old: num(d.oldPrice), inStock: d.isAvailable !== false, last: day(typeof DATA !== 'undefined' && DATA && DATA.scrapedAt), hist: d._history.map(h => [h.date, h.price]) })));
  },
  othoba: async () => (await until(() => typeof allProducts !== 'undefined' && window.othobaReady && allProducts)).map(p => ({
    id: p.id, name: p.name, cat: p.category_parent || p.category, sub: '', img: p.image, url: p.url, price: num(p.current_price), old: num(p.old_price), inStock: p.in_stock,
    last: p.last_seen, s: { n: p.hist_count, min: p.minPrice, max: p.maxPrice, avg: p.avgPrice, prev: p.prevPrice, changed: p.changed, first: p.first_seen, last: p.last_seen, pts: null },
    load: () => window.othobaHistory(p.id) })),
  shwapno: () => gridApp(),
  /** Pulse Market (meena-analytics): price periods in 256 small files. */
  pulse: async () => (await until(() => window.pulseProducts)).map(r => ({ id: r.id, name: r.name, cat: r.category, sub: r.unit === 'EACH' ? '' : r.unit, img: r.art, url: '',
    price: num(r.price), old: num(r.oldPrice), inStock: r.inStock, last: r.lastSeen, hist: r.periods.flatMap(x => [[x.from, x.in_stock === false ? -1 : x.price]]) })),
  sharedeal: async () => {
    const D = window.sharedeal_data || await json('sharedeal_products.json');
    const eff = h => h.offer != null && h.offer <= h.price ? h.offer : h.price;
    return Object.values(D.products).map(r => {
      const h = (r.history || []).slice().sort((a, b) => a.date < b.date ? -1 : 1), cur = h[h.length - 1] || {};
      return { id: r.id, name: r.name, cat: r.category, img: r.image, url: r.slug ? 'https://sharedealnow.com/product/' + r.slug : '', price: num(eff(cur)), old: num(cur.price),
        inStock: cur.stock == null || cur.stock > 0, hist: h.map(x => [x.date, eff(x)]) };
    });
  },
  meena: async () => {
    const D = await until(() => window.meenaData), cats = Object.fromEntries(D.categories.map(c => [c.id, c.name]));
    return D.products.map(r => ({ id: r.id, name: r.name, cat: cats[r.category_id], img: r.image_url, url: '', sub: r.unit === 'EACH' ? '' : r.unit, price: num(r.actual_price), old: 0, inStock: true,
      hist: (r.history || []).map(h => [h[0], h[2]]) }));
  },
};
/** Shwapno runs an older copy of GroceryGOD's own page. */
async function gridApp() {
  const P = await until(() => typeof allProducts !== 'undefined' && allProducts.length && allProducts);
  return P.map(p => ({ id: p.id, name: p.name, cat: p.category_parent || p.category, sub: p.unit_type === 'piece' ? '' : p.unit, img: p.image, url: p.url === '#' ? '' : p.url,
    price: num(p.current_price), old: num(p.old_price), inStock: p.in_stock !== false && p.is_out_of_stock !== true && p.stock !== 'OutOfStock',
    last: day(p.last_seen), hist: (p.history || []).map(h => [h.date, h.price]) }));
}
const dedupe = list => [...new Map(list.map(x => [x.id, x])).values()];

/* ---------- state ---------- */

const me = document.currentScript, STORE = me.dataset.store, KEY = `godkit:${STORE}:`;
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } };
const put = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
const favs = new Set(get('favs', [])), alerts = get('alerts', {});
const FILTERS = [['all', 'Everything'], ['low', 'All-time low'], ['great', 'Great deal (15%+ below average)'], ['good', 'Good buy (5%+ below average)'],
  ['drop', 'Dropped this week'], ['rise', 'Went up this week'], ['new', 'New this week'], ['wait', 'Above average'], ['fav', 'Saved'], ['alert', 'With an alert']];
const SORTS = [['deal', 'Furthest below average'], ['drop', 'Biggest recent drop'], ['price', 'Cheapest first'], ['-price', 'Dearest first'], ['name', 'Name']];
const st = { q: '', f: 'low', c: '', sort: 'deal', oos: false, n: 60, w: 'chg', from: '', to: '' };
const rng = { days: 0, from: '', to: '' }; // the graph's date range: stays put while you move between items
let items = null, byId = new Map(), newest = '', loading = null, view = [], compare = [], current = null, screen = 'list', seq = [];
let hidePics = get('hidepics', true);

function load() {
  return loading = loading || (async () => {
    const make = ADAPTERS[STORE];
    if (!make) throw new Error('unknown store ' + STORE);
    const list = (await make()).filter(p => p.name);
    let t = performance.now();
    for (const p of list) {
      if (performance.now() - t > 12) { await new Promise(r => setTimeout(r)); t = performance.now(); } // never freeze the page
      p.id = String(p.id);
      p.img = picture(p.img);
      p.s = p.s || priceStats(p.hist, p.last);
      p.last = p.last || p.s.last || '';
      if (p.last > newest) newest = p.last;
    }
    let tracked = '9999';
    for (const p of list) if (p.s.first && p.s.first < tracked) tracked = p.s.first;
    for (const p of list) {
      if (performance.now() - t > 12) { await new Promise(r => setTimeout(r)); t = performance.now(); }
      p.tracked = tracked; classify(p, newest); p.hay = `${p.name} ${p.cat || ''} ${p.sub || ''}`.toLowerCase();
    }
    byId = new Map(list.map(p => [p.id, p]));
    items = list;
    document.dispatchEvent(new CustomEvent('godkit:ready')); // GodKit.get(id) answers from now on
    return list;
  })().catch(e => { loading = null; throw e; });
}
const hits = () => items ? items.filter(p => alerts[p.id] && p.inStock && p.price > 0 && p.price <= alerts[p.id]) : [];

/* ---------- photos: hide items without one, on the page and in the kit ---------- */

/** Product cards on each page. */
const CARDS = { pickaboo: '.card', daraz: '.product-card,.flash-card,.rank-item', cookups: '.dish-card', cartup: '.card', chaldal: '.product-card', foodimart: '.product-card',
  foodirest: '.dish-card', foodpanda: '.dish-card', othoba: '.p-item-sh', shwapno: '.p-item-sh', sharedeal: '.card', meena: '.product-card', pulse: '.product-card' }[STORE];
const dead = new Set(get('dead', []));                                   // photos that failed in this browser
const servers = new Map(Object.entries(get('down', {})).filter(([, t]) => Date.now() - t < 18e5).map(([h]) => [h, 'down'])); // photo servers: testing, up, down
const isDown = u => servers.get(hostOf(u)) === 'down';
const hidden = u => { if (!hidePics) return false; const v = picture(u); return !v || (dead.has(v) && !isDown(v)); };
const tile = name => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#ecebe6"/><text x="100" y="126" font-family="system-ui,sans-serif" font-size="72" font-weight="600" fill="#8b887d" text-anchor="middle">${([...String(name || '?').trim()][0] || '?').toUpperCase().replace(/[<&>]/g, '')}</text></svg>`);
/** Before blaming one photo, find out whether the shop's whole photo server is down. */
function probe(u) {
  const h = hostOf(u); if (!h) return;
  const s = servers.get(h) || servers.set(h, { urls: new Set() }).get(h);
  if (typeof s === 'string' || s.urls.size >= 4 || s.urls.has(u)) return;
  s.urls.add(u);
  const i = new Image(); i.referrerPolicy = 'no-referrer';
  const done = ok => {
    if (servers.get(h) !== s) return;
    if (ok) { servers.set(h, 'up'); return; }
    s.bad = (s.bad || 0) + 1;
    if (s.bad >= 4) { servers.set(h, 'down'); put('down', { ...get('down', {}), [h]: Date.now() }); scan(document); }
  };
  const t = setTimeout(() => done(false), 7000);
  i.onload = () => { clearTimeout(t); done(true); }; i.onerror = () => { clearTimeout(t); done(false); };
  i.src = small(u);
}
const nameOf = (card, im) => im.alt || (card.querySelector('[class*=name],[class*=title],h3,h4') || card).textContent;
function check(card) {
  const im = card.querySelector('img');
  if (!im) { if (STORE !== 'daraz' || !card.matches('.rank-item')) card.setAttribute('data-gk-nopic', ''); return; }
  const raw = im.getAttribute('data-full') || im.getAttribute('src') || '';
  if (raw.startsWith('data:') || raw.startsWith('blob:')) { if (!im.dataset.gkTile) card.setAttribute('data-gk-nopic', ''); return; }
  const src = raw.startsWith('https://wsrv.nl/') ? new URL(raw).searchParams.get('url') : raw, u = picture(src);
  if (u && isDown(u)) { im.dataset.gkTile = '1'; im.removeAttribute('onerror'); im.src = tile(nameOf(card, im)); card.removeAttribute('data-gk-nopic'); return; }
  card.toggleAttribute('data-gk-nopic', !u || dead.has(u));
  if (u) probe(u);
}
function scan(node) {
  if (!CARDS || node.nodeType !== 1 && node !== document) return;
  if (node !== document && node.matches(CARDS)) check(node);
  node.querySelectorAll(CARDS).forEach(check);
}
function watchPictures() {
  const css = document.createElement('style');
  css.textContent = 'html[data-gk-hide] [data-gk-nopic]{display:none!important}';
  document.head.append(css);
  document.documentElement.toggleAttribute('data-gk-hide', hidePics);
  document.addEventListener('error', e => {
    const im = e.target; if (!im || im.tagName !== 'IMG' || !CARDS) return;
    const card = im.closest(CARDS); if (!card) return;
    const full = im.getAttribute('data-full');
    if (full && im.src !== full && !im.dataset.gkFull) { im.dataset.gkFull = '1'; e.stopImmediatePropagation(); im.src = full; return; } // the small copy failed: try the original
    const u = picture(full || im.src); if (!u || dead.has(u)) return;
    const s = servers.get(hostOf(u));
    if (s === 'up') { dead.add(u); put('dead', [...dead].slice(-3000)); card.setAttribute('data-gk-nopic', ''); } else probe(u);
  }, true);
  scan(document);
  new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n); }).observe(document.body, { childList: true, subtree: true });
}
function setHide(on) {
  hidePics = on; put('hidepics', on);
  document.documentElement.toggleAttribute('data-gk-hide', on);
  document.dispatchEvent(new CustomEvent('godkit:pictures')); // pages that filter their own list draw it again
  photoNote(); if (dlg.open && screen === 'list' && items) list();
  say(on ? 'Items without a photo are hidden' : 'Items without a photo are shown');
}

/* ---------- interface (shadow DOM: the page's styles and ours never mix) ---------- */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const link = u => /^https?:\/\//i.test(u || '') ? u : '';
const CSS = `
:host{--ink:#14130f;--ink2:#1d1b16;--ink3:#29261f;--paper:#f4eddd;--paper2:#c9c0ac;--paper3:#a0977f;--rule:#3a362c;--taka:#4fc98a;--chili:#ff7a62;--haldi:#e8b64a;
 font:14px/1.5 "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--paper)}
*{box-sizing:border-box}button,input,select{font:inherit;color:inherit}
button{cursor:pointer}:focus-visible{outline:2px solid var(--taka);outline-offset:2px}
.mono{font-family:"IBM Plex Mono",ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums}
.dock{position:fixed;right:16px;bottom:16px;z-index:2147483000;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;max-width:calc(100vw - 32px)}
.dock .q{width:44px;padding:0;justify-content:center}.note{flex:0 1 auto;font-weight:400!important;font-size:12px;border-color:var(--rule)!important}.note u{color:var(--taka);font-weight:600;text-underline-offset:3px}
.fab{display:flex;gap:8px;align-items:center;min-height:44px;padding:0 16px;border:1px solid var(--taka);border-radius:8px;background:var(--ink);color:var(--paper);font-weight:600;box-shadow:0 6px 24px #0008}
.fab b{background:var(--taka);color:#08150e;border-radius:4px;padding:0 6px}
dialog{width:min(1180px,100vw);height:min(920px,100dvh);max-width:none;max-height:none;padding:0;border:1px solid var(--rule);border-radius:10px;background:var(--ink);color:var(--paper);overflow:hidden}
dialog::backdrop{background:#000b}
.wrap{display:flex;flex-direction:column;height:100%}
header{display:flex;gap:12px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--rule)}
h2{font-size:18px;margin:0;line-height:1.25}h3{font-size:18px;margin:0;line-height:1.3}
.sub{color:var(--paper3);font-size:12px}.sp{flex:1}
.b{min-height:38px;padding:0 12px;border:1px solid var(--rule);border-radius:6px;background:var(--ink2);text-decoration:none;color:var(--paper);display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.b:hover{border-color:var(--paper3)}.b[aria-pressed=true]{border-color:var(--taka);color:var(--taka)}
.bar{display:flex;flex-wrap:wrap;gap:8px;padding:10px 16px;border-bottom:1px solid var(--rule)}
.bar input[type=search]{flex:1 1 200px;min-width:0}
.bar input,.bar select,.d input{min-height:38px;padding:0 10px;border:1px solid var(--rule);border-radius:6px;background:var(--ink2)}
.bar select{max-width:100%}option{background:#1d1b16;color:#f4eddd}
.bar label{display:flex;gap:6px;align-items:center;min-height:38px;color:var(--paper2)}.bar input[type=checkbox]{min-height:0;width:18px;height:18px;accent-color:var(--taka)}
.body{flex:1;overflow:auto;overflow-wrap:anywhere;outline:0;padding:12px 16px 24px;overscroll-behavior:contain}
.sum{display:flex;flex-wrap:wrap;gap:4px 18px;margin-bottom:12px;color:var(--paper2);font-size:13px}.sum b{color:var(--paper)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:10px}
.card{position:relative;display:flex;flex-direction:column;border:1px solid var(--rule);border-radius:8px;background:var(--ink2);overflow:hidden;content-visibility:auto;contain-intrinsic-size:auto 280px}
.card:hover{border-color:var(--paper3)}
.open{display:flex;flex-direction:column;flex:1;text-align:left;background:none;border:0;padding:0;width:100%}
.open:focus-visible{outline-offset:-3px}
.im{display:block;height:124px;background:#fff;overflow:hidden;width:100%}.im img{display:block;width:100%;height:100%;object-fit:contain}
.tx{padding:9px 10px 10px;display:flex;flex-direction:column;gap:4px;flex:1}
.nm{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;line-height:1.35}
.pr{font-size:18px;font-weight:600;margin-top:auto}
.tag{font-size:12px;font-weight:600}.tag.low,.tag.good,.dn{color:var(--taka)}.tag.wait,.up{color:var(--chili)}.tag.off{color:var(--paper3);font-weight:400}
.fv{position:absolute;top:6px;right:6px;width:36px;height:36px;border:1px solid var(--rule);border-radius:6px;background:var(--ink);font-size:17px;line-height:1}
.fv[aria-pressed=true]{color:var(--haldi)}
.msg{padding:40px 16px;text-align:center;color:var(--paper2)}
.more{display:flex;justify-content:center;padding:16px}
.d{display:grid;grid-template-columns:96px minmax(0,1fr) auto;gap:16px;align-items:start}.d .im{height:96px;border-radius:8px}
.now{text-align:right}.now b{display:block;font-size:30px;line-height:1.1}.now s{color:var(--paper3);font-size:13px}
.im{position:relative}.ph{position:absolute;inset:0;display:grid;place-items:center;background:#ecebe6;color:#8b887d;font-size:34px;font-weight:600}.im img{position:relative}.im .ph+img{background:#fff}
.stage{position:relative}.stage:has(.nav){padding:0 52px}.nav{position:absolute;top:calc(50% - 36px);z-index:2;width:44px;height:72px;display:grid;place-items:center;border:1px solid var(--rule);border-radius:8px;background:var(--ink);font-size:24px;line-height:1}
.nav:hover{border-color:var(--taka)}.nav.p{left:0}.nav.n{right:0}.mn{display:none;min-width:44px;justify-content:center;font-size:20px}.ps{display:flex;gap:8px;overflow-x:auto;max-width:100%;scrollbar-width:none}.ps .b{flex:none}
kbd{display:inline-grid;place-items:center;min-width:24px;height:24px;padding:0 6px;border:1px solid var(--rule);border-bottom-width:2px;border-radius:5px;background:var(--ink2);color:var(--paper);font:600 12px/1 "IBM Plex Mono",ui-monospace,Consolas,monospace}
.b kbd{min-width:20px;height:20px;padding:0 4px;font-size:11px;color:var(--paper2)}
.dates{display:flex;gap:6px;align-items:center;color:var(--paper2)}.dates input{min-height:38px;padding:0 8px;border:1px solid var(--rule);border-radius:6px;background:var(--ink2);color-scheme:var(--scheme,dark)}
#keys{width:min(720px,calc(100vw - 24px));height:fit-content;max-height:calc(100dvh - 24px);overflow:auto}
.kg{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px 32px;padding:16px 20px 22px}.kg h3{font-size:14px;margin:8px 0}.kg p{display:flex;gap:10px;justify-content:space-between;align-items:center;margin:0;padding:5px 0;border-bottom:1px solid var(--rule);color:var(--paper2)}.kg p span:last-child{display:flex;gap:4px}
.v{margin:10px 0;padding:10px 12px;border-left:3px solid var(--rule);background:var(--ink2)}.v.low,.v.good{border-color:var(--taka)}.v.wait{border-color:var(--chili)}
.k{display:flex;flex-wrap:wrap;gap:1px;background:var(--rule);border:1px solid var(--rule);margin:12px 0}
.k div{flex:1 1 108px;background:var(--ink);padding:8px 10px}.k span{display:block;color:var(--paper3);font-size:12px}.k b{font-size:16px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.ch{position:relative;isolation:isolate;overflow:hidden;border:1px solid var(--rule);border-radius:8px;background:var(--ink2);padding:8px;min-height:300px}.ch svg{display:block;width:100%;touch-action:pan-y}
.ch::before{content:"";position:absolute;inset:8px;z-index:-1;background:var(--pic,none) center/contain no-repeat;opacity:.2;border-radius:6px}
.ch .lb{paint-order:stroke;stroke:var(--ink2);stroke-width:4px;stroke-linejoin:round;fill:var(--paper)}.ch+.ch{margin-top:10px}.ch.lo,.sum+.ch{min-height:0}select{max-width:100%;min-width:0}
.ch text{fill:var(--paper2);font:12px "IBM Plex Mono",ui-monospace,monospace}
.tip{position:absolute;top:8px;pointer-events:none;background:var(--ink);border:1px solid var(--paper3);border-radius:6px;padding:4px 8px;font-size:12px;white-space:nowrap}
.cmp{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 16px;border-top:1px solid var(--rule);background:var(--ink2)}
.sw{display:inline-block;width:12px;height:3px;margin-right:6px;vertical-align:middle}
table{border-collapse:collapse;width:100%}.tw{overflow-x:auto}td,th{border-bottom:1px solid var(--rule);padding:8px;text-align:right;white-space:nowrap}td:first-child,th:first-child{text-align:left;white-space:normal;min-width:160px}
[hidden]{display:none!important}
@media(max-width:640px){dialog{height:100dvh;border:0;border-radius:0}.d{grid-template-columns:72px minmax(0,1fr)}.d .im{height:72px}.now{grid-column:1/-1;text-align:left;display:flex;gap:12px;align-items:baseline}.fab:not(.q):not(.note){padding:0 12px}.stage:has(.nav){padding:0}.stage .nav{display:none}.mn{display:inline-flex}.b kbd{display:none}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.hidem{display:none}.dock{gap:6px;right:10px;max-width:calc(100vw - 20px)}${STORE === 'shwapno' ? '.dock{bottom:76px}' : ''}.note{padding:0 10px}header>div{min-width:0}h2{font-size:16px}}
@media(hover:none){.b kbd{display:none}}@media print{.dock{display:none}}`;

const host = document.createElement('god-kit');
const root = host.attachShadow({ mode: 'open' });
const TITLE = { pickaboo: 'Pickaboo', daraz: 'Daraz', cookups: 'Cookups', cartup: 'CartUp', chaldal: 'Chaldal', foodimart: 'Foodi Mart', foodirest: 'Foodi restaurants',
  pulse: 'Pulse Market', foodpanda: 'Foodpanda', othoba: 'Othoba', shwapno: 'Shwapno', sharedeal: 'ShareDeal', meena: 'Meena Bazar' }[STORE] || STORE;
const opts = l => l.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
root.innerHTML = `<style>${CSS}</style>
<div class="dock"><button class="fab note" id="note" type="button" hidden></button><button class="fab q" id="cnt" type="button" title="Items over time (I)" aria-label="Items over time"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V4M4 20h16M8 15l4-5 3 3 5-7"/></svg></button><button class="fab q" id="help" type="button" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">?</button>
<button class="fab" id="fab" type="button" aria-haspopup="dialog" title="Deals and price history (D)"><span>Deals<span class="hidem"> &amp; history</span></span> <b class="mono" hidden></b></button></div>
<dialog aria-labelledby="t"><div class="wrap">
<header><div><h2 id="t">${esc(TITLE)}: deals and price history</h2><div class="sub" id="asof"></div></div><span class="sp"></span>
<a class="b hidem" href="https://grocerygod.vercel.app/" target="_blank" rel="noopener">Compare grocery stores ↗</a><button class="b" id="x" type="button">Close</button></header>
<div class="bar" id="bar"><input type="search" id="q" placeholder="Search products" aria-label="Search products"><select id="f" aria-label="Show">${opts(FILTERS)}</select>
<select id="c" aria-label="Category"><option value="">All categories</option></select><select id="s" aria-label="Sort by">${opts(SORTS)}</select>
<label><input type="checkbox" id="o"> Show out of stock</label><label><input type="checkbox" id="np"> Hide items without a photo</label>
<span class="dates"><select id="w" aria-label="Date filter"><option value="chg">Price changed</option><option value="new">First seen</option><option value="seen">Listed</option></select><input type="date" id="df" aria-label="From date"> to <input type="date" id="dt" aria-label="To date"><button class="b" id="dx" type="button" hidden>Clear dates</button></span>
<button class="b" id="ci" type="button">Items over time <kbd>I</kbd></button><button class="b" id="csv" type="button">Export CSV</button></div>
<div class="body" id="body" tabindex="-1" autofocus></div><div class="cmp" id="cmp" hidden></div></div></dialog><dialog id="keys" aria-labelledby="kt"></dialog><div aria-live="polite" id="live" style="position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden"></div>`;
const $ = id => root.getElementById(id);
const dlg = root.querySelector('dialog'), keys = $('keys'), fab = $('fab'), body = $('body');
const say = t => { $('live').textContent = t; };

function filtered() {
  const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
  const test = { all: () => true, low: p => p.low, great: p => p.great, good: p => p.good, wait: p => p.wait, new: p => p.isNew, fav: p => favs.has(p.id), alert: p => alerts[p.id],
    drop: p => p.recent && p.chg <= -1, rise: p => p.recent && p.chg >= 1 }[st.f] || (() => true);
  const dated = st.from || st.to;
  const list = items.filter(p => (st.oos || p.inStock) && !hidden(p.img) && (!dated || inRange(p, st.w, st.from, st.to)) && (!st.c || p.cat === st.c) && test(p) && words.every(w => p.hay.includes(w)));
  const by = { deal: (a, b) => a.vsAvg - b.vsAvg, drop: (a, b) => a.chg - b.chg, price: (a, b) => a.price - b.price, '-price': (a, b) => b.price - a.price, name: (a, b) => a.name.localeCompare(b.name) }[st.sort];
  return list.sort((a, b) => (b.fresh - a.fresh) || by(a, b)); // out-of-date prices last
}
function tag(p) {
  if (!p.inStock) return '<span class="tag off">Out of stock</span>';
  if (!p.fresh) return `<span class="tag off">Last seen ${nice(p.last)}</span>`;
  if (p.low) return '<span class="tag low">All-time low</span>';
  if (p.good) return `<span class="tag good">${Math.abs(p.vsAvg).toFixed(0)}% below average</span>`;
  if (p.wait) return `<span class="tag wait">${p.vsAvg.toFixed(0)}% above average</span>`;
  return `<span class="tag off">${p.s.n && !moved(p.s) ? 'Price unchanged' : 'Normal price'}</span>`;
}
const img = p => `<span class="ph" aria-hidden="true">${esc([...p.name.trim()][0] || '?')}</span>` + (p.img && !dead.has(p.img) && !isDown(p.img) ? `<img src="${esc(small(p.img))}" data-full="${esc(p.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '');
const card = p => `<article class="card"><button class="open" type="button" data-id="${esc(p.id)}"><span class="im">${img(p)}</span><span class="tx"><span class="nm">${esc(p.name)}</span>${p.sub ? `<span class="sub">${esc(p.sub)}</span>` : ''}
<span class="pr mono">${tk(p.price)}</span>${tag(p)}${p.recent ? `<span class="sub mono ${p.chg < 0 ? 'dn' : 'up'}">${p.chg < 0 ? '▼' : '▲'} ${Math.abs(p.chg).toFixed(1)}% on ${nice(p.s.changed)}</span>` : ''}</span></button>
<button class="fv" type="button" data-fav="${esc(p.id)}" aria-pressed="${favs.has(p.id)}" aria-label="Save ${esc(p.name)}">${favs.has(p.id) ? '★' : '☆'}</button></article>`;

function url() {
  const u = new URL(location.href);
  for (const k of ['god', 'gq', 'gf', 'gc', 'gs', 'gp', 'gw', 'ga', 'gb']) u.searchParams.delete(k);
  if (dlg.open) {
    u.searchParams.set('god', screen === 'items' ? 'items' : '1');
    if (current) u.searchParams.set('gp', current.id);
    if (st.q) u.searchParams.set('gq', st.q);
    if (st.f !== 'low') u.searchParams.set('gf', st.f);
    if (st.c) u.searchParams.set('gc', st.c);
    if (st.sort !== 'deal') u.searchParams.set('gs', st.sort);
    if (st.from || st.to) { u.searchParams.set('gw', st.w); if (st.from) u.searchParams.set('ga', st.from); if (st.to) u.searchParams.set('gb', st.to); }
  }
  history.replaceState(history.state, '', u);
}
function list() {
  current = null; screen = 'list'; $('bar').hidden = false; $('dx').hidden = !st.from && !st.to;
  view = filtered(); seq = view.map(p => p.id);
  const c = f => items.reduce((n, p) => n + (f(p) ? 1 : 0), 0);
  const due = hits();
  body.innerHTML = `<div class="sum"><span><b class="mono">${view.length.toLocaleString()}</b> shown of ${items.length.toLocaleString()}</span><span><b class="mono">${c(p => p.low).toLocaleString()}</b> at an all-time low</span>
<span class="dn"><b class="mono">${c(p => p.recent && p.chg < 0).toLocaleString()}</b> dropped this week</span><span class="up"><b class="mono">${c(p => p.recent && p.chg > 0).toLocaleString()}</b> went up</span>${due.length ? `<span><b class="mono">${due.length}</b> of your price alerts reached</span>` : ''}</div>`
    + (view.length ? `<div class="grid">${view.slice(0, st.n).map(card).join('')}</div>${view.length > st.n ? '<div class="more"><button class="b" id="more" type="button">Show more</button></div>' : ''}`
      : `<div class="msg">${st.f === 'low' && !st.q && !st.c ? 'Nothing is at an all-time low right now. A product only counts if its price was higher before.' : st.from || st.to ? 'Nothing matches in these dates. Widen the range, or choose “Everything” in the first list.' : 'Nothing matches. Try another filter or a shorter search.'}</div>`);
  bar(); url();
}
function bar() {
  $('cmp').hidden = !compare.length;
  $('cmp').innerHTML = compare.length ? `<span>${compare.length} to compare</span><button class="b" type="button" data-act="compare" ${compare.length < 2 ? 'disabled' : ''}>Compare</button><button class="b" type="button" data-act="clear">Clear</button>` : '';
  const n = hits().length, b = fab.querySelector('b');
  b.hidden = !n; b.textContent = n; b.setAttribute('aria-label', n + ' price alerts reached');
}

/* ---------- charts ---------- */

const COL = ['var(--taka)', 'var(--haldi)', '#5b9bf0', 'var(--chili)'];
/** Date labels that always fit: as many as the width allows, with the year when the range crosses one. */
function dateAxis(start, end, W, L, R, y) {
  const days = Math.round((end - start) / DAY), n = Math.max(1, Math.min(days || 1, Math.floor((W - L - R) / 96), 8));
  const years = new Date(start).getUTCFullYear() !== new Date(end).getUTCFullYear();
  let g = '';
  for (let i = 0; i <= n; i++) {
    const t = start + Math.round(days * i / n) * DAY, x = L + (t - start) / Math.max(end - start, DAY) * (W - L - R);
    g += `<text x="${x}" y="${y}" text-anchor="${i ? i === n ? 'end' : 'middle' : 'start'}">${new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(years && (i === 0 || i === n) ? { year: '2-digit' } : {}), timeZone: 'UTC' })}</text>`;
    if (!days) break;
  }
  return g;
}
const high = el => Math.round(Math.min(440, Math.max(260, el.clientWidth * 0.42)));
/** Step lines on a real time axis: a price holds until the next record. Out-of-stock days are gaps. Every price change gets a dot. */
function chart(el, series, from, to) {
  const W = Math.max(280, el.clientWidth - 18), H = high(el), L = 58, R = 16, T = 26, B = 30;
  const last = series.reduce((a, s) => s.last > a ? s.last : a, ''), first = series.reduce((a, s) => s.pts[0][0] < a ? s.pts[0][0] : a, '9999');
  const d1 = to && to < last ? to : last, d0 = from && from > first ? from : first;
  const cut = d0 <= d1 ? series.map(s => slice(s.pts, d0, d1).map(([d, p]) => [ts(d), p])) : [];
  let lo = Infinity, hi = 0;
  cut.flat().forEach(x => { if (x[1] > 0) { lo = Math.min(lo, x[1]); hi = Math.max(hi, x[1]); } });
  if (!hi) { el.innerHTML = `<div class="msg">No prices recorded in these dates. This product was tracked from ${nice(first)} to ${nice(last)}.</div>`; return; }
  const start = ts(d0), end = ts(d1), span = Math.max(end - start, DAY);
  const pad = Math.max((hi - lo) * 0.14, hi * 0.03, 1), y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const X = t => L + (t - start) / span * (W - L - R), Y = p => T + (y1 - p) / (y1 - y0) * (H - T - B);
  let g = '';
  for (let i = 0; i < 5; i++) { const v = y0 + (y1 - y0) * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--rule)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${(y1 - y0 < 8 ? v.toFixed(1) : Math.round(v).toLocaleString())}</text>`; }
  g += dateAxis(start, end, W, L, R, H - 8);
  if (series.length === 1 && lo < hi) g += `<line x1="${L}" x2="${W - R}" y1="${Y(lo)}" y2="${Y(lo)}" stroke="var(--taka)" stroke-dasharray="4 5"/>`;
  cut.forEach((c, i) => {
    let d = '', on = false, prev = null; const dots = [];
    c.forEach(([t, p], j) => {
      const next = j + 1 < c.length ? c[j + 1][0] : Math.min(end, Math.max(ts(series[i].last), t));
      if (!(p > 0)) { if (on) d += `H${X(t)}`; on = false; prev = null; return; }
      d += on ? `H${X(t)}V${Y(p)}` : `M${X(t)} ${Y(p)}`; on = true;
      d += `H${Math.max(X(next), X(t) + 1)}`;
      if (p !== prev || j === c.length - 1) dots.push([X(t), Y(p)]);
      prev = p;
    });
    g += `<path d="${d}" fill="none" stroke="${COL[i]}" stroke-width="2.5" stroke-linejoin="round"/>`;
    if (dots.length <= 90) g += dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${dots.length > 40 ? 2.5 : 4}" fill="${COL[i]}" stroke="var(--ink2)" stroke-width="1.5"/>`).join('');
    if (series.length === 1 && lo < hi) for (const [v, name, dy] of [[lo, 'Low', 18], [hi, 'High', -10]]) {
      const at = c.findLast(x => x[1] === v), x = Math.min(W - R - 46, Math.max(L + 46, X(at[0])));
      g += `<text class="lb" x="${x}" y="${Y(v) + dy}" text-anchor="middle">${name} ${tk(v)}</text>`;
    }
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Price from ${nice(d0)} to ${nice(d1)}, between ${tk(lo)} and ${tk(hi)}">${g}<line id="cur" y1="${T}" y2="${H - B}" stroke="var(--paper2)" visibility="hidden"></line></svg><div class="tip mono" hidden></div>`;
  hover(el, start, span, W, L, R, t => cut.map((c, i) => { let p = null; for (const x of c) if (x[0] <= t) p = x[1]; return `${series.length > 1 ? `<span class="sw" style="background:${COL[i]}"></span>` : ''}${p == null ? 'no data' : p > 0 ? tk(p) : 'out of stock'}`; }).join('<br>'));
}
function hover(el, start, span, W, L, R, text) {
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), cur = svg.querySelector('#cur');
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), t = start + Math.round(Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width * W - L) / (W - L - R))) * span / DAY) * DAY;
    const x = L + (t - start) / span * (W - L - R);
    tip.hidden = false; tip.innerHTML = `${nice(addDays(day(new Date(t).toISOString()), 0))}<br>${text(t)}`;
    tip.style.left = Math.min(r.width - tip.offsetWidth, Math.max(0, e.clientX - r.left + 14)) + 'px';
    if (cur) { cur.setAttribute('x1', x); cur.setAttribute('x2', x); cur.setAttribute('visibility', 'visible'); }
  };
  svg.onpointerleave = () => { tip.hidden = true; if (cur) cur.setAttribute('visibility', 'hidden'); };
}

/** Presets and two date boxes; the same bar serves the price graph and the item graph. */
const PRESETS = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [180, '6 months'], [365, '1 year'], [0, 'All']];
const rangeBar = () => `<div class="row"><div class="ps">${PRESETS.map(([d, t], i) => `<button class="b" type="button" data-range="${d}" aria-pressed="${!rng.from && !rng.to && rng.days === d}">${t} <kbd>${i + 1}</kbd></button>`).join('')}</div><span class="dates"><input type="date" id="rf" aria-label="Graph from date" value="${rng.from}" max="${newest}"> to <input type="date" id="rt" aria-label="Graph to date" value="${rng.to}" max="${newest}"></span></div>`;
const span = last => rng.from || rng.to ? [rng.from, rng.to] : [rng.days ? addDays(last, -rng.days) : '', ''];
function setRange(days, from = '', to = '') {
  Object.assign(rng, { days, from, to });
  root.querySelectorAll('[data-range]').forEach(x => x.setAttribute('aria-pressed', !from && !to && +x.dataset.range === days));
  if ($('rf')) { $('rf').value = from; $('rt').value = to; }
  if (screen === 'items') drawItems(); else if (drawn) draw();
}

let drawn = null;
function draw() {
  const [from, to] = span(drawn.reduce((a, s) => s.last > a ? s.last : a, ''));
  chart($('ch'), drawn, from, to);
  const k = $('k'); if (!k || drawn.length > 1) return;
  const s = drawn[0], r = from || to ? priceStats(slice(s.pts, from, to), to && to < s.last ? to : s.last) : s;
  k.innerHTML = [['Lowest', r.min], ['Average', r.avg], ['Highest', r.max]].map(([t, v]) => `<div><span>${t}${from || to ? ' in range' : ''}</span><b class="mono">${r.n ? tk(v) : '–'}</b></div>`).join('')
    + `<div><span>Tracked</span><b class="mono">${Math.round((ts(s.last) - ts(s.first)) / DAY) + 1} days</b></div>` + (current && current.old > current.price ? `<div><span>Shop's “was” price</span><b class="mono">${tk(current.old)}</b></div>` : '');
}
addEventListener('resize', () => { if (!dlg.open) return; if (screen === 'items') drawItems(); else if ($('ch') && $('ch').querySelector('svg')) draw(); });

/* ---------- items over time ---------- */

function itemsView() {
  current = null; screen = 'items'; $('bar').hidden = true; url();
  const cats = [...new Set(items.map(p => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  body.innerHTML = `<div class="row"><button class="b" type="button" data-act="back">← Back to list</button><h3>Items over time</h3><span class="sp"></span><select class="b" id="ic" aria-label="Category"><option value="">All categories</option>${cats.map(c => `<option value="${esc(c)}"${c === st.c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
${rangeBar()}<div class="sum" id="is"></div><div class="ch" id="ch"></div><div class="ch lo" id="ch2"></div><div class="row sub">A product counts from the first day to the last day it was seen in the shop. The first tracked day is left out of “new”, because everything was new then.</div>`;
  $('ic').onchange = e => { st.c = e.target.value; $('c').value = st.c; drawItems(); };
  drawItems(); body.scrollTop = 0; body.focus(); bar();
}
function drawItems() {
  const all = itemsPerDay(st.c ? items.filter(p => p.cat === st.c) : items, newest);
  const [from, to] = span(newest), rows = all.filter(r => (!from || r[0] >= from) && (!to || r[0] <= to)), el = $('ch'), el2 = $('ch2');
  if (!rows.length) { el.innerHTML = '<div class="msg">Nothing was tracked in these dates.</div>'; el2.hidden = true; $('is').textContent = ''; return; }
  el2.hidden = false;
  const fresh = r => r[0] === all[0][0] ? 0 : r[2], a = rows[0], b = rows[rows.length - 1], diff = b[1] - a[1], sum = rows.reduce((n, r) => n + fresh(r), 0);
  $('is').innerHTML = `<span><b class="mono">${b[1].toLocaleString()}</b> items on ${nice(b[0])}</span><span class="${diff < 0 ? 'up' : 'dn'}"><b class="mono">${diff > 0 ? '+' : ''}${diff.toLocaleString()}</b> since ${nice(a[0])}</span><span><b class="mono">${sum.toLocaleString()}</b> new items</span>`;
  const W = Math.max(280, el.clientWidth - 18), H = high(el) - 40, H2 = 120, L = 58, R = 16, T = 14, B = 30, start = ts(a[0]), end = ts(b[0]), sp = Math.max(end - start, DAY);
  const X = t => L + (t - start) / sp * (W - L - R), hi = Math.max(...rows.map(r => r[1]), 1) * 1.08, top = Math.max(...rows.map(fresh), 1);
  const Y = v => T + (1 - v / hi) * (H - T - B);
  let g = ''; for (let i = 0; i < 5; i++) { const v = hi * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--rule)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v).toLocaleString()}</text>`; }
  const line = rows.map((r, i) => `${i ? 'L' : 'M'}${X(ts(r[0]))} ${Y(r[1])}`).join('');
  const at = t => rows[Math.min(rows.length - 1, Math.max(0, Math.round((t - start) / DAY)))], cross = h => `<line id="cur" y1="${T}" y2="${h - B}" stroke="var(--paper2)" visibility="hidden"></line>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Items listed per day, ${a[1]} to ${b[1]}">${g}${dateAxis(start, end, W, L, R, H - 8)}<path d="${line}L${X(end)} ${Y(0)}L${L} ${Y(0)}Z" fill="var(--taka)" opacity=".14"/><path d="${line || ''}" fill="none" stroke="var(--taka)" stroke-width="2.5" stroke-linejoin="round"/>${rows.length === 1 ? `<circle cx="${L}" cy="${Y(a[1])}" r="5" fill="var(--taka)"/>` : ''}${cross(H)}</svg><div class="tip mono" hidden></div>`;
  hover(el, start, sp, W, L, R, t => `${at(t)[1].toLocaleString()} items<br>${fresh(at(t)).toLocaleString()} new`);
  const bw = Math.max(1, Math.min(18, (W - L - R) / rows.length - 1)), Y2 = v => 22 + (1 - v / top) * (H2 - 22 - B);
  el2.innerHTML = `<svg viewBox="0 0 ${W} ${H2}" height="${H2}" role="img" aria-label="New items per day"><text x="${L}" y="13">New items per day</text><text x="${L - 8}" y="26" text-anchor="end">${top.toLocaleString()}</text><line x1="${L}" x2="${W - R}" y1="${Y2(0)}" y2="${Y2(0)}" stroke="var(--rule)"/>${rows.map(r => fresh(r) ? `<rect x="${Math.min(W - R - bw, Math.max(L, X(ts(r[0])) - bw / 2))}" y="${Y2(fresh(r))}" width="${bw}" height="${Y2(0) - Y2(fresh(r))}" rx="1" fill="var(--haldi)"/>` : '').join('')}${dateAxis(start, end, W, L, R, H2 - 8)}</svg><div class="tip mono" hidden></div>`;
  hover(el2, start, sp, W, L, R, t => `${fresh(at(t)).toLocaleString()} new`);
}
/** Full history of a product; also corrects the summary the list was built from. */
async function full(p) {
  if (!p.s.pts) {
    const s = priceStats(await p.load(), p.last);
    if (!s.n) throw new Error('no history');
    p.s = s; classify(p, newest);
  }
  return p.s;
}
const failed = (what, e) => { console.error('[god-kit]', e); return `<div class="msg">${what} could not be loaded (${esc(e.message)}). Check your connection and try again.</div>`; };

async function detail(p) {
  current = p; screen = 'detail'; $('bar').hidden = true; url();
  if (!seq.includes(p.id)) seq = [p.id];
  const at = seq.indexOf(p.id), pic = p.img && !dead.has(p.img) && !isDown(p.img) ? p.img : '';
  const arrow = (act, sign, cls) => seq.length < 2 ? '' : `<button class="${cls === 'mn' ? 'b mn' : cls}" type="button" data-act="${act}" aria-label="${act === 'prev' ? 'Previous' : 'Next'} item" title="${act === 'prev' ? 'Previous item (←)' : 'Next item (→)'}">${sign}</button>`;
  const head = () => { const [cls, text] = verdict(p), target = alerts[p.id], s = p.s; return `<div class="row"><button class="b" type="button" data-act="back">← All deals</button><span class="sp"></span>${arrow('prev', '‹', 'mn')}<span class="mono sub">${(at + 1).toLocaleString()} of ${seq.length.toLocaleString()}</span>${arrow('next', '›', 'mn')}</div>
<div class="d"><div class="im">${img(p)}</div><div><h3>${esc(p.name)}</h3><div class="sub">${esc([p.cat, p.sub].filter(Boolean).join(' · '))}</div></div><div class="now"><b class="mono">${p.price > 0 ? tk(p.price) : 'Out of stock'}</b>${p.old > p.price ? `<s class="mono">${tk(p.old)}</s>` : ''}</div></div>
<div class="v ${cls}">${esc(text)}${p.old > p.price && s.n && p.old > s.max * 1.02 ? ` The shop says it was ${tk(p.old)}, but the highest price recorded here is ${tk(s.max)}.` : ''}</div>
${rangeBar()}<div class="stage"><div class="ch" id="ch"><div class="msg">Loading price history…</div></div>${arrow('prev', '‹', 'nav p') + arrow('next', '›', 'nav n')}</div>
<div class="k" id="k"></div>
<div class="row"><button class="b" type="button" data-act="fav" aria-pressed="${favs.has(p.id)}">${favs.has(p.id) ? '★ Saved' : '☆ Save'} <kbd>F</kbd></button><button class="b" type="button" data-act="add" aria-pressed="${compare.includes(p)}">${compare.includes(p) ? 'In comparison' : 'Add to comparison'} <kbd>C</kbd></button>
<button class="b" type="button" data-act="copy">Copy link <kbd>L</kbd></button>${p.more ? `<button class="b" type="button" data-act="more">${esc(p.more[0])}</button>` : ''}${link(p.url) ? `<a class="b" id="shop" href="${esc(p.url)}" target="_blank" rel="noopener">Open in shop ↗ <kbd>O</kbd></a>` : ''}</div>
<div class="row"><label for="ta">Alert me at or below ৳</label><input id="ta" class="b" type="number" min="1" step="any" style="width:110px" value="${target || ''}"><button class="b" type="button" data-act="alert">${target ? 'Update alert' : 'Set alert'}</button>${target ? '<button class="b" type="button" data-act="unalert">Remove alert</button>' : ''}<span class="sub">Checked in this browser when you open this page.</span></div>`; };
  const paint = () => { body.innerHTML = head(); if (pic) $('ch').style.setProperty('--pic', `url("${small(pic).replace(/["\\\n]/g, encodeURIComponent)}")`); };
  drawn = null; paint(); body.scrollTop = 0; body.focus(); bar();
  if (!p.s.pts) { try { await full(p); } catch (e) { console.error('[god-kit]', e); } if (current !== p) return; paint(); }
  if (p.s.pts && p.s.n) { drawn = [p.s]; draw(); } else $('ch').innerHTML = '<div class="msg">No price history for this product yet.</div>';
  for (const k of [1, -1]) { const q = byId.get(seq[(at + k + seq.length) % seq.length]); if (q && !q.s.pts && q.load) full(q).catch(() => {}); } // the neighbours open at once
}
/** Next or previous item, in the order of the list it was opened from. */
function cycle(k) {
  if (!current || seq.length < 2) return;
  for (let i = seq.indexOf(current.id), n = 0; n < seq.length; n++) { i = (i + k + seq.length) % seq.length; const p = byId.get(seq[i]); if (p) return detail(p); }
}
async function comparison() {
  const set = compare.slice(); current = null; screen = 'compare'; $('bar').hidden = true;
  body.innerHTML = '<div class="msg">Loading price histories…</div>';
  let S; try { S = await Promise.all(set.map(full)); } catch (e) { body.innerHTML = failed('A price history', e); return; }
  body.innerHTML = `<div class="row"><button class="b" type="button" data-act="back">← Back to list</button></div>${rangeBar()}<div class="ch" id="ch"></div>
<div class="tw"><table><thead><tr><th>Product</th><th>Now</th><th>Lowest</th><th>Average</th><th>Highest</th><th>Against average</th></tr></thead><tbody>${set.map((p, i) => `<tr><td><span class="sw" style="background:${COL[i]}"></span>${esc(p.name)}</td>
${[p.price, S[i].min, S[i].avg, S[i].max].map(v => `<td class="mono">${tk(v)}</td>`).join('')}<td class="mono ${p.vsAvg < 0 ? 'dn' : 'up'}">${p.vsAvg > 0 ? '+' : ''}${p.vsAvg.toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>`;
  drawn = S; draw(); body.scrollTop = 0; body.focus();
}
function csv() {
  const cell = v => { let t = String(v ?? ''); if (/^[=+\-@\t]/.test(t) && !/^-?[\d.]+$/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const rows = [['id', 'name', 'category', 'price', 'lowest', 'average', 'highest', 'vs_average_pct', 'all_time_low', 'in_stock', 'tracked_since', 'last_seen', 'url'],
    ...view.map(p => [p.id, p.name, p.cat, p.price, p.s.min, p.s.avg && p.s.avg.toFixed(2), p.s.max, p.vsAvg.toFixed(1), p.low, p.inStock, p.s.first, p.last, link(p.url)])];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = `${STORE}-${st.f}-${newest}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}

/* ---------- events ---------- */

/** id: the product to show. ids: the list on the page, so that the arrows follow the order the visitor sees. */
async function open(id, ids) {
  if (!dlg.open) dlg.showModal();
  if (!items) {
    body.innerHTML = '<div class="msg">Loading products and prices…</div>';
    try { await load(); } catch (e) { body.innerHTML = failed('The price data', e) + '<div class="more"><button class="b" type="button" data-act="retry">Try again</button></div>'; return; }
    const cats = [...new Set(items.map(p => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    $('c').innerHTML = '<option value="">All categories</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    $('asof').textContent = newest ? `Prices up to ${nice(newest)}` : '';
  }
  $('np').checked = hidePics; $('w').value = st.w; $('df').value = st.from; $('dt').value = st.to; $('df').max = $('dt').max = newest;
  $('q').value = st.q; $('f').value = st.f; $('c').value = st.c; $('s').value = st.sort; $('o').checked = st.oos;
  if (id === '#items') return itemsView();
  const p = id && byId.get(String(id));
  if (p) { seq = (ids || view.map(x => x.id)).map(String).filter(x => byId.has(x)); detail(p); } else list();
}
const save = () => put('favs', [...favs]);
const flip = id => { favs.has(id) ? favs.delete(id) : favs.add(id); save(); };
fab.onclick = () => open(); $('cnt').onclick = () => open('#items'); $('help').onclick = () => help(); $('note').onclick = () => setHide(!hidePics); $('ci').onclick = () => { if (items) itemsView(); };
$('x').onclick = () => dlg.close();
dlg.addEventListener('close', () => { current = null; url(); (back && back.isConnected ? back : fab).focus({ preventScroll: true }); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
for (const t of ['keydown', 'keyup', 'keypress']) host.addEventListener(t, e => e.stopPropagation()); // typing here must not trigger the page's shortcuts
let timer;
$('q').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { st.q = e.target.value.trim(); if (st.q && st.f === 'low') { st.f = 'all'; $('f').value = 'all'; } st.n = 60; if (items) list(); }, 180); };
for (const [id, k] of [['f', 'f'], ['c', 'c'], ['s', 'sort']]) $(id).onchange = e => { st[k] = e.target.value; st.n = 60; if (items) list(); };
$('o').onchange = e => { st.oos = e.target.checked; if (items) list(); };
$('np').onchange = e => setHide(e.target.checked);
$('w').onchange = $('df').onchange = $('dt').onchange = () => { // a date range looks at everything, not only at today's lows
  Object.assign(st, { w: $('w').value, from: $('df').value, to: $('dt').value, n: 60 });
  if (st.from && st.to && st.from > st.to) [st.from, st.to] = [st.to, st.from];
  if ((st.from || st.to) && st.f === 'low') { st.f = 'all'; $('f').value = 'all'; }
  $('df').value = st.from; $('dt').value = st.to; if (items) list();
};
$('dx').onclick = () => { st.from = st.to = $('df').value = $('dt').value = ''; list(); };
body.addEventListener('change', e => { if (e.target.id === 'rf' || e.target.id === 'rt') { let a = $('rf').value, b = $('rt').value; if (a && b && a > b) [a, b] = [b, a]; setRange(0, a, b); } });
let sx = null, sy = 0; // swipe between items; the graph itself is for reading prices
body.addEventListener('touchstart', e => { sx = screen === 'detail' && !e.target.closest('.ch,input') ? e.touches[0].clientX : null; sy = e.touches[0].clientY; }, { passive: true });
body.addEventListener('touchend', e => { if (sx == null) return; const x = e.changedTouches[0].clientX - sx, y = e.changedTouches[0].clientY - sy; if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) cycle(x < 0 ? 1 : -1); }, { passive: true });

/* ---------- keyboard ---------- */

const KEYS = [['Anywhere on the page', [['D', 'Deals and price history'], ['I', 'Items over time'], ['P', 'Show or hide items without a photo'], ['/', 'Search'], ['?', 'This list']]],
  ['In the price graph', [['← →', 'Previous or next item'], ['1 – 6', '7 days, 30 days, 90 days, 6 months, 1 year, all'], ['F', 'Save'], ['A', 'Set a price alert'], ['C', 'Add to comparison'], ['L', 'Copy link'], ['O', 'Open in shop'], ['B', 'Back to the list'], ['Esc', 'Close']]]];
function help() {
  if (keys.open) return keys.close();
  keys.innerHTML = `<header><h2 id="kt">Keyboard shortcuts</h2><span class="sp"></span><button class="b" type="button" id="kx">Close</button></header><div class="kg">${KEYS.map(([t, l]) => `<div><h3>${t}</h3>${l.map(([k, d]) => `<p><span>${d}</span><span>${k.split(' ').map(x => x === '–' ? 'to' : `<kbd>${x}</kbd>`).join('')}</span></p>`).join('')}</div>`).join('')}</div>`;
  keys.querySelector('#kx').onclick = () => keys.close(); keys.showModal(); put('knows', 1);
}
keys.addEventListener('click', e => { if (e.target === keys) keys.close(); });
let back = null; // where the focus was before the window opened
const click = act => { const b = body.querySelector(`[data-act="${act}"]`); if (b) b.click(); };
function onKey(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.composedPath()[0], k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|button|range)$/.test(t.type))) return;
  const run = f => { e.preventDefault(); f(); };
  if (k === '?') return run(help);
  if (keys.open) return;
  if (k === 'p') return run(() => setHide(!hidePics));
  if (!dlg.open) {
    if (k === 'd') return run(() => { back = document.activeElement; open(); });
    if (k === 'i') return run(() => { back = document.activeElement; open('#items'); });
    const box = k === '/' && document.querySelector('input[type=search],#product-search,#searchInput,#search-input,#searchInput,#globalSearch,#search,input[placeholder*="earch" i]');
    if (box) run(() => { box.focus(); box.select(); });
    return;
  }
  if (!items) return;
  if (k === 'i') return run(() => screen === 'items' ? list() : itemsView());
  if (k === 'd' || k === 'b' || k === 'Backspace') return run(list);
  if (k === '/') return run(() => { if (screen !== 'list') list(); $('q').focus(); $('q').select(); });
  if (screen !== 'list' && /^[1-6]$/.test(k)) return run(() => setRange(PRESETS[k - 1][0]));
  if (screen !== 'detail') return;
  if (k === 'ArrowRight') return run(() => cycle(1));
  if (k === 'ArrowLeft') return run(() => cycle(-1));
  if (k === 'a') return run(() => { $('ta').focus(); $('ta').select(); });
  if (k === 'o' && $('shop')) return run(() => $('shop').click());
  const act = { f: 'fav', c: 'add', l: 'copy' }[k]; if (act) run(() => click(act));
}
window.addEventListener('keydown', e => { if (!host.contains(e.target)) onKey(e); });
root.addEventListener('keydown', onKey);
async function photoNote() {
  const n = $('note'); let c = 0;
  if (items) for (const p of items) if (!p.img || dead.has(p.img) && !isDown(p.img)) c++;
  n.hidden = !c; n.innerHTML = `<span>${c.toLocaleString()} <span class="hidem">without a photo</span> ${hidePics ? 'hidden' : 'shown'}</span> <u>${hidePics ? 'Show' : 'Hide'}</u>`; n.title = 'Show or hide items without a photo (P)';
}
$('csv').onclick = () => { if (items) csv(); };
root.addEventListener('error', e => {
  const im = e.target; if (im.tagName !== 'IMG') return;
  const full = im.getAttribute('data-full');
  if (full && im.getAttribute('src') !== full) { im.src = full; return; }
  if (full) { if (servers.get(hostOf(full)) === 'up') { dead.add(full); put('dead', [...dead].slice(-3000)); } else probe(full); }
  im.remove();
}, true);
dlg.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const p = current, d = b.dataset;
  if (d.id) { seq = view.map(x => x.id); return detail(byId.get(d.id)); }
  if (d.fav) { flip(d.fav); const on = favs.has(d.fav); b.setAttribute('aria-pressed', on); b.textContent = on ? '★' : '☆'; return; }
  if (d.range) return setRange(+d.range);
  if (b.id === 'more') { st.n += 60; const y = body.scrollTop; list(); body.scrollTop = y; return; }
  switch (d.act) {
    case 'retry': return open();
    case 'back': return list();
    case 'prev': return cycle(-1);
    case 'next': return cycle(1);
    case 'more': dlg.close(); return p.more[1]();
    case 'compare': return comparison();
    case 'clear': compare = []; return current ? detail(current) : list();
    case 'fav': flip(p.id); b.setAttribute('aria-pressed', favs.has(p.id)); b.innerHTML = (favs.has(p.id) ? '★ Saved' : '☆ Save') + ' <kbd>F</kbd>'; return;
    case 'add': if (compare.includes(p)) compare = compare.filter(x => x !== p); else if (compare.length < 4) compare.push(p); else return say('You can compare up to 4 products.');
      b.setAttribute('aria-pressed', compare.includes(p)); b.innerHTML = (compare.includes(p) ? 'In comparison' : 'Add to comparison') + ' <kbd>C</kbd>'; return bar();
    case 'alert': { const v = num($('ta').value); if (v <= 0) return $('ta').focus(); alerts[p.id] = v; put('alerts', alerts); say('Alert saved'); return detail(p); }
    case 'unalert': delete alerts[p.id]; put('alerts', alerts); return detail(p);
    case 'copy': try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link copied'; } catch { b.textContent = 'Copy the address bar'; }
  }
});
document.body.appendChild(host);
/** For the pages: open(id, ids) shows an item, hidden(photo) says whether to leave it out, picture/small give a photo that loads. */
window.GodKit = { priceStats, isLow, moved, picture, small, hidden, tile, open: (id, ids) => { back = document.activeElement; return open(String(id), ids); }, items: () => open('#items'), help,
  /** The product with its price facts: low, great, good, recent, chg, vsAvg, isNew. Null until the `godkit:ready` event. */
  get: id => items ? byId.get(String(id)) || null : null };
watchPictures();
document.dispatchEvent(new CustomEvent('godkit:pictures')); // a page that drew its list before this script loaded filters it now
const q = new URLSearchParams(location.search);
if (q.has('god')) {
  st.q = q.get('gq') || ''; st.c = q.get('gc') || '';
  if (FILTERS.some(f => f[0] === q.get('gf'))) st.f = q.get('gf');
  if (SORTS.some(s => s[0] === q.get('gs'))) st.sort = q.get('gs');
  if (['chg', 'new', 'seen'].includes(q.get('gw'))) { st.w = q.get('gw'); st.from = day(q.get('ga')); st.to = day(q.get('gb')); }
  open(q.get('god') === 'items' ? '#items' : q.get('gp')).then(photoNote);
} else {
  // Get ready once the page has settled, so the first graph opens without a wait
  const ready = () => load().then(() => { bar(); photoNote(); }).catch(e => console.warn('[god-kit]', e.message));
  if (!(navigator.connection && navigator.connection.saveData) || Object.keys(alerts).length) addEventListener('load', () => setTimeout(ready, 2500), { once: true });
  if (document.readyState === 'complete') setTimeout(ready, 2500);
}
})();
