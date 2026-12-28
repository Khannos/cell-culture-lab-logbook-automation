# Cell culture lab logbook automation

An electronic logbook for a cell culture lab. Every entry is stamped with the date, time and operator, the same way a signed paper logbook is.

The app is a single page, `index.html`. It runs as a Claude artifact and uses the artifact runtime (`claude.use(...)`) for its shared database, user identity, dictation, file downloads and Google Calendar.

## What it does

- **Record:** register a culture once (project `EOB/EXP/01–20`, batch `EOB/EXP/xxxxx`, cell line, objective, Day 0). After that, one tap records an activity against it, and the Day is worked out automatically.
- **Calculators in the forms:** cell count (counter or hemocytometer; fold, doublings, doubling time since the last count), passage/seeding volumes, × g ↔ rpm, supplement dilution, transduction vector volume from MOI and titre, vials to freeze.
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

## Tests

`tests/e2e.js` drives the page in Chromium with Playwright against an in-memory stand-in for the artifact runtime (`tests/stub.js`).

```sh
python3 -m http.server 8765 &   # from the repository root
cd tests && node e2e.js          # needs: npm i playwright
```

It prints each check's result and ends with `errors: []` when the page threw no errors. Screenshots go to `tests/shots/`.
