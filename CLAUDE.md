# Flo's Dashboard — Life Dashboard

Persoonlijk levensdashboard van Floris Willemse. Uitgebouwd vanuit een
eerder standalone HTML-prototype (`C:\Users\fwill\Downloads\flo-dashboard.html`,
zie dat bestand + zijn eigen `CLAUDE.md` voor de geschiedenis) naar een
meerdere-secties-app, met behoud van de "geen build-stap, geen accounts"
aanpak.

## Architectuur

- **Geen backend, geen accounts**: alles draait client-side, data leeft in
  `localStorage` van de browser. Bewuste keuze (7 sept 2026): een versie
  met Supabase (realtime cross-device sync) is uitgeprobeerd en weer
  teruggedraaid — Floris wilde geen wachtwoorden/accounts/setup-gedoe.
  **Consequentie**: wijzigingen op je telefoon verschijnen niet automatisch
  op je laptop en andersom — dit is nu weer, net als het originele
  prototype, één-apparaat-per-keer.
- **Geen build-stap**: native ES modules (`<script type="module">`), geen
  bundler, geen npm install nodig om te draaien — gewoon statisch hosten
  of lokaal openen via een simpele HTTP-server (`file://` werkt niet goed
  met ES modules, gebruik bv. `python -m http.server` in deze map).

## Bestandsstructuur

- `index.html` — shell + nav
- `css/dashboard.css` — styling; overgenomen kleuren/look van het
  `@efferd/dashboard-1` shadcn-blok (donker, neutraal grijs, geen
  amber-accent meer) — zie tokens bovenaan het bestand
- `js/store.js` — kleine localStorage-helper (`loadArray`/`saveArray`/`uid`)
- `js/section-*.js` — één module per sectie (Home, Agenda, Tasks,
  Productivity System, Connected Tools, Markets)
- `js/marketsCore.js` — gedeelde beursuren-logica (Home en Markets gebruiken 'm allebei)
- `assets/favicon.svg` + het logo in `js/main.js` (`LOGO_MARK`/`LOGO_WORD`,
  inline SVG) — 14 nov 2026, **tweede versie** (de eerste, een witte F van
  balken + groene stip op een donkere tegel, vond Floris niet sterk genoeg:
  donker-op-donker viel niet op in de zijbalk en het idee was generiek).
  Nu: een **italic F met schuin afgesneden armen en voet** (-8° skew, de
  arm-uiteinden wijzen omhoog = groei, één vormtaal) in wit-naar-mint op een
  **felgroene tegel** (#4ef0b0 → #10b981 → #047857, met een lichtvlek en een
  zachte schaduw onder de F). Gekozen na een vergelijking van 4 concepten
  (schuine F op groen / F met koerslijn / één vloeiende bocht / wit blok met
  uitgesneden F), op 16–150px en op donker én licht: alleen de schuine F
  bleef op 16px sterk én viel op in een donkere UI. Het woordmerk "FLO." is
  uit dezelfde schuine bouwstenen getekend (italic, schuine voet/uiteinden)
  met een groene punt. Inline i.p.v. <img> zodat `css/dashboard.css` de
  onderdelen apart kan animeren: tegel schaalt in, stam groeit omhoog, armen
  schuiven uit, een glans glijdt over de tegel, letters stijgen op — alleen
  bij het **openen van de app** (`renderShell()` draait bij elke navigatie
  opnieuw, dus een module-level `hasRenderedOnce`-vlag bepaalt of
  `.brand-animate` wordt toegevoegd); de glans speelt daarnaast bij hover
  op het logo. Een CSS-`transform` op een SVG-element overschrijft het
  `transform`-attribuut, daarom zit de skew van de glans op een binnenste
  element en de animatie op het buitenste. Alles uit bij
  `prefers-reduced-motion`. `favicon.svg` is dezelfde F zonder animatie.
  Keyframes: `lm-*` en `wm-*` in `css/dashboard.css`.
  **Vastgepinde snelkoppelingen / thuisscherm (14 nov 2026)**: `index.html`
  linkt `manifest.webmanifest` (naam "Flo's Dashboard", korte naam "Flo",
  `display: standalone`, donker `theme_color`/`background_color` #0a0a0a) en
  PNG-iconen in `assets/`, want iOS/Android gebruiken voor een
  snelkoppeling géén SVG-favicon: `icon-192.png` en `icon-512.png`
  (afgeronde tegel, "any"), `icon-maskable-512.png` en
  `apple-touch-icon.png` (180px) zijn **volledig gevulde vierkanten zonder
  transparante hoeken** — iOS maakt van transparantie zwart en Android
  maskeert zelf, dus de F is daar iets groter maar nog binnen de maskable
  veilige zone — plus `favicon-32.png`/`favicon-48.png` als fallback voor
  browsers zonder SVG-favicon en `mask-icon.svg` (eenkleurig silhouet, kleur
  #10b981) voor Safari's vastgepinde tabbladen. De PNG's zijn eenmalig uit
  dezelfde SVG-geometrie gerenderd met `@resvg/resvg-js` (scratch-script,
  niet in de repo, want er is geen build-stap): **wijzigt het logo, dan
  moeten deze PNG's opnieuw gegenereerd worden** — de SVG's alleen
  aanpassen is niet genoeg. Bewust geen service worker (niet nodig om het
  icoon te tonen; "toevoegen aan beginscherm" werkt ook zonder) en
  `apple-mobile-web-app-status-bar-style` is `black` i.p.v. `black-translucent`:
  translucent laat de pagina onder de iOS-statusbalk lopen en de app heeft
  nog geen `safe-area`-padding voor de notch.
- **Home**: het hele dashboard in één oogopslag —
  - **Deadlines**: top 5 openstaande taken uit Productivity System (alle
    categorieën), gesorteerd op datum via een best-effort parser
    (`js/deadlineParser.js`) die de vrije-tekst deadline-velden leest.
    Taken zonder herkenbare datum ("tbd") worden overgeslagen.
  - **Health check-in** (9 sept 2026, op de plek waar eerst Agenda stond):
    `js/section-health-quicklog.js` — compacte versie van Health's
    dagelijkse check-in (alleen mood/energie/productiviteit, geen
    wektijd/notitie/analytics) zodat je 'm in een paar seconden vanaf Home
    kan invullen zonder naar Health te navigeren. Zelfstandig van
    `section-health.js` (zelfde patroon als Werksessie) maar deelt
    dezelfde `flo.health_log`-storage/`?target=health`-Notion-sync, dus
    een save hier telt gewoon mee in Health's eigen logboek/analytics.
    **Agenda is losgekoppeld van Home** om plek te maken (op verzoek van
    Floris) — `js/section-agenda.js` en `?target=agenda` in
    `api/notion.js` bestaan nog gewoon (inclusief eventuele al
    opgeslagen handmatige events in `flo.agenda_events`), maar worden
    nergens meer gemount. Makkelijk terug te zetten mocht Floris 'm
    alsnog ergens willen.
  - **Tasks**, **Werksessie**, **Markets**, **Connected Tools**: zelfde
    functionaliteit als op hun eigen pagina, nu als widget (Werksessie
    staat bewust naast Tasks, zodat je 'm direct kan starten/stoppen
    zonder naar Health te hoeven navigeren).
  - **Samenvattingskaarten**: klikbare kaarten voor Productivity System/
    Health/Finance/Identity, zie de sectie hieronder.
- **Productivity System**: het oorspronkelijke kanban-systeem
  (Personal/Academic/Business), inclusief de Notion-sync voor
  Academic-taken (`NOTION_SYNC_DATA`/`mergeNotionSync()` in
  `js/section-productivity.js`)

**Quick Notes is verwijderd** (8 sept 2026, op verzoek van Floris) — geen
sectie, geen widget, geen Notion-koppeling meer. `js/section-notes.js` is
weg; `api/notion.js` heeft alleen nog `?target=tasks` en `?target=agenda`.

## Externe koppelingen — gedeployed op Vercel

Project staat live op `https://flo-dashboard-fwillemse139-cybers-projects.vercel.app`
(GitHub: fwillemse139-cyber/flo-dashboard, auto-deploy bij push naar `main`).

**`vercel.json`**: zet `Cache-Control: no-cache, no-store, must-revalidate`
op alle routes. Nodig omdat de bestandsnamen geen hash hebben (geen
build-stap) — zonder dit kan een apparaat een oude JS/CSS-versie
cachen na een nieuwe deploy, wat aanvoelde als "het synct niet tussen
mijn telefoon en laptop" terwijl het gewoon verouderde client-code was.

- **`api/quotes.js`**: haalt koersen op via Yahoo Finance's publieke
  (niet-officiële) chart-endpoint, **live en werkend, geen API-key nodig**.
  Eerst geprobeerd met Twelve Data, maar hun gratis tier dekt geen Xetra
  (de Europese UCITS ETF's gaven een "upgrade to Grow/Venture"-fout) —
  Yahoo's endpoint dekt alle instrumenten gratis. Kanttekening: dit is
  geen officiële/gedocumenteerde API, kan in theorie zonder aankondiging
  wijzigen — bij problemen eerst hier kijken.
  - **Instrumenten (9 sept 2026, IS3N vervangen)**: SEC0.DE, SNDK, VUAA.DE
    (ongewijzigd) + SK Hynix (`000660.KS`), Alphabet (`GOOGL`), ASML
    (`ASML.AS`), Mastercard (`MA`), Visa (`V`) — alle 5 nieuwe rechtstreeks
    tegen Yahoo's chart-endpoint geverifieerd voor het pushen. Ticker-keys
    in `SYMBOL_MAP` (dit bestand) en `TICKERS` in `js/marketsCore.js`
    moeten exact hetzelfde zijn — dat is waar `section-markets.js` de
    quote (uit `/api/quotes`) aan de display-naam (uit `marketsCore.js`)
    koppelt.
  - **Eigen valuta per instrument, gerichte omrekening waar gevraagd
    (9 sept 2026)**: eerst geprobeerd om alles zowel in EUR als USD te
    tonen (omgerekend via 2 Yahoo FX-tickers) — Floris vond dat
    onjuist/rommelig aanvoelen en wilde gewoon de eigen, echte valuta per
    instrument (`formatPrice()` in `js/section-markets.js`, `€`/`$`/`₩`
    per valuta). SK Hynix stond dus eerst in KRW, maar Floris wilde die
    toch liever in dollar — `SYMBOL_MAP.HYNIX.convertToUsd: true` in
    `api/quotes.js` rekent 'm om via een live USD/KRW-koers
    (`FX_TICKERS`/`usdRates`, zelfde "hoeveel van deze valuta is 1 USD
    waard"-patroon als de eerder teruggedraaide EUR+USD-poging, nu alleen
    ingezet waar het expliciet gevraagd is). De ETF's + ASML blijven EUR
    (Xetra/Euronext), de losse Amerikaanse aandelen blijven USD.
    Percentage-verandering wordt nooit omgerekend — die is
    valuta-onafhankelijk.
  - **Percentage + laatst bijgewerkt (9 sept 2026)**: `pct_change` is
    Yahoo's `regularMarketChangePercent` — dat is altijd t.o.v. de vorige
    sluitingskoers, nooit intraday-vanaf-nu; dit staat nu als "% = sinds
    vorige sluiting" boven de tickerlijst i.p.v. per rij herhaald (te
    druk anders). De response heeft ook een top-level `updated_at`
    (moment van de server-fetch) die als "Koersen bijgewerkt om HH:MM"
    getoond wordt — let op: door de `s-maxage=300`-cache kan de
    daadwerkelijke koers zelf tot 5 min ouder zijn dan dit tijdstip.
  - **Sorteren op prestatie + FLIP-animatie (9 sept 2026)**: de
    tickerlijst staat altijd gesorteerd op `pct_change` (best presterende
    bovenaan, slechtste onderaan; tickers zonder koers blijven onderaan
    in vaste volgorde). `js/section-markets.js` splitst het renderen in
    losse stukjes (`#mk-exchanges` elke seconde voor de countdown-
    timers, `#mk-tickers` alleen bij nieuwe data van `/api/quotes`) zodat
    een herordening niet steeds de hele widget opnieuw opbouwt. Bij een
    herordening wordt de FLIP-techniek gebruikt (positie vóór de
    herordening opslaan via `getBoundingClientRect()`, nieuwe volgorde
    renderen, dan van oude naar nieuwe positie laten "glijden" met een
    CSS-transform-transitie) i.p.v. abrupt te springen.
  - **iShares Physical Gold/Silver erbij (16 sept 2026)**: `PPFB`
    (iShares Physical Gold ETC, `PPFB.DE`, Xetra — normale suffix) en
    `PPFD` (iShares Physical Silver ETC). PPFD staat **niet** op Xetra
    zoals de rest — `.DE`/`.AS`/`.L` gaven allemaal geen data terug, pas
    via Yahoo's search-endpoint (`query2.finance.yahoo.com/v1/finance/search`)
    gevonden dat 'm genoteerd is op Stuttgart: `PPFD.SG`. Beide in EUR,
    geen `convertToUsd` nodig. Zelfde ticker-key-koppeling als altijd
    tussen `SYMBOL_MAP` (dit bestand) en `TICKERS` in `js/marketsCore.js`.

## Portfolio-pagina (14 nov 2026, op verzoek van Floris — "zoals getquin")

Nav is nu **Home / Productivity System / Portfolio / Identity**. Dit is een
nieuwe pagina, los van de weggehaalde Finance-pagina.

- **`js/portfolioData.js`** — pure data: `HOLDINGS` (symbool → naam, Yahoo-
  ticker, noteringsvaluta, soort), `TRADES` (`[datum, symbool, buy|sell,
  aantal, prijs]`), `DIVIDENDS`, `CASH_USD`, `CASH_EUR`. Komt uit het Revolut-
  beleggingsafschrift van 3 dec 2026 (13 apr–3 dec). **Nieuwe aankopen:
  een regel aan `TRADES` toevoegen** (Floris stuurt een nieuw afschrift,
  ik zet het erin) — er is bewust geen Notion-blob/UI voor, want het is
  zelden veranderende brondata. Aantallen per instrument zijn gecontroleerd
  tegen de "Portfolio breakdown" van het afschrift (tellen exact op).
- **`js/portfolioCore.js`** — rekenwerk zonder DOM (`computeState`,
  `buildSeries`, `priceAt`). Alles in EUR; USD-posities worden omgerekend
  met de EUR/USD-koers (`EURUSD=X`) van de dag van de aankoop (kostprijs)
  resp. van nu (waarde). Kostprijs via gemiddelde-kostprijs-methode (een
  verkoop haalt een evenredig deel van de kostprijs weg). "Netto ingelegd"
  = som aankopen − som verkopen; totaalresultaat = waarde − netto ingelegd +
  dividend. Getest in Node tegen het afschrift: USD-posities exact
  ($763,24), EUR-posities op €0,10 na (Revolut rondt de getoonde koersen af).
- **`api/portfolio.js`** — Yahoo Finance chart-endpoint (zelfde bron als
  `api/quotes.js`, geen key): live koers, vorige slotkoers en dagelijkse
  historie sinds de eerste aankoop voor alle `HOLDINGS` + de wisselkoers.
  Importeert `../js/portfolioData.js` (zelfde patroon als
  `api/deadline-reminders.js` met `deadlineParser.js`), dus er wordt nooit
  een willekeurig symbool opgevraagd. 2 min edge-cache. Let op: Yahoo's
  ticker voor Silver is `PPFD.SG` (Stuttgart, niet `.DE`) en voor SK Hynix
  het ADR `SKHY` (USD) — dit is NIET de KRW-notering `000660.KS` uit de
  Markets-widget.
- **`js/section-portfolio.js`** — de pagina: totale waarde met count-up,
  eigen SVG-lijngrafiek (waarde vs. ingelegd, 1M/3M/Alles, hover-tooltip,
  lijn tekent zich bij openen), vier stat-tegels met sparklines, een donut
  die je kunt omschakelen tussen positie/type/valuta, "slimme inzichten"
  (zinnen afgeleid uit de cijfers: concentratie >40%, sterkste/zwakste
  positie, grootste mover vandaag, dollar-aandeel, niet-belegde cash) en een
  posities-tabel met 30-dagen-sparkline en gewichtsbalk. Ververst elke 5
  min; de intro-animaties (`.pf-enter`) spelen alleen bij het openen, niet
  bij die verversing. `prefers-reduced-motion` zet alles uit.
- **Rendement per dag / week / maand (14 nov 2026)**: kaart "Rendement
  per periode" met een Dag/Week/Maand-schakelaar, staafjes (groen/rood,
  hover-tooltip) en een lijst van de laatste 8 perioden, plus een "deze
  week"-chip bovenin en een 1W-knop bij de grote grafiek (`periodRows()`
  in `section-portfolio.js`). Een periode-rendement is de verandering van
  het **resultaat** (waarde − ingelegd), dus een aankoop of verkoop telt niet
  als winst/verlies; percentage = verandering / waarde aan het begin van de
  periode (of ingelegd als die nog 0 was). Weekenden hebben geen eigen
  dag (geen koersen); weken lopen maandag–zondag; de laatste week/maand is
  "(lopend)". De "vandaag"-chip bovenin komt uit dezelfde reeks als de
  staafjes (dus inclusief EUR/USD-beweging) en heet in het weekend/buiten
  beurstijd "laatste handelsdag" — `totals.day` uit `portfolioCore.js`
  rekent met een vaste wisselkoers en kwam daardoor ~€4 anders uit.
  **Tijdzone-valkuil**: de reeks-tijdstempels zijn 23:59:59 UTC van de dag
  en vallen in NL al op de volgende dag; alle datumlabels gaan dus via
  `dayDate(t)` (12 uur terug). Niet gebouwd: een intraday-1D-grafiek (zou
  5-minuten-koersen per beurs met verschillende openingstijden + FX
  vragen; nu alleen dagkoersen).
- **Ontwerpreferentie**: het Capitalio-dashboard
  (`registry.watermelon.sh/r/capitalio-dashboard.json`, een React/recharts-
  block). Niet geïnstalleerd — dit is een vanilla-JS-app zonder React/
  shadcn — maar de opzet is nagebouwd: samenvattingstegels met mini-
  grafiekjes, prestatiegrafiek, donut met legenda, holdings-tabel,
  inzichten-paneel, stippenraster en groeiende voortgangsbalken. Eigen
  twist: donut-modi, inzichten uit eigen data, sparkline per positie.
- **Anthropic (`ANT`, NASDAQ, USD, ISIN US03703U1079)**: 1 aandeel à $83,
  gekocht 19 nov 2026 07:00 GMT (eerst via een screenshot doorgekregen als
  "20 nov", daarna gecorrigeerd met het afschrift van 20 nov). Dat
  afschrift bevestigt ook `CASH_USD` = $192,79. Yahoo heeft van ANT maar
  een paar dagen koershistorie, dus de lijn van die positie begint pas bij
  de aankoop en `prevClose` kan `null` zijn (dagverschil per positie dan 0).
- **Aandelensplitsingen worden automatisch verwerkt (20 nov 2026)**: SanDisk
  (SNDK) deed op 20 nov een **8:1-split**. Yahoo's koershistorie is dan
  *achteraf gecorrigeerd* (SNDK $885 → $110), maar `TRADES` bevat het
  aantal/de koers van toen — zonder correctie stond SNDK op −90%.
  `api/portfolio.js` vraagt daarom `events=splits` op en geeft per
  instrument `splits: [{t, ratio}]` mee; `adjustedTrades()` in
  `portfolioCore.js` rekent elke aankoop van vóór een split om (aantal ×
  ratio, koers ÷ ratio, kostprijs gelijk). **Dus `TRADES` altijd invullen met
  het aantal/de koers op de aankoopdag zelf, nooit zelf corrigeren.** Test
  tegen het afschrift: alle 12 aantallen komen exact overeen (SNDK 0,0513 →
  0,4101).
  **Let op, Revolut-afschriften op/rond een split zijn onbetrouwbaar**:
  het afschrift van 20 nov toonde het nieuwe aantal (×8) maar nog de oude
  koers (US$755, = Yahoo's slotkoers van de dag ervoor × 8), waardoor SNDK
  op US$309,70 uitkwam terwijl de echte waarde ~US$35 is. Gebruik van zo'n
  afschrift dus de **aantallen en transacties**, nooit de "Price"/"Value"-
  kolommen van de portfolio breakdown.
- **Afschrift van 3 dec 2026**: voegde een SEC0-aankoop toe (2 × €12,98 op
  20 nov) en het Visa-dividend ($0,30 op 2 dec). Cash is nu
  `CASH_USD = 0.30` plus `CASH_EUR = 176.15` (op 25 nov is $192,79 van de
  USD-rekening opgenomen en €175 op de EUR-rekening gestort); de tegel
  "Cash (niet belegd)" telt beide. Alle 12 aantallen kloppen weer exact met
  de "Portfolio breakdown". Check bij elk nieuw afschrift: aantallen
  (incl. split-correctie), dividenden en beide cash-saldi.
- **Afschrift van 10 dec 2026 (verkopen)**: SNDK, SKHY en ASML zijn volledig
  verkocht, de EUR-cash is in VUAA gestoken (+1,35918209). **Het afschrift
  toont deze transacties niet** (de transactielijst is ongewijzigd, alleen
  de posities zijn nieuw), dus aantallen komen uit het verschil in posities
  en datum/koersen zijn **afgeleid**: 10 dec, openingskoersen (SNDK 91,34,
  SKHY 130,39, ASML 1293,60 geven samen precies de $201,59 extra cash) en VUAA
  op €129,60 (= €176,15 / 1,35918209). Vervang door de echte
  uitvoeringsdatum/-koersen zodra Floris die geeft. `CASH_USD` = 201,89,
  `CASH_EUR` = 0. Verkochte posities verdwijnen uit de tabel; hun
  gerealiseerde resultaat zit in het totaalresultaat (netto ingelegd daalt
  met de opbrengst). Alle 9 resterende aantallen kloppen exact.
- Bewust niet gedaan: intraday-/websocket-koersen (Yahoo is vertraagd) en
  het Revolut-"Cash top-up"-verloop als stortingen; cash is alleen het
  eindsaldo van de USD- en EUR-rekening (`CASH_USD`, `CASH_EUR`).

## Deadline-herinneringen via Telegram (9 sept 2026, was eerst e-mail)

Op verzoek van Floris: een bericht als een Productivity System-taak
(alle categorieën) een deadline heeft die precies over 2 dagen of over
1 dag valt.

**Kanaal-geschiedenis** (belangrijk om niet opnieuw dezelfde doodlopende
paden in te lopen):
- **WhatsApp**: expliciet afgewezen, niet gebouwd — de WhatsApp Business
  API vereist een Meta-bedrijfsaccount, template-goedkeuring voor door
  het bedrijf gestarte berichten, en is niet gegarandeerd gratis. Als
  Floris dit ooit alsnog wil: eerst opnieuw afwegen of hij die opzet +
  eventuele kosten ervoor over heeft (zie "Voorkeuren" hieronder — hij
  accepteert geen doorlopende kosten).
- **E-mail (Resend)**: eerst gebouwd, daarna **volledig vervangen**.
  Liep vast op twee dingen: (1) Resend's testmodus staat zonder eigen
  geverifieerd domein alleen mailen naar het eigen Resend-account-adres
  toe — een `?to=`-override naar Floris' Outlook-adres gaf letterlijk
  een Resend-foutmelding terug ("You can only send testing emails to
  your own email address"); (2) mails vanaf het gedeelde
  `onboarding@resend.dev`-testdomein kwamen sowieso in spam terecht,
  zelfs na een platte-tekst-versie toe te voegen. Een eigen domein
  verifiëren was de enige structurele fix, maar Floris heeft er geen —
  dus overgestapt op Telegram, dat geen van beide problemen heeft.
- **Telegram** (huidige, werkende oplossing): gratis, geen sandbox-
  beperking, geen spamfilter — komt gewoon als appnotificatie binnen.

- **`api/deadline-reminders.js`**: Vercel serverless function, draait
  dagelijks via **Vercel Cron** (`vercel.json`'s `"crons"`, `0 7 * * *`
  = 07:00 UTC). Leest de Productivity System-taken (`BLOB_PAGE_IDS.kanban`,
  hergebruikt via named exports uit `api/notion.js`), filtert
  niet-done/niet-archived taken, en parseert elk `deadline`-veld met
  dezelfde `parseDeadline()` uit `js/deadlineParser.js` die de
  Deadlines-widget ook gebruikt (server-side hergebruik van
  client-side-code — kan omdat het een pure functie is, geen DOM).
  Kalenderdag-verschil (`daysUntil()`, niet ruwe uren) bepaalt of een
  taak "over 2 dagen" of "over 1 dag" valt, ongeacht hoe laat de cron
  precies draait. Matches worden gebundeld in **één** Telegram-bericht
  (via `sendTelegramMessage()`, Telegram's `sendMessage`-endpoint met
  `parse_mode: "HTML"` — let op: Telegram's HTML-subset kent geen
  `<ul>/<li>/<h3>`, dus `renderTelegramMessage()` gebruikt platte regels
  met "•" en `<b>` i.p.v. de lijst-opmaak die de oude e-mail-versie had).
  - **Dedup**: welke `taskId:daysBefore:datum`-combinaties al verstuurd
    zijn staat in de Notion-blob-pagina "Deadline Reminders Sent"
    (`BLOB_PAGE_IDS.deadlinereminders`), gepruned tot de laatste 300
    entries. Voorkomt dubbele berichten als de cron per ongeluk 2x op
    een dag draait. De functie mag ook gewoon los aangeroepen worden
    (GET, geen auth nodig behalve de env vars) om te testen — is
    idempotent per dag dankzij deze log. `?chatId=...` overschrijdt het
    standaard chat_id voor het testen naar een ander Telegram-gesprek
    zonder deploy.
  - **Setup (Floris, nog te doen)**: (1) Telegram → zoek **@BotFather** →
    `/newbot` → volg de stappen → bot-token. (2) Zoek **@userinfobot** →
    stuur een bericht → hij antwoordt met je numerieke Telegram-ID (=
    chat_id voor een 1-op-1 gesprek met een bot). (3) Zoek je eigen
    nieuwe bot en stuur 'm `/start` (verplicht — een bot mag pas
    berichten sturen nadat de gebruiker als eerste heeft geschreven).
    (4) Zet `TELEGRAM_BOT_TOKEN` en `TELEGRAM_CHAT_ID` als env vars in
    Vercel. Volledig gratis, geen limiet die hierbij relevant wordt.
  - **Opruimen**: `RESEND_API_KEY` (en evt. `REMINDER_EMAIL`) staan nog
    als ongebruikte env vars in Vercel sinds de overstap — mogen weg,
    maar doen verder geen kwaad als Floris ze laat staan.
- **`api/notion.js`** (3 targets):
  - `?target=kanban`: Productivity System (Personal/Academic/Business).
    Slaat het HELE `state.tasks`-array op als JSON in één code-block op
    de Notion-pagina **"Kanban Data"** (kind van "Tasks", erft dus
    automatisch dezelfde Connections-toegang — geen aparte deel-stap
    nodig). `GET` leest de blob, `PUT` overschrijft 'm volledig.
    `js/section-productivity.js` blijft verder ongewijzigd (zelfde
    taak-model, zelfde `NOTION_SYNC_DATA`/`mergeNotionSync()`); alleen
    `persist()` doet nu ook een fire-and-forget `PUT` naar Notion naast
    de localStorage-save, en `init()` haalt bij het laden Notion's versie
    op als bron van waarheid — **dit is de daadwerkelijke cross-device
    sync voor Productivity System** (localStorage blijft alleen als
    instant-load cache/fallback). Eerste-keer-bootstrap: als Notion leeg
    is maar het apparaat al lokale taken heeft, worden die omhoog
    geduwd i.p.v. overschreven met niks.
  - `?target=tasks`: lezen/schrijven in de "Tasks"-Notion-pagina onder
    Personal. **Live en werkend.** Verwijderen op het dashboard (×) is
    bewust GEEN Notion-delete — de taak blijft in Notion staan, wordt
    alleen lokaal verborgen (`flo.hidden_notion_task_ids` in
    `js/section-tasks.js`) zodat 'm ook niet terugkomt bij de volgende
    fetch. Aanvinken (done) sync't wél gewoon naar Notion's checkbox.
  - `?target=agenda` (read-only): leest Floris' Notion **"Daily Tasks"**-
    database (onder Productivity) — items met een ingevulde "Geplande tijd"
    worden agenda-events, samengevoegd met de handmatige agenda-items.
    Vervangt de eerder overwogen Apple Agenda-koppeling: die database
    sync't al naar Apple Agenda als geabonneerde kalender, en een
    geabonneerde (niet-zelf-beheerde) kalender kan in Apple niet alsnog
    "openbaar" gemaakt worden — dus rechtstreeks naar de Notion-bron.
    (Floris' "Notion agenda" bleek de losse Notion Calendar-app te zijn,
    calendar.notion.so — die heeft geen API, dus die kant is een dead end;
    "Daily Tasks" blijft de enige haalbare Notion-route voor de agenda.)
  - Env var `NOTION_TOKEN` staat in Vercel; de integratie ("Flo's
    Dashboard") moet zijn toegevoegd aan de "Tasks"-pagina én de
    "Daily Tasks"-database (Notion → "..." menu → Connections, op elk
    apart) — status per stuk kan verschillen, check bij problemen welke
    van de twee nog niet gedeeld is.
- Frontend (`section-markets.js`, `section-agenda.js`, `section-tasks.js`)
  doet `fetch("/api/...")` met stille fallback — werkt dus ook correct
  lokaal zonder backend (localStorage/placeholders).

## Notion-sync (Academic-taken binnen Productivity System)

`NOTION_SYNC_DATA` in `js/section-productivity.js` is de laatst bekende
stand van de 5 "Deadlines & Planning"-pagina's in Floris' Notion
(Dashboard / Year 2 / <vak>). `mergeNotionSync()` draait bij elke keer
dat Productivity System geopend wordt: voegt nieuwe/ontbrekende taken toe
en ververst tekstvelden (title/subject/deadline/note) van bestaande
taken, zonder ooit status/voortgang te overschrijven. Om te verversen:
vraag Claude de 5 Notion-pagina's opnieuw op te halen en de array +
`NOTION_LAST_SYNCED` bij te werken. Geen live browser-koppeling met
Notion — dit blijft een door Claude getriggerde, handmatige sync.

## Health en Finance (8 sept 2026, nieuwe pagina's)

> **14 nov 2026: beide pagina's zijn op verzoek van Floris weer uit de app
> gehaald.** Nav is nu **Home / Productivity System / Identity**.
> `js/section-health.js`, `js/section-suerte.js` en `js/barChart.js`
> zijn verwijderd (staan in de git-historie, laatste commit met de
> Finance-pagina: `54003f1`), en de Health- en Finance-kaarten op Home zijn
> weg. **De data blijft gewoon in Notion staan** (`?target=financial`
> met de geïmporteerde 645 entries + 5 rekeningen, `?target=health` en
> `?target=worksessions`) en `api/notion.js` is niet aangeraakt — alleen
> de UI is weg. Bewust laten staan: de "Health check-in" op Home
> (`section-health-quicklog.js`, schrijft naar `flo.health_log`) en de
> werksessie-widget; die hadden hun enige weergave op de Health-pagina,
> dus ze loggen nu data zonder viewer. Alles hieronder over deze twee
> pagina's is dus historisch, geen huidige staat.

Nav is nu **Home / Productivity System / Health / Finance / Identity**
(de pagina heette eerst "Suerte", het bestand heet intern nog steeds
`js/section-suerte.js` en de Notion-financial-target nog `?target=financial`
— alleen het zichtbare kopje/nav-label is hernoemd naar "Finance", 8 sept
2026, nadat de Clients-tracker eruit ging).

- **`js/section-health.js`** (`?target=health` in `api/notion.js`, zelfde
  JSON-blob-patroon als kanban): dagelijkse check-in (mood/energie 1-10/
  productiviteit 1-10/wektijd/notitie, één entry per dag) + analytics
  (week-/maandgemiddelden, piekdag, een simpele inline-SVG trendlijn over
  de laatste 14 dagen voor energie/productiviteit, plus staafdiagrammen —
  via `js/barChart.js` — voor gem. energie/productiviteit per maand
  (vaste 1-10-schaal, laatste 6 mnd, lege maanden overgeslagen) en
  werktijd per maand in uren). De werksessie-tracking zelf zit niet meer
  in dit bestand, zie `js/section-worksession.js` hieronder.
  - **Logboek (9 sept 2026)**: tabel met alle gelogde dagen cijfermatig
    (datum/mood/energie/productiviteit/opgestaan/werktijd/notitie,
    nieuwste eerst, met verwijderknop per rij) — staat direct onder het
    invulformulier, niet onderaan de pagina, zodat je 'm ziet zonder
    eerst langs alle grafieken te scrollen (Floris zag 'm eerst niet).
    CSS: `.log-table`/`.table-scroll` in `css/dashboard.css`.
  - **Zichtbare save-bevestiging (9 sept 2026)**: Floris meldde dat
    Opslaan "niks deed" — het sloeg in werkelijkheid gewoon op (bevestigd
    via een live PUT-test + reload), maar er was geen enkele visuele
    bevestiging, dus het vóelde kapot. Er staat nu een blijvende
    "Opgeslagen om HH:MM"-tekst naast de knop (`saveStatus`-var, geen
    fade-out toast — moet zichtbaar blijven ook als je later terugkijkt).
- **`js/section-worksession.js`**: losse, zelfstandige start/stop-
  werksessie-widget. Gemount op **twee plekken**: op Home naast Tasks
  (zodat je 'm meteen kan aanklikken zonder eerst naar Health te
  navigeren — op verzoek van Floris, 8 sept 2026) én op de
  Health-pagina zelf (met `{ showLog: true }` — zie hieronder). Beide
  mounts draaien onafhankelijk van elkaar (eigen 30s-tick voor de live
  sessieduur), maar delen dezelfde `localStorage`-sleutels dus altijd in
  sync.
  - **Sessielogboek (9 sept 2026)**: elke start→stop wordt nu ALS LOSSE
    SESSIE gelogd in `flo.work_sessions` (`?target=worksessions` in
    `api/notion.js`, nieuwe Notion-pagina "Work Sessions Data") — met
    starttijd/eindtijd/duur, niet alleen een totaal. Een stop-actie telt
    daarnaast nog steeds op bij het dagtotaal in Health's eigen
    `flo.health_log`/`?target=health` (`workMinutes`), zodat Health's
    bestaande week-/maand-analytics gewoon blijven werken — je kan een
    dag dus in meerdere stukken loggen (start, pauze, weer start) zonder
    dat iets overschreven wordt, alles telt op. Op Health (`showLog:
    true`) verschijnt onder de start/stop-knop een overzicht per dag
    (nieuwste eerst) met elke losse sessie + een verwijderknop; die
    houdt het dagtotaal in `flo.health_log` consistent bij het
    verwijderen van een sessie. Op Home (`showLog` niet gezet) blijft de
    widget compact — alleen start/stop + dagtotaal, geen logboek.
- **`js/barChart.js`**: kleine gedeelde staafdiagram-renderer
  (`renderBars(rows, valueKey, labelKey, opts)`), gebruikt door Health en
  (sinds de Statistieken-kaart, 28 sept 2026) weer door Suerte (financieel).
- **`js/section-suerte.js`** (business-hub):
  - **Financial (`?target=financial`) — volledig herbouwd, veel simpeler
    (28 sept 2026, op verzoek van Floris)**: de oude bank-statement-PDF-
    upload/parser + categorie-analytics (grootste categorieën, uitgaven
    per jaar/maand, "mogelijk te besparen") is helemaal weg, samen met
    de eerdere "Inkomen"/"Saldo & vermogen"-kaarten van eerder die dag —
    Floris vond het geheel niet "super makkelijk en toegankelijk" genoeg
    en wilde alles op 0 met een veel directer model. Nieuwe databron:
    - `financial.accounts` — waar het vermogen staat: `{id, label,
      balance}` (bv. Spaarrekening, Stocks & ETF's, Contant). Saldo direct
      in de lijst bewerkbaar (number-input + `change`-event). Som =
      "Huidig vermogen" (`netWorthTotal()`).
    - `financial.entries` — losse inkomsten/uitgaven: `{id, month
      ("YYYY-MM", via een native `<input type="month">`), amount, type:
      "inkomen"|"uitgave", category (vrije tekst, "wat voor type"),
      accountId (optioneel)}`. Bij het invullen kies je een simpel
      positief bedrag + Inkomen/Uitgave uit een dropdown (geen +/- in het
      bedrag zelf, minder foutgevoelig).
    - **Rekening-koppeling is de kern van het "makkelijk" maken**: als je
      een entry aan een account koppelt (`accountId`), wordt die
      account-balance automatisch bijgewerkt (`applyEntryToAccount()`,
      +bedrag bij inkomen/-bedrag bij uitgave) — en teruggedraaid als je
      de entry weer verwijdert. Zo hoef je nooit een rekeningsaldo apart
      bij te houden naast de inkomsten/uitgaven die je toch al invult.
      Voorbeeld uit Floris' eigen omschrijving: €500 uitgave gekoppeld aan
      Spaarrekening (saldo -500), €400 inkomen gekoppeld aan Stocks &
      ETF's (+400), €120 uitgave "Vaste lasten" zonder rekening
      (beïnvloedt geen saldo, telt alleen mee in "Uitgaven deze maand"),
      €280 inkomen gekoppeld aan Spaarrekening (+280) — getest en
      geverifieerd dat "Huidig vermogen" precies optelt tot het juiste
      resultaat.
    - **Reset van oude data (`isLegacyShape()`)**: data van vóór deze
      herbouw had een andere vorm (`transactions`/`income` i.p.v.
      `accounts`/`entries`). In plaats van te migreren wordt zo'n oude
      snapshot (in localStorage én in Notion, bij de eerste load na deze
      wijziging) gewoon gereset naar `{accounts: [], entries: []}` — exact
      Floris' verzoek ("het moet allemaal op 0 staan").
    Kaarten: Overzicht (huidig vermogen, inkomen/uitgaven deze maand),
    Vermogen (rekeningenlijst), Inkomen & uitgaven (invulformulier + platte
    lijst, nieuwste maand eerst), en Statistieken (zie hieronder).
    - **Categorie-dropdown i.p.v. vrije tekst (28 sept 2026)**: `CATEGORIES`
      heeft een vaste lijst per type (inkomen: Salaris/Freelance/Stocks &
      ETF's/Cadeau/Teruggave; uitgave: Boodschappen/Vaste lasten/Vervoer/
      Abonnementen/Horeca/Winkelen/Stocks & ETF's), altijd met "Anders"
      als laatste optie die een los tekstveld (`#fin-entry-category-custom`)
      toont voor iets dat er niet bij staat. De categorie-`<select>` wordt
      **niet** opnieuw opgebouwd via een volledige `render()` als je van
      Inkomen naar Uitgave wisselt (dat zou de rest van het formulier ook
      resetten) — een losse `change`-listener op het type-veld vervangt
      alleen de `<option>`s van de categorie-select in place. Let op: dit
      is puur een UI-gemak voor NIEUWE entries — de opgeslagen `category` is
      gewoon een losse string, dus bulk-geïmporteerde data (zie hieronder)
      mag ook categorieën gebruiken die niet in deze lijst staan (bv.
      "Vrienden/familie", "Contant", "Studiefinanciering").
    - **Statistieken-kaart + eenmalige bank-import (28 sept 2026, op
      verzoek van Floris)**: all-time totaal inkomen/uitgaven, netto, en de
      drukste maand voor inkomen én uitgaven apart (`allTimeTotals()`,
      `monthlyBreakdown()`, `busiestMonth()`), plus twee staafdiagrammen
      (inkomen/uitgaven per maand, laatste 12 maanden met data — niet per
      se de laatste 12 kalendermaanden, want bij historische import loopt
      dat niet meer gelijk) via het weer-teruggehaalde `js/barChart.js`.
      - Data komt van een eenmalige, buiten de app om gedraaide import van
        4 bank-PDF's die Floris aanleverde (ING, Revolut, en 2x Santander-
        export met een overlappende periode). Geen code in de repo hiervoor
        — uitgevoerd als scratch Node-scripts (`pdf-parse` voor tekst-
        extractie, want `pdftoppm`/poppler ontbreekt in deze omgeving en
        de ingebouwde PDF-pagina-render van de Read-tool werkt daardoor
        niet voor >10 pagina's) die rechtstreeks via `PUT
        /api/notion?target=financial` de resulterende `{accounts, entries}`
        naar Notion hebben geschreven. Elke bank-parser is geverifieerd
        tegen het eigen doorlopende saldo dat de bank zelf print (ING klopt
        tot op de cent met het "Totaal bij/af" bovenaan; Santander/Revolut
        voor >98% van de opeenvolgende regel-paren) — bij problemen met
        toekomstige imports: dat is de aanpak die werkte.
      - **Overboekingen tussen Floris' eigen rekeningen tellen niet mee**
        als inkomen/uitgave (anders tel je hetzelfde geld dubbel): ING's
        eigen "Oranje spaarrekening"-potje, Revolut's eigen "Dagelijkse
        Spaarrekening"/"beleggingsrekening"-potjes, plus actief gematchte
        paren tussen bestanden (ING/Santander-afschrijving "Revolut**XXXX*"
        ↔ Revolut "{xPay} geld toevoegen", op bedrag+datum binnen 4 dagen;
        en ING↔Santander-overboekingen naar zijn eigen naam "Floris
        Willemse"/"Hr FFFH Willemse"). "E R Willemse" (andere initialen)
        is wél als een echte inkomst/gift van een familielid behandeld.
      - Twee van de 5 accounts hebben geen eigen eindsaldo in een afschrift
        en kwamen dus rechtstreeks van Floris zelf (niet uit een PDF
        berekend): **"ING Oranje Spaarrekening"** (€890, 28 sept 2026 — de
        ING-PDF toont die rekening alleen via de overboekingsregels
        ernaartoe, niet met een eigen saldo) en **"Revolut Stocks & ETF's"**
        (€1.370, 28 sept 2026 — eerst berekend als kostprijs-proxy, de som
        van alle "Naar beleggingsrekening"-overboekingen ooit gedaan
        [€1.703,52], maar dat is de daadwerkelijke beleggingswaarde niet
        — koersen bewegen — dus meteen vervangen door Floris' eigen live
        cijfer toen hij die noemde). De overige 3 accounts (ING
        Betaalrekening, Santander, Revolut Betaalrekening) gebruiken wél
        het exacte eindsaldo dat elk afschrift zelf print.
      - Categorisering is keyword-gebaseerd (bv. "yource spain" →
        Salaris, "duo hoofdrekening/groningen" → Studiefinanciering,
        "tikkie"/"transferencia (a favor de|de)" → Vrienden/familie) en
        dekt de hoogfrequente/hoogwaardige patronen; de lange staart van
        eenmalige/onbekende aankopen over 3,5 jaar (~25% van de uitgaven)
        valt onder categorie "Overig (nog te categoriseren)".
      - **"Jumbo Supermarkten B.V. Verzamelbetaling"** (9x, feb–sep 2026,
        €7.033,37) staat vooralsnog onder Salaris — dit lijkt op loon van
        een bijbaan (regelmatig, wisselend bedrag = wisselende uren), maar
        is Floris' eigen interpretatie nooit expliciet bevestigd toen ernaar
        gevraagd werd. Bij twijfel: dit is de post om opnieuw te checken.
  - **Clients-tracker is verwijderd** (8 sept 2026, op verzoek van
    Floris) — de losse naam/project/status-lijst en de bijbehorende
    `?target=suerte`-Notion-blob ("Suerte Clients Data") worden niet meer
    gebruikt/aangesproken. De Notion-pagina zelf bestaat nog gewoon in
    Notion, maar `BLOB_PAGE_IDS` in `api/notion.js` verwijst er niet meer
    naar.
- **Niet gebouwd, bewust**: hoeveel Claude-gebruik (quota/reset-tijd) er
  nog is — daar bestaat geen door mij uitleesbare API/databron voor.

## Identity en Home-samenvattingen (8 sept 2026, nieuwe pagina + Home-uitbreiding)

Nav is nu **Home / Productivity System / Health / Finance / Identity**.

- **`js/section-identity.js`** (`?target=identity` in `api/notion.js`, zelfde
  JSON-blob-patroon): identity-statement ("Wie wil Floris zijn?", vrije
  tekst), eigenschappen-lijst met per eigenschap een bewijs-log (datum +
  notitie, bv. "3 dagen achter elkaar studie gedaan"), en een doelenlijst
  in drie kolommen (Short/Mid/Long term, elk met eigen add-knop en
  done-toggle). Short en Long term zijn geseed met Floris' eigen lijst
  (`seedGoals()` in dat bestand — alleen bij een lege state, dus een
  bestaande Notion-blob overschrijft dit nooit); Mid term is bewust leeg
  begonnen ("sommige zijn misschien mid term" — geen vooraf-indeling).
- **Home-samenvattingskaarten**: naast de bestaande widgets (Deadlines/
  Agenda/Tasks/Werksessie/Markets/Connected Tools) staan er nu 4 klikbare
  kaarten onderaan Home — Productivity System (open taken per categorie),
  Health (vandaag gelogd? + weekgemiddelden), Finance (uitgaven/inkomsten
  deze maand) en Identity (doelen behaald + aantal eigenschappen). Elke
  kaart leest rechtstreeks uit dezelfde localStorage-keys als de eigen
  pagina (`flo.kanban_tasks`, `flo.health_log`, `flo.suerte_financial`,
  `flo.identity` — geen aparte fetch, dus altijd in sync met wat er lokaal
  al geladen is) en klikken erop navigeert naar die pagina
  (`navigateTo`-callback, doorgegeven van `js/main.js` naar
  `section-home.js`'s `init(rootEl, navigateTo)`).

## AI-coach: uitgeprobeerd en weer teruggedraaid (8 sept 2026)

Er is kort een AI-coach gebouwd (patroon-detectie op Health + "deep
research"/dagelijkse check-ins op Identity, via een losse Anthropic
API-key in `api/coach.js` + `js/coach.js`) — Floris koos dit eerst
expliciet boven een gratis regelgebaseerd alternatief, maar wilde
daarna alsnog **geen extra kosten** ("ik wil geen extra kosten dus laat
dat"). Volledig verwijderd: `api/coach.js`, `js/coach.js`, de
Berichten-kaarten op Health/Identity, de Coach-kaart op Home, de
`coach`-target uit `BLOB_PAGE_IDS` in `api/notion.js`, en de
`.chat-*`-CSS. De lege "Coach Data"-Notion-pagina staat nog ongebruikt
in Notion (zelfde soort orphan als "Suerte Clients Data").
**Als dit ooit terugkomt**: ga niet opnieuw op zoek naar een
gratis-met-echte-AI-oplossing — Floris heeft dit bewust afgewogen en
gekozen voor "geen kosten" boven "AI-coaching", dus vraag eerst of hij
alsnog kosten accepteert voor deze specifieke feature voordat je 'm
opnieuw bouwt.

## Race-conditie-fix: snel wijzigen direct na openen van een pagina (8 sept 2026)

Floris meldde dat "hoe voel je je vandaag" (Health) soms niet leek op te
slaan. Oorzaak: elke Notion-blob-pagina (`kanban`/`health`/`financial`/
`identity`) doet bij `init()` een optimistische lokale render, gevolgd
door een asynchrone Notion-`GET` die als "bron van waarheid" de lokale
state overschrijft zodra die terugkomt. Als je (snel) iets opslaat
**terwijl** die `GET` nog onderweg is, kwam de oudere Notion-snapshot
er soms ná binnen en overschreef hij stilletjes je net opgeslagen
wijziging — een race condition, geen kapotte save-knop. Op productie
(trager netwerk naar Vercel/Notion) is dat venster groter dan lokaal
testen, wat verklaart waarom het daar wel opviel.

**Fix**: elk van de 4 modules heeft nu een `localEditedSinceMount`-vlag
(false bij `init()`, op `true` gezet zodra `persist()`/`persistFinancial()`
draait). Als de Notion-`GET` terugkomt terwijl die vlag al `true` is,
wordt de net opgeslagen data alsnog naar Notion gepusht i.p.v. overschreven
door de oudere snapshot. Zie `js/section-health.js`, `js/section-identity.js`,
`js/section-productivity.js`, `js/section-suerte.js`.

## Voorkeuren

- Geen emoji's in output/UI-copy.
- Nederlands is prima voor communicatie; code/comments mogen Engels zijn.
- Geen accounts/wachtwoorden/setup-gedoe voor de eindgebruiker — simpelheid
  boven features die daarvoor nodig zijn (expliciet herbevestigd 8 sept 2026
  na het uitproberen en terugdraaien van Supabase).
- **Geen doorlopende/reële kosten** voor features — ook niet iets kleins
  per gebruik. Expliciet bevestigd 8 sept 2026 na het uitproberen en
  terugdraaien van de Anthropic-API-gebaseerde AI-coach (Floris koos
  eerst zelf voor de betaalde/AI-optie, maar wilde 'm er alsnog uit toen
  puntje bij paaltje kwam). Stel bij een nieuwe feature met externe-
  API-kosten (LLM's, betaalde data-providers, etc.) dus expliciet de
  vraag of de kosten oké zijn vóórdat je 'm bouwt, en verwacht dat het
  antwoord alsnog "nee" kan zijn ook als eerder "ja" gezegd is.

## Design system "FLO core" (futuristic stijl)
- `css/theme.css` laadt NA `css/dashboard.css` en overschrijft tokens + componenten: near-black (`#04090a`), smaragd/cyan accent, glazen panelen (`--glass` + backdrop-blur), mono-labels (JetBrains Mono), Space Grotesk voor cijfers/koppen, sidebar met CSS-teller (01-04) en glow-balk, rand-licht (`@property --beam-angle`) op `.pf-hero` en `.mc`.
- Lichtbol: één `pointermove`-handler in `js/main.js` (selector `SPOT`) zet `--mx/--my` op het element onder de muis; `theme.css` tekent daar een radial-gradient (`::after`, bij kleine elementen als achtergrond). Nieuwe kaart-klassen? Voeg ze toe aan `SPOT` en aan de `::after`-selectorlijst in theme.css.
- Achtergrond: `js/liquidEther.js` (WebGL2-vloeistof, vanilla-port van de React-component) wordt één keer gemount in `#flo-ether` (buiten `#app`, want `renderShell()` herbouwt `#app` bij elke navigatie). Zonder WebGL2 doet hij niets; CSS-gloed in `body::before` blijft staan.
- `js/folderFloat.js` + `css/folder-float.css`: map met zwevende pillen (Home-widget "Snel naar"). Physics via `assets/vendor/matter.min.js` (matter-js 0.20.0, lazy geladen bij eerste openen).
- `js/peakChart.js`: canvas-glow-kaart (totale waarde) op Portfolio; `createPeakChart(host, opts)` met `update()`/`destroy()`; `locale` bepaalt scheidingstekens.
- `js/progressMetricCard.js` + `css/metric-card.css`: kaart met curve/staaf-wissel en periode-keuze (Portfolio: "Resultaat"). `metric-chart`/`metric-controls` uit de React-versie zijn hier zelf herbouwd.
- Alle vier de componenten zijn imperatieve vanilla-ports (geen React/Tailwind/TS in dit project) en respecteren `prefers-reduced-motion`.
- Lokaal testen: statische server die `/api/*` naar de live site doorstuurt (portfolio-koersen), poort 8793.
- Openings-intro: `js/intro.js` + `#flo-intro` in index.html. FLO.-woordmerk bouwt op, camera zoomt door de "o" (SVG-masker = gat) naar het dashboard. Eén keer per browsersessie (`sessionStorage flo.intro`), overgeslagen bij prefers-reduced-motion, skip met tik/klik/toets. `theme.css` heeft een failsafe (cover verdwijnt na 6 s als JS faalt).
- Dropdowns: `js/dropdown.js` + `css/dropdown.css` vervangen elke `<select>` automatisch (ook later gerenderde, via MutationObserver) door een glazen keuzelijst: vinkje, gekleurde stipjes (map `DOTS` op optie-waarde of `data-dot`), `<optgroup>`-koppen, zoekveld vanaf 8 opties, pijltjes/Home/End/Enter/Esc/typeahead, op mobiel een bottom-sheet. De originele select blijft verborgen in de DOM en krijgt 'input'/'change'-events, dus bestaande code die `select.value`/`change` gebruikt werkt ongewijzigd. Popover hangt in `body` (z-index 1000) zodat modals hem niet afknippen.
- Home "Markets" toont alleen beursstatus (open/dicht + aftelling); de koersen zijn bewust weggehaald (zie `js/section-markets.js`).
- Vinkvakjes: globale stijl voor `input[type=checkbox]` in `css/theme.css` (glas, smaragd-vinkje). `js/main.js` zet na een aanvinken `.ck-pop` op het nieuwe vakje (de lijsten renderen opnieuw, dus CSS-transities op het oude element zouden verloren gaan).
- Number-velden: `js/stepper.js` vervangt de native spin-pijltjes door glazen omhoog/omlaag-knoppen (min/max/step, inhouden = herhalen). Stijl `.num-*` in `css/theme.css`.
- Portfolio-resultaat opgesplitst (20 dec 2026): `computeState().breakdown` = open posities + gerealiseerd (verkocht + dividend) + wisselkoers = totaal. Kostprijs en P/L per positie rekenen in de EIGEN valuta en worden pas daarna met de koers van NU omgerekend (zoals Revolut, `costNative` in `portfolioCore.js`); netto ingelegd en het totaal blijven op de koers van de aankoopdag, het verschil staat als "wisselkoers". Reden: Floris zag in Revolut +11 en op het dashboard -50 terwijl de koersen niet het probleem waren: het dashboard telde de verlieslatende verkopen (SNDK/SKHY/ASML, ca. -100) mee in "Resultaat". Open posities komen nu op ca. -1, Revolut toonde +11; dat restverschil is waarschijnlijk koersbron (Xetra/Stuttgart via Yahoo vs. Revolut/Upvest) en nog niet per positie gecontroleerd.
