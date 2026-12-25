# DASTA EDIFACT Compare

**Deutsch** · Prüfen Sie, wie eine Bestellantwort die bestellten Positionen verändert. Die Erweiterung vergleicht zwei gespeicherte Dateien in VS Code Desktop. Sie unterstützt ein enges Profil von UN/EDIFACT D.96A.

**English** · Check how an order response changes the original lines. This VS Code Desktop extension compares two saved files within a limited UN/EDIFACT D.96A profile. English instructions follow below.

[Praxisbeispiel mit zwei Bestellpositionen](https://www.dasta-gmbh.de/wissen/edifact-compare/) · [Step-by-step guide](https://www.dasta-gmbh.de/en/insights/edifact-compare/)

## In zwei Minuten ausprobieren

1. Laden Sie das unsignierte Paket `edifact-compare-0.1.1.vsix` aus den [GitHub-Releases](https://github.com/DASTA-GmbH/edifact-compare-vscode/releases) herunter. Öffnen Sie in VS Code Desktop ab 1.85 **Erweiterungen** und wählen Sie im Dreipunktmenü **Aus VSIX installieren**. Falls Sie den Katalog verwenden, prüfen Sie dort die Kennung `dasta-gmbh.edifact-compare`.
2. Mit **F1** die Befehlspalette öffnen und **DASTA EDIFACT** eingeben. **Beispielvergleich starten** öffnet einen Textbericht zu zwei mitgelieferten, frei erfundenen Nachrichten.
3. Im Beispiel kommt Artikel A-100 zweimal vor. Suchen Sie nach **LIN 10** und **LIN 30**. Nur die erste der beiden Positionen taucht in der Antwort auf.

| LIN | Bestellung | Antwort | Befund |
| --- | --- | --- | --- |
| 10 | 12 PCE am 15.01.2027 | 9 PCE am 17.01.2027 | 3 Stück weniger, 2 Tage später |
| 30 | 24 PCE desselben Artikels | fehlt | Offene Position klären |
| 40 | 5 PCE | 5 KGM | Einheit geändert |
| 50 | fehlt | 2 PCE | Zusätzliche Position prüfen |
| 20 | 18.50 KGM | 18,5 KGM | Gleiche Felder trotz anderer Reihenfolge und Schreibweise |

## Eigene Dateien vergleichen

Speichern Sie zuerst beide Dateien. Wählen Sie über **F1** den Befehl **DASTA EDIFACT – ORDERS- und ORDRSP-Dateien vergleichen**. Wählen Sie erst die Bestellung, dann die Bestellantwort. Die Erweiterung bricht bei erkannten ungespeicherten Änderungen an diesen Dateipfaden im aktuellen Fenster ab.

Der Bericht zeigt auffällige Positionen zuerst. **S** bezeichnet die Nummer des LIN-Segments ab UNB oder UNH, ohne UNA. Ein Stern markiert den aus dem Kopf übernommenen Liefertermin. Eine neue Reihenfolge hat keinen Einfluss auf die Zuordnung. Wenn der Lieferant Positionen umnummeriert, kann derselbe Artikel als fehlend und zusätzlich erscheinen. Prüfen Sie die Positionen und den Geschäftspartner anhand der Originalunterlagen. Eine fehlende Position bedeutet keine automatische Ablehnung.

Der Textbericht ist eine Momentaufnahme mit UTC-Zeit im Editor. Bei Abbruch oder Fehler entsteht kein neuer Bericht. Frühere Berichte bleiben unverändert. Nach Änderungen den Vergleich neu starten. Eine Meldung mit Segmentnummer bezeichnet die erste Stelle, an der der Vergleich scheitert. Prüfen Sie dort und im vorhergehenden Segment die Trennzeichen, den Aufbau und die Zuordnung zum Profil. Auch gültige Nachrichten außerhalb des Profils können den Vergleich stoppen.

### Unterstütztes Profil in Nachrichtenreihenfolge

- Eine Nachricht je Datei. Druckbares ASCII in UTF-8, optional mit BOM, Zeilenwechsel nur zwischen Segmenten. Bis 1 MiB, 20.000 Segmente und 5.000 Positionen je Datei. Optionales UNA mit Leerzeichen an fünfter Stelle. Ohne UNA gelten die Standardtrennzeichen und beide Dezimalzeichen. Freistellungen wie `?+`, `?:`, `??` und `?'` werden aufgelöst.
- Optional in beiden Dateien ein einfacher Umschlag mit UNB und UNZ, Syntax UNOA, UNOB oder UNOC jeweils Version 3. Fünf UNB-Felder mit Datum und Uhrzeit. Sender und Empfänger müssen in Gegenrichtung übereinstimmen.
- UNH mit `ORDERS:D:96A:UN` bzw. `ORDRSP:D:96A:UN`. BGM mit Belegart 220 und Funktion 9 bzw. 231 und Funktion 4 oder 29. Dokumentdatum DTM 137, dann optional der Liefertermin im Kopf. Alle Daten im Format 102, also JJJJMMTT.
- Die Antwort braucht genau einen Kopfbezug RFF mit ON und der unveränderten Bestellnummer aus BGM. Optional folgen einfache NAD-Kennungen für BY, SU und DP. Jede angegebene Rolle muss auf beiden Seiten gleich sein. Es erfolgt keine Prüfung gegen Stammdaten.
- Je Position eine eindeutige LIN-Nummer von 1 bis 999999 ohne führende Nullen sowie Artikelnummer und Kennungsart. Im Auftrag bleibt der LIN-Status leer. Die Antwort erlaubt leer, 1, 3, 5 und 6. Ablehnungen mit BGM 27 oder LIN 7 stoppen den Vergleich mit Hinweis.
- Danach genau eine QTY mit 21 in der Bestellung und 113 in der Antwort. Erforderlich sind eine nichtnegative Menge mit höchstens 15 Ziffern und eine Einheit. Keine Einheitenumrechnung. Der Liefertermin aus DTM 2 bzw. 69 je Position hat Vorrang vor dem Kopfdatum. Ein Termin muss verfügbar sein.
- Abschluss mit UNS+S, optional CNT+2, dann UNT mit Segmentzahl und UNH-Referenz. Andere Segmente wie Preise, Freitexte, Unterpositionen oder Lieferpläne liegen außerhalb des Profils. Der Vergleich ersetzt weder eine vollständige EDIFACT-Prüfung noch eine fachliche Freigabe.

### Datenschutz und Grenzen

Die Erweiterung liest ausschließlich die ausgewählten lokalen Dateien bzw. die eigene Übung und schreibt keine Quelldateien. Sie verwendet keine Telemetrie, Webansicht, externen Dienste oder Laufzeitpakete. Der Bericht enthält Bestell- und Artikelnummern. Andere Erweiterungen, der Editor und das Betriebssystem können eigene Zugriffs- und Speicherfunktionen haben. Verwenden Sie für vertrauliche Daten eine geeignete lokale Umgebung. Netzwerkfreigaben, synchronisierte Ordner und eingebundene Laufwerke sind nicht immer als solche erkennbar. Remote-Fenster, direkte symbolische Dateilinks und UNC-Pfade werden abgewiesen.

## Try it in two minutes

1. Download the unsigned `edifact-compare-0.1.1.vsix` package from [GitHub Releases](https://github.com/DASTA-GmbH/edifact-compare-vscode/releases). In VS Code Desktop 1.85 or later, open **Extensions** and select **Install from VSIX** from the three-dot menu. If using a registry, check the extension ID `dasta-gmbh.edifact-compare`.
2. Press **F1**, type **DASTA EDIFACT** and choose **Run sample comparison**. Both bundled messages are fictional.
3. Find **LIN 10** and **LIN 30**. Both lines order A-100, but the response includes only the first one.

| LIN | Order | Response | Finding |
| --- | --- | --- | --- |
| 10 | 12 PCE on 15 Jan 2027 | 9 PCE on 17 Jan 2027 | Three fewer, two days later |
| 30 | 24 PCE of the same item | absent | Follow up on this line |
| 40 | 5 PCE | 5 KGM | Unit changed |
| 50 | absent | 2 PCE | Review additional line |
| 20 | 18.50 KGM | 18,5 KGM | Fields match despite different order and notation |

## Compare your files

Save both files. Press **F1** and run **DASTA EDIFACT – Compare ORDERS and ORDRSP files**. Select the order first and the response second. The comparison stops if the current window has unsaved changes at either selected path.

Review flagged lines first. **S** counts segments starting at UNB or UNH, excluding UNA. An asterisk marks a delivery date inherited from the header. Reordering lines has no effect. If a supplier renumbers a line, the same item may appear as missing and additional. Check the original documents and verify the trading partner manually. An absent line does not imply rejection.

The report is a snapshot with a UTC timestamp. Cancellation and errors leave earlier reports unchanged. Run the command again after any changes. An error identifies the first point where comparison stopped. Check the indicated segment and the previous one for delimiter issues, missing data or differences from the supported profile. Valid messages outside this profile may also stop the comparison.

### Supported profile in message order

- One message per file. Printable ASCII in UTF-8 with optional BOM. Line breaks only between segments. Up to 1 MiB, 20,000 segments and 5,000 lines per file. Optional UNA with a space in position five. Without UNA, standard separators and either decimal mark are accepted. Released characters such as `?+`, `?:`, `??` and `?'` are decoded.
- Optional simple UNB and UNZ envelope on both sides. UNOA, UNOB or UNOC version 3. Five UNB fields including date and time. Sender and recipient must match in reverse.
- UNH with `ORDERS:D:96A:UN` or `ORDRSP:D:96A:UN`. BGM type 220 with function 9 or 231 with function 4 or 29 respectively. DTM 137 document date followed by an optional header delivery date. All dates in format 102, YYYYMMDD.
- The response requires one header RFF with ON and the exact BGM order ID. Simple NAD identifiers for BY, SU and DP may follow. Any roles present must match on both sides. There is no master data lookup.
- Each line requires a unique LIN number from 1 to 999999 without leading zeros, an item ID and its type. The order line status is empty. The response permits empty, 1, 3, 5 and 6. Rejections marked BGM 27 or LIN 7 stop comparison with a warning.
- Exactly one QTY per line with 21 for orders and 113 for responses. Supply a non-negative quantity of up to 15 digits and a unit. No unit conversions. A line delivery date in DTM 2 or 69 respectively overrides the header date. A date must be available.
- End with UNS+S, optional CNT+2 and UNT with segment count and UNH reference. Other segments such as prices, free text, sublines and schedules are outside the profile. This comparison provides neither full EDIFACT validation nor order approval.

### Privacy and limits

The extension reads only the selected local files or its bundled samples. It leaves source files unchanged and uses no telemetry, webviews, external services or runtime packages. Reports contain order and item IDs. Other extensions, the editor and the operating system may have their own access and storage mechanisms. Use an appropriate local environment for sensitive data. Network mounts, synced folders and mapped drives may appear local. Remote windows, direct file symlinks and UNC paths are rejected.

## Entwicklung · Development

Unter Node.js 22 lassen sich die Tests mit `npm test` ohne Installation von Abhängigkeiten ausführen. Für die lokale VSIX wird das Paketwerkzeug von Microsoft benötigt. Die Beispieldateien finden Sie unter `examples/`. Bei Fehlermeldungen bitte ausschließlich erfundene Beispieldaten verwenden.

Run `npm test` on Node.js 22 without installing dependencies. Use Microsoft's packaging tool for the VSIX build. Sample files are in `examples/`. Please use fictional data only in issue reports.

```sh
npm test
npx --yes @vscode/vsce@4.1.1 package --no-dependencies
```

[UN/EDIFACT D.96A · 6063](https://service.unece.org/trade/untdid/d96a/uncl/uncl6063.htm) · [2005](https://service.unece.org/trade/untdid/d96a/uncl/uncl2005.htm) · [1229](https://service.unece.org/trade/untdid/d96a/uncl/uncl1229.htm) · [1225](https://service.unece.org/trade/untdid/d96a/uncl/uncl1225.htm)
