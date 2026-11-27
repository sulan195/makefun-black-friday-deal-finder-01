// Pure deal math and formatting for the Black Friday deal finder. No DOM
// here, so every function below is unit-testable on its own.
//
// A deal is { price, was } in US dollars plus a `verdict` string of
// NEW LOW | STRONG | SOLID | ROUTINE, decided when the deal was checked and
// stored with it in data.js — never recomputed from the discount alone, so
// the call the shopper sees is the one a human (agent) made with evidence.

export function percentOff(deal) {
  return Math.round(rawPercentOff(deal));
}

// Unrounded discount percentage: filters must compare against the real
// ratio, not the rounded display number (a 49.5% cut is not "50% off").
export function rawPercentOff(deal) {
  if (!deal || typeof deal.was !== 'number' || deal.was <= 0) return 0;
  if (typeof deal.price !== 'number' || deal.price < 0) return 0;
  if (deal.price >= deal.was) return 0;
  return (1 - deal.price / deal.was) * 100;
}

export function savings(deal) {
  if (!deal || typeof deal.was !== 'number' || typeof deal.price !== 'number') return 0;
  const diff = deal.was - deal.price;
  return diff > 0 ? Math.round(diff * 100) / 100 : 0;
}

export function usd(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '$—';
  const whole = Number.isInteger(n);
  return '$' + n.toLocaleString('en-US', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

const VERDICTS = {
  'NEW LOW': { rank: 0, label: 'NEW LOW', hint: 'a real low, not a dressed-up list price' },
  STRONG: { rank: 1, label: 'STRONG', hint: 'a strong cut with real money saved' },
  SOLID: { rank: 2, label: 'SOLID', hint: 'a genuine cut, worth having' },
  ROUTINE: { rank: 3, label: 'ROUTINE', hint: 'a small cut — buy it for what it is, not the discount' },
};

export function verdictMeta(verdict) {
  return VERDICTS[verdict] ?? { rank: 4, label: String(verdict ?? '—'), hint: '' };
}

export function verdictRank(verdict) {
  return verdictMeta(verdict).rank;
}

// "2026-11-27T11:45:00Z" -> "27 Nov 2026, 11:45 UTC". Falls back to the raw
// string when the value does not parse, so a bad timestamp never blanks a card.
export function formatChecked(iso) {
  if (typeof iso !== 'string') return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}
