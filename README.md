# SpotifyLight: lichte Spotify-interface

Een eenvoudige webpagina die tot 9 zelfgekozen Spotify-afspeellijsten, albums en podcasts toont als grote tegels. Bedoeld voor een tablet waarop de gewone Spotify-app traag is.

**Pagina:** https://svenmeirte-svg.github.io/spotifylight/

## Wat ze doet

- Eén tik op een afspeellijst start de muziek.
- Bij een podcast zie je de afleveringen die je nog niet beluisterd hebt. Halve afleveringen gaan verder waar je zat.
- Bij **Boeken** voeg je epubs toe en laat je ze voorlezen door een Vlaamse stem, ook met het scherm uit. Je plaats blijft bewaard.
- Het geluid komt uit de pagina zelf of uit een ander Spotify-toestel (tandwiel > **Speelt op**).

## Bestanden

| Bestand | Inhoud |
|---|---|
| `index.html` | Opmaak, bediening, koppeling met Spotify en synchronisatie |
| `sync/Code.gs` | Google-script dat je tegels, boeken en leesplaats in je eigen Google Drive bewaart |
| `sync/INSTALLATIE.md` | Stappen om de synchronisatie in te stellen |
| `qrcode.js` | Maakt de QR-code om een toestel te koppelen (Kazuhiko Arase, MIT-licentie) |
| `boeken.js` | Boeken: epub inlezen, voorlezen en je plaats bewaren |
| `sync/GOOGLE-CLOUD.md` | Stappen om de Vlaamse stemmen in te stellen |
| `manifest.webmanifest`, `icon*` | Naam en icoon van de app op je startscherm |
| `README.md` | Deze uitleg |

Er is geen server, database of buildstap. Synchroniseren is optioneel en loopt via een Google-script in je eigen account. De speler (Web Playback SDK) wordt rechtstreeks bij Spotify geladen.

## Eenmalig instellen

1. Je hebt een Spotify Premium-abonnement nodig.
2. Zet in GitHub bij **Settings > Pages** de bron op branch `main`, map `/ (root)`.
3. Maak een app aan op het [Spotify-dashboard](https://developer.spotify.com/dashboard) met **Web API** en **Web Playback SDK**.
4. Vul als Redirect URI exact het adres van de pagina in, met de schuine streep op het einde.
5. Open de pagina, plak de Client ID en meld je aan.
6. Kies je lijsten via het tandwiel > **Lijsten kiezen**.

## Veiligheid

- Deze repository is publiek. Zet hier nooit een Client Secret of wachtwoord in; de app heeft geen Client Secret nodig.
- Client ID, aanmelding en gekozen lijsten worden in de browser van je toestel bewaard, niet in deze repository. Met synchronisatie staan je lijsten ook in je eigen Google Drive.
- Zet nooit epubs in deze repository. Ze kunnen persoonlijke gegevens bevatten en zijn auteursrechtelijk beschermd.
- Voor het voorlezen gaat de tekst van je boek naar Google Cloud.
- Deel de sleutel, QR-code en koppellink van de synchronisatie met niemand.

## Aanpassen

Wijzig `index.html` en verhoog het versienummer onderaan **Instellingen** (tandwiel) (zoek op `Versie`). Na een wijziging op `main` kan het enkele minuten duren voor de pagina bijgewerkt is.

## SpotifyRetro (proef)

De map `retro/` bevat dezelfde app met het uiterlijk van een cassettedeck: `https://svenmeirte-svg.github.io/spotifylight/retro/`. Ze gebruikt dezelfde aanmelding, tegels en boeken en deelt `boeken.js`, `wakker.js` en `qrcode.js`. Aanmelden doe je in SpotifyLight zelf. `retro/index.html` is een kopie: neem wijzigingen aan `index.html` daar ook over. Verhoog bij elke wijziging ook `?v=` achter de scripts en stijlen in `index.html` en `retro/index.html`. Anders kan een browser een nieuwe pagina met een oud script uit zijn cache combineren.

## Versies

| Versie | Datum | Wijziging |
|---|---|---|
| 8 | 2027-01-02 | Muziek speelt door bij een nieuw nummer als het scherm uit staat |
| 7 | 2026-12-31 | Muziek en Boeken bovenaan, instellingen achter het tandwiel, wachtrij |
| 6 | 2026-12-31 | Boeken laden in stukken van enkele minuten |
| 5 | 2026-12-31 | Boeken laten voorlezen, met plaats en boeken op elk toestel |
| 4 | 2026-12-31 | Tegels synchroniseren tussen toestellen via Google Drive |
| 3 | 2026-12-29 | Volledige vierkante hoezen met de naam eronder |
| 2 | 2026-12-29 | Herstel bij "device not found" op tablet |
| 1 | 2026-12-29 | Eerste versie |
