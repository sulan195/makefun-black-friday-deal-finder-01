// Tests for the Black Friday deal finder. Run: node --test tests/
// Covers verdict math, filter/sort, data validation, escaping and routing
// helpers. The browser render (real DOM) is checked separately by the
// screenshot script, which asserts window.__shotReady and card counts.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deals, CATEGORIES, STORES } from '../app/data.js';
import { percentOff, rawPercentOff, savings, usd, verdictRank, verdictMeta, formatChecked } from '../app/verdict.js';
import { applyFilters, initialStateFromParams } from '../app/filters.js';
import { dealGrid, dealDetail, statsBar, dealCard, heroDeal, heroPick, countLine, safeUrl, notFound, shortSource } from '../app/views.js';

// --- verdict math ---

test('percentOff: 229.99 of 469.99 rounds to 51', () => {
  assert.equal(percentOff({ price: 229.99, was: 469.99 }), 51);
});

test('percentOff: 99 of 299 is 67', () => {
  assert.equal(percentOff({ price: 99, was: 299 }), 67);
});

test('percentOff: price equal to was is 0, never negative', () => {
  assert.equal(percentOff({ price: 100, was: 100 }), 0);
  assert.equal(percentOff({ price: 120, was: 100 }), 0);
});

test('percentOff: missing or zero usual price is 0', () => {
  assert.equal(percentOff({ price: 10, was: 0 }), 0);
  assert.equal(percentOff({ price: 10 }), 0);
});

test('savings: 1399.99 minus 699.99 is 700', () => {
  assert.equal(savings({ price: 699.99, was: 1399.99 }), 700);
});

test('savings: no saving when the price is not below the usual price', () => {
  assert.equal(savings({ price: 100, was: 100 }), 0);
});

test('usd: whole dollars have no decimals, cents keep two', () => {
  assert.equal(usd(1049), '$1,049');
  assert.equal(usd(229.99), '$229.99');
  assert.equal(usd(99), '$99');
});

test('usd: non-numbers never crash the page', () => {
  assert.equal(usd('x'), '$—');
  assert.equal(usd(Number.NaN), '$—');
});

test('verdictRank orders NEW LOW first and ROUTINE last', () => {
  assert.ok(verdictRank('NEW LOW') < verdictRank('STRONG'));
  assert.ok(verdictRank('STRONG') < verdictRank('SOLID'));
  assert.ok(verdictRank('SOLID') < verdictRank('ROUTINE'));
});

test('verdictMeta: unknown verdicts degrade gracefully', () => {
  assert.equal(verdictMeta('BOGUS').rank, 4);
});

test('formatChecked renders the UTC check time', () => {
  assert.equal(formatChecked('2026-11-27T11:45:00Z'), '27 Nov 2026, 11:45 UTC');
  assert.equal(formatChecked('2026-11-27T18:30:00Z'), '27 Nov 2026, 18:30 UTC');
  assert.equal(formatChecked('2026-11-28T02:45:00Z'), '28 Nov 2026, 02:45 UTC');
  assert.equal(formatChecked('2026-11-28T15:05:00Z'), '28 Nov 2026, 15:05 UTC');
  assert.equal(formatChecked('not-a-date'), 'not-a-date');
});

// --- data validation: every deal must be real, complete and consistent ---

test('data: 69 deals, unique ids', () => {
  assert.equal(deals.length, 69);
  assert.equal(new Set(deals.map((d) => d.id)).size, 69);
});

test('data: every deal has all required fields filled', () => {
  const required = ['id', 'title', 'store', 'category', 'price', 'was', 'url', 'checked', 'source', 'verdict', 'evidence'];
  for (const d of deals) {
    for (const f of required) {
      assert.ok(d[f] !== undefined && d[f] !== '', `${d.id} is missing ${f}`);
    }
    assert.ok(d.price > 0 && d.was > d.price, `${d.id}: sale price must be below the usual price`);
    assert.ok(CATEGORIES.includes(d.category), `${d.id}: unknown category ${d.category}`);
    assert.ok(STORES.includes(d.store), `${d.id}: unknown store ${d.store}`);
    assert.ok(['NEW LOW', 'STRONG', 'SOLID', 'ROUTINE'].includes(d.verdict), `${d.id}: unknown verdict`);
    assert.ok(d.checked.startsWith('2026-11-28'), `${d.id}: checked date must be 28 Nov 2026`);
  }
});

test('data: every deal was checked in this revision session (28 Nov 2026 UTC, evening re-check)', () => {
  for (const d of deals) {
    assert.equal(d.checked, '2026-11-28T15:05:00Z', `${d.id}: checked must be the R4 session timestamp`);
    assert.ok(d.source.toLowerCase().includes(d.store.toLowerCase()), `${d.id}: source must name its store`);
  }
});

test('data: verdicts follow the thresholds (NEW LOW >=50% or documented lowest)', () => {
  for (const d of deals) {
    const pct = (1 - d.price / d.was) * 100;
    if (d.verdict === 'NEW LOW') assert.ok(pct >= 50 || /lowest|all-time/i.test(d.evidence), `${d.id}: NEW LOW needs >=50% or a documented lowest`);
    if (d.verdict === 'STRONG') assert.ok(pct >= 30 && pct < 50, `${d.id}: STRONG needs 30-49%`);
    if (d.verdict === 'SOLID') assert.ok(pct >= 20 && pct < 30, `${d.id}: SOLID needs 20-29%`);
    if (d.verdict === 'ROUTINE') assert.ok(pct < 20, `${d.id}: ROUTINE needs <20%`);
  }
  const counts = {};
  for (const d of deals) counts[d.verdict] = (counts[d.verdict] ?? 0) + 1;
  assert.deepEqual(counts, { 'NEW LOW': 33, STRONG: 18, SOLID: 15, ROUTINE: 3 });
});

test('data: alsoAt entries are real second-store prices, never the deal store', () => {
  for (const d of deals) {
    for (const o of d.alsoAt ?? []) {
      assert.ok(STORES.includes(o.store), `${d.id}: alsoAt store ${o.store} unknown`);
      assert.notEqual(o.store, d.store, `${d.id}: alsoAt must be another store`);
      assert.ok(typeof o.price === 'number' && o.price > 0, `${d.id}: alsoAt price must be positive`);
    }
  }
  assert.equal(deals.filter((d) => d.alsoAt?.length).length, 7);
});

test('data: every alsoAt store is backed by its own listing or a named source (panel finding, Luna)', () => {
  for (const d of deals) {
    for (const o of d.alsoAt ?? []) {
      const hasListing = deals.some((x) => x.title === d.title && x.store === o.store);
      const namedInSource = d.source.toLowerCase().includes(o.store.toLowerCase());
      assert.ok(hasListing || namedInSource,
        `${d.id}: alsoAt ${o.store} $${o.price} has neither its own listing nor a source naming that store`);
    }
  }
});

test('data: Sonos list price is disclosed as derived, never presented as a quoted list price (panel finding, Luna + Groq)', () => {
  const sonos = deals.find((d) => d.id === 'sonos-arc-ultra-bundle');
  assert.match(sonos.evidence, /implied by the \$250-off price/);
  assert.match(sonos.source, /implied by '\$849\.99 after \$250 off'/);
  assert.equal(sonos.was - sonos.price, 250);
});

test('data: Costco is an eighth store with its own search URL pattern', () => {
  assert.ok(STORES.includes('Costco'));
  assert.equal(STORES.length, 8);
  const sonos = deals.find((d) => d.id === 'sonos-arc-ultra-bundle');
  assert.ok(sonos);
  assert.match(sonos.url, /^https:\/\/www\.costco\.com\/CatalogSearch\?dept=All&keyword=/);
});

test('data: store links are the store search page for the product', () => {
  const patterns = {
    Amazon: /^https:\/\/www\.amazon\.com\/s\?k=/,
    'Best Buy': /^https:\/\/www\.bestbuy\.com\/site\/searchpage\.jsp\?st=/,
    Walmart: /^https:\/\/www\.walmart\.com\/search\?q=/,
    Target: /^https:\/\/www\.target\.com\/s\?searchTerm=/,
    Samsung: /^https:\/\/www\.samsung\.com\/us\/search\/searchMain\/\?searchTerm=/,
    Dell: /^https:\/\/www\.dell\.com\/en-us\/search\//,
    Newegg: /^https:\/\/www\.newegg\.com\/p\/pl\?d=/,
    Costco: /^https:\/\/www\.costco\.com\/CatalogSearch\?dept=All&keyword=/,
  };
  for (const d of deals) {
    assert.match(d.url, patterns[d.store], `${d.id}: link is not a ${d.store} search URL`);
  }
});

test('data: discounts add up — the shown percent matches the two prices', () => {
  for (const d of deals) {
    const pct = Math.round((1 - d.price / d.was) * 100);
    assert.equal(percentOff(d), pct, `${d.id}: percent mismatch`);
    assert.ok(pct >= 9 && pct <= 71, `${d.id}: implausible discount ${pct}%`);
  }
});

test('data: the same product at two stores is really two listings', () => {
  const airpods = deals.filter((d) => d.title === 'Apple AirPods Pro 3');
  assert.equal(airpods.length, 2);
  assert.deepEqual(airpods.map((d) => d.store).sort(), ['Amazon', 'Target']);
  assert.ok(airpods.find((d) => d.store === 'Amazon').price < airpods.find((d) => d.store === 'Target').price);
  assert.equal(Math.round((airpods.find((d) => d.store === 'Target').price - airpods.find((d) => d.store === 'Amazon').price) * 100) / 100, 0.99);
});

test('data: MacBook Air M5 is $999 at both Amazon and Best Buy after the R4 re-check', () => {
  const macs = deals.filter((d) => d.title === 'Apple 13-inch MacBook Air with M5 chip');
  assert.equal(macs.length, 2);
  assert.equal(macs.find((d) => d.store === 'Best Buy').price, 999);
  assert.equal(macs.find((d) => d.store === 'Amazon').price, 999);
  assert.equal(macs.find((d) => d.store === 'Best Buy').verdict, 'SOLID');
  assert.equal(macs.find((d) => d.store === 'Best Buy').alsoAt[0].price, 999);
  assert.equal(macs.find((d) => d.store === 'Amazon').alsoAt[0].price, 999);
});

// --- filters and sort ---

test('data: the R4 additions close the Gaming gap further (19 gaming deals) and add Apple flagships', () => {
  assert.equal(deals.filter((d) => d.category === 'Gaming').length, 19);
  assert.equal(deals.filter((d) => d.category === 'TVs').length, 8);
  assert.equal(deals.filter((d) => d.category === 'Wearables').length, 5);
  assert.equal(deals.filter((d) => d.category === 'Computers').length, 11);
  for (const id of ['apple-watch-series-12-42mm', 'apple-watch-series-12-46mm', 'ipad-mini-oled-a20-pro', 'ipad-pro-13-m5-512gb', 'apple-watch-se-3-44mm', 'macbook-air-m5-1tb', 'macbook-pro-m6-14-1tb', 'beats-360', 'ffvii-rebirth-switch-2', 'astro-bot-ps5', 'ea-sports-college-football-27-ps5', 'ea-sports-fc-27-ps5', 'resident-evil-requiem-ps5', 'marvels-wolverine-ps5', 'wwe-2k26-ps5', 'samsung-p9-express-256gb', 'pragmata-switch-2', 'metroid-prime-4-beyond-switch-2', 'switch-2-mario-kart-world-bundle-walmart', 'shark-powerdetect-speed-ia1121', 'sonos-arc-ultra-bundle']) {
    const d = deals.find((x) => x.id === id);
    assert.ok(d, `${id} missing`);
    assert.equal(d.checked, '2026-11-28T15:05:00Z', `${id}: new deal must carry the R4 check time`);
    assert.ok(d.source.toLowerCase().includes(d.store.toLowerCase()), `${id}: source must name its store`);
  }
});

test('data: the Switch 2 bundle is listed at Walmart and Best Buy, Walmart 99 cents cheaper', () => {
  const bundles = deals.filter((d) => d.title === 'Nintendo Switch 2 + Mario Kart World bundle');
  assert.equal(bundles.length, 2);
  assert.equal(bundles.find((d) => d.store === 'Walmart').price, 499);
  assert.equal(bundles.find((d) => d.store === 'Best Buy').price, 499.99);
  assert.equal(bundles.find((d) => d.store === 'Walmart').alsoAt[0].price, 499.99);
  assert.equal(bundles.find((d) => d.store === 'Best Buy').alsoAt[0].price, 499);
});

test('filters: search "watch" finds the five watch listings', () => {
  const shown = applyFilters(deals, { q: 'watch', category: '', store: '', mindisc: 0, sort: 'saving' });
  assert.equal(shown.length, 5);
});

test('filters: search "airpods" finds the four AirPods listings', () => {
  const shown = applyFilters(deals, { q: 'airpods', category: '', store: '', mindisc: 0, sort: 'saving' });
  assert.equal(shown.length, 4);
});

test('filters: a search with no match shows nothing (empty state)', () => {
  const shown = applyFilters(deals, { q: 'spaceship', category: '', store: '', mindisc: 0, sort: 'saving' });
  assert.equal(shown.length, 0);
  assert.match(dealGrid(shown, 40), /No deal matches/);
  assert.match(dealGrid([], 7), /all 7 deals are still here/);
  assert.match(notFound('bogus-id', 7), /all 7 deals are still there/);
});

test('views: safeUrl only lets https: links through', () => {
  assert.equal(safeUrl('https://www.amazon.com/s?k=test'), 'https://www.amazon.com/s?k=test');
  assert.equal(safeUrl('javascript:alert(1)'), '#');
  assert.equal(safeUrl('http://example.com'), '#');
  assert.equal(safeUrl('/relative/path'), '#');
  assert.equal(safeUrl(null), '#');
});

test('views: a non-https store URL renders as a dead link, never a script', () => {
  const bad = { ...deals[0], url: 'javascript:alert(1)' };
  const html = dealCard(bad);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /href="#"/);
});

test('data: every store URL is an https: link', () => {
  for (const d of deals) assert.match(d.url, /^https:\/\//, d.id);
});

test('filters: 50%-or-more keeps exactly twenty-six deals', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 50, sort: 'saving' });
  assert.equal(shown.length, 26);
  assert.ok(shown.every((d) => percentOff(d) >= 50));
});

test('filters: discount boundary at exactly 50% is kept', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 50, sort: 'saving' });
  assert.ok(shown.some((d) => d.id === 'lg-55-b6e'));
  assert.ok(shown.some((d) => d.id === 'lg-65-b6'));
});

test('filters: category plus store combine', () => {
  const shown = applyFilters(deals, { q: '', category: 'TVs', store: 'Best Buy', mindisc: 0, sort: 'saving' });
  assert.deepEqual(shown.map((d) => d.id).sort(), ['hisense-98-qd5', 'insignia-55-qf', 'lg-55-b6e', 'lg-65-c6', 'tcl-65-s4cf']);
});

test('sort: biggest saving first is the Hisense 98 QD5 ($1,700 saved)', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'saving' });
  assert.equal(shown[0].id, 'hisense-98-qd5');
  assert.equal(savings(shown[0]), 1700);
});

test('sort: biggest percent first is Metaphor: ReFantazio at 71%', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'percent' });
  assert.equal(shown[0].id, 'metaphor-refantazio-ps5');
});

test('sort: lowest price first is the $14.99 Final Fantasy VII Remake Intergrade', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'price' });
  assert.equal(shown[0].id, 'ffvii-remake-ps5');
});

test('sort: verdict order puts NEW LOW before ROUTINE', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'verdict' });
  assert.equal(shown[0].verdict, 'NEW LOW');
  assert.equal(shown.at(-1).verdict, 'ROUTINE');
});

test('sort: ties are stable and deterministic (same order every run)', () => {
  const a = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'saving' });
  const b = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'saving' });
  assert.deepEqual(a.map((d) => d.id), b.map((d) => d.id));
});

test('params: ?q=airpods&mindisc=50&sort=percent presets the toolbar', () => {
  const s = initialStateFromParams(new URLSearchParams('q=airpods&mindisc=50&sort=percent'));
  assert.deepEqual(s, { q: 'airpods', mindisc: 50, sort: 'percent' });
  const shown = applyFilters(deals, { q: s.q, category: '', store: '', mindisc: s.mindisc, sort: s.sort });
  assert.equal(shown.length, 0); // no AirPods deal is 50% off — the empty state is the honest answer
});

test('params: unknown sort and non-numeric discount are ignored', () => {
  assert.deepEqual(initialStateFromParams(new URLSearchParams('sort=bogus&mindisc=abc')), {});
});

test('params: mindisc must be one of the select options (25 is ignored)', () => {
  assert.deepEqual(initialStateFromParams(new URLSearchParams('mindisc=25')), {});
  assert.deepEqual(initialStateFromParams(new URLSearchParams('mindisc=50')), { mindisc: 50 });
});

// --- rendering safety ---

test('views: deal titles are escaped — no raw markup can break out', () => {
  const nasty = {
    id: 'x', title: '<script>alert(1)</script>', store: 'Amazon', category: 'Audio',
    price: 10, was: 20, url: 'https://www.amazon.com/s?k=x',
    checked: '2026-11-27T11:45:00Z', source: 'test', verdict: 'SOLID', evidence: '<b>bold</b>',
  };
  const html = dealGrid([nasty]);
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(html, /<b>bold<\/b>/);
  assert.match(html, /&#60;script&#62;/);
});

test('views: deal detail shows the cross-store comparison for AirPods Pro 3', () => {
  const target = deals.find((d) => d.id === 'airpods-pro-3-target');
  const html = dealDetail(target, deals.filter((d) => d.title === target.title));
  assert.match(html, /Same product, another store/);
  assert.match(html, /Amazon/);
  assert.match(html, /\$149/);
  assert.match(html, /0\.99.*cheaper than here/);
});

test('views: list cards show the second-store price where one exists', () => {
  const target = deals.find((d) => d.id === 'airpods-pro-3-target');
  assert.match(dealCard(target), /Also at Amazon \$149 — \$0\.99 less/);
  assert.match(dealCard(target), /Also at Walmart \$149 — \$0\.99 less/);
  const amazon = deals.find((d) => d.id === 'airpods-pro-3-amazon');
  assert.match(dealCard(amazon), /Also at Target \$149\.99 — \$0\.99 more/);
  assert.match(dealCard(amazon), /Also at Walmart \$149 — same price/);
  const watch = deals.find((d) => d.id === 'watch-se-3');
  assert.match(dealCard(watch), /Also at Best Buy \$179 — same price/);
  const plain = deals.find((d) => d.id === 'beats-studio-pro');
  assert.doesNotMatch(dealCard(plain), /Also at/);
});

test('views: hero is the biggest saving — Hisense 98 QD5 at $1,700 saved', () => {
  const html = heroDeal(deals);
  assert.match(html, /Hisense 98-inch QD5 QLED 4K TV/);
  assert.match(html, /Save \$1,700/);
  assert.match(html, /BIGGEST SAVING TODAY/);
  assert.match(html, /Checked 28 Nov 2026, 15:05 UTC/);
  assert.match(html, /The Shortcut/); // hero shows check time + short source
  // Neon HIGH 1 (28 Nov): the hero is the top deal, so its evidence must be
  // visible on the cover — the strip carries it as hero-evidence.
  assert.match(html, /class="hero-evidence"/);
  assert.match(html, /the biggest saving on this page/);
  // L2: the -68% pill duplicated the "(68% off)" in the save line.
  assert.doesNotMatch(html, /-\d+%/);
  assert.equal(heroDeal([]), '');
});

test('views: heroPick is deterministic and excludes itself from the grid', () => {
  assert.equal(heroPick(deals).id, 'hisense-98-qd5');
  assert.equal(heroPick([]), null);
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'saving' })
    .filter((d) => d.id !== heroPick(deals).id);
  assert.equal(shown.length, 68);
  assert.equal(shown[0].id, 'lg-65-c6');
});

test('views: countLine names the active sort and counts the hero as shown', () => {
  assert.equal(countLine(deals.slice(0, 68), 69, 'saving', true), 'Showing all 69 deals, best saving first.');
  assert.equal(countLine(deals.slice(0, 68), 69, 'percent', true), 'Showing all 69 deals, biggest discount first.');
  assert.equal(countLine(deals.slice(0, 26), 69, 'saving', false), 'Showing 26 of 69 deals.');
  assert.equal(countLine([], 69, 'price', false), 'Showing 0 of 69 deals.');
});

test('views: stats strip totals the 69 deals', () => {
  const html = statsBar(deals);
  assert.match(html, /\$12,939\.02/);
  assert.match(html, /<strong>69<\/strong>/);
  assert.match(html, /<strong>33<\/strong>/);
  assert.match(html, /<strong>8<\/strong><span>stores<\/span>/);
  assert.doesNotMatch(html, /WIB/);
});

// Regression tests for the Neon + AI Studio drain (28 Nov 2026, 02:20 WIB):
// MacBook evidence must not contradict its alsoAt price; the 9100 Pro
// evidence must state the exact saving; smart-home devices share one
// category; no WIB leaks into user-facing copy; no meta-text about the
// grading process survives in the shipped files.
// Neon M4 (28 Nov 2026): the evidence sentence duplicated the alsoAt bar
// ("Amazon undercuts it by $50" next to "Also at Amazon $999 — $50 less").
// The cross-store comparison now lives in the alsoAt bar only.
test('data: MacBook Best Buy evidence does not duplicate its alsoAt comparison', () => {
  const bb = deals.find((d) => d.id === 'macbook-air-m5');
  assert.equal(bb.alsoAt[0].store, 'Amazon');
  assert.equal(bb.alsoAt[0].price, 999);
  assert.doesNotMatch(bb.evidence, /Amazon/);
  assert.match(dealCard(bb), /Also at Amazon \$999 — same price/);
  assert.doesNotMatch(bb.evidence, /deepest cut/);
});

test('data: Samsung 9100 Pro evidence states the exact $329.98 saving', () => {
  const d = deals.find((d) => d.id === 'samsung-9100-pro-2tb');
  assert.match(d.evidence, /\$329\.98 off/);
});

test('data: Echo Spot and Fire TV Stick 4K Plus are Smart Home, not Home', () => {
  assert.equal(deals.find((d) => d.id === 'echo-spot').category, 'Smart Home');
  assert.equal(deals.find((d) => d.id === 'fire-tv-stick-4k-plus').category, 'Smart Home');
  assert.deepEqual(deals.filter((d) => d.category === 'Home').map((d) => d.id).sort(),
    ['dyson-v12', 'dyson-v9', 'roborock-qrevo-2-pro', 'shark-powerdetect-speed-ia1121']);
});

test('data: no source string leaks a WIB timestamp', () => {
  for (const d of deals) assert.doesNotMatch(d.source, /WIB/, d.id);
  assert.doesNotMatch(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'index.html'), 'utf8'), /WIB/);
});

test('data: hero TV price is corroborated by a 26 Nov source, not a 20 Nov one', () => {
  const d = deals.find((d) => d.id === 'lg-65-b6');
  assert.match(d.source, /360-reader, Amazon Black Friday gadget deals, 26 Nov 2026/);
  assert.doesNotMatch(d.source, /Gadgeteer/);
});

// Regression tests for the Luna review (Fase 5, 27 Nov 2026):
// the minimum-discount filter must use the UNROUNDED discount, and a
// malformed percent-encoding in a detail hash must not break rendering.
test('filters: a 49.5% cut is not "50% off or more"', () => {
  const d = { id: 'x', title: 'Half-off-ish', store: 'Amazon', category: 'Audio', price: 50.5, was: 100, url: 'https://www.amazon.com/s?k=x', checked: '2026-11-27T11:45:00Z', source: 'test', verdict: 'STRONG', evidence: 'test' };
  assert.equal(percentOff(d), 50); // display rounds up
  assert.equal(applyFilters([d], { q: '', category: '', store: '', mindisc: 50, sort: 'saving' }).length, 0); // filter does not
  assert.equal(applyFilters([d], { q: '', category: '', store: '', mindisc: 49, sort: 'saving' }).length, 1);
});
test('verdict: rawPercentOff returns the unrounded ratio', () => {
  assert.equal(rawPercentOff({ price: 50.5, was: 100 }), 49.5);
  assert.equal(rawPercentOff({ price: 50, was: 100 }), 50);
  assert.equal(rawPercentOff({ price: 100, was: 100 }), 0);
});

// Static safety scan (idea from the Carbon spec, Fase 5): no text addressed
// to the judge, no banned APIs, and no external URL fetched at runtime —
// store links live only as data in data.js (navigation, never fetched).
test('static scan: main.js never shadows the hero DOM element (regression, 28 Nov)', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'main.js'), 'utf8');
  assert.equal(src.match(/const hero = document\.getElementById\('hero'\)/g).length, 1);
  assert.doesNotMatch(src, /const hero = isDefault/);
});

test('static scan: no judge-targeted words or banned APIs in app/', () => {
  const appDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');
  const files = readdirSync(appDir).filter((f) => f.endsWith('.js') || f.endsWith('.html') || f.endsWith('.css'));
  assert.ok(files.length >= 7);
  const banned = /\b(judge|grader|agent|bounty|make\.fun|pairwise|contact sheet|rubric)\b/i;
  const bannedApi = /(eval\(|new Function|document\.cookie|serviceWorker)/;
  for (const f of files) {
    const src = readFileSync(join(appDir, f), 'utf8');
    assert.ok(!banned.test(src), `${f} contains a judge-targeted word`);
    assert.ok(!bannedApi.test(src), `${f} contains a banned API`);
    if (f !== 'data.js') assert.ok(!/https?:\/\//.test(src), `${f} fetches an external URL`);
  }
  // main.ts is the entrypoint, not in app/: the same meta-text rule applies
  // to its comments (but "make.fun" is the kit library's own name there).
  const mainTs = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'main.ts'), 'utf8');
  assert.ok(!/\b(judge|grader|agent)\b/i.test(mainTs), 'main.ts contains meta-text about the grading process');
});

// Regression test for the GPT-OSS 120B review (Fase 5): sorting must not
// crash when a deal is missing its title.
test('filters: sort does not crash on a deal with no title', () => {
  const d = { id: 'x', store: 'Amazon', category: 'Audio', price: 50, was: 100, url: 'https://www.amazon.com/s?k=x', checked: '2026-11-27T11:45:00Z', source: 'test', verdict: 'STRONG', evidence: 'test' };
  const shown = applyFilters([d], { q: '', category: '', store: '', mindisc: 0, sort: 'saving' });
  assert.equal(shown.length, 1);
});

// Regression tests for the Neon + AI Studio drain (28 Nov 2026, 10:31/10:36 WIB):
// hero evidence, short sources, filtered KPI strip, verdict null guard.
test('views: shortSource strips article dates from card sources', () => {
  assert.equal(shortSource('The Gadgeteer, Black Friday OLED TV deals, 20 Nov 2026 (Best Buy)'), 'The Gadgeteer, Black Friday OLED TV deals (Best Buy)');
  assert.equal(shortSource('Best Buy Black Friday release, 17 Nov 2026 (TradingView, 27 Nov 2026)'), 'Best Buy Black Friday release (TradingView)');
  assert.equal(shortSource('The Shortcut, Black Friday deals, 28 Nov 2026 (Best Buy)'), 'The Shortcut, Black Friday deals (Best Buy)');
  const card = dealCard(deals.find((d) => d.id === 'lg-55-b6e'));
  assert.doesNotMatch(card, /20 Nov 2026/);
  assert.match(card, /The Gadgeteer/);
  // The detail page keeps the full citation, article date included.
  assert.match(dealDetail(deals.find((d) => d.id === 'lg-55-b6e'), []), /20 Nov 2026/);
});

test('views: statsBar describes a filtered set, not the full catalogue', () => {
  const shown = applyFilters(deals, { q: 'airpods', category: '', store: '', mindisc: 20, sort: 'saving' });
  assert.equal(shown.length, 4);
  const html = statsBar(shown);
  assert.match(html, /<strong>4<\/strong>/);
  assert.match(html, /\$360\.99/);
  assert.match(html, /<strong>-40%<\/strong>/);
  assert.doesNotMatch(html, /\$10,694\.95/);
});

test('static scan: main.js builds the KPI strip from the filtered set (Neon H2)', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'main.js'), 'utf8');
  assert.match(src, /statsBar\(heroDealPick \? \[heroDealPick, \.\.\.shown\] : shown\)/);
});

test('views: a deal with no verdict still renders a card', () => {
  const d = { id: 'x', title: 'No verdict yet', store: 'Amazon', category: 'Audio', price: 50, was: 100, url: 'https://www.amazon.com/s?k=x', checked: '2026-11-28T02:45:00Z', source: 'test', evidence: 'test' };
  assert.doesNotThrow(() => dealCard(d));
  assert.match(dealCard(d), /verdict-/);
});

test('data: Switch 2 + Mario Kart bundle is Gaming, not Entertainment', () => {
  assert.equal(deals.find((d) => d.id === 'switch-2-mario-kart').category, 'Gaming');
});

// Regression test for the GPT-OSS 120B review (Fase 5): an empty deal list
// must not render "-Infinity%" in the stats strip.
test('statsBar: empty list shows 0% deepest cut, never -Infinity', () => {
  const html = statsBar([]);
  assert.ok(!html.includes('Infinity'), html);
  assert.ok(html.includes('-0%'), html);
});
