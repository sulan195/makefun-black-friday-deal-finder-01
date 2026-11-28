// The deal finder: hash routing, search, filters and sort, all client-side
// over the deals in data.js. Nothing is fetched: the page works from its
// own files alone.
//
//   #/            the list, with search and filters
//   #/deal/<id>   one deal, with a cross-store comparison when the same
//                 product is listed at another store
//
// window.__shotReady is false while a page renders and true once it is on
// screen, so a screenshot script knows when to capture.

import { deals, CATEGORIES, STORES } from './data.js';
import { applyFilters, initialStateFromParams } from './filters.js';
import { dealGrid, statsBar, countLine, dealDetail, notFound, heroDeal, heroPick } from './views.js';

const app = document.getElementById('deals');
const detail = document.getElementById('detail');
const hero = document.getElementById('hero');
const stats = document.getElementById('stats');
const count = document.getElementById('count');
const q = document.getElementById('q');
const category = document.getElementById('category');
const store = document.getElementById('store');
const mindisc = document.getElementById('mindisc');
const sort = document.getElementById('sort');

function option(value, label) {
  const el = document.createElement('option');
  el.value = value;
  el.textContent = label;
  return el;
}

category.append(option('', 'All categories'), ...CATEGORIES.map((c) => option(c, c)));
store.append(option('', 'All stores'), ...STORES.map((s) => option(s, s)));

// A shared link can preset the toolbar: ?q=airpods&mindisc=50&sort=percent
// opens the finder already filtered. Unknown values are ignored.
const preset = initialStateFromParams(new URLSearchParams(location.search));
if (preset.q !== undefined) q.value = preset.q;
if (preset.category !== undefined && CATEGORIES.includes(preset.category)) category.value = preset.category;
if (preset.store !== undefined && STORES.includes(preset.store)) store.value = preset.store;
if (preset.mindisc !== undefined) mindisc.value = String(preset.mindisc);
if (preset.sort !== undefined) sort.value = preset.sort;

function state() {
  return {
    q: q.value,
    category: category.value,
    store: store.value,
    mindisc: Number(mindisc.value),
    sort: sort.value,
  };
}

function render() {
  window.__shotReady = false;
  const match = location.hash.match(/^#\/deal\/([^/?#]+)/);
  if (match) {
    document.body.classList.add('detail-mode');
    // A malformed percent-encoding (e.g. #/deal/%) would make
    // decodeURIComponent throw and leave the page unrendered, so treat
    // an undecodable id as "no such deal" instead.
    let id;
    try { id = decodeURIComponent(match[1]); } catch { id = match[1]; }
    const found = deals.find((d) => d.id === id);
    app.innerHTML = '';
    hero.innerHTML = '';
    count.textContent = '';
    stats.innerHTML = statsBar(deals);
    detail.innerHTML = found
      ? dealDetail(found, deals.filter((d) => d.title === found.title))
      : notFound(id, deals.length);
    document.title = `${found ? found.title : 'No such deal'} | Black Friday Deal Finder`;
  } else {
    document.body.classList.remove('detail-mode');
    detail.innerHTML = '';
    // The hero leads only the unfiltered list: once the shopper searches
    // or filters, the grid itself is the answer. The hero deal is left out
    // of the grid so the cover does not show the same deal twice.
    const s = state();
    const isDefault = !s.q && !s.category && !s.store && s.mindisc === 0 && s.sort === 'saving';
    const heroDealPick = isDefault ? heroPick(deals) : null;
    hero.innerHTML = heroDealPick ? heroDeal(deals) : '';
    const shown = applyFilters(deals, s).filter((d) => !heroDealPick || d.id !== heroDealPick.id);
    // The KPI strip describes what is on screen: the hero (when shown)
    // plus the filtered grid — not the full catalogue once the shopper
    // searches or filters. On the default view this is identical (48 deals).
    stats.innerHTML = statsBar(heroDealPick ? [heroDealPick, ...shown] : shown);
    app.innerHTML = dealGrid(shown, deals.length);
    count.textContent = countLine(shown, deals.length, s.sort, Boolean(heroDealPick));
    document.title = `Black Friday Deal Finder — ${deals.length} verified deals, checked 28 Nov 2026`;
  }
  window.__shotReady = true;
}

function onToolbar() {
  if (location.hash.startsWith('#/deal/')) location.hash = '#/';
  else render();
}

// The search box answers every keystroke; the selects answer on change
// (their native event — 'input' alone is not reliable for selects).
q.addEventListener('input', onToolbar);
for (const el of [category, store, mindisc, sort]) {
  el.addEventListener('change', onToolbar);
}
window.addEventListener('hashchange', render);
render();
