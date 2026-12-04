# Hüter

Verwaltungsseite der Hüter des Jedi-Ordens. Node.js, keine Abhängigkeiten. Start: `node server.js`.
Gebaut nach dem Muster der Tempelwachen-Seite (gleiche Konten, gleiche Hub-Anbindung, gleiches Mace-Windu-Konto), mit eigenem Design (Mitternachtsblau und Silber) und eigenen Reitern.

## Ränge

| Stufe | Rang | Darf |
|---|---|---|
| 1 | Hüter | Lesen, Einsatzberichte anlegen |
| 2 | Klingen Hüter | + Einsatzberichte bearbeiten |
| 3 | Instructor | + Ausbildungen anlegen, bearbeiten, Teilnehmer zuordnen und abhaken |
| 4 | Leitungsebene | + Hüter-Register, Kodex, Ankündigungen, Personal und Protokoll, Einträge löschen |
| 5 | Ordensleitung | Kann alles, auch die Seiteneinstellungen |
| 6 | Hüter Leitung | Über der Ordensleitung, ebenfalls alle Rechte |
| 7 | Owner Konto | Über der Hüter Leitung, nicht einstellbar (`owner.json`) |
| 8 | Mace Windu | Über allem, unantastbar (`untouchable.json`), Einmal-Passwort bei der ersten Anmeldung |

Stufen 1–6 werden im Personal vergeben, und nur unterhalb der eigenen Stufe. Neue Hub-Konten starten als Hüter.

## Reiter

- **Start**: Kennzahlen, neueste und dringende Einsätze, Ankündigungen
- **Einsatzberichte**: Schutzaufträge, Patrouillen, Eskorten, Untersuchungen (Aktenzeichen `EB-JJJJ-NNNN`)
- **Kodex der Hüter**: Dienstregeln nach Kategorien
- **Hüter-Register**: füllt sich automatisch aus dem Personal (Konten der Stufen 1–6); pro Hüter sieht man seine Ausbildungen und wer was erledigt hat
- **Ausbildungen**: Schulungen mit Teilnehmern und Erledigt-Stand
- **Personal** (ab Leitungsebene): Konten, Ränge, Protokoll
- **Einstellungen**: Farbschema, eigenes Konto, Passwort; Seitenname und Begrüßung ab Ordensleitung

## Hub-Anbindung

Protokoll: `SSO-ANBINDUNG.md` im Repository `jedi-hub`. Kennung dieser Seite: `hueter` (im Hub `HUETER_URL`).

- `GET /api/sso?t=…` Einmal-Anmeldung vom Hub
- `POST /api/hub/revoke` Zugang entziehen (Konto sofort gesperrt, Sitzungen beendet)
- `POST /api/hub/sync` Konto abgleichen (Name, Passwort-Hash, Passwortwechsel, Sperre)
- `POST /api/hub/export` lokale Konten an den Hub geben (ohne Owner und Mace Windu)
- `GET /api/hub/ping` Prüfpunkt ohne Geheimnisse: `{ ok, aud, secretSet, hubUrlSet }`

Wird ein Token abgelehnt, steht der Grund im Server-Log (falsche Signatur, falsche `aud`, abgelaufen, schon benutzt), nie das Token selbst.

## Einrichtung auf Render

1. Neuen Web Service aus diesem Repository anlegen (`render.yaml` liegt bei).
2. Environment-Variablen setzen:
   - `HUB_SSO_SECRET`: exakt dasselbe wie im Hub und auf allen anderen Seiten
   - `HUB_URL`: Adresse des Hubs (für Passwortwechsel und „Zurück zum Hub“)
   - `UPSTASH_REDIS_REST_URL` und `UPSTASH_REDIS_REST_TOKEN`: Dauerspeicher, die Datenbank kann mit den anderen Seiten geteilt werden (eigener Schlüssel `hueter:db`). Ohne Upstash sind alle Daten nach einem Neustart weg.
   - optional `OWNER_PASSWORD` und `UNTOUCHABLE_PASSWORD_MACE_WINDU`
3. Im **Hub** `HUETER_URL` auf die Adresse dieser Seite setzen, dann im Hub unter Konten „Konten von den Seiten übernehmen“ bzw. „Mit Seiten abgleichen“.
4. Kontrolle: `https://<diese-seite>/api/hub/ping` im Browser öffnen. `secretSet` und `hubUrlSet` müssen `true` sein.
