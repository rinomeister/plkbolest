// Data model + everything derived from data/lifters.json.
import raw from '../../data/lifters.json';
import overrides from '../../data/meet-overrides.json';
import { divLabel, f } from './format';

export interface RawComp {
  date: string;
  competition: string;
  place: number;
  division: string;
  weightClass: string;
  bodyweight: number | null;
  squat: number | null;
  bench: number | null;
  deadlift: number | null;
  total: number | null;
  goodlift: number | null;
  federation: string;
  country: string;
  event: string;
}

export interface Meet {
  date: string;
  comp: string;
  place: number;
  div: string;
  cls: string;
  bw: number | null;
  s: number | null;
  b: number | null;
  d: number | null;
  t: number | null;
  gl: number | null;
  fed: string;
  country: string;
  event: string;
}

export type Metric = 's' | 'b' | 'd' | 't' | 'gl';

export interface Lifter {
  id: string;
  slug: string;
  first: string;
  last: string;
  name: string;
  initials: string;
  url: string;
  photoFile: string | null; // basename in src/assets/lifters
  pb: Record<Metric, number>;
  meets: Meet[]; // newest first
}

export interface ClubData {
  retrieved: string;
  lifters: Lifter[];
  club: Record<Metric, number>;
}

const toMeet = (c: RawComp): Meet => ({
  date: c.date,
  comp: c.competition,
  place: c.place,
  div: c.division,
  cls: c.weightClass,
  bw: c.bodyweight,
  s: c.squat,
  b: c.bench,
  d: c.deadlift,
  t: c.total,
  gl: c.goodlift,
  fed: c.federation,
  country: c.country,
  event: c.event,
});

const max = (xs: (number | null)[]) => xs.reduce<number>((a, v) => (v != null && v > a ? v : a), 0);

export function loadClub(): ClubData {
  const lifters: Lifter[] = (raw.lifters as any[]).map((l) => {
    const meets = (l.competitions as RawComp[])
      .map(toMeet)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const pbRaw = l.personalBests ?? {};
    // Stored PBs win; otherwise derive. Total/GL PBs only count full SBD meets.
    const full = meets.filter(isFull);
    const pb: Record<Metric, number> = {
      s: pbRaw.squat ?? max(meets.map((m) => m.s)),
      b: pbRaw.bench ?? max(meets.map((m) => m.b)),
      d: pbRaw.deadlift ?? max(meets.map((m) => m.d)),
      t: pbRaw.total ?? max(full.map((m) => m.t)),
      gl: pbRaw.goodlift ?? max(full.map((m) => m.gl)),
    };
    const first: string = l.firstName;
    const last: string = l.lastName;
    return {
      id: l.id,
      slug: l.openipfSlug,
      first,
      last,
      name: `${first} ${last}`,
      initials: (first[0] + last[0]).toUpperCase(),
      url: l.openipfUrl ?? `https://www.openipf.org/u/${l.openipfSlug}`,
      photoFile: l.photo ? String(l.photo).split('/').pop()! : null,
      pb,
      meets,
    };
  });
  const club = { s: 0, b: 0, d: 0, t: 0, gl: 0 } as Record<Metric, number>;
  lifters.forEach((l) => (Object.keys(club) as Metric[]).forEach((k) => (club[k] = Math.max(club[k], l.pb[k] || 0))));
  return { retrieved: raw.retrieved, lifters, club };
}

export const isFull = (m: Meet) => m.s != null && m.b != null && m.d != null;

export type SortKey = 'total' | 'gl' | 'name';

export function sortLifters(list: Lifter[], sort: SortKey): Lifter[] {
  const l = list.slice();
  if (sort === 'total') l.sort((a, b) => b.pb.t - a.pb.t || b.pb.gl - a.pb.gl);
  else if (sort === 'gl') l.sort((a, b) => b.pb.gl - a.pb.gl);
  else l.sort((a, b) => a.last.localeCompare(b.last, 'hr') || a.first.localeCompare(b.first, 'hr'));
  return l;
}

/** "120+ kg · Seniori / Juniori": latest class + every division contested in the latest season. */
export function teamMeta(l: Lifter): string {
  const latest = l.meets[0];
  if (!latest) return '';
  const year = latest.date.slice(0, 4);
  const divs: string[] = [];
  l.meets.filter((m) => m.date.startsWith(year)).forEach((m) => {
    const d = divLabel(m.div);
    if (!divs.includes(d)) divs.push(d);
  });
  return `${latest.cls} kg · ${divs.join(' / ')}`;
}

export function homeStats(data: ClubData) {
  const all = data.lifters.flatMap((l) => l.meets);
  const firstYear = all.reduce((y, m) => (m.date.slice(0, 4) < y ? m.date.slice(0, 4) : y), '9999');
  const best = data.lifters.reduce((a, l) => (l.pb.t > a.pb.t ? l : a), data.lifters[0]);
  return {
    lifters: data.lifters.length,
    entries: all.length,
    firstYear,
    wins: all.filter((m) => m.place === 1).length,
    bestTotal: best?.pb.t ?? 0,
  };
}

const NUM_WORDS = ['', 'jedan', 'oba', 'tri', 'četiri', 'pet', 'šest', 'sedam', 'osam', 'devet', 'deset'];

/** Most recent competition date in the data, with the club's lifters ranked by place. */
export function latestCompetition(data: ClubData) {
  const date = data.lifters.flatMap((l) => l.meets.map((m) => m.date)).sort().pop()!;
  const rows = data.lifters
    .map((l) => {
      const ms = l.meets.filter((m) => m.date === date);
      if (!ms.length) return null;
      // Prefer the full SBD entry, then the highest total.
      const m = ms.slice().sort((a, b) => Number(isFull(b)) - Number(isFull(a)) || (b.t ?? 0) - (a.t ?? 0))[0];
      return { lifter: l, meet: m };
    })
    .filter((r): r is { lifter: Lifter; meet: Meet } => !!r)
    .sort((a, b) => a.meet.place - b.meet.place);
  const m0 = rows[0].meet;
  const endDate: string | undefined = (overrides.dates as Record<string, { endDate?: string }>)[date]?.endDate;
  const n = rows.length;
  let together: string;
  if (n === data.lifters.length && n > 1) {
    together = n === 2 ? 'Oba dizača kluba na istoj platformi.' : `Sva ${NUM_WORDS[n] ?? n} dizača kluba na istoj platformi.`;
  } else if (n === 1) {
    together = 'Jedan dizač kluba na platformi.';
  } else {
    together = `${n} dizača kluba na platformi.`;
  }
  return {
    date,
    endDate,
    name: m0.comp,
    fed: m0.fed,
    together,
    rows: rows.map(({ lifter, meet }) => ({
      place: meet.place,
      name: lifter.name,
      sub: `${meet.cls} kg · ${[meet.s, meet.b, meet.d].filter((v) => v != null).map(f).join(' / ')}`,
      total: f(meet.t),
    })),
  };
}
