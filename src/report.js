'use strict';

const { ProfileError } = require('./parse');
const { compare } = require('./compare');

const messages = {
  size: ['Limit exceeded (1 MiB or 5,000 lines).', 'Grenze überschritten (1 MiB oder 5.000 Positionen).'],
  una: ['Check UNA and its six service characters.', 'UNA und die sechs Servicezeichen prüfen.'],
  ascii: ['Use printable ASCII and line breaks between segments only.', 'Nur druckbares ASCII und Zeilenwechsel zwischen Segmenten verwenden.'],
  escape: ['Invalid or incomplete release sequence.', 'Ungültige oder unvollständige Freistellung.'],
  syntax: ['Invalid segment or profile limit exceeded.', 'Ungültiges Segment oder Profilgrenze überschritten.'],
  end: ['Empty input or missing segment terminator.', 'Leere Datei oder fehlendes Segmentende.'],
  shape: ['Unexpected elements or components.', 'Unerwartete Elemente oder Komponenten.'],
  date: ['Expected one valid calendar date in format 102 (YYYYMMDD).', 'Genau ein gültiges Datum im Format 102 (JJJJMMTT) erwartet.'],
  quantity: ['Expected one non-negative quantity with a unit and a valid decimal mark.', 'Genau eine nichtnegative Menge mit Einheit und richtigem Dezimalzeichen erwartet.'],
  expected: ['Expected this segment. Check for omissions, duplicates and unsupported segments.', 'Dieses Segment erwartet. Fehlende, doppelte oder nicht unterstützte Segmente prüfen.'],
  envelope: ['Check UNB/UNZ for one message and matching references.', 'UNB/UNZ auf eine Nachricht und übereinstimmende Referenzen prüfen.'],
  type: ['Check the file order and the UNH type (D:96A:UN).', 'Dateireihenfolge und Nachrichtentyp in UNH (D:96A:UN) prüfen.'],
  rejected: ['Response marked as rejected (BGM 27).', 'Antwort enthält Ablehnung (BGM 27).'],
  action: ['Unsupported function or line status.', 'Funktion oder Positionsstatus außerhalb des Profils.'],
  reference: ['Expected a single order reference (RFF+ON) in the header.', 'Genau ein Bestellbezug (RFF+ON) im Kopf erwartet.'],
  line: ['Check the LIN number, item ID and item type.', 'LIN-Nummer, Artikelnummer und Kennungsart prüfen.'],
  repeat: ['Repeated segment. Cannot assign a unique value.', 'Segment mehrfach vorhanden. Wert nicht eindeutig.'],
  duplicate: ['Duplicate line number. Cannot match uniquely.', 'Doppelte Positionsnummer. Zuordnung mehrdeutig.'],
  lineRejected: ['Line marked as rejected (LIN 7).', 'Position abgelehnt (LIN 7).'],
  noLines: ['No comparable LIN lines found.', 'Keine vergleichbaren LIN-Positionen gefunden.'],
  count: ['CNT+2 does not match the line count.', 'CNT+2 passt nicht zur Positionsanzahl.'],
  trailer: ['UNT count or UNH reference mismatch.', 'UNT-Segmentzahl oder Bezug zu UNH stimmt nicht.'],
  extra: ['Additional data found after the message.', 'Weitere Daten nach der Nachricht gefunden.'],
  mismatch: ['Order ID (BGM) differs from the response reference (RFF+ON).', 'Bestellnummer (BGM) und Bezug der Antwort (RFF+ON) weichen ab.'],
  party: ['Partner IDs differ or are missing on one side.', 'Partnerkennungen weichen ab oder fehlen auf einer Seite.'],
  unsaved: ['Save the selected source files and retry.', 'Ausgewählte Quelldateien speichern und erneut vergleichen.'],
  local: ['Choose regular local files in VS Code Desktop.', 'Lokale reguläre Dateien in VS Code Desktop auswählen.'],
  io: ['Cannot read file. Check access and encoding.', 'Datei nicht lesbar. Zugriff und Kodierung prüfen.'],
  internal: ['Unexpected error. No result available.', 'Unerwarteter Fehler. Kein Ergebnis verfügbar.']
};

const labels = {
  extraLine: ['Additional line', 'Zusätzliche Position'],
  missing: ['Missing in response', 'Fehlt in der Antwort'],
  item: ['Item or ID type', 'Artikel oder Kennungsart'],
  unit: ['Unit', 'Einheit'],
  amount: ['Quantity', 'Menge'],
  date: ['Delivery date', 'Liefertermin'],
  status: ['Review LIN status', 'LIN-Status prüfen']
};

function describe(error, de) {
  const known = error instanceof ProfileError && Object.hasOwn(messages, error.message);
  const issue = known ? messages[error.message] : messages.internal;
  const details = known ? [error.type, error.at && 'Segment ' + error.at, error.field] : [];
  return [de ? 'Kein Vergleich' : 'Comparison stopped', ...details, issue[Number(de)]]
    .filter(Boolean).join(' · ');
}

function render(orders, ordrsp, de = false, demo = false) {
  const { order, reply, changed, same } = compare(orders, ordrsp);
  const say = (en, german) => de ? german : en;
  const result = [
    'DASTA EDIFACT Compare   /   D.96A' + (demo ? say('   /   Sample', '   /   Beispiel') : ''),
    '',
    'ORDERS   ' + JSON.stringify(order.id) + '   →   ORDRSP   ' + JSON.stringify(reply.id),
    'RFF+ON   ' + JSON.stringify(reply.orderId) + '   ·   BGM ' + reply.action,
    '',
    changed.length + say(' to review', ' zu prüfen') + '   ·   ' +
      same.length + say(' with matching fields', ' mit gleichen Vergleichsfeldern')
  ];
  if (reply.action === '29' && changed.length) {
    result.push(say('Warning: BGM 29 claims acceptance without changes.',
      'Achtung, BGM 29 meldet Annahme ohne Änderung.'));
  } else if (reply.action === '4' && !changed.length) {
    result.push(say('BGM 4 indicates a change. Check other fields.',
      'BGM 4 meldet eine Änderung. Weitere Felder prüfen.'));
  }
  result.push(say('Scope: item, quantity, unit and date by LIN. No order approval.',
    'Geprüft je LIN sind Artikel, Menge, Einheit und Termin. Keine Bestellfreigabe.'),
  say('Confirm the trading partner manually.', 'Geschäftspartner manuell prüfen.'),
  say('S = segment number excluding UNA. * = header date. No unit conversions.',
    'S = Segmentnummer ohne UNA. * = Kopfdatum. Keine Einheitenumrechnung.'));
  function line(label, value) {
    if (!value) return '  ' + label + '   —';
    return '  ' + label + '   ' + JSON.stringify(value.item) + ' (' + value.kind + ')   ' +
      (de ? value.amount.replace('.', ',') : value.amount) + ' ' + value.unit + '   ' +
      value.date + (value.inherited ? '*' : '') + '   S' + value.at +
      (value.status ? '   LIN ' + say('status ', 'Status ') + value.status : '');
  }
  for (const row of [...changed, ...same]) {
    const issues = row.issues.map(key => labels[key][Number(de)]).join(' · ');
    result.push('', 'LIN ' + row.number + '   ' + (issues || say('Matching fields', 'Gleiche Vergleichsfelder')),
      line('ORDERS', row.before), line('ORDRSP', row.after));
  }
  if (!demo) {
    const snapshot = say('Snapshot of saved files', 'Momentaufnahme der gespeicherten Dateien');
    result.splice(1, 0, snapshot + '   ·   ' + new Date().toISOString());
  }
  return result.join('\n') + '\n';
}

module.exports = { describe, render };
