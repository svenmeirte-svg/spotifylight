# Vlaamse stemmen instellen met Google Cloud

Je doet dit één keer, liefst op je laptop en met je persoonlijke Google-account. De namen in Google Cloud kunnen licht verschillen.

## 1. Project en facturatie

1. Open [console.cloud.google.com](https://console.cloud.google.com) en maak een nieuw project, bijvoorbeeld `Voorlezen`.
2. Ga naar **Facturering** en koppel een betaalkaart. Google vraagt dit ook als je onder de gratis limiet blijft.

## 2. Spraakdienst aanzetten

1. Zoek bovenaan op **Cloud Text-to-Speech API**.
2. Klik op **Inschakelen**.

## 3. Sleutel maken en beperken

1. Ga naar **API's en services > Inloggegevens**.
2. Kies **Inloggegevens maken > API-sleutel**.
3. Open de sleutel en stel twee beperkingen in:
   - **Applicatiebeperkingen:** kies **Websites** en voeg `https://svenmeirte-svg.github.io/*` toe.
   - **API-beperkingen:** kies **Sleutel beperken** en vink alleen **Cloud Text-to-Speech API** aan.
4. Bewaar en kopieer de sleutel.

## 4. In de app

1. Ga naar **Boeken > Stem**, plak de sleutel en klik op **Bewaren**.
2. Tik op **Beluister** en kies een stem.

Zijn je toestellen gekoppeld, dan krijgen de andere toestellen de sleutel vanzelf.

## Kosten

| | WaveNet-stemmen |
|---|---|
| Gratis | 4 miljoen tekens per maand |
| Daarna | 4 dollar per miljoen tekens, automatisch aangerekend |
| De app stopt bij | 3,5 miljoen tekens per maand |

Bron: [prijzen van Google](https://cloud.google.com/text-to-speech/pricing). De teller van de app telt alleen wat je met deze app verbruikt. Stel voor de zekerheid bij **Facturering > Budgetten en meldingen** een melding in, bijvoorbeeld vanaf 1 euro.

Zet de sleutel nooit in deze repository, want die is publiek.
