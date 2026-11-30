# Positions-Generator

Offline-Web-App (PWA) für das Feuerwehr-iPad: lost die Positionen bei Übungen **zufällig, aber
qualifikationsgerecht** aus, damit nicht immer dieselben Personen auf GF, Maschinist oder im
Angriffstrupp landen.

- Läuft nach der Installation vollständig offline. Keine Cloud, kein Login, keine KI.
- Gespeichert werden nur **Name und Qualifikationen** (ZF, GF, MA, TF, AGT) – lokal im Browser-Speicher des iPads.
- Die App macht einen Vorschlag; das letzte Wort hat der Übungsleiter. Nur für Übungen, nie für Einsätze.

## Ablauf

1. **Anwesenheit** – Anwesende antippen, Qualifikationen bei Bedarf „heute nicht tauglich“ schalten.
2. **Übung einrichten** – Modus _Fahrzeuge_ (HLF 20, LF 10, GW-T, MTW an-/abwählen, Priorität,
   Besetzung, Anforderungen, Notbesetzung, Vorab-Zuteilungen) oder _Gruppen_ (2–4 gleich starke Gruppen).
3. **Einteilung** – Ergebnis mit Hinweisen im Klartext. Zwei Positionen antippen zum Tauschen;
   fehlt eine Qualifikation, fragt die App nach. „Einteilung übernehmen“ hält das Ergebnis fest.

Stammdaten (Mitglieder, verschlüsseltes Backup, CSV-Import) über das Personen-Symbol oben rechts.

## Entwicklung

Voraussetzung: Node.js ≥ 22.

```bash
npm install
npm run dev        # Entwicklungsserver auf http://localhost:5173
npm test           # alle automatischen Tests
npm run check      # Typprüfung, Lint, Formatierung und Tests
npm run build      # Produktionsversion nach dist/
npm run preview    # Produktionsversion lokal ansehen
```

## Installation auf dem iPad

1. `npm run build` ausführen und den Inhalt von `dist/` auf einen Webserver kopieren.
   **Der Server muss HTTPS verwenden** – sonst funktioniert der Offline-Betrieb (Service Worker) nicht.
   Die App verwendet relative Pfade und kann auch in einem Unterordner liegen.
2. Auf dem iPad die Adresse in **Safari** öffnen → Teilen → **„Zum Home-Bildschirm“**.
3. Die App einmal vom Home-Bildschirm starten (dabei werden alle Dateien für den Offline-Betrieb geladen).
4. Danach kann der Server vom Netz genommen werden. Für Updates oder eine Neuinstallation
   (z. B. nach einem iPad-Reset) muss er wieder erreichbar sein.

**Wichtig:** iPadOS kann Browser-Daten in Ausnahmefällen löschen. Nach Änderungen an den Stammdaten
deshalb immer ein verschlüsseltes Backup exportieren (die App erinnert daran).

## CSV-Import

Erkannt werden eine Spalte `Name` (oder `Vorname` + `Nachname`) und entweder je Qualifikation
eine Spalte `ZF`, `GF`, `MA`, `TF`, `AGT` mit `x`/`ja`/`1` oder eine Spalte `Qualifikationen`
mit einer Liste wie `GF TF AGT`. Trennzeichen `;`, `,` oder Tab. Bestehende Mitglieder werden
über den Namen erkannt; niemand wird gelöscht.

Eine vollständige Beispielliste mit 36 erfundenen Mitgliedern liegt unter
[`testdata/mitglieder-beispiel.csv`](testdata/mitglieder-beispiel.csv) – zum Ausprobieren
über „Stammdaten → CSV importieren“.

```csv
Name;ZF;GF;MA;TF;AGT
Anna Becker;;x;;x;x
Ben Richter;;x;x;x;
```

## Aufbau des Codes

| Ordner            | Inhalt                                                                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/domain/`     | Fachlogik ohne Oberfläche: Qualifikationen, Positionen und Matrix, Fahrzeuge, Übungskonfiguration, Losung (`allocation.ts`, `groups.ts`), Hinweise, Tausch |
| `src/state/`      | App-Zustand, Reducer, Speicherung im Browser, Losung aus dem Zustand                                                                                       |
| `src/backup/`     | Passwortverschlüsselte Backups (PBKDF2 + AES-GCM, Web Crypto API)                                                                                          |
| `src/import/`     | CSV-Parser und Mitglieder-Import                                                                                                                           |
| `src/components/` | Wiederverwendbare Bedienelemente (Button, Schalter, Dialog …)                                                                                              |
| `src/screens/`    | Bildschirme: Anwesenheit, Übung, Einteilung, Stammdaten                                                                                                    |
| `src/app/`        | App-Rahmen, Kopfzeile, Zustands-Provider                                                                                                                   |

Jedes Modul hat seine Tests direkt daneben (`*.test.ts(x)`).

### So funktioniert die Losung

1. Vorab-Zuteilungen werden fest gesetzt.
2. Die Fahrzeuge werden nach Priorität durchgegangen. Jedes bekommt die größte Besetzung, die
   mit dem verbleibenden Personal vollständig besetzbar ist (bipartites Matching) – falls
   erlaubt mit **Notbesetzung** (TM auf TF-Position, Nicht-AGT auf AGT-Position), statt
   Personen ohne Position zu lassen. Bereits besetzbare Positionen bleiben besetzbar; dafür
   wird umverteilt (z. B. kommt ein Maschinist mit TF auf einen Maschinistenplatz, und sein
   TF-Platz wird notbesetzt). Für GF und MA gibt es nie eine Notbesetzung.
3. Reicht es nicht einmal für die Mindestbesetzung, werden die wichtigsten Positionen besetzt.
   Übrige Personen kommen danach auf die freien Plätze der gewählten Besetzung (z. B. Melder einer
   unvollständigen Gruppe), soweit sie dafür in Frage kommen. In der Einteilung werden immer alle
   Plätze der gewählten Besetzung angezeigt; leere Plätze lassen sich händisch besetzen.
4. Unter allen gültigen Besetzungen entscheidet der **Zufall** (kostenminimale Zuordnung mit
   zufälligem Gleichstandsbruch). Vorrangig fehlen insgesamt möglichst wenige Qualifikationen;
   nötige Notbesetzungen treffen weniger wichtige Positionen und Fahrzeuge mit niedrigerer Priorität.
5. Der MTW (ohne Mindestbesetzung) nimmt die übrigen Personen auf, der Rest steht unter „Ohne Position“.

Der Gruppen-Modus verteilt GF, MA, TF und AGT möglichst gleichmäßig (Greedy + lokale Verbesserung durch Tauschen).

### Erweitern

- **Neues Fahrzeug oder neue Besetzung:** `src/domain/vehicles.ts` (`VEHICLES`). Gleiche Rollen
  sollten in allen Besetzungen eines Fahrzeugs dieselbe Positions-Id haben.
- **Neue Positionsart:** `src/domain/positions.ts` (`POSITION_TYPES`, `POSITION_TYPE_INFO`, `DEFAULT_MATRIX`).
- **Neue Vorlage:** `TEMPLATES` in `src/domain/exercise.ts`.
- **Geänderte Speicherstruktur:** `SCHEMA_VERSION` in `src/state/appState.ts` erhöhen und
  ältere Daten in `parseState` übernehmen. Gespeicherte Übungsdaten werden beim Laden an neue
  Fahrzeuge und Positionen angepasst (`src/domain/serialization.ts`).

## Lizenz

[MIT](LICENSE)
