/**
 * Synchronisatie voor "Mijn lijsten".
 * Bewaart je tegels, boeken en leesplaats in de map "Mijn lijsten" in je eigen Google Drive.
 * Zet hier nooit zelf een sleutel in: "maakSleutel" bewaart die veilig in dit project.
 */
const MAP = 'Mijn lijsten';
const BESTAND = 'tegels.json';
const MAX_TEGELS = 9;
const MAX_BOEK = 45e6; // tekens in base64, ongeveer 33 MB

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
    if (/^boek/.test(v.actie)) return antwoord_(boeken_(p, v));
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

/** Boeken: de lijst, de leesplaats per boek en het verbruik staan in boeken.json, de epubs ernaast. */
function boeken_(p, v) {
  const f = dataBestand_(p, 'boekenBestand', 'boeken.json', { boeken: [], plaatsen: {}, verbruik: {} });
  const d = JSON.parse(f.getBlob().getDataAsString()), voor = JSON.stringify(d);
  const id = /^[0-9a-f]{32}$/.test(v.id || '') ? v.id : null, boek = id && d.boeken.filter(b => b.id === id)[0];
  const bewaar = () => { if (JSON.stringify(d) !== voor) f.setContent(JSON.stringify(d)); };

  if (v.actie === 'boeken') {
    Object.keys(v.plaatsen || {}).slice(0, 200).forEach(k => {
      const n = v.plaatsen[k], o = d.plaatsen[k];
      if (/^[0-9a-f]{32}$/.test(k) && n && n.tijd > 0 && (!o || n.tijd > o.tijd))
        d.plaatsen[k] = { h: Number(n.h) || 0, z: Number(n.z) || 0, tijd: Math.min(Number(n.tijd), Date.now()), naam: String(n.naam || '').slice(0, 40), pct: Number(n.pct) || 0 };
    });
    const mij = v.toestel && String(v.toestel.id).slice(0, 40);
    let ander = 0;
    if (/^\d{4}-\d\d$/.test(v.maand || '') && mij) {
      const m = d.verbruik[v.maand] || {};
      m[mij] = Math.max(m[mij] || 0, Number(v.verbruik) || 0);
      d.verbruik = {}; d.verbruik[v.maand] = m;
      Object.keys(m).forEach(k => { if (k !== mij) ander += m[k]; });
    }
    if (/^[\w-]{30,100}$/.test(v.spraak || '')) p.setProperty('spraak', v.spraak);
    bewaar();
    return { boeken: d.boeken.map(b => ({ id: b.id, titel: b.titel, auteur: b.auteur })), plaatsen: d.plaatsen, verbruikAnder: ander, spraak: p.getProperty('spraak') || '' };
  }
  if (!id) return { fout: 'aanvraag' };
  if (v.actie === 'boekErop') {
    if (typeof v.data !== 'string' || !v.data || v.data.length > MAX_BOEK) return { fout: 'aanvraag' };
    if (!boek) {
      const titel = String(v.titel || 'Boek').slice(0, 200);
      const b = map_().createFile(Utilities.newBlob(Utilities.base64Decode(v.data), 'application/epub+zip', titel.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80) + '.epub'));
      d.boeken.push({ id: id, titel: titel, auteur: String(v.auteur || '').slice(0, 200), bestand: b.getId() });
      bewaar();
    }
    return { ok: true };
  }
  if (v.actie === 'boekOpen') return boek ? { data: Utilities.base64Encode(DriveApp.getFileById(boek.bestand).getBlob().getBytes()) } : { fout: 'boek' };
  if (v.actie === 'boekWeg') {
    if (boek) {
      try { DriveApp.getFileById(boek.bestand).setTrashed(true); } catch (x) {}
      d.boeken = d.boeken.filter(b => b.id !== id);
    }
    delete d.plaatsen[id];
    bewaar();
    return { ok: true };
  }
  return { fout: 'aanvraag' };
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

function map_() {
  const mappen = DriveApp.getRootFolder().getFoldersByName(MAP);
  return mappen.hasNext() ? mappen.next() : DriveApp.createFolder(MAP);
}

function dataBestand_(p, eigenschap, naam, leeg) {
  const id = p.getProperty(eigenschap);
  if (id) {
    try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (x) {}
  }
  const f = map_().createFile(naam, JSON.stringify(leeg), 'application/json');
  p.setProperty(eigenschap, f.getId());
  return f;
}

function bestand_() {
  return dataBestand_(PropertiesService.getScriptProperties(), 'bestand', BESTAND, { versie: 0, tegels: [] });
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
