# Je tegels en boeken synchroniseren via Google Drive

Je doet dit één keer, liefst op je laptop. Gebruik je persoonlijke Google-account.

## 1. Script maken

1. Open [script.google.com](https://script.google.com) en klik op **Nieuw project**.
2. Geef het project bovenaan een naam, bijvoorbeeld `Mijn lijsten sync`.
3. Verwijder de code die er staat, plak de volledige inhoud van [Code.gs](Code.gs) en bewaar met Ctrl+S.

## 2. Sleutel maken

1. Kies bovenaan in de functielijst **maakSleutel** en klik op **Uitvoeren**.
2. Google vraagt toestemming voor je Drive. Meldt Google dat de app niet geverifieerd is, klik dan op **Geavanceerd** en ga door naar je eigen project.
3. Onderaan in het uitvoeringslogboek staat **Je sleutel**. Kopieer de 64 tekens.

In je Drive staat nu een map `Mijn lijsten` met het bestand `tegels.json`. Boeken die je toevoegt, komen in dezelfde map.

## 3. Script publiceren

1. Klik rechtsboven op **Implementeren > Nieuwe implementatie**.
2. Klik op het tandwiel en kies **Web-app**.
3. Kies bij **Uitvoeren als**: **Ik**.
4. Kies bij **Wie heeft toegang**: **Iedereen**. Kies niet "Iedereen met een Google-account", want dan werkt het niet.
5. Klik op **Implementeren** en kopieer de link die eindigt op `/exec`.

## 4. Toestellen koppelen

1. Open de app op het toestel met de tegels die je wilt houden.
2. Ga naar **Lijsten kiezen > Je toestellen > Instellen**, plak de link en de sleutel en klik op **Koppelen**.
3. Daarna verschijnt een QR-code. Scan die met je tablet en je gsm en open de link in Chrome.
4. Heeft een toestel al andere tegels, dan kies je welke je houdt.

## Goed om te weten

- **Toegang:** het script vraagt toegang tot je Drive, maar gebruikt alleen de map `Mijn lijsten`.
- **Sleutel:** deel de sleutel, de QR-code en de koppellink met niemand. Zet ze ook niet in deze repository, want die is publiek.
- **Sleutel gelekt?** Voer in het script **vervangSleutel** uit en koppel je toestellen opnieuw.
- **Script bijwerken:** vervang in je project alle code door de nieuwe [Code.gs](Code.gs) en bewaar. Kies **Implementeren > Implementaties beheren**, klik op het potlood en kies **Nieuwe versie**. Zo blijven je link en je sleutel dezelfde en hoef je niets opnieuw te koppelen.
