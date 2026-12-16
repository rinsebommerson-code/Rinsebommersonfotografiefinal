# Baanmeester

Mobiele web-app (PWA) voor de wedstrijdleider van een badmintonclub. Vink aan wie er is, laat de app eerlijke en afwisselende indelingen maken voor 4 banen, vul uitslagen in en bewaar de geschiedenis. Alles werkt offline en blijft op je telefoon.

## Wat zit erin

- **Vanavond**: aanwezigheid aanvinken (de hele avond), spelers en gasten toevoegen, *Vaste groep* vinkt de aanwezigen van de vorige avond aan. Lang indrukken op een speler: naam wijzigen of archiveren.
- **Indeling**: automatische indeling met bank en reden per bankspeler. Tik twee spelers om ze te wisselen (ook tussen baan en bank). *Opnieuw* maakt een andere indeling met dezelfde bank.
- **Uitslagen**: per baan scores met − / + of door op het getal te tikken. Een gemiste uitslag is geen probleem.
- **Spelers** (alleen voor de wedstrijdleider): niveau en speelbeurten, met detail per speler.
- **Historie**: alle avonden, uitslagen achteraf aanpassen, back-up exporteren en importeren (JSON).

Ratings worden nergens opgeslagen: ze worden steeds opnieuw berekend door de hele geschiedenis op tijdsvolgorde af te spelen. Een correctie achteraf werkt dus vanzelf door.

## Installeren

Je hebt [Node.js](https://nodejs.org) 20 of nieuwer nodig.

```bash
cd baanmeester
npm install
```

## Lokaal draaien

```bash
npm run dev
```

Open de adresregel die verschijnt (meestal http://localhost:5173). In de ontwikkelversie staat op het scherm Vanavond (zolang er nog geen spelers zijn) en onder Historie een knop **Laad voorbeelddata**: 18 spelers en 2 gespeelde avonden. Die knop zit niet in de gebouwde versie.

Wil je het op je telefoon in hetzelfde wifi-netwerk proberen? Start dan met `npm run dev -- --host` en open het netwerkadres op je telefoon.

## Tests

```bash
npm test
```

De tests staan naast de logica in `src/logic/` en controleren onder meer:

- na 6 rondes met 18 spelers verschilt het aantal speelbeurten hooguit 1;
- niemand zit twee keer achter elkaar op de bank als dat te vermijden is;
- herhaalde partners komen niet of zo weinig mogelijk voor;
- de Elo-berekening (verwachting, marge-factor, K 32 → 16, wedstrijden zonder uitslag overslaan).

## Online zetten

`npm run build` maakt een statische map `dist/`. Die kun je op elke statische host zetten. Let op: de app staat in de submap `baanmeester/` van deze repository.

### Netlify

1. Log in op [netlify.com](https://www.netlify.com) en kies **Add new site → Import an existing project**.
2. Koppel deze GitHub-repository.
3. Zet **Base directory** op `baanmeester`. Build command (`npm run build`) en publish directory (`dist`) komen uit `netlify.toml`.
4. Klik **Deploy**.

Zonder GitHub kan ook: draai `npm run build` en sleep de map `dist/` naar [app.netlify.com/drop](https://app.netlify.com/drop).

### Vercel

1. Log in op [vercel.com](https://vercel.com) en kies **Add New → Project**.
2. Importeer deze repository.
3. Zet **Root Directory** op `baanmeester`. Vercel herkent Vite; de rest staat in `vercel.json`.
4. Klik **Deploy**.

Voor installatie op een telefoon is HTTPS nodig; Netlify en Vercel regelen dat automatisch.

## Op de telefoon zetten

**iPhone (Safari)**
1. Open het adres van de app in Safari.
2. Tik op het deel-icoon (vierkant met pijl omhoog).
3. Kies **Zet op beginscherm** en tik op **Voeg toe**.

**Android (Chrome)**
1. Open het adres van de app in Chrome.
2. Tik op het menu (drie puntjes).
3. Kies **App installeren** of **Toevoegen aan startscherm**.

Open de app daarna één keer met internet, zodat alles (ook de lettertypen) offline beschikbaar is.

## Back-up

Alle gegevens staan in de browser-opslag (IndexedDB) van je telefoon. Maak af en toe een back-up via **Historie → Exporteer back-up (JSON)**, bijvoorbeeld naar iCloud of Google Drive. Met **Importeer back-up** zet je zo'n bestand terug; dat vervangt alle gegevens op het toestel.

## Opbouw

```
src/
  logic/          pure functies, los van de UI (met tests)
    schedule.ts   indelingsalgoritme: bank, teams/banen zoeken, eerlijkheid
    rating.ts     Elo voor dubbels, balanslabels
    stats.ts      speelbeurten, partners, lopende ronde, laatkomers
    seed.ts       voorbeelddata
  db.ts           Dexie-database (IndexedDB)
  actions.ts      alle schrijfacties (aanwezigheid, indeling, uitslagen, back-up)
  hooks.ts        live data, ratings, router, lang indrukken
  screens/        Vanavond, Indeling, Uitslagen, Spelers, Historie
  components/     knoppen, sheets, tabbalk
```

### Indeling in het kort

1. **Bank**: banen = min(4, ⌊n/4⌋). Per speler een prioriteit: +10 × (gespeeld − gemiddeld) − 15 × bankbeurten − 100 als hij vorige ronde al zat − 50 als hij net binnen is + een klein toeval. De hoogste prioriteiten gaan op de bank, met een reden.
2. **Teams en banen**: tot 3000 willekeurige startindelingen, elk verbeterd met wissels zolang de kosten dalen (max. ~250 ms). Kosten: partner vanavond × 10, partner historie × 1 (laatste 8 avonden, oudere tellen minder), tegenstander vanavond × 4, tegenstander historie × 0,5, balans × |verschil|/100. Balans weegt bewust licht (1,5).
3. **Eerlijkheid**: bovenaan staat hoeveel spelers een partner hebben die ze vanavond nog niet hadden.

De gewichten staan in `src/logic/types.ts` (`DEFAULT_WEIGHTS`).
