# PLK Bolest — web stranica

Statička stranica (Astro) za Powerlifting klub Bolest. Izlaz je mapa `dist/` koja se učitava u `public_html` na cPanelu. Jedini dio koji se izvršava na serveru je `prijava.php` (kontakt forma).

Specifikacija i dizajn su u [design/](design/) (`HANDOFF.md` i referentne datoteke).

## Naredbe

| Naredba | Što radi |
|---|---|
| `npm install` | instalira ovisnosti (Node 20+) |
| `npm run dev` | lokalni razvoj na http://localhost:4321 (forma ne radi bez PHP-a) |
| `npm run build` | gradi stranicu u `dist/` |
| `npm run update-data` | osvježava `data/lifters.json` s OpenIPF-a |

Za lokalni test s formom: `npm run build` pa `php -S 127.0.0.1:4321 -t dist`. Lokalno `mail()` obično ne šalje poštu.

## Objava na cPanel

1. Domena `https://plkbolest.hr` je zadana u `astro.config.mjs` (canonical, Open Graph, `sitemap.xml`). Druga domena se postavlja sa `SITE_URL` u `.env`, a tada treba ažurirati i `public/sitemap.xml` i `public/robots.txt`.
2. `npm run build`
3. Učitaj **sadržaj** mape `dist/` u `public_html`, uključujući skrivenu datoteku `.htaccess`. U File Manageru uključi "Show hidden files".
4. Kad je SSL aktivan, u `public_html/.htaccess` odkomentiraj preusmjeravanje na HTTPS.
5. Pošalji probnu prijavu kroz formu i provjeri da je stigla na bolestklub@gmail.com (pogledaj i spam).

### Forma (`public/prijava.php`)
- Šalje na `bolestklub@gmail.com` (konstanta `TO_EMAIL`) preko PHP `mail()`, s adrese `noreply@<domena>`. `Reply-To` je e-mail osobe koja se prijavila.
- Zaštita od spama: skriveno honeypot polje, odbija se slanje u manje od 2,5 s, i najviše 5 prijava na sat s jedne IP adrese.
- Ako poruke završavaju u spamu ili ne stižu, u cPanelu napravi pretinac `noreply@<domena>` i uključi SPF i DKIM (Email Deliverability). Druga je mogućnost zamijeniti `mail()` s PHPMailer + SMTP.

## Objava na VPS (Coolify / Dokploy, Docker)

`Dockerfile` gradi stranicu i poslužuje je preko Apache + PHP. `.htaccess` i `prijava.php` rade kao na cPanelu.

- **Build pack:** Dockerfile. **Port:** 80. **Base directory:** `/`.
- HTTPS i certifikat rješava proxy panela (Traefik/Caddy). Preusmjeravanja u kontejneru već idu na `https://`.
- Forma šalje preko SMTP-a (`msmtp`). U panelu postavi varijable okruženja:

| Varijabla | Primjer |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` (STARTTLS; port 465 nije podržan) |
| `SMTP_USER` | `bolestklub@gmail.com` |
| `SMTP_PASS` | Gmail *App Password* (traži uključenu dvofaktorsku autentifikaciju) |
| `MAIL_FROM` | adresa pošiljatelja; zadano `SMTP_USER` |

Bez `SMTP_HOST` stranica radi, ali forma vraća grešku s linkom za izravan e-mail. Lokalni test: `docker build -t plkbolest . && docker run -p 8080:80 plkbolest`.

### Forma preko Cloudflarea (bez SMTP lozinke)

[worker/](worker/) je Cloudflare Worker koji na ruti `plkbolest.hr/prijava.php` prima formu i šalje e-mail kroz Cloudflare Email Routing. Kad je on aktivan, `SMTP_*` varijable nisu potrebne.

1. Domena je na Cloudflareu, a DNS zapis za `plkbolest.hr` (i `www`) je proxied (narančasti oblak). Postavi SSL/TLS na **Full (strict)**.
2. Uključi **Email** → **Email Routing** i dodaj destination address `bolestklub@gmail.com`. Potvrdi je preko linka koji stigne na Gmail.
3. `cd worker && npm install && npx wrangler login && npx wrangler deploy`

## Podaci

- `data/lifters.json` sadrži sve rezultate. Statistika na naslovnici, "Zadnje natjecanje" i cijeli `/dizaci` računaju se iz te datoteke pri buildu.
- `data/club.json` je popis OpenIPF slugova članova.
- `data/meet-overrides.json` sadrži ručne dopune:
  - `dates`: datum završetka višednevnog natjecanja (OpenIPF ima samo datum početka);
  - `names`: drugačiji naziv za prikaz umjesto službenog OpenIPF naziva.

### `npm run update-data`
Preuzima službeni OpenIPF bulk dump (`openipf-latest.zip`, oko 70 MB) najviše jednom u 24 h, uz cache u `data/cache/`. Iz njega izdvaja dizače kluba (samo classic i plasirani nastupi) i ponovno izračunava osobne rekorde. Ispisuje promjene u odnosu na prethodne podatke. Za provjeru bez zapisivanja: `npm run update-data -- --dry-run`.

**Zašto ne CSV s profila?** Link "Download as CSV" na `openipf.org/u/<slug>` vodi na `/api/liftercsv/<slug>`, a [robots.txt](https://www.openipf.org/robots.txt) OpenIPF-a zabranjuje `/api/` svim robotima. Takve CSV datoteke možeš preuzeti ručno u pregledniku i dati ih skripti:
`npm run update-data -- --csv rinozupa.csv jureljulj.csv`

Nakon osvježavanja pokreni `npm run build` i ponovno učitaj `dist/`.

### Novi dizač
1. Dodaj njegov OpenIPF slug u `data/club.json`.
2. Dodaj portret 880×1100 (4:5) u `src/assets/lifters/ime-prezime.jpg`. Skripta ispisuje točan naziv datoteke. Bez portreta se prikazuju inicijali.
3. `npm run update-data` pa `npm run build`.

## Struktura

```
src/pages/index.astro    naslovnica
src/pages/dizaci.astro   /dizaci (prerenderiran zadani profil + klijentski dio za sortiranje, odabir i graf)
src/lib/club.ts          učitavanje podataka i izračuni (statistika, zadnje natjecanje, sortiranje)
src/lib/dizaci.ts        renderiranje profila i grafa (koriste ga i build i preglednik)
src/lib/format.ts        hrvatski formati brojeva i datuma
src/styles/              CSS prenesen iz referentnog dizajna
public/                  prijava.php, .htaccess, video, favicon, OG slika
scripts/update-data.mjs  uvoz podataka s OpenIPF-a
```

Fotografije iz `src/assets/` pri buildu se pretvaraju u AVIF/WebP/JPEG u više veličina. Hero video postoji u dvije verzije: `hero-540.mp4` (oko 4,5 MB, za ekrane uže od 1000 px) i `hero-720.mp4` (original). Kod "reduce motion", Save-Data i 2G veze prikazuje se samo poster.
