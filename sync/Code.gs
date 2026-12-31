/**
 * Synchronisatie voor "Mijn lijsten".
 * Bewaart je tegels in één bestand in je eigen Google Drive.
 * Zet hier nooit zelf een sleutel in: "maakSleutel" bewaart die veilig in dit project.
 */
const MAP = 'Mijn lijsten';
const BESTAND = 'tegels.json';
const MAX_TEGELS = 9;

/** Eén keer uitvoeren. De sleutel verschijnt onderaan in het uitvoeringslogboek. */
function maakSleutel() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('sleutel')) p.setProperty('sleutel', nieuweSleutel_());
  leesBestand_();
  console.log('Je sleutel: ' + p.getProperty('sleutel'));
}

/** Alleen uitvoeren als iemand anders je sleutel kent. Daarna koppel je elk toestel opnieuw. */
function vervangSleutel() {
  PropertiesService.getScriptProperties().setProperty('sleutel', nieuweSleutel_());
  maakSleutel();
}

function doGet() {
  return antwoord_({ ok: true, info: 'De synchronisatie is bereikbaar.' });
}

function doPost(e) {
  let v;
  try { v = JSON.parse(e.postData.contents); } catch (x) { return antwoord_({ fout: 'aanvraag' }); }
  const p = PropertiesService.getScriptProperties(), sleutel = p.getProperty('sleutel');
  if (!sleutel || !v || v.sleutel !== sleutel) return antwoord_({ fout: 'sleutel' });

  const slot = LockService.getScriptLock();
  if (!slot.tryLock(15000)) return antwoord_({ fout: 'bezet' });
  try {
    const nu = leesBestand_();
    const toestellen = noteerToestel_(p, v.toestel);
    if (v.actie === 'lees') return antwoord_({ versie: nu.versie, tegels: nu.tegels, toestellen: toestellen });
    if (v.actie !== 'schrijf') return antwoord_({ fout: 'aanvraag' });
    // Intussen gewijzigd door een ander toestel: niets overschrijven, het toestel voegt eerst samen.
    if (v.basis !== nu.versie) return antwoord_({ conflict: true, versie: nu.versie, tegels: nu.tegels, toestellen: toestellen });
    const tegels = controleer_(v.tegels);
    if (!tegels) return antwoord_({ fout: 'aanvraag' });
    const nieuw = { versie: nu.versie + 1, gewijzigd: new Date().toISOString(), tegels: tegels };
    bestand_().setContent(JSON.stringify(nieuw));
    return antwoord_({ versie: nieuw.versie, tegels: tegels, toestellen: toestellen });
  } catch (x) {
    console.error(x);
    return antwoord_({ fout: 'drive' });
  } finally {
    slot.releaseLock();
  }
}

function controleer_(t) {
  if (!Array.isArray(t) || t.length > MAX_TEGELS) return null;
  const uit = t.map(x => x && /^spotify:(playlist|show|album):[A-Za-z0-9]+$/.test(x.uri) ? {
    type: String(x.type).slice(0, 20), uri: x.uri, name: String(x.name || '').slice(0, 200),
    img: /^https:\/\//.test(x.img || '') ? String(x.img).slice(0, 500) : '', total: Number(x.total) || 0
  } : null);
  return uit.indexOf(null) < 0 ? uit : null;
}

function noteerToestel_(p, t) {
  let lijst = [];
  try { lijst = JSON.parse(p.getProperty('toestellen') || '[]'); } catch (x) {}
  if (t && t.id) {
    lijst = lijst.filter(x => x.id !== t.id);
    lijst.unshift({ id: String(t.id).slice(0, 40), naam: String(t.naam || 'Toestel').slice(0, 40), tijd: Date.now() });
    lijst = lijst.slice(0, 10);
    p.setProperty('toestellen', JSON.stringify(lijst));
  }
  return lijst;
}

function bestand_() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('bestand');
  if (id) {
    try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (x) {}
  }
  const mappen = DriveApp.getRootFolder().getFoldersByName(MAP);
  const map = mappen.hasNext() ? mappen.next() : DriveApp.createFolder(MAP);
  const f = map.createFile(BESTAND, JSON.stringify({ versie: 0, tegels: [] }), 'application/json');
  p.setProperty('bestand', f.getId());
  return f;
}

function leesBestand_() {
  const d = JSON.parse(bestand_().getBlob().getDataAsString());
  return { versie: Number(d.versie) || 0, tegels: Array.isArray(d.tegels) ? d.tegels : [] };
}

function nieuweSleutel_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function antwoord_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
