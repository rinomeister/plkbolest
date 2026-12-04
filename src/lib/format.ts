// Croatian display helpers shared by the build (Astro) and the browser (/dizaci island).

const DIV: Record<string, string> = {
  Open: 'Seniori',
  Juniors: 'Juniori',
  'Sub-Juniors': 'Kadeti',
};

export function divLabel(d: string): string {
  if (DIV[d]) return DIV[d];
  if (/^Masters/i.test(d)) return 'Veterani' + d.replace(/^Masters/i, '');
  return d;
}

const MON = ['', 'sij', 'velj', 'ožu', 'tra', 'svi', 'lip', 'srp', 'kol', 'ruj', 'lis', 'stu', 'pro'];

/** 662.5 -> "662,5"; null -> "—" */
export function f(n: number | null | undefined): string {
  return n == null ? '—' : String(Math.round(n * 100) / 100).replace('.', ',');
}

/** "2026-11-06" -> "6. stu 2026." */
export function dTxt(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${+d}. ${MON[+m]} ${y}.`;
}

/** "2026-12-04" -> "4. 12. 2026." */
export function dNum(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${+d}. ${+m}. ${y}.`;
}

/** Date range "6.–8. 11. 2026." (same month) / "30. 11. – 2. 12. 2026." */
export function dRange(start: string, end?: string): string {
  if (!end || end === start) return dNum(start);
  const [y1, m1, d1] = start.split('-');
  const [y2, m2, d2] = end.split('-');
  if (y1 === y2 && m1 === m2) return `${+d1}.–${+d2}. ${+m1}. ${y1}.`;
  if (y1 === y2) return `${+d1}. ${+m1}. – ${+d2}. ${+m2}. ${y1}.`;
  return `${dNum(start)} – ${dNum(end)}`;
}

/** Croatian plural: plural(1,'nastup','nastupa','nastupa') */
export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
