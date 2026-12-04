// HTML renderers for /dizaci. Used at build time (pre-rendered default state)
// and in the browser (sort / lifter switch / chart metric). Pure string output.
import { isFull, type Lifter, type Meet, type Metric, type SortKey } from './club';
import { dTxt, divLabel, esc, f, plural } from './format';

export interface PhotoSet {
  avatar: string; // webp srcset for 52px avatar
  portrait: { avif: string; webp: string; jpg: string; src: string; w: number; h: number };
}
export type Photos = Record<string, PhotoSet | undefined>;

const ACCENT = '#C33529';
const ARROW_UP_RIGHT =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';

export const SORTS: [SortKey, string][] = [
  ['total', 'Total'],
  ['gl', 'GL bodovi'],
  ['name', 'Abecedno'],
];
export const METRICS: [Metric, string][] = [
  ['t', 'Total'],
  ['s', 'Čučanj'],
  ['b', 'Potisak'],
  ['d', 'Mrtvo'],
  ['gl', 'GL'],
];

export function renderSorts(sort: SortKey): string {
  return SORTS.map(
    ([k, label]) =>
      `<button type="button" class="chip${sort === k ? ' on' : ''}" aria-pressed="${sort === k}" data-sort="${k}">${label}</button>`,
  ).join('');
}

function avatar(l: Lifter, photos: Photos): string {
  const p = photos[l.id];
  if (!p) return `<div class="mono" aria-hidden="true">${esc(l.initials)}</div>`;
  return `<img class="av" src="${p.portrait.src}" srcset="${p.avatar}" sizes="52px" width="52" height="52" alt="" loading="lazy" decoding="async">`;
}

export function renderRail(list: Lifter[], sort: SortKey, sel: string, photos: Photos): string {
  return list
    .map((l, i) => {
      const latest = l.meets[0];
      const on = l.id === sel;
      const metricLabel = sort === 'gl' ? 'GL bodovi' : 'Total';
      const metric = sort === 'gl' ? f(l.pb.gl) : `${f(l.pb.t)} kg`;
      return `<button type="button" class="lc${on ? ' on' : ''}" aria-pressed="${on}" data-id="${l.id}">
<div class="lc-top">${avatar(l, photos)}<div><div class="lc-name">${esc(l.name)}</div><div class="lc-meta">${esc(latest ? `${latest.cls} kg · ${divLabel(latest.div)}` : '')}</div></div><div class="rank">#${i + 1}</div></div>
<div class="lc-row"><small>${metricLabel}</small><b>${metric}</b></div>
</button>`;
    })
    .join('');
}

export function renderMetrics(metric: Metric): string {
  return METRICS.map(
    ([k, label]) =>
      `<button type="button" class="${metric === k ? 'on' : ''}" aria-pressed="${metric === k}" data-metric="${k}">${label}</button>`,
  ).join('');
}

export function buildChart(meets: Meet[], metric: Metric) {
  const full = metric === 't' || metric === 'gl';
  const byDate: Record<string, number> = {};
  meets.forEach((m) => {
    if (full && !isFull(m)) return;
    const v = m[metric];
    if (v == null) return;
    if (byDate[m.date] == null || byDate[m.date] < v) byDate[m.date] = v;
  });
  const pts = Object.keys(byDate)
    .sort()
    .map((d) => ({ date: d, v: byDate[d], ts: Date.parse(d) }));
  const W = 640, L = 36, R = 24, T = 30, B = 222;
  const unit = metric === 'gl' ? '' : ' kg';
  if (!pts.length) return { svg: '', aria: 'Nema podataka', first: '—', best: '—', gain: '—' };
  const vs = pts.map((p) => p.v);
  const vmin = Math.min(...vs), vmax = Math.max(...vs);
  const span = Math.max(vmax - vmin, vmax * 0.08);
  const lo = vmin - span * 0.18, hi = vmax + span * 0.12;
  const t0 = pts[0].ts, t1 = pts[pts.length - 1].ts;
  const X = (ts: number) => (t1 === t0 ? (L + W - R) / 2 : L + ((ts - t0) / (t1 - t0)) * (W - R - L));
  const Y = (v: number) => B - ((v - lo) / (hi - lo)) * (B - T);
  const xy = pts.map((p) => ({ x: Math.round(X(p.ts) * 10) / 10, y: Math.round(Y(p.v) * 10) / 10, v: p.v, date: p.date }));
  const best = xy.reduce((a, c) => (c.v > a.v ? c : a), xy[0]);
  const last = xy[xy.length - 1];

  let svg = '';
  for (let i = 0; i < 4; i++) {
    const v = lo + ((hi - lo) * (i + 0.5)) / 4;
    const y = Math.round(Y(v));
    svg += `<line x1="0" x2="640" y1="${y}" y2="${y}" stroke="#26262A" stroke-width="1"/><text x="0" y="${y - 5}" fill="#8A8A90" font-size="12">${Math.round(v)}</text>`;
  }
  const line = xy.map((p) => `${p.x},${p.y}`).join(' ');
  svg += `<path d="M${xy[0].x},${B} L${xy.map((p) => `${p.x},${p.y}`).join(' L')} L${last.x},${B} Z" fill="${ACCENT}" fill-opacity="0.12"/>`;
  svg += `<polyline class="ln" points="${line}" fill="none" stroke="${ACCENT}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
  xy.forEach((p, i) => {
    const show = p === best || p === last || i === 0;
    const anchor = p.x > 560 ? 'end' : p.x < 80 ? 'start' : 'middle';
    svg += `<circle cx="${p.x}" cy="${p.y}" r="${show ? 6 : 4}" fill="${p === best ? ACCENT : '#0F0F11'}" stroke="${ACCENT}" stroke-width="3"/>`;
    if (show) svg += `<text x="${p.x}" y="${p.y - 14}" fill="#F4F1EC" font-size="13" font-weight="700" text-anchor="${anchor}">${f(p.v)}</text>`;
  });
  const seen: Record<string, 1> = {};
  xy.forEach((p) => {
    const yr = p.date.slice(0, 4);
    if (seen[yr]) return;
    seen[yr] = 1;
    svg += `<text x="${p.x}" y="256" fill="#8A8A90" font-size="12" text-anchor="middle">${yr}</text>`;
  });
  const gain = pts.length > 1 ? (last.v - xy[0].v >= 0 ? '+' : '') + f(last.v - xy[0].v) + unit : '—';
  return {
    svg,
    aria: `Graf napretka, ${pts.length} ${plural(pts.length, 'natjecanje', 'natjecanja', 'natjecanja')}, najbolje ${f(best.v)}${unit}`,
    first: f(xy[0].v) + unit,
    best: f(best.v) + unit,
    gain,
  };
}

export function renderChart(meets: Meet[], metric: Metric): string {
  const c = buildChart(meets, metric);
  return `<svg class="chart" viewBox="0 0 640 260" role="img" aria-label="${esc(c.aria)}" font-family="Inter, sans-serif">${c.svg}</svg>
<div class="ch-sum"><span>Prvi: <b>${c.first}</b></span><span>Najbolji: <b>${c.best}</b></span><span>Napredak: <b>${c.gain}</b></span></div>`;
}

const meetMeta = (m: Meet) =>
  `${divLabel(m.div)} · ${m.cls} kg${m.bw != null ? ` · TM ${f(m.bw)} kg` : ''} · ${m.fed}, ${m.country}`;

function portrait(l: Lifter, photos: Photos): string {
  const p = photos[l.id];
  if (!p) return `<div class="p-photo p-mono" aria-hidden="true"><span>${esc(l.initials)}</span></div>`;
  const sizes = '(min-width: 720px) 260px, calc(100vw - 76px)';
  return `<div class="p-photo"><picture>
<source type="image/avif" srcset="${p.portrait.avif}" sizes="${sizes}">
<source type="image/webp" srcset="${p.portrait.webp}" sizes="${sizes}">
<img src="${p.portrait.src}" srcset="${p.portrait.jpg}" sizes="${sizes}" width="${p.portrait.w}" height="${p.portrait.h}" alt="${esc(l.name)}" decoding="async">
</picture></div>`;
}

export function renderProfile(l: Lifter, metric: Metric, club: Record<Metric, number>, photos: Photos): string {
  const ms = l.meets;
  const latest = ms[0];
  const medals = ms.filter((m) => m.place <= 3).length;

  const pbDef: [Metric, string, string, string][] = [
    ['s', 'Čučanj', 'kg', 'pb'],
    ['b', 'Potisak s klupe', 'kg', 'pb'],
    ['d', 'Mrtvo dizanje', 'kg', 'pb'],
    ['t', 'Total', 'kg', 'pb big'],
    ['gl', 'GL bodovi', '', 'pb gl'],
  ];
  const pbs = pbDef
    .map(([k, label, unit, cls]) => {
      const v = l.pb[k] || 0;
      const top = club[k] || 1;
      const pct = Math.round((v / top) * 100);
      const note = v >= top ? 'Najbolji u klubu' : `${pct}% klupskog maksimuma`;
      return `<div class="${cls}"><small>${label}</small><b>${f(v)}${unit ? `<i>${unit}</i>` : ''}</b><div class="bar" aria-hidden="true"><span data-w="${pct}%" style="width:${pct}%"></span></div><div class="pb-note">${note}</div></div>`;
    })
    .join('');

  const fullMeets = ms.filter((m) => isFull(m) && m.gl != null);
  const bm = fullMeets.reduce<Meet | undefined>((a, c) => (!a || (c.gl ?? 0) > (a.gl ?? 0) ? c : a), undefined);
  const bestCard = bm
    ? `<div class="card"><div class="card-h"><h3 class="disp card-t">Najbolji nastup</h3></div>
<div class="m-date">${dTxt(bm.date)}</div>
<div class="m-name" style="font-size:18px">${esc(bm.comp)}</div>
<div class="m-meta">${bm.place}. mjesto · ${esc(meetMeta(bm))}</div>
<div class="bm-grid">${[
        ['Čučanj', bm.s],
        ['Potisak', bm.b],
        ['Mrtvo', bm.d],
        ['GL bodovi', bm.gl],
      ]
        .map(([k, v]) => `<div class="fact bm"><small>${k}</small><b class="disp">${f(v as number)}</b></div>`)
        .join('')}</div></div>`
    : '';

  const meets = ms
    .map((m) => {
      const single = !isFull(m);
      const lifts: string[] = [];
      if (m.s != null) lifts.push(`<span class="lift">Č<b>${f(m.s)}</b></span>`);
      if (m.b != null) lifts.push(`<span class="lift">P<b>${f(m.b)}</b></span>`);
      if (m.d != null) lifts.push(`<span class="lift">M<b>${f(m.d)}</b></span>`);
      if (!single) lifts.push(`<span class="lift t">Total<b>${f(m.t)}</b></span>`);
      if (m.gl != null) lifts.push(`<span class="lift">GL<b>${f(m.gl)}</b></span>`);
      const placeCls = 'place' + (m.place === 1 ? ' g' : m.place === 2 ? ' s' : m.place === 3 ? ' b' : '');
      const singleTxt = m.s == null && m.d == null ? 'Potisak' : m.s == null && m.b == null ? 'Mrtvo' : m.event;
      const intl = m.fed !== 'HPLS' ? `<span class="tag eu">${esc(m.fed)}</span>` : '';
      return `<article class="meet">
<div class="m-date">${dTxt(m.date)}</div>
<div><div class="m-name">${esc(m.comp)}${single ? `<span class="tag">${esc(singleTxt)}</span>` : ''}${intl}</div><div class="m-meta">${esc(meetMeta(m))}</div></div>
<div class="lifts">${lifts.join('')}</div>
<div class="${placeCls}" aria-label="${m.place}. mjesto">${m.place}<small aria-hidden="true">MJ.</small></div>
</article>`;
    })
    .join('');

  const count = ms.length;
  return `<div class="p-top">${portrait(l, photos)}
<div class="p-head"><div><div class="kick">${latest ? divLabel(latest.div) : ''} · IPF Classic</div><h2 class="disp p-name" id="profil-ime">${esc(l.first)} <em>${esc(l.last)}</em></h2></div>
<a class="p-link" href="${esc(l.url)}" target="_blank" rel="noopener">OpenIPF profil ${ARROW_UP_RIGHT}<span class="sr">(otvara se u novoj kartici)</span></a></div></div>
<div class="facts">
<div class="fact"><small>Kategorija</small><b>${latest ? `${esc(latest.cls)} kg` : '—'}</b></div>
<div class="fact"><small>Tjelesna masa</small><b>${latest?.bw != null ? `${f(latest.bw)} kg` : '—'}</b></div>
<div class="fact"><small>Natjecanja</small><b>${count}</b></div>
<div class="fact"><small>Medalje</small><b>${medals}</b></div>
</div>
<div class="pbs">${pbs}</div>
<div class="two">
<div class="card"><div class="card-h"><h3 class="disp card-t">Napredak</h3><div class="seg" role="group" aria-label="Disciplina na grafu">${renderMetrics(metric)}</div></div>
<div class="chart-box">${renderChart(ms, metric)}</div></div>
${bestCard}
</div>
<div class="hist">
<div class="card-h hist-h"><h3 class="disp card-t">Povijest natjecanja</h3><span>${count} ${plural(count, 'nastup', 'nastupa', 'nastupa')} · Č / P / M u kg</span></div>
${meets}
</div>`;
}
