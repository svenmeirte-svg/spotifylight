# Mijn lijsten: lichte Spotify-interface

Een eenvoudige webpagina die tot 9 zelfgekozen Spotify-afspeellijsten, albums en podcasts toont als grote tegels. Bedoeld voor een tablet waarop de gewone Spotify-app traag is.

**Pagina:** https://svenmeirte-svg.github.io/spotifylight/

## Wat ze doet

- Eén tik op een afspeellijst start de muziek.
- Bij een podcast zie je de afleveringen die je nog niet beluisterd hebt. Halve afleveringen gaan verder waar je zat.
- Het geluid komt uit de pagina zelf of uit een ander Spotify-toestel (**Speelt op**).

## Bestanden

| Bestand | Inhoud |
|---|---|
| `index.html` | De volledige app: opmaak, bediening en koppeling met Spotify |
| `sync/Code.gs` | Google-script dat je tegels in je eigen Google Drive bewaart |
| `sync/INSTALLATIE.md` | Stappen om de synchronisatie in te stellen |
| `qrcode.js` | Maakt de QR-code om een toestel te koppelen (Kazuhiko Arase, MIT-licentie) |
| `voorleestest.html` | Tijdelijke testpagina voor voorlezen met het scherm uit |
| `README.md` | Deze uitleg |

Er is geen server, database of buildstap. Synchroniseren is optioneel en loopt via een Google-script in je eigen account. De speler (Web Playback SDK) wordt rechtstreeks bij Spotify geladen.

## Eenmalig instellen

1. Je hebt een Spotify Premium-abonnement nodig.
2. Zet in GitHub bij **Settings > Pages** de bron op branch `main`, map `/ (root)`.
3. Maak een app aan op het [Spotify-dashboard](https://developer.spotify.com/dashboard) met **Web API** en **Web Playback SDK**.
4. Vul als Redirect URI exact het adres van de pagina in, met de schuine streep op het einde.
5. Open de pagina, plak de Client ID en meld je aan.
6. Kies je lijsten via **Lijsten kiezen**.

## Veiligheid

- Deze repository is publiek. Zet hier nooit een Client Secret of wachtwoord in; de app heeft geen Client Secret nodig.
- Client ID, aanmelding en gekozen lijsten worden in de browser van je toestel bewaard, niet in deze repository. Met synchronisatie staan je lijsten ook in je eigen Google Drive.
- Deel de sleutel, QR-code en koppellink van de synchronisatie met niemand.

## Aanpassen

Wijzig `index.html` en verhoog het versienummer onderaan **Lijsten kiezen** (zoek op `Versie`). Na een wijziging op `main` kan het enkele minuten duren voor de pagina bijgewerkt is.

## Versies

| Versie | Datum | Wijziging |
|---|---|---|
| 4 | 2026-12-31 | Tegels synchroniseren tussen toestellen via Google Drive |
| 3 | 2026-12-29 | Volledige vierkante hoezen met de naam eronder |
| 2 | 2026-12-29 | Herstel bij "device not found" op tablet |
| 1 | 2026-12-29 | Eerste versie |
