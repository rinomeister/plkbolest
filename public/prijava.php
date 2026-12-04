<?php
/**
 * PLK Bolest — obrada prijave za učlanjenje (HANDOFF §7).
 * Šalje poruku na bolestklub@gmail.com putem PHP mail() funkcije (cPanel).
 * Zaštita: honeypot polje, minimalno vrijeme ispunjavanja, ograničenje 5 prijava/sat po IP-u.
 *
 * Ako hosting mail() ne isporučuje pouzdano (spam), postavi SMTP — vidi README.md.
 */
declare(strict_types=1);

const TO_EMAIL      = 'bolestklub@gmail.com';
const RATE_LIMIT    = 5;      // prijava
const RATE_WINDOW   = 3600;   // sekundi
const MIN_FILL_MS   = 2500;   // brže od ovoga = bot
const EXPERIENCE    = [
    'Treniram, ali se još nisam natjecao',
    'Već se natječem',
    'Tek počinjem s powerliftingom',
];

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$wantsJson = stripos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false;

function respond(bool $ok, string $error = '', int $status = 200): void
{
    global $wantsJson;
    http_response_code($status);
    if ($wantsJson) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($ok ? ['ok' => true] : ['ok' => false, 'error' => $error], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if ($ok) {
        header('Location: /?prijava=ok#uclani-se', true, 303);
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    $msg = htmlspecialchars($error, ENT_QUOTES, 'UTF-8');
    echo "<!doctype html><html lang=\"hr\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
       . "<title>Prijava nije poslana — PLK Bolest</title>"
       . "<body style=\"font-family:system-ui,sans-serif;background:#0A0A0B;color:#F4F1EC;padding:40px 20px;line-height:1.6\">"
       . "<h1>Prijava nije poslana</h1><p>{$msg}</p>"
       . "<p>Možeš nam se javiti izravno na <a style=\"color:#fff\" href=\"mailto:" . TO_EMAIL . "\">" . TO_EMAIL . "</a>.</p>"
       . "<p><a style=\"color:#fff\" href=\"/#uclani-se\">← Natrag na stranicu</a></p></body></html>";
    exit;
}

function clean_line(string $s, int $max): string
{
    $s = trim(preg_replace('/[\r\n\t\x00-\x1F\x7F]+/u', ' ', $s) ?? '');
    return mb_substr($s, 0, $max, 'UTF-8');
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(false, 'Neispravan zahtjev.', 405);
}

// Honeypot i vrijeme ispunjavanja: botu glumimo uspjeh, ništa ne šaljemo.
if (trim((string)($_POST['web'] ?? '')) !== '') {
    respond(true);
}
$t = (string)($_POST['t'] ?? '');
if ($t !== '' && ctype_digit($t) && (microtime(true) * 1000 - (float)$t) < MIN_FILL_MS) {
    respond(true);
}

$ime      = clean_line((string)($_POST['ime'] ?? ''), 120);
$kontakt  = clean_line((string)($_POST['kontakt'] ?? ''), 160);
$iskustvo = clean_line((string)($_POST['iskustvo'] ?? ''), 80);
$poruka   = mb_substr(trim(str_replace("\r\n", "\n", (string)($_POST['poruka'] ?? ''))), 0, 4000, 'UTF-8');

$isEmail = (bool)filter_var($kontakt, FILTER_VALIDATE_EMAIL);
$isPhone = (bool)preg_match('/^\+?[\d\s\/().-]{6,20}$/', $kontakt);

$errors = [];
if (mb_strlen($ime, 'UTF-8') < 2) $errors[] = 'upiši ime i prezime';
if (!$isEmail && !$isPhone)       $errors[] = 'upiši ispravan e-mail ili broj mobitela';
if ($errors) {
    respond(false, 'Molimo ' . implode(' i ', $errors) . '.', 422);
}
if (!in_array($iskustvo, EXPERIENCE, true)) {
    $iskustvo = EXPERIENCE[0];
}

// Ograničenje učestalosti po IP-u (datoteka u privremenom direktoriju).
$ip   = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$dir  = rtrim(sys_get_temp_dir(), '/\\') . '/plkbolest-rl';
if (!is_dir($dir)) @mkdir($dir, 0700, true);
$file = $dir . '/' . hash('sha256', $ip . '|plkbolest') . '.json';
$now  = time();
$hits = [];
if (is_file($file)) {
    $hits = json_decode((string)@file_get_contents($file), true) ?: [];
    $hits = array_values(array_filter($hits, fn($ts) => is_int($ts) && $ts > $now - RATE_WINDOW));
}
if (count($hits) >= RATE_LIMIT) {
    respond(false, 'Previše prijava u kratkom vremenu. Pokušaj ponovno kasnije.', 429);
}

$host = preg_replace('/^www\./i', '', preg_replace('/[^a-z0-9.-]/i', '', $_SERVER['SERVER_NAME'] ?? 'localhost'));
$from = getenv('MAIL_FROM') ?: getenv('SMTP_USER') ?: ('noreply@' . ($host ?: 'localhost'));

$subject = 'Nova prijava za učlanjenje: ' . $ime;
$body = "Nova prijava s web stranice PLK Bolest\n"
      . "======================================\n\n"
      . "Ime i prezime:          {$ime}\n"
      . "E-mail ili mobitel:     {$kontakt}\n"
      . "Natjecateljsko iskustvo: {$iskustvo}\n\n"
      . "Poruka:\n" . ($poruka !== '' ? $poruka : '(bez poruke)') . "\n\n"
      . "--\nPoslano: " . date('d. m. Y. H:i') . "\n";

$headers = [
    'From' => 'PLK Bolest web <' . $from . '>',
    'MIME-Version' => '1.0',
    'Content-Type' => 'text/plain; charset=UTF-8',
    'Content-Transfer-Encoding' => '8bit',
    'X-Mailer' => 'PLK Bolest',
];
if ($isEmail) {
    $headers['Reply-To'] = $kontakt;
}

$sent = @mail(TO_EMAIL, mb_encode_mimeheader($subject, 'UTF-8', 'B'), $body, $headers, '-f' . $from);

if (!$sent) {
    respond(false, 'Slanje trenutno nije uspjelo.', 500);
}

$hits[] = $now;
@file_put_contents($file, json_encode($hits), LOCK_EX);
respond(true);
