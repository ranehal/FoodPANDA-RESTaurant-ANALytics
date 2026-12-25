/* GOD kit: GroceryGOD's deal tools for every store page.
   Source of truth: GroceryGOD-code/godkit/god-kit.js, copied into each repo by sync.py. Do not edit the copies.
   Usage: <script src="god-kit.js" data-store="pickaboo" defer></script> */
(() => {
'use strict';
const DAY = 864e5;
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const day = v => {
  if (v == null || v === '') return '';
  if (typeof v === 'number') return new Date(v).toISOString().slice(0, 10);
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

if (typeof module !== 'undefined' && module.exports) { module.exports = { priceStats, isLow, moved, classify, verdict }; return; }
window.GodKit = { priceStats, isLow, moved };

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
  daraz: async () => (await json('data/products.json')).map(r => ({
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
    return dedupe(S.dishes.map(d => ({ id: String(d.restKey).split(':').pop() + '-' + d.id, name: d.name, cat: d.primaryCuisine, sub: d.restaurantName, img: d.image, url: '',
      price: d.price, old: d.oldPrice, inStock: true, last: day(S.data.scrapedAt), hist: d.history.map(h => [h.date, h.price]) })));
  },
  foodpanda: async () => {
    const D = await until(() => typeof allDishes !== 'undefined' && allDishes.length && allDishes[0]._history && allDishes);
    return dedupe(D.map(d => ({ id: (d._restaurant ? d._restaurant.id : d.restaurantId) + '-' + d.id, name: d.name, cat: d.category, sub: d.restaurantName, img: d.image, url: '',
      price: num(d.price), old: num(d.oldPrice), inStock: d.isAvailable !== false, last: day(typeof DATA !== 'undefined' && DATA && DATA.scrapedAt), hist: d._history.map(h => [h.date, h.price]) })));
  },
  othoba: () => gridApp(), shwapno: () => gridApp(),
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
    const D = await json('data/meenatracker.json'), cats = Object.fromEntries(D.categories.map(c => [c.id, c.name]));
    return D.products.map(r => ({ id: r.id, name: r.name, cat: cats[r.category_id], img: r.image_url, url: '', sub: r.unit, price: num(r.actual_price), old: 0, inStock: true,
      hist: (r.history || []).map(h => [h[0], h[2]]) }));
  },
};
/** Othoba and Shwapno run older copies of GroceryGOD's own page. */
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
const st = { q: '', f: 'low', c: '', sort: 'deal', oos: false, n: 60 };
let items = null, newest = '', loading = null, view = [], compare = [], current = null;

function load() {
  return loading = loading || (async () => {
    const make = ADAPTERS[STORE];
    if (!make) throw new Error('unknown store ' + STORE);
    const list = (await make()).filter(p => p.name);
    for (const p of list) {
      p.id = String(p.id);
      p.s = p.s || priceStats(p.hist, p.last);
      p.last = p.last || p.s.last || '';
      if (p.last > newest) newest = p.last;
    }
    let tracked = '9999';
    for (const p of list) if (p.s.first && p.s.first < tracked) tracked = p.s.first;
    for (const p of list) { p.tracked = tracked; classify(p, newest); p.hay = `${p.name} ${p.cat || ''} ${p.sub || ''}`.toLowerCase(); }
    return items = list;
  })().catch(e => { loading = null; throw e; });
}
const hits = () => items ? items.filter(p => alerts[p.id] && p.inStock && p.price > 0 && p.price <= alerts[p.id]) : [];

/* ---------- interface (shadow DOM: the page's styles and ours never mix) ---------- */

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const link = u => /^https?:\/\//i.test(u || '') ? u : '';
const CSS = `
:host{--ink:#14130f;--ink2:#1d1b16;--ink3:#29261f;--paper:#f4eddd;--paper2:#c9c0ac;--paper3:#a0977f;--rule:#3a362c;--taka:#4fc98a;--chili:#ff7a62;--haldi:#e8b64a;
 font:14px/1.5 "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--paper)}
*{box-sizing:border-box}button,input,select{font:inherit;color:inherit}
button{cursor:pointer}:focus-visible{outline:2px solid var(--taka);outline-offset:2px}
.mono{font-family:"IBM Plex Mono",ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums}
.fab{position:fixed;right:16px;bottom:16px;z-index:2147483000;display:flex;gap:8px;align-items:center;min-height:44px;padding:0 16px;border:1px solid var(--taka);border-radius:8px;background:var(--ink);color:var(--paper);font-weight:600;box-shadow:0 6px 24px #0008}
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
.d{display:grid;grid-template-columns:200px minmax(0,1fr);gap:18px}.d .im{height:200px;border-radius:8px}
.v{margin:10px 0;padding:10px 12px;border-left:3px solid var(--rule);background:var(--ink2)}.v.low,.v.good{border-color:var(--taka)}.v.wait{border-color:var(--chili)}
.k{display:flex;flex-wrap:wrap;gap:1px;background:var(--rule);border:1px solid var(--rule);margin:12px 0}
.k div{flex:1 1 108px;background:var(--ink);padding:8px 10px}.k span{display:block;color:var(--paper3);font-size:12px}.k b{font-size:16px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.ch{position:relative;border:1px solid var(--rule);border-radius:8px;background:var(--ink2);padding:8px}.ch svg{display:block;width:100%;height:260px;touch-action:pan-y}
.ch text{fill:var(--paper3);font:12px "IBM Plex Mono",ui-monospace,monospace}
.tip{position:absolute;top:8px;pointer-events:none;background:var(--ink);border:1px solid var(--paper3);border-radius:6px;padding:4px 8px;font-size:12px;white-space:nowrap}
.cmp{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 16px;border-top:1px solid var(--rule);background:var(--ink2)}
.sw{display:inline-block;width:12px;height:3px;margin-right:6px;vertical-align:middle}
table{border-collapse:collapse;width:100%}.tw{overflow-x:auto}td,th{border-bottom:1px solid var(--rule);padding:8px;text-align:right;white-space:nowrap}td:first-child,th:first-child{text-align:left;white-space:normal;min-width:160px}
[hidden]{display:none!important}
@media(max-width:640px){dialog{height:100dvh;border:0;border-radius:0}.d{grid-template-columns:minmax(0,1fr)}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.hidem{display:none}header{flex-wrap:wrap}}
@media print{.fab{display:none}}`;

const host = document.createElement('god-kit');
const root = host.attachShadow({ mode: 'open' });
const TITLE = { pickaboo: 'Pickaboo', daraz: 'Daraz', cookups: 'Cookups', cartup: 'CartUp', chaldal: 'Chaldal', foodimart: 'Foodi Mart', foodirest: 'Foodi restaurants',
  foodpanda: 'Foodpanda', othoba: 'Othoba', shwapno: 'Shwapno', sharedeal: 'ShareDeal', meena: 'Meena Bazar' }[STORE] || STORE;
const opts = l => l.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
root.innerHTML = `<style>${CSS}</style>
<button class="fab" type="button" aria-haspopup="dialog">Deals &amp; history <b class="mono" hidden></b></button>
<dialog aria-labelledby="t"><div class="wrap">
<header><div><h2 id="t">${esc(TITLE)}: deals and price history</h2><div class="sub" id="asof"></div></div><span class="sp"></span>
<a class="b hidem" href="https://grocerygod.vercel.app/" target="_blank" rel="noopener">Compare grocery stores ↗</a><button class="b" id="x" type="button">Close</button></header>
<div class="bar" id="bar"><input type="search" id="q" placeholder="Search products" aria-label="Search products"><select id="f" aria-label="Show">${opts(FILTERS)}</select>
<select id="c" aria-label="Category"><option value="">All categories</option></select><select id="s" aria-label="Sort by">${opts(SORTS)}</select>
<label><input type="checkbox" id="o"> Show out of stock</label><button class="b" id="csv" type="button">Export CSV</button></div>
<div class="body" id="body" tabindex="-1" autofocus></div><div class="cmp" id="cmp" hidden></div></div></dialog><div aria-live="polite" id="live" style="position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden"></div>`;
const $ = id => root.getElementById(id);
const dlg = root.querySelector('dialog'), fab = root.querySelector('.fab'), body = $('body');
const say = t => { $('live').textContent = t; };

function filtered() {
  const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
  const test = { all: () => true, low: p => p.low, great: p => p.great, good: p => p.good, wait: p => p.wait, new: p => p.isNew, fav: p => favs.has(p.id), alert: p => alerts[p.id],
    drop: p => p.recent && p.chg <= -1, rise: p => p.recent && p.chg >= 1 }[st.f] || (() => true);
  const list = items.filter(p => (st.oos || p.inStock) && (!st.c || p.cat === st.c) && test(p) && words.every(w => p.hay.includes(w)));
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
const img = p => link(p.img) ? `<img src="${esc(p.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
const card = p => `<article class="card"><button class="open" type="button" data-id="${esc(p.id)}"><span class="im">${img(p)}</span><span class="tx"><span class="nm">${esc(p.name)}</span>${p.sub ? `<span class="sub">${esc(p.sub)}</span>` : ''}
<span class="pr mono">${tk(p.price)}</span>${tag(p)}${p.recent ? `<span class="sub mono ${p.chg < 0 ? 'dn' : 'up'}">${p.chg < 0 ? '▼' : '▲'} ${Math.abs(p.chg).toFixed(1)}% on ${nice(p.s.changed)}</span>` : ''}</span></button>
<button class="fv" type="button" data-fav="${esc(p.id)}" aria-pressed="${favs.has(p.id)}" aria-label="Save ${esc(p.name)}">${favs.has(p.id) ? '★' : '☆'}</button></article>`;

function url() {
  const u = new URL(location.href);
  for (const k of ['god', 'gq', 'gf', 'gc', 'gs', 'gp']) u.searchParams.delete(k);
  if (dlg.open) {
    u.searchParams.set('god', '1');
    if (current) u.searchParams.set('gp', current.id);
    if (st.q) u.searchParams.set('gq', st.q);
    if (st.f !== 'low') u.searchParams.set('gf', st.f);
    if (st.c) u.searchParams.set('gc', st.c);
    if (st.sort !== 'deal') u.searchParams.set('gs', st.sort);
  }
  history.replaceState(history.state, '', u);
}
function list() {
  current = null; $('bar').hidden = false;
  view = filtered();
  const c = f => items.reduce((n, p) => n + (f(p) ? 1 : 0), 0);
  const due = hits();
  body.innerHTML = `<div class="sum"><span><b class="mono">${view.length.toLocaleString()}</b> shown of ${items.length.toLocaleString()}</span><span><b class="mono">${c(p => p.low).toLocaleString()}</b> at an all-time low</span>
<span class="dn"><b class="mono">${c(p => p.recent && p.chg < 0).toLocaleString()}</b> dropped this week</span><span class="up"><b class="mono">${c(p => p.recent && p.chg > 0).toLocaleString()}</b> went up</span>${due.length ? `<span><b class="mono">${due.length}</b> of your price alerts reached</span>` : ''}</div>`
    + (view.length ? `<div class="grid">${view.slice(0, st.n).map(card).join('')}</div>${view.length > st.n ? '<div class="more"><button class="b" id="more" type="button">Show more</button></div>' : ''}`
      : `<div class="msg">${st.f === 'low' && !st.q && !st.c ? 'Nothing is at an all-time low right now. A product only counts if its price was higher before.' : 'Nothing matches. Try another filter or a shorter search.'}</div>`);
  bar(); url();
}
function bar() {
  $('cmp').hidden = !compare.length;
  $('cmp').innerHTML = compare.length ? `<span>${compare.length} to compare</span><button class="b" type="button" data-act="compare" ${compare.length < 2 ? 'disabled' : ''}>Compare</button><button class="b" type="button" data-act="clear">Clear</button>` : '';
  const n = hits().length, b = fab.querySelector('b');
  b.hidden = !n; b.textContent = n; b.setAttribute('aria-label', n + ' price alerts reached');
}

/* ---------- charts ---------- */

const COL = ['#4fc98a', '#e8b64a', '#7db4ff', '#ff7a62'];
/** Step lines on a real time axis: a price holds until the next record. Out-of-stock days are gaps. */
function chart(el, series, days) {
  const W = Math.max(280, el.clientWidth - 18), H = 260, L = 64, R = 12, T = 14, B = 26;
  const end = Math.max(...series.map(s => ts(s.last)));
  const start = Math.max(Math.min(...series.map(s => ts(s.pts[0][0]))), days ? end - days * DAY : -Infinity);
  const span = Math.max(end - start, DAY);
  let lo = Infinity, hi = 0;
  const cut = series.map(s => {
    const out = []; let before = null;
    for (const [d, p] of s.pts) { if (ts(d) < start) before = p; else out.push([ts(d), p]); }
    if (before != null && (!out.length || out[0][0] > start)) out.unshift([start, before]);
    out.forEach(x => { if (x[1] > 0) { lo = Math.min(lo, x[1]); hi = Math.max(hi, x[1]); } });
    return out;
  });
  const pad = Math.max((hi - lo) * 0.12, hi * 0.03, 1); const y0 = Math.max(0, lo - pad), y1 = hi + pad;
  const X = t => L + (t - start) / span * (W - L - R), Y = p => T + (y1 - p) / (y1 - y0) * (H - T - B);
  let g = '';
  for (let i = 0; i < 4; i++) { const v = y0 + (y1 - y0) * i / 3; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#3a362c"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v).toLocaleString()}</text>`; }
  for (let i = 0; i < 4; i++) { const t = start + span * i / 3; g += `<text x="${X(t)}" y="${H - 6}" text-anchor="${i ? i === 3 ? 'end' : 'middle' : 'start'}">${new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</text>`; }
  cut.forEach((c, i) => {
    let d = '', on = false;
    c.forEach(([t, p], j) => {
      const next = j + 1 < c.length ? c[j + 1][0] : ts(series[i].last);
      if (!(p > 0)) { if (on) d += `H${X(t)}`; on = false; return; }
      d += on ? `H${X(t)}V${Y(p)}` : `M${X(t)} ${Y(p)}`; on = true;
      d += `H${Math.max(X(next), X(t) + 1)}`;
    });
    g += `<path d="${d}" fill="none" stroke="${COL[i]}" stroke-width="2.5" stroke-linejoin="round"/>`;
  });
  if (series.length === 1 && moved(series[0])) g += `<line x1="${L}" x2="${W - R}" y1="${Y(series[0].min)}" y2="${Y(series[0].min)}" stroke="#4fc98a" stroke-dasharray="4 5"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Price from ${nice(day(start))} to ${nice(day(end))}, between ${tk(lo)} and ${tk(hi)}">${g}<line id="cur" y1="${T}" y2="${H - B}" stroke="#a0977f" hidden></line></svg><div class="tip mono" hidden></div>`;
  const svg = el.firstChild, tip = el.lastChild;
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), t = start + Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width * W - L) / (W - L - R))) * span;
    const line = cut.map((c, i) => { let p = null; for (const x of c) if (x[0] <= t) p = x[1]; return `${series.length > 1 ? `<span class="sw" style="background:${COL[i]}"></span>` : ''}${p == null ? 'no data' : p > 0 ? tk(p) : 'out of stock'}`; });
    tip.hidden = false; tip.innerHTML = `${nice(day(t))}<br>${line.join('<br>')}`;
    tip.style.left = Math.min(r.width - tip.offsetWidth, Math.max(0, e.clientX - r.left + 12)) + 'px';
  };
  svg.onpointerleave = () => { tip.hidden = true; };
}
let drawn = null, range = 0;
const draw = d => { range = d; chart($('ch'), drawn, d); };
addEventListener('resize', () => { if (dlg.open && $('ch') && $('ch').querySelector('svg')) draw(range); });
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
  current = p; $('bar').hidden = true; url();
  body.innerHTML = '<div class="msg">Loading price history…</div>';
  let s; try { s = await full(p); } catch (e) { s = p.s; }
  if (current !== p) return;
  const [cls, text] = verdict(p), target = alerts[p.id];
  body.innerHTML = `<div class="row"><button class="b" type="button" data-act="back">← Back to list</button></div>
<div class="d"><div class="im">${img(p)}</div><div><h3>${esc(p.name)}</h3><div class="sub">${esc([p.cat, p.sub].filter(Boolean).join(' · '))}</div><div class="v ${cls}">${esc(text)}</div>
<div class="k"><div><span>Now</span><b class="mono">${tk(p.price)}</b></div><div><span>Lowest</span><b class="mono">${s.n ? tk(s.min) : '–'}</b></div><div><span>Average</span><b class="mono">${s.n ? tk(s.avg) : '–'}</b></div><div><span>Highest</span><b class="mono">${s.n ? tk(s.max) : '–'}</b></div>
${p.old > p.price ? `<div><span>Shop's “was” price</span><b class="mono">${tk(p.old)}</b></div>` : ''}</div></div></div>
${p.old > p.price && s.n && p.old > s.max * 1.02 ? `<div class="sub">The shop says it was ${tk(p.old)}, but the highest price recorded here is ${tk(s.max)}.</div>` : ''}
<div class="row">${[[30, '30 days'], [90, '90 days'], [0, 'All']].map(([d, t]) => `<button class="b" type="button" data-range="${d}" aria-pressed="${d === 0}">${t}</button>`).join('')}</div><div class="ch" id="ch"></div>
<div class="row"><label for="ta">Alert me at or below ৳</label><input id="ta" type="number" min="1" step="any" style="width:110px" value="${target || ''}"><button class="b" type="button" data-act="alert">${target ? 'Update alert' : 'Set alert'}</button>${target ? '<button class="b" type="button" data-act="unalert">Remove alert</button>' : ''}<span class="sub">Checked in this browser when you open this page.</span></div>
<div class="row"><button class="b" type="button" data-act="fav" aria-pressed="${favs.has(p.id)}">${favs.has(p.id) ? '★ Saved' : '☆ Save'}</button><button class="b" type="button" data-act="add" aria-pressed="${compare.includes(p)}">${compare.includes(p) ? 'In comparison' : 'Add to comparison'}</button>
<button class="b" type="button" data-act="copy">Copy link</button>${link(p.url) ? `<a class="b" href="${esc(p.url)}" target="_blank" rel="noopener">Open in shop ↗</a>` : ''}</div>`;
  drawn = [s];
  if (s.pts && s.n) draw(0); else $('ch').innerHTML = '<div class="msg">No price history for this product yet.</div>';
  body.scrollTop = 0; body.focus(); bar();
}
async function comparison() {
  const set = compare.slice(); current = null; $('bar').hidden = true;
  body.innerHTML = '<div class="msg">Loading price histories…</div>';
  let S; try { S = await Promise.all(set.map(full)); } catch (e) { body.innerHTML = failed('A price history', e); return; }
  body.innerHTML = `<div class="row"><button class="b" type="button" data-act="back">← Back to list</button></div><div class="ch" id="ch"></div>
<div class="tw"><table><thead><tr><th>Product</th><th>Now</th><th>Lowest</th><th>Average</th><th>Highest</th><th>Against average</th></tr></thead><tbody>${set.map((p, i) => `<tr><td><span class="sw" style="background:${COL[i]}"></span>${esc(p.name)}</td>
${[p.price, S[i].min, S[i].avg, S[i].max].map(v => `<td class="mono">${tk(v)}</td>`).join('')}<td class="mono ${p.vsAvg < 0 ? 'dn' : 'up'}">${p.vsAvg > 0 ? '+' : ''}${p.vsAvg.toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>`;
  drawn = S; draw(0); body.scrollTop = 0; body.focus();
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

async function open(id) {
  if (!dlg.open) dlg.showModal();
  if (!items) {
    body.innerHTML = '<div class="msg">Loading products and prices…</div>';
    try { await load(); } catch (e) { body.innerHTML = failed('The price data', e) + '<div class="more"><button class="b" type="button" data-act="retry">Try again</button></div>'; return; }
    const cats = [...new Set(items.map(p => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    $('c').innerHTML = '<option value="">All categories</option>' + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    $('asof').textContent = newest ? `Prices up to ${nice(newest)}` : '';
  }
  $('q').value = st.q; $('f').value = st.f; $('c').value = st.c; $('s').value = st.sort; $('o').checked = st.oos;
  const p = id && items.find(x => x.id === id);
  if (p) detail(p); else list();
}
const save = () => put('favs', [...favs]);
const flip = id => { favs.has(id) ? favs.delete(id) : favs.add(id); save(); };
fab.onclick = () => open();
$('x').onclick = () => dlg.close();
dlg.addEventListener('close', () => { current = null; url(); fab.focus(); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
for (const t of ['keydown', 'keyup', 'keypress']) host.addEventListener(t, e => e.stopPropagation()); // typing here must not trigger the page's shortcuts
let timer;
$('q').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { st.q = e.target.value.trim(); if (st.q && st.f === 'low') { st.f = 'all'; $('f').value = 'all'; } st.n = 60; if (items) list(); }, 180); };
for (const [id, k] of [['f', 'f'], ['c', 'c'], ['s', 'sort']]) $(id).onchange = e => { st[k] = e.target.value; st.n = 60; if (items) list(); };
$('o').onchange = e => { st.oos = e.target.checked; if (items) list(); };
$('csv').onclick = () => { if (items) csv(); };
root.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
dlg.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const p = current, d = b.dataset;
  if (d.id) return detail(items.find(x => x.id === d.id));
  if (d.fav) { flip(d.fav); const on = favs.has(d.fav); b.setAttribute('aria-pressed', on); b.textContent = on ? '★' : '☆'; return; }
  if (d.range) { root.querySelectorAll('[data-range]').forEach(x => x.setAttribute('aria-pressed', x === b)); if (p && p.s.pts && p.s.n) draw(+d.range); return; }
  if (b.id === 'more') { st.n += 60; const y = body.scrollTop; list(); body.scrollTop = y; return; }
  switch (d.act) {
    case 'retry': return open();
    case 'back': return list();
    case 'compare': return comparison();
    case 'clear': compare = []; return current ? detail(current) : list();
    case 'fav': flip(p.id); b.setAttribute('aria-pressed', favs.has(p.id)); b.textContent = favs.has(p.id) ? '★ Saved' : '☆ Save'; return;
    case 'add': if (compare.includes(p)) compare = compare.filter(x => x !== p); else if (compare.length < 4) compare.push(p); else return say('You can compare up to 4 products.');
      b.setAttribute('aria-pressed', compare.includes(p)); b.textContent = compare.includes(p) ? 'In comparison' : 'Add to comparison'; return bar();
    case 'alert': { const v = num($('ta').value); if (v <= 0) return $('ta').focus(); alerts[p.id] = v; put('alerts', alerts); say('Alert saved'); return detail(p); }
    case 'unalert': delete alerts[p.id]; put('alerts', alerts); return detail(p);
    case 'copy': try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link copied'; } catch { b.textContent = 'Copy the address bar'; }
  }
});
document.body.appendChild(host);
const q = new URLSearchParams(location.search);
if (q.has('god')) {
  st.q = q.get('gq') || ''; st.c = q.get('gc') || '';
  if (FILTERS.some(f => f[0] === q.get('gf'))) st.f = q.get('gf');
  if (SORTS.some(s => s[0] === q.get('gs'))) st.sort = q.get('gs');
  open(q.get('gp'));
} else if (Object.keys(alerts).length) setTimeout(() => load().then(bar).catch(() => {}), 4000);
})();
