/* Barcode rules, kept apart from the page so they can be tested.
   Accepted: UPC-A, EAN-13, UPC-E (turned into its full UPC-A). Everything else is ignored. */
const digit = s => (10 - [...s].reverse().reduce((t, d, i) => t + d * (i % 2 ? 1 : 3), 0) % 10) % 10;
export const checks = c => /^\d{12,13}$/.test(c) && digit(c.slice(0, -1)) == c.at(-1);
export function expandE(c) { // 8 digits: number system, 6 digits, check digit
  if (!/^[01]\d{7}$/.test(c)) return null; const s = c[0], d = c.slice(1, 7), l = d[5];
  const b = l < '3' ? d.slice(0, 2) + l + '0000' + d.slice(2, 5) : l === '3' ? d.slice(0, 3) + '00000' + d.slice(3, 5) : l === '4' ? d.slice(0, 4) + '00000' + d[4] : d.slice(0, 5) + '0000' + l;
  const u = s + b + c[7]; return checks(u) ? u : null;
}
export function clean(raw, format = '') { // what a camera, a Bluetooth scanner or a person gives us -> one full code, or null
  const c = String(raw).replace(/\D/g, ''); if (format && !/upc_a|ean_13|upc_e/.test(format)) return null;
  if (format === 'upc_e' || c.length === 8) return expandE(c.padStart(8, '0'));
  if (c.length === 13 && c[0] === '0') return checks(c.slice(1)) ? c.slice(1) : null;
  return checks(c) ? c : null;
}
const bare = c => String(c).replace(/^0+/, '');
export function index(items) { const m = new Map(); for (const i of items) { if (!i.u) continue; m.set(bare(i.u), i); const e = /^\d{6,8}$/.test(i.u) && expandE(i.u.padStart(8, '0')); if (e && !m.has(bare(e))) m.set(bare(e), i); } return m; }
export const find = (m, code) => m.get(bare(code)) || (/^\d{11}$/.test(bare(code).padStart(11, '0')) ? m.get(bare(code) + digit(bare(code).padStart(11, '0'))) : undefined);
/* A blurry picture can give a code that looks right but is not. A code from our item list wins after 2 looks, an unknown one needs 5. */
export class Picker {
  constructor(m) { this.m = m; this.n = new Map(); }
  see(list) { let best = null; for (const [raw, f] of list) { const c = clean(raw, f); if (!c) continue; const k = (this.n.get(c) || 0) + 1; this.n.set(c, k); const known = !!find(this.m, c); if (k >= (known ? 2 : 5) && (!best || known)) best = c; } return best && !find(this.m, best) && [...this.n.keys()].some(c => find(this.m, c)) ? null : best; }
}
