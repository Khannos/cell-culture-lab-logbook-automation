# Changelog

## 0.4.0 (preliminary), 29 Dec 2026

- **For any lab:** set your own code prefix for projects and batches in **Admin → Lab settings** (default `LAB/EXP/`). Default lists, examples and screenshots are generic.
- **Private settings file** for the lab server: `settings.json` beside the database pre-fills the prefix, cell lines, objectives and equipment.

## 0.3.1 (preliminary), 29 Dec 2026

- **Security review** of the lab server. Fixed: intern roles are recognised however they are typed; only the person who booked, or the administrator, can change a booking; entries accept only plain values; the page runs only its own scripts and contacts no other site.
- **Reset PIN** in Admin, for a forgotten PIN or to block someone who has left.
- CSV exports can no longer run as formulas in a spreadsheet.

## 0.3.0 (preliminary), 29 Dec 2026

- **Dashboard:** instrument cards with one-tap start and end, live duration, checks due and today's activity.
- **Lab logbook:** date, activity, in time, out time, operator, verification and remarks, as in the paper logbook.
- **Flasks:** positions in shared CO₂ incubators, with placement, removal, return, disposal and batch discontinuation logged per flask.
- **Lab server:** optional local server with personal PINs, one-time activation codes, a PIN for every signature, server time, independent verification (not by interns, never one's own work) and hourly backups.
- **Admin:** operators with designation and employee ID, instruments with asset ID, incubator layouts.
- **Timers** open from every screen and keep sounding when the app locks itself.
- **Quick record:** timed activities and one-tap culture registration with automatic batch numbers.
- **Cabinet sessions:** the app asks which cabinet when the usual one is busy.
- Operator names are kept in a private file or the database, never in the source code.

## 0.2.0 (preliminary), 28 Dec 2026

- **Cell line library:** a new **Cell lines** section with 59 common cell lines and primary cell types. Each entry has species, origin, disease or type, growth mode, recommended complete medium, atmosphere and ATCC number, with links to the ATCC datasheet and Cellosaurus. Filter by lab list, species, adherent or suspension, or primary cells.
- **Lab view per line:** active cultures, total cultures, cryo vials in stock and the last mycoplasma test for each line the lab holds. Lab names are matched to library entries (for example `Sw620` → SW620, `H441` → NCI-H441).
- **Forms:** the new-culture and thaw forms offer the whole library. Choosing a line shows its growth mode and medium, and adds it to the lab list. The culture header shows the reference medium and links to the line. The media change form shows the reference medium.

## 0.1.0 (preliminary), 28 Dec 2026

First public preview.

- **Cultures:** register a culture once (project `LAB/EXP/01–20`, batch `LAB/EXP/xxxxx`, cell line, objective, Day 0). Entries inherit its details, and the Day counts itself.
- **Recording:** one tap per activity, stamped with date, time and operator. Remarks can be typed or dictated, standard remarks added with one tap, and entries flagged as deviations.
- **Calculators in the forms:** cell count (automated counter or hemocytometer; total, fold, population doublings, doubling time), passage and seeding volumes, × g ↔ rpm, supplement dilution, transduction vector volume, vials to freeze.
- **Project files:** the full timeline of a project, its cultures, growth curves and CSV export.
- **Lab:** biosafety cabinet sessions, incubator checks with acceptance limits, mycoplasma status, reminders, timers, cryo stock, and instrument booking with Google Calendar, Outlook/Teams and `.ics` export.
- **Audit log:** append-only, with 15-second undo, signed corrections and CSV export.
- **Standalone preview:** works outside Claude with data saved in the browser, plus backup and restore, example data and voice input where the browser supports it.
- **Help panel** with the version, a short guide and keyboard shortcuts.
