// Filtering and sorting for the deal finder. Pure functions over the deal
// list — no DOM — so the test suite can exercise them without a browser.
//
// state: { q, category, store, mindisc, sort }
//   q: free-text search over title + store + category (case-insensitive)
//   category / store: exact match, or '' for all
//   mindisc: minimum discount percent (0 = any)
//   sort: 'saving' | 'percent' | 'price' | 'verdict'
// Ties always break the same way (saving, then percent, then title), so the
// order is deterministic run to run.

import { percentOff, rawPercentOff, savings, verdictRank } from './verdict.js';

const bySaving = (a, b) =>
  savings(b) - savings(a) || percentOff(b) - percentOff(a) || (a.title ?? '').localeCompare(b.title ?? '');
const byPercent = (a, b) =>
  percentOff(b) - percentOff(a) || savings(b) - savings(a) || (a.title ?? '').localeCompare(b.title ?? '');
const byPrice = (a, b) =>
  a.price - b.price || percentOff(b) - percentOff(a) || (a.title ?? '').localeCompare(b.title ?? '');
const byVerdict = (a, b) =>
  verdictRank(a.verdict) - verdictRank(b.verdict) || savings(b) - savings(a) || (a.title ?? '').localeCompare(b.title ?? '');

const SORTS = { saving: bySaving, percent: byPercent, price: byPrice, verdict: byVerdict };

// Shareable filtered views: ?q=airpods&category=Audio&store=Target
// &mindisc=50&sort=percent presets the toolbar on load. Pure: takes a
// URLSearchParams (or anything with .get) and returns the matching state
// fields, ignoring values that are not one of the known options.
export function initialStateFromParams(params) {
  const get = (k) => (params && typeof params.get === 'function' ? params.get(k) : null);
  const state = {};
  const q = get('q');
  if (q) state.q = q;
  const category = get('category');
  if (category) state.category = category;
  const store = get('store');
  if (store) state.store = store;
  const mindisc = Number(get('mindisc'));
  // Only the select's own options are accepted: an unknown value (e.g. 25)
  // would leave the select blank while the filter silently ran at 0%.
  if ([20, 30, 40, 50].includes(mindisc)) state.mindisc = mindisc;
  const sort = get('sort');
  if (sort && SORTS[sort]) state.sort = sort;
  return state;
}

export function applyFilters(all, state) {
  const needle = (state.q ?? '').trim().toLowerCase();
  const shown = all.filter((d) => {
    if (state.category && d.category !== state.category) return false;
    if (state.store && d.store !== state.store) return false;
    if (rawPercentOff(d) < (state.mindisc ?? 0)) return false;
    if (needle && !`${d.title} ${d.store} ${d.category}`.toLowerCase().includes(needle)) return false;
    return true;
  });
  return shown.sort(SORTS[state.sort] ?? bySaving);
}
