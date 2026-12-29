# Cell culture lab logbook automation

An electronic logbook for a cell culture lab. Every entry is stamped with the date, time and operator, the same way a signed paper logbook is.

The app is a single page, `index.html`, and runs in three modes:

- **In Claude (shared lab logbook):** as a Claude artifact it uses the artifact runtime (`claude.use(...)`) for one shared database for the whole team, user identity, dictation, file downloads and Google Calendar.
- **Lab server (PIN sign-in):** `server.cjs` serves the page on one lab computer with personal PINs, server time, a signed database and independent verification. See [Lab server](#lab-server).
- **Standalone preview:** opened anywhere else, for example at **https://khannos.github.io/cell-culture-lab-logbook-automation/**, it keeps data only in that browser on that device. It offers backup and restore (JSON), example data to try it out, and voice input where the browser supports it.

> **Preliminary version (0.4.0).** This is not a validated computerised system (for example under 21 CFR Part 11 or EU GMP Annex 11). Keep using your approved records wherever those are required.

![Dashboard with one-tap instrument sessions](docs/screenshot-dashboard.png)

![Lab logbook with in and out times and verification](docs/screenshot-logbook.png)

![Flask positions in a shared incubator](docs/screenshot-flasks.png)

![A project file with its timeline](docs/screenshot-project.png)

![The cell line library](docs/screenshot-lines.png)

## What it does

- **Dashboard:** every instrument with its status; one tap starts or ends a session, and the duration is recorded.
- **Lab logbook:** the paper logbook's columns: date, activity, in time, out time, operator, verification, remarks.
- **Flasks:** which flask is in which incubator, shelf and position, who put it there and when. Taking out, returning, discarding and discontinuing a batch are all logged.
- **Admin:** operators with designation and employee ID, instruments with asset ID, incubator layouts.
- **Record:** register a culture once (project `LAB/EXP/01–20`, batch `LAB/EXP/xxxxx`, cell line, objective, Day 0). After that, one tap records an activity against it, and the Day is worked out automatically.
- **Calculators in the forms:** cell count (counter or hemocytometer; fold, doublings, doubling time since the last count), passage/seeding volumes, × g ↔ rpm, supplement dilution, transduction vector volume from MOI and titre, vials to freeze.
- **Cell line library:** 59 common cell lines and primary cell types with origin, growth mode, recommended medium, atmosphere and ATCC number, linked to the lab's own cultures, cryo stock and mycoplasma tests. Reference data only; confirm with the supplier's datasheet.
- **Project files:** every timepoint of a project in one timeline, its cultures with growth curves, and a CSV export.
- **Lab:** biosafety cabinet sessions, incubator checks with acceptance limits, mycoplasma status, reminders, timers, cryo stock, and instrument booking with Google Calendar, Outlook/Teams and `.ics` export.
- **Audit log:** entries can be undone within 15 seconds and are permanent after that. A correction is a new signed entry that strikes through the original.

## Data

| Collection | Contents |
|---|---|
| `log/<user>/d/<YYYY-MM-DD>` | `{m, e:[entries]}`. Older `log/<user>/m/<YYYY-MM>` docs are still read. |
| `cultures/<id>` | `{b, pj, cl, obj, d0, p0, src, st, op, by, at, …}` |
| `config/lab` | operators, extra project codes, cell lines, objectives, activities, equipment, standard remarks, mycoplasma interval |
| `bookings`, `tasks`, `cryo` | instrument bookings, reminders, cryo stock |

## Using it

1. Select the operator at the top right. Every entry is signed with that name and the exact time.
2. Register each culture once with **New culture**: project, batch, cell line, objective and Day.
3. Select the culture and tap the activity. The forms work out the numbers. Select **Sign and save**.
4. Undo is possible for 15 seconds. After that, use **Correct** in the Audit log.
5. **Projects** shows every timepoint of a project in one timeline.

In the standalone preview, use **Load example data** to see it with two example cultures, and **Help → Erase data on this device** to start again.

## Lab server

Needs [Node.js](https://nodejs.org) 22.13 or newer and nothing else.

1. Copy `operators.example.json` to `operators.json` in the data folder (`%LOCALAPPDATA%\LabLogbook` on Windows, or the folder in `LOGBOOK_DATA`). Enter the real operators there and name the administrator. **Never put this file in the repository.**
   Optional: `settings.json` in the same folder pre-fills lab settings, for example `{"code": "LAB/EXP/", "cl": ["HeLa"], "eq": ["CO₂ incubator A"]}`. Settings saved in the app take priority.
2. Run `node server.cjs` and open http://127.0.0.1:8765.
3. The administrator activates their account with the one-time code in `First-login.txt` in the data folder, then issues a code to each operator from **Admin**.

- Every signature asks for the PIN again. The operator and time come from the server, not the browser.
- Anyone except an intern can verify a completed activity, but never their own.
- The app locks after five idle minutes. Lab timers keep running and still sound.
- The database is copied to `backups` in the data folder hourly, one file per day for 30 days. Copy that folder to another drive as well: it does not protect against losing the computer.
- Anyone who can use the same Windows account can open the database file directly. Keep that account private and the disk encrypted.
- Voice input uses the browser's speech service, which may process audio online.
- The server accepts connections from its own computer only.

Verification is available only on the lab server. In Claude and in the standalone preview, the operator name is a selection, not an authenticated signature.

## Tests

`tests/e2e.js` drives the page in Chromium with Playwright against an in-memory stand-in for the artifact runtime (`tests/stub.js`). `tests/local.js` tests the standalone mode: example data, recording, reload, backup, erase and restore. `tests/lines.js` tests the cell line library. `tests/access.cjs` tests the server's PIN, permission and backup rules, and `tests/server.js` tests the signed workflow in a browser.

```sh
python3 -m http.server 8765 &   # from the repository root
node --test tests/access.cjs
cd tests && node server.js && node e2e.js && node local.js && node lines.js   # needs: npm i playwright
```

Each prints its checks' results and ends with `errors: []` when the page threw no errors. Screenshots go to `tests/shots/`.

## Releasing a new version

1. Change the version in `VERSION` and in `VER` near the top of the script in `index.html`.
2. Add `docs/release-notes-v<version>.md` and a section in `CHANGELOG.md`.
3. Push to `main`. The **Publish** workflow updates the web version (the `gh-pages` branch) and creates the GitHub release. Versions 0.x are marked as pre-releases.

Every push to `main` also updates the web version. The Claude artifact is updated separately from `index.html`.
