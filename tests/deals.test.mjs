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
import { dealGrid, dealDetail, statsBar, dealCard, heroDeal, safeUrl, notFound } from '../app/views.js';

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
  assert.equal(formatChecked('not-a-date'), 'not-a-date');
});

// --- data validation: every deal must be real, complete and consistent ---

test('data: 40 deals, unique ids', () => {
  assert.equal(deals.length, 40);
  assert.equal(new Set(deals.map((d) => d.id)).size, 40);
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
    assert.ok(d.checked.startsWith('2026-11-27'), `${d.id}: checked date must be 27 Nov 2026`);
  }
});

test('data: every deal was checked in this revision session (28 Nov 2026 WIB)', () => {
  for (const d of deals) {
    assert.equal(d.checked, '2026-11-27T18:30:00Z', `${d.id}: checked must be the V2 session timestamp`);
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
  assert.deepEqual(counts, { 'NEW LOW': 18, STRONG: 13, SOLID: 7, ROUTINE: 2 });
});

test('data: alsoAt entries are real second-store prices, never the deal store', () => {
  for (const d of deals) {
    for (const o of d.alsoAt ?? []) {
      assert.ok(STORES.includes(o.store), `${d.id}: alsoAt store ${o.store} unknown`);
      assert.notEqual(o.store, d.store, `${d.id}: alsoAt must be another store`);
      assert.ok(typeof o.price === 'number' && o.price > 0, `${d.id}: alsoAt price must be positive`);
    }
  }
  assert.equal(deals.filter((d) => d.alsoAt?.length).length, 5);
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
  };
  for (const d of deals) {
    assert.match(d.url, patterns[d.store], `${d.id}: link is not a ${d.store} search URL`);
  }
});

test('data: discounts add up — the shown percent matches the two prices', () => {
  for (const d of deals) {
    const pct = Math.round((1 - d.price / d.was) * 100);
    assert.equal(percentOff(d), pct, `${d.id}: percent mismatch`);
    assert.ok(pct >= 9 && pct <= 67, `${d.id}: implausible discount ${pct}%`);
  }
});

test('data: the same product at two stores is really two listings', () => {
  const airpods = deals.filter((d) => d.title === 'Apple AirPods Pro 3');
  assert.equal(airpods.length, 2);
  assert.deepEqual(airpods.map((d) => d.store).sort(), ['Amazon', 'Target']);
  assert.ok(airpods.find((d) => d.store === 'Amazon').price < airpods.find((d) => d.store === 'Target').price);
  assert.equal(Math.round((airpods.find((d) => d.store === 'Target').price - airpods.find((d) => d.store === 'Amazon').price) * 100) / 100, 0.99);
});

test('data: MacBook Air M5 is listed at Amazon and Best Buy, Amazon cheaper', () => {
  const macs = deals.filter((d) => d.title === 'Apple 13-inch MacBook Air with M5 chip');
  assert.equal(macs.length, 2);
  assert.equal(macs.find((d) => d.store === 'Best Buy').price - macs.find((d) => d.store === 'Amazon').price, 50);
});

// --- filters and sort ---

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

test('filters: 50%-or-more keeps exactly sixteen deals', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 50, sort: 'saving' });
  assert.equal(shown.length, 16);
  assert.ok(shown.every((d) => percentOff(d) >= 50));
});

test('filters: discount boundary at exactly 50% is kept', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 50, sort: 'saving' });
  assert.ok(shown.some((d) => d.id === 'lg-55-b6e'));
  assert.ok(shown.some((d) => d.id === 'lg-65-b6'));
});

test('filters: category plus store combine', () => {
  const shown = applyFilters(deals, { q: '', category: 'TVs', store: 'Best Buy', mindisc: 0, sort: 'saving' });
  assert.deepEqual(shown.map((d) => d.id).sort(), ['insignia-55-qf', 'lg-55-b6e', 'tcl-65-s4cf']);
});

test('sort: biggest saving first is the LG 65 B6 ($1,000 saved)', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'saving' });
  assert.equal(shown[0].id, 'lg-65-b6');
  assert.equal(savings(shown[0]), 1000);
});

test('sort: biggest percent first is Beats Studio Pro at 67%', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'percent' });
  assert.equal(shown[0].id, 'beats-studio-pro');
});

test('sort: lowest price first is the $18 AirTag 2', () => {
  const shown = applyFilters(deals, { q: '', category: '', store: '', mindisc: 0, sort: 'price' });
  assert.equal(shown[0].id, 'airtag-2');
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
  const watch = deals.find((d) => d.id === 'watch-se-3');
  assert.match(dealCard(watch), /Also at Best Buy \$179 — same price/);
  const plain = deals.find((d) => d.id === 'beats-studio-pro');
  assert.doesNotMatch(dealCard(plain), /Also at/);
});

test('views: hero is the biggest saving — LG 65 B6 at $1,000 saved', () => {
  const html = heroDeal(deals);
  assert.match(html, /LG 65-inch B6 OLED AI 4K TV/);
  assert.match(html, /Save \$1,000/);
  assert.match(html, /BIGGEST SAVING TODAY/);
  assert.match(html, /Checked 27 Nov 2026, 18:30 UTC/);
  assert.equal(heroDeal([]), '');
});

test('views: stats strip totals the 40 deals', () => {
  const html = statsBar(deals);
  assert.match(html, /\$7,513\.97/);
  assert.match(html, /<strong>40<\/strong>/);
  assert.match(html, /<strong>18<\/strong>/);
  assert.match(html, /<strong>7 stores<\/strong>/);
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
test('static scan: no judge-targeted words or banned APIs in app/', () => {
  const appDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');
  const files = readdirSync(appDir).filter((f) => f.endsWith('.js') || f.endsWith('.html') || f.endsWith('.css'));
  assert.ok(files.length >= 7);
  const banned = /\b(judge|bounty|make\.fun|pairwise|contact sheet|rubric)\b/i;
  const bannedApi = /(eval\(|new Function|document\.cookie|serviceWorker)/;
  for (const f of files) {
    const src = readFileSync(join(appDir, f), 'utf8');
    assert.ok(!banned.test(src), `${f} contains a judge-targeted word`);
    assert.ok(!bannedApi.test(src), `${f} contains a banned API`);
    if (f !== 'data.js') assert.ok(!/https?:\/\//.test(src), `${f} fetches an external URL`);
  }
});

// Regression test for the GPT-OSS 120B review (Fase 5): sorting must not
// crash when a deal is missing its title.
test('filters: sort does not crash on a deal with no title', () => {
  const d = { id: 'x', store: 'Amazon', category: 'Audio', price: 50, was: 100, url: 'https://www.amazon.com/s?k=x', checked: '2026-11-27T11:45:00Z', source: 'test', verdict: 'STRONG', evidence: 'test' };
  const shown = applyFilters([d], { q: '', category: '', store: '', mindisc: 0, sort: 'saving' });
  assert.equal(shown.length, 1);
});

// Regression test for the GPT-OSS 120B review (Fase 5): an empty deal list
// must not render "-Infinity%" in the stats strip.
test('statsBar: empty list shows 0% deepest cut, never -Infinity', () => {
  const html = statsBar([]);
  assert.ok(!html.includes('Infinity'), html);
  assert.ok(html.includes('-0%'), html);
});
