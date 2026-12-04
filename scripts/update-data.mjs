#!/usr/bin/env node
/**
 * npm run update-data — regenerira data/lifters.json iz OpenIPF podataka.
 *
 * Izvor (zadano): službeni OpenIPF bulk dump
 *   https://openpowerlifting.gitlab.io/opl-csv/files/openipf-latest.zip
 * Preuzima se najviše jednom u 24 h (cache u data/cache/), nikad pri prikazu stranice.
 *
 * Zašto ne per-lifter CSV? Link "Download as CSV" na openipf.org/u/<slug> vodi na
 * /api/liftercsv/<slug>, a openipf.org/robots.txt zabranjuje /api/ za sve robote.
 * Te CSV-ove možeš preuzeti ručno u pregledniku i proslijediti ih skripti:
 *   npm run update-data -- --csv rinozupa.csv jureljulj.csv
 *
 * Opcije:
 *   --force        ponovno preuzmi dump i ako je cache svjež
 *   --dry-run      samo ispiši promjene, ne zapisuj lifters.json
 *   --csv a.csv …  koristi lokalne CSV datoteke (per-lifter ili raspakirani dump) umjesto preuzimanja
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import yauzl from 'yauzl';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CACHE = path.join(DATA, 'cache');
const DUMP_URL = 'https://openpowerlifting.gitlab.io/opl-csv/files/openipf-latest.zip';
const DUMP_FILE = path.join(CACHE, 'openipf-latest.zip');
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const UA = 'plk-bolest-site-data-updater/1.0 (manual, max daily)';

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const DRY = args.includes('--dry-run');
const csvIdx = args.indexOf('--csv');
const CSV_FILES = csvIdx >= 0 ? args.slice(csvIdx + 1).filter((a) => !a.startsWith('--')) : [];

const readJson = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const club = readJson('club.json');
const current = readJson('lifters.json');
const overrides = fs.existsSync(path.join(DATA, 'meet-overrides.json')) ? readJson('meet-overrides.json') : {};
const NAME_OVERRIDES = overrides.names ?? {};

const SLUGS = new Set(club.lifters.map((s) => s.toLowerCase()));

const COUNTRY = {
  Croatia: 'Hrvatska', Lithuania: 'Litva', Slovenia: 'Slovenija', Serbia: 'Srbija', 'Bosnia and Herzegovina': 'Bosna i Hercegovina',
  Montenegro: 'Crna Gora', 'North Macedonia': 'Sjeverna Makedonija', Hungary: 'Mađarska', Austria: 'Austrija', Italy: 'Italija',
  Germany: 'Njemačka', Czechia: 'Češka', Poland: 'Poljska', Slovakia: 'Slovačka', Romania: 'Rumunjska', Bulgaria: 'Bugarska',
  Greece: 'Grčka', Turkey: 'Turska', Estonia: 'Estonija', Latvia: 'Latvija', Finland: 'Finska', Sweden: 'Švedska', Norway: 'Norveška',
  Denmark: 'Danska', Iceland: 'Island', Ireland: 'Irska', UK: 'Ujedinjeno Kraljevstvo', England: 'Engleska', Scotland: 'Škotska',
  Wales: 'Wales', France: 'Francuska', Spain: 'Španjolska', Portugal: 'Portugal', Belgium: 'Belgija', Netherlands: 'Nizozemska',
  Luxembourg: 'Luksemburg', Switzerland: 'Švicarska', Malta: 'Malta', Cyprus: 'Cipar', Ukraine: 'Ukrajina', Moldova: 'Moldavija',
  Georgia: 'Gruzija', Kazakhstan: 'Kazahstan', USA: 'SAD', Canada: 'Kanada', Australia: 'Australija', 'New Zealand': 'Novi Zeland',
  'South Africa': 'Južna Afrika', Japan: 'Japan', Egypt: 'Egipat', Mongolia: 'Mongolija', Taiwan: 'Tajvan',
};

/** OpenIPF username from a display Name: "Rino Župa" -> "rinozupa", "John Smith #1" -> "johnsmith1". */
function slugFromName(name) {
  return name
    .replace(/đ/g, 'dj').replace(/Đ/g, 'Dj')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]/g, '');
}
const kebab = (s) => s.replace(/đ/g, 'dj').replace(/Đ/g, 'Dj').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Minimal RFC 4180 line parser (OpenIPF fields never contain newlines). */
function parseLine(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** Stream CSV lines, keep rows whose Name maps to a club slug. */
async function collect(stream, rows) {
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let head = null;
  for await (const line of rl) {
    if (!head) { head = parseLine(line.replace(/^﻿/, '')); continue; }
    if (!line) continue;
    const v = parseLine(line);
    const r = Object.fromEntries(head.map((h, i) => [h, v[i] ?? '']));
    const slug = slugFromName(r.Name || '');
    if (SLUGS.has(slug)) rows.push({ slug, ...r });
  }
}

async function ensureDump() {
  fs.mkdirSync(CACHE, { recursive: true });
  const fresh = fs.existsSync(DUMP_FILE) && Date.now() - fs.statSync(DUMP_FILE).mtimeMs < MAX_AGE_MS;
  if (fresh && !FORCE) { console.log(`• Koristim cache (${path.relative(ROOT, DUMP_FILE)}, mlađi od 24 h).`); return; }
  console.log(`• Preuzimam ${DUMP_URL} …`);
  const res = await fetch(DUMP_URL, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Preuzimanje nije uspjelo: HTTP ${res.status}`);
  const tmp = DUMP_FILE + '.part';
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
  fs.renameSync(tmp, DUMP_FILE);
  console.log(`  ✓ ${(fs.statSync(DUMP_FILE).size / 1e6).toFixed(1)} MB`);
}

function readZip(file, rows) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      let found = false;
      zip.on('entry', (entry) => {
        if (!/\.csv$/i.test(entry.fileName)) return zip.readEntry();
        found = true;
        zip.openReadStream(entry, (e, s) => {
          if (e) return reject(e);
          collect(s, rows).then(() => zip.readEntry(), reject);
        });
      });
      zip.on('end', () => (found ? resolve() : reject(new Error('U arhivi nema CSV datoteke.'))));
      zip.readEntry();
    });
  });
}

const num = (s) => {
  if (s === '' || s == null) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null; // negative = failed attempt
};

function toComp(r) {
  const squat = num(r.Best3SquatKg), bench = num(r.Best3BenchKg), deadlift = num(r.Best3DeadliftKg);
  return {
    date: r.Date,
    competition: NAME_OVERRIDES[r.MeetName] ?? r.MeetName,
    place: Number(r.Place),
    division: r.Division,
    weightClass: r.WeightClassKg,
    bodyweight: num(r.BodyweightKg),
    squat: r.Event.includes('S') ? squat : null,
    bench: r.Event.includes('B') ? bench : null,
    deadlift: r.Event.includes('D') ? deadlift : null,
    total: num(r.TotalKg),
    goodlift: num(r.Goodlift),
    federation: r.Federation,
    country: COUNTRY[r.MeetCountry] ?? r.MeetCountry,
    event: r.Event,
  };
}

const max = (xs) => xs.reduce((a, v) => (v != null && v > a ? v : a), 0) || null;

async function main() {
  const rows = [];
  if (CSV_FILES.length) {
    for (const f of CSV_FILES) {
      console.log(`• Čitam ${f}`);
      await collect(fs.createReadStream(f), rows);
    }
  } else {
    await ensureDump();
    await readZip(DUMP_FILE, rows);
  }

  const skipped = [];
  const bySlug = new Map();
  for (const r of rows) {
    if (r.Equipment && r.Equipment !== 'Raw') { skipped.push(`${r.Name} ${r.Date} ${r.MeetName}: oprema ${r.Equipment}`); continue; }
    if (!/^\d+$/.test(r.Place)) { skipped.push(`${r.Name} ${r.Date} ${r.MeetName}: plasman ${r.Place}`); continue; }
    if (!bySlug.has(r.slug)) bySlug.set(r.slug, { name: r.Name.replace(/\s*#\d+$/, ''), comps: [] });
    bySlug.get(r.slug).comps.push(toComp(r));
  }

  const prevBySlug = new Map(current.lifters.map((l) => [l.openipfSlug, l]));
  const usedIds = new Set(current.lifters.map((l) => l.id));
  const lifters = [];

  for (const slug of club.lifters) {
    const prev = prevBySlug.get(slug);
    const found = bySlug.get(slug);
    if (!found) {
      console.warn(`! ${slug}: nema rezultata u izvoru — zadržavam postojeće podatke.`);
      if (prev) lifters.push(prev);
      continue;
    }
    const comps = found.comps.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.event === 'SBD' ? -1 : 1));
    const full = comps.filter((c) => c.squat != null && c.bench != null && c.deadlift != null);
    let firstName = prev?.firstName, lastName = prev?.lastName, id = prev?.id, photo = prev?.photo;
    if (!prev) {
      const parts = found.name.split(/\s+/);
      firstName = parts[0];
      lastName = parts.slice(1).join(' ');
      id = (firstName[0] + (lastName[0] ?? '')).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      let n = 2;
      while (usedIds.has(id)) id = id.replace(/\d+$/, '') + n++;
      usedIds.add(id);
      photo = `assets/lifters/${kebab(found.name)}.jpg`;
      console.log(`+ Novi dizač: ${found.name} (${slug}). Dodaj portret 880×1100 u src/${photo}`);
    }
    lifters.push({
      id, firstName, lastName,
      openipfSlug: slug,
      openipfUrl: `https://www.openipf.org/u/${slug}`,
      photo,
      personalBests: {
        squat: max(comps.map((c) => c.squat)),
        bench: max(comps.map((c) => c.bench)),
        deadlift: max(comps.map((c) => c.deadlift)),
        total: max(full.map((c) => c.total)),
        goodlift: max(full.map((c) => c.goodlift)),
      },
      competitions: comps,
    });

    // Report differences against the previous file.
    const before = prev?.competitions ?? [];
    console.log(`• ${firstName} ${lastName}: ${before.length} → ${comps.length} nastupa`);
    for (const c of comps) {
      const old = before.find((o) => o.date === c.date && o.event === c.event && o.total === c.total);
      if (!old) console.log(`    + ${c.date} ${c.competition} (${c.event}, ${c.total} kg, ${c.place}. mj.)`);
      else if (old.competition !== c.competition) console.log(`    ~ ${c.date} naziv: "${old.competition}" → "${c.competition}"`);
      else if (old.weightClass !== c.weightClass) console.log(`    ~ ${c.date} kategorija: ${old.weightClass} → ${c.weightClass}`);
    }
  }
  if (skipped.length) console.log(`\nPreskočeno (nije classic / DQ / gost):\n  ${skipped.join('\n  ')}`);

  const out = {
    source: 'https://www.openipf.org',
    retrieved: new Date().toISOString().slice(0, 10),
    units: 'kg',
    equipment: 'Classic (raw)',
    notes: current.notes ?? 'Best successful lift per discipline. null = discipline not contested (single-lift event). goodlift = IPF GL points.',
    lifters,
  };
  if (DRY) {
    console.log('\n--dry-run: data/lifters.json nije promijenjen.');
    return;
  }
  fs.writeFileSync(path.join(DATA, 'lifters.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(`\n✓ Zapisano data/lifters.json (${lifters.length} dizača). Pokreni "npm run build" i učitaj dist/ na hosting.`);
  console.log('  Promijenjeni nazivi natjecanja? Stari naziv možeš zadržati u data/meet-overrides.json → "names".');
}

main().catch((e) => {
  console.error('✗', e.message);
  process.exit(1);
});
