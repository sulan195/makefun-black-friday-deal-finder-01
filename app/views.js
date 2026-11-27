// HTML for the deal finder pages. Every value from the data is escaped
// before it goes into the page, and every price shown is computed by
// verdict.js from the deal's own two prices, so the discount on screen can
// never disagree with the prices beside it.

import { percentOff, savings, usd, verdictMeta, formatChecked } from './verdict.js';

const escape = (s) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function verdictBadge(d) {
  const meta = verdictMeta(d.verdict);
  return `<span class="verdict verdict-${d.verdict.toLowerCase().replace(' ', '-')}" title="${escape(meta.hint)}">${escape(meta.label)}</span>`;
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
  <p class="evidence">${escape(d.evidence)}</p>
  <p class="checked">Checked ${escape(formatChecked(d.checked))} &middot; ${escape(d.source)}</p>
  <p class="actions"><a class="store-link" href="${escape(d.url)}" target="_blank" rel="noopener">View at ${escape(d.store)} &#8599;</a> <a class="details-link" href="#/deal/${encodeURIComponent(d.id)}">Details</a></p>
</article>`;
}

export function dealGrid(shown) {
  if (shown.length === 0) {
    return `<p class="empty">No deal matches that search and those filters. Loosen the discount filter or clear the search box — all 22 deals are still here.</p>`;
  }
  return `<div class="grid">${shown.map(dealCard).join('')}</div>`;
}

export function statsBar(all) {
  const totalSave = all.reduce((sum, d) => sum + savings(d), 0);
  const best = all.length ? Math.max(...all.map((d) => percentOff(d))) : 0;
  const stores = new Set(all.map((d) => d.store)).size;
  const newLows = all.filter((d) => d.verdict === 'NEW LOW').length;
  return `<div class="stat"><strong>${all.length}</strong><span>verified deals</span></div>
  <div class="stat"><strong>${usd(Math.round(totalSave * 100) / 100)}</strong><span>total savings</span></div>
  <div class="stat"><strong>-${best}%</strong><span>deepest cut</span></div>
  <div class="stat"><strong>${newLows}</strong><span>rated NEW LOW</span></div>
  <div class="stat"><strong>${stores} stores</strong><span>checked 27 Nov 2026</span></div>`;
}

export function countLine(shown, total) {
  if (shown.length === total) return `Showing all ${total} deals, best saving first.`;
  return `Showing ${shown.length} of ${total} deals.`;
}

export function dealDetail(d, sameProduct) {
  const pct = percentOff(d);
  const save = savings(d);
  const meta = verdictMeta(d.verdict);
  const others = (sameProduct ?? []).filter((o) => o.id !== d.id);
  const compare = others.length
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
    return `<p><strong>${escape(o.title)}</strong> at ${escape(o.store)}: <strong>${usd(o.price)}</strong> (was ${usd(o.was)}, -${percentOff(o)}%) — ${note}. <a href="${escape(o.url)}" target="_blank" rel="noopener">View at ${escape(o.store)} &#8599;</a></p>`;
  })
  .join('')}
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
  <p class="actions"><a class="store-link" href="${escape(d.url)}" target="_blank" rel="noopener">View at ${escape(d.store)} &#8599;</a></p>
  ${compare}
</article>`;
}

export function notFound(id) {
  return `<article class="detail"><p class="back"><a href="#/">&larr; All deals</a></p>
  <h2>No such deal</h2>
  <p>There is no deal called &ldquo;${escape(id)}&rdquo; in this finder. Go back to the full list — all 22 deals are still there.</p></article>`;
}
