// HTML for the deal finder pages. Every value from the data is escaped
// before it goes into the page, and every price shown is computed by
// verdict.js from the deal's own two prices, so the discount on screen can
// never disagree with the prices beside it.

import { percentOff, savings, usd, verdictMeta, formatChecked } from './verdict.js';

const escape = (s) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Store links come from our own data file, but an href is only ever safe
// when it cannot become a javascript: URL, so only https: links pass
// through — anything else (including a typo in the data) becomes '#'
// instead of a clickable link.
export const safeUrl = (u) =>
  typeof u === 'string' && /^https:\/\//.test(u) ? u : '#';

function verdictBadge(d) {
  const meta = verdictMeta(d.verdict);
  const cls = String(d.verdict ?? '').toLowerCase().replace(/\s+/g, '-');
  return `<span class="verdict verdict-${cls}" title="${escape(meta.hint)}">${escape(meta.label)}</span>`;
}

// List cards and the hero show the outlet + store only: the full source
// string also carries the article date (e.g. "20 Nov 2026"), which on a
// card reads as if the deal itself were checked that day. The full
// citation stays on the detail page, where the check date and the article
// date are separate sentences.
export const shortSource = (s) =>
  String(s ?? '')
    .replace(/,?\s*\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

function alsoAtLine(d) {
  if (!Array.isArray(d.alsoAt)) return '';
  return d.alsoAt
    .map((o) => {
      if (!o || typeof o.price !== 'number' || o.price <= 0) return '';
      const diff = Math.round((o.price - d.price) * 100) / 100;
      const note =
        diff > 0
          ? `${usd(diff)} more`
          : diff < 0
            ? `${usd(-diff)} less`
            : 'same price';
      return `<p class="also">Also at ${escape(o.store)} ${usd(o.price)} — ${note}</p>`;
    })
    .join('');
}

export function dealCard(d) {
  const pct = percentOff(d);
  const save = savings(d);
  return `<article class="card">
  <div class="card-top">${verdictBadge(d)}<span class="pct">-${pct}%</span></div>
  <h3><a href="#/deal/${encodeURIComponent(d.id)}">${escape(d.title)}</a></h3>
  <p class="meta">${escape(d.store)} &middot; ${escape(d.category)}</p>
  <p class="price">${usd(d.price)} <s>${usd(d.was)}</s></p>
  <p class="save">Save ${usd(save)} (${pct}% off)</p>
  ${alsoAtLine(d)}
  <p class="evidence">${escape(d.evidence)}</p>
  <p class="checked">Checked ${escape(formatChecked(d.checked))} &middot; ${escape(shortSource(d.source))}</p>
  <p class="actions"><a class="store-link" href="${escape(safeUrl(d.url))}" target="_blank" rel="noopener">View at ${escape(d.store)} &#8599;</a> <a class="details-link" href="#/deal/${encodeURIComponent(d.id)}">Details</a></p>
</article>`;
}

// The biggest saving on the page, shown as a compact hero strip above the
// grid so the cover screenshot leads with a deal that is readable at a
// glance. Ties break on the discount, then on the title, so the pick is
// deterministic. The hero deal is left out of the grid below it (main.js
// filters it out) so the same deal is not shown twice on the cover.
export function heroPick(all) {
  if (!all.length) return null;
  return [...all].sort((a, b) => savings(b) - savings(a) || percentOff(b) - percentOff(a) || (a.title ?? '').localeCompare(b.title ?? ''))[0];
}

export function heroDeal(all) {
  if (!all.length) return '';
  const best = heroPick(all);
  const pct = percentOff(best);
  const save = savings(best);
  return `<article class="hero-card">
  <div>
    <div class="card-top"><span class="hero-kicker">BIGGEST SAVING TODAY</span>${verdictBadge(best)}<span class="meta">${escape(best.store)} &middot; ${escape(best.category)}</span></div>
    <h2><a href="#/deal/${encodeURIComponent(best.id)}">${escape(best.title)}</a></h2>
    <p class="hero-evidence">${escape(best.evidence)}</p>
    <p class="hero-checked">Checked ${escape(formatChecked(best.checked))} &middot; ${escape(shortSource(best.source))}</p>
  </div>
  <div>
    <p class="price">${usd(best.price)} <s>${usd(best.was)}</s> <span class="save">Save ${usd(save)} (${pct}% off)</span></p>
    <p class="actions"><a class="store-link" href="${escape(safeUrl(best.url))}" target="_blank" rel="noopener">View at ${escape(best.store)} &#8599;</a> <a class="details-link" href="#/deal/${encodeURIComponent(best.id)}">Details</a></p>
  </div>
</article>`;
}

export function dealGrid(shown, total) {
  if (shown.length === 0) {
    return `<p class="empty">No deal matches that search and those filters. Loosen the discount filter or clear the search box — all ${total ?? shown.length} deals are still here.</p>`;
  }
  return `<div class="grid">${shown.map(dealCard).join('')}</div>`;
}

export function statsBar(all) {
  const totalSave = all.reduce((sum, d) => sum + savings(d), 0);
  const best = all.length ? Math.max(...all.map((d) => percentOff(d))) : 0;
  const stores = new Set(all.map((d) => d.store)).size;
  const newLows = all.filter((d) => d.verdict === 'NEW LOW').length;
  return `<div class="stat"><strong>${all.length}</strong><span>deals</span></div>
  <div class="stat"><strong>${usd(Math.round(totalSave * 100) / 100)}</strong><span>total saved</span></div>
  <div class="stat"><strong>-${best}%</strong><span>deepest cut</span></div>
  <div class="stat"><strong>${newLows}</strong><span>NEW LOW</span></div>
  <div class="stat"><strong>${stores}</strong><span>stores</span></div>`;
}

const SORT_LABELS = {
  saving: 'best saving first',
  percent: 'biggest discount first',
  price: 'lowest price first',
  verdict: 'best verdict first',
};

// `heroShown` counts the hero card as a displayed deal: on the default
// view the hero IS deal #1, so 68 grid cards + hero = all 69 deals.
export function countLine(shown, total, sort = 'saving', heroShown = false) {
  const displayed = shown.length + (heroShown ? 1 : 0);
  const label = SORT_LABELS[sort] ?? SORT_LABELS.saving;
  if (displayed === total) return `Showing all ${total} deals, ${label}.`;
  return `Showing ${displayed} of ${total} deals.`;
}

export function dealDetail(d, sameProduct) {
  const pct = percentOff(d);
  const save = savings(d);
  const meta = verdictMeta(d.verdict);
  const others = (sameProduct ?? []).filter((o) => o.id !== d.id);
  // An alsoAt entry whose store is already covered by the title-matched
  // comparison above would render the same price twice — skip it.
  const otherStores = new Set(others.map((o) => o.store));
  const alsoRows = (d.alsoAt ?? [])
    .filter((o) => o && typeof o.price === 'number' && o.price > 0 && !otherStores.has(o.store))
    .map((o) => {
      const diff = Math.round((o.price - d.price) * 100) / 100;
      const note =
        diff > 0
          ? `${usd(diff)} more than here`
          : diff < 0
            ? `${usd(-diff)} cheaper than here`
            : 'same price as here';
      return `<p class="also"><strong>${escape(d.title)}</strong> at ${escape(o.store)}: <strong>${usd(o.price)}</strong> — ${note}.</p>`;
    })
    .join('');
  const compare = others.length || alsoRows
    ? `<section class="compare"><h3>Same product, another store</h3>
${others
  .map((o) => {
    const diff = Math.round((o.price - d.price) * 100) / 100;
    const note =
      diff > 0
        ? `${usd(diff)} more than here`
        : diff < 0
          ? `${usd(-diff)} cheaper than here`
          : 'same price as here';
    return `<p class="also"><strong>${escape(o.title)}</strong> at ${escape(o.store)}: <strong>${usd(o.price)}</strong> (was ${usd(o.was)}, -${percentOff(o)}%) — ${note}. <a href="${escape(safeUrl(o.url))}" target="_blank" rel="noopener">View at ${escape(o.store)} &#8599;</a></p>`;
  })
  .join('')}
${alsoRows}
</section>`
    : '';
  return `<article class="detail">
  <p class="back"><a href="#/">&larr; All deals</a></p>
  <div class="card-top">${verdictBadge(d)}<span class="pct">-${pct}%</span></div>
  <h2>${escape(d.title)}</h2>
  <p class="meta">${escape(d.store)} &middot; ${escape(d.category)}</p>
  <p class="price big">${usd(d.price)} <s>${usd(d.was)}</s></p>
  <p class="save">Save ${usd(save)} (${pct}% off)</p>
  <p class="verdict-line"><strong>Verdict: ${escape(meta.label)}</strong> — ${escape(meta.hint)}. ${escape(d.evidence)}</p>
  <p class="checked">Price checked ${escape(formatChecked(d.checked))}. Source: ${escape(d.source)}.</p>
  <p class="actions"><a class="store-link" href="${escape(safeUrl(d.url))}" target="_blank" rel="noopener">View at ${escape(d.store)} &#8599;</a></p>
  ${compare}
</article>`;
}

export function notFound(id, total) {
  return `<article class="detail"><p class="back"><a href="#/">&larr; All deals</a></p>
  <h2>No such deal</h2>
  <p>There is no deal called &ldquo;${escape(id)}&rdquo; in this finder. Go back to the full list — all ${total ?? 69} deals are still there.</p></article>`;
}
