# Cell culture lab logbook

A free electronic logbook for cell culture labs. Record what you did, on which culture and with which instrument, and the app adds the date and time.

**[Try it in your browser](https://khannos.github.io/cell-culture-lab-logbook-automation/)** and select **Load example data**. Nothing to install, no account.

> **Preliminary version (0.4.0), for evaluation only.** It is not a validated computerised system (for example under 21 CFR Part 11 or EU GMP Annex 11) and is not for clinical or diagnostic use. Keep using your approved records. Check every calculation before you rely on it. Provided as is, without warranty.

![Dashboard with instrument sessions](docs/screenshot-dashboard.png)

![Logbook with in and out times and verification](docs/screenshot-logbook.png)

![Flask positions in a shared incubator](docs/screenshot-flasks.png)

![A project file with its timeline](docs/screenshot-project.png)

![The cell line library](docs/screenshot-lines.png)

All names, codes and records in the screenshots and example data are invented.

## What it does

- **Dashboard:** instruments and their status. Start and end a session; the duration is recorded.
- **Logbook:** date, activity, in time, out time, operator, verification and remarks, like a paper logbook.
- **Flasks:** which flask is in which incubator, shelf and position, who put it there and when.
- **Cultures and projects:** register a culture once, then record passages, media changes, counts, transductions, freezing and thawing against it. Each project has one timeline, growth curves and a CSV export.
- **Calculators:** cell counts, doubling time, seeding volumes, × g ↔ rpm, dilutions, vector volume from MOI and titre, vials to freeze.
- **Lab:** incubator checks, mycoplasma status, timers, reminders, cryo stock and instrument booking.
- **Cell line library:** 59 common lines and primary cell types, as a general reference.
- **Audit log:** corrections are added as new entries and the original stays visible. An unsigned entry can be undone for 15 seconds.

Project and batch codes, cell lines, instruments, activities and operators are set by each lab in **Admin**. The default code prefix is `LAB/EXP/`.

## Which version to use

| | Web version | Lab server | Claude artifact |
|---|---|---|---|
| Good for | Trying it out | A team evaluation, on one computer or across the lab network | A small team that uses Claude |
| Data is kept | In that browser only | In a database on that computer | In the artifact's shared database |
| Operator | A selected name | PIN sign-in, and the PIN again for each signature | A selected name |
| Verification by a second person | No | Yes | No |
| Backup | By hand, encrypted with your password | Hourly and encrypted, on the same computer | None built in |

Only the lab server authenticates the operator. In the other two, a name is a selection and not a signature, and web version data can be erased or changed by anyone using that browser.

## Privacy

- The web version has no account, analytics or tracking. What you enter stays in your browser and is not sent to the author. GitHub hosts the page and can see visits to it.
- **Voice input** uses your browser's speech service, which may send audio to the browser's maker.
- **Calendar links** send the booking details to Google or Microsoft when you select them.
- The web page is set to refuse background connections, so it cannot send your records elsewhere in the background.
- Backup files are encrypted (AES-256) with a password you choose. A lost password cannot be recovered.
- **CSV exports are not encrypted**, and neither is the data kept in your browser. Anyone who can use your computer account can read them.
- Clearing browser data deletes your records. Use **Back up** first.
- Do not enter patient or donor identities.

## Cell line library

This is a general reference. It has **not been checked entry by entry against current cell bank datasheets**, so confirm origin, medium, atmosphere and catalogue number with your supplier before use, and authenticate your lines. ATCC and other names belong to their owners. This project is not affiliated with or endorsed by them.

## Lab server

Needs [Node.js](https://nodejs.org) 22.13 or newer and no other packages.

1. Download this repository (**Code → Download ZIP**) and unpack it.
2. Copy `operators.example.json` to a private data folder as `operators.json`. The folder is `%LOCALAPPDATA%\LabLogbook` on Windows; on other systems, name it in the `LOGBOOK_DATA` environment variable. List your operators and name the administrator.
3. Optional: add `settings.json` to the same folder to pre-fill lab settings, for example `{"code": "LAB/EXP/", "cl": ["HeLa"], "eq": ["CO₂ incubator A"]}`. Settings saved in the app take priority.
4. Run `node server.cjs` and open http://127.0.0.1:8765.
5. The administrator signs in with the one-time code from `First-login.txt` in the data folder, then issues a code to each operator in **Admin**.

**Never put the data folder or its files in a repository.**

### Share it across the lab

`node server.cjs share` opens the logbook to the lab network at `https://<computer name>:8443`. Everyone works in the same logbook from their own browser, and colleagues' entries appear within seconds.

- The connection is encrypted with a certificate made on that computer. Install `lab-certificate.crt` from the data folder as trusted on each computer. Never share `certificate.key`.
- If colleagues use another name for the computer, add it: `node server.cjs share lab-pc.example.org`.
- Allow port 8443 through the firewall for the lab network only. Do not open it to the internet. Ask your IT department first.
- Two people cannot start the same instrument, book overlapping times or use the same flask position.

How it works:

- An operator can verify another person's completed activity, never their own. Anyone with "Intern" in their role cannot verify.
- Five wrong PINs lock an account for 15 minutes. The app locks after five idle minutes.
- The administrator can reset a PIN, which also blocks someone who has left.

Known limits:

- Without `share`, it accepts connections from its own computer only. With `share`, anyone on that network can see the operator names on the sign-in page, and five wrong PINs lock that person out for 15 minutes.
- Only the person who started an instrument session can end it.
- The database is not encrypted. Anyone with access to that computer account can read or change the file, so keep the account private and the disk encrypted.
- Backups are one encrypted file per day for 30 days, on the same disk. Copy them elsewhere, and keep a copy of `backup.key` in a **different** safe place: without that key they cannot be opened. To restore into a new file: `node server.cjs restore <backup.enc> <backup.key> <new.sqlite>`.
- There is no recovery if the administrator forgets their PIN.
- It has had no independent security audit.

## Check that your copy is genuine

Download only from this repository. Each [release](https://github.com/Khannos/cell-culture-lab-logbook-automation/releases) lists the SHA-256 fingerprints of the app files. Compare them with `Get-FileHash server.cjs` on Windows or `sha256sum server.cjs` elsewhere. If they differ, the copy was changed.

## Feedback

Report problems and ideas in [Issues](https://github.com/Khannos/cell-culture-lab-logbook-automation/issues). Issues are public: do not include lab records, names or project codes.

## Licence

No open-source licence has been chosen yet, so normal copyright applies. You are welcome to try the app. Please ask before you reuse or redistribute the code.

## For developers

`index.html` is the whole app, `server.cjs` and `auth.js` add the lab server, and there is no build step. Tests need `npm i playwright`:

```sh
python3 -m http.server 8765 &
node --test tests/access.cjs
cd tests && node server.js && node e2e.js && node local.js && node lines.js
```

To release: change `VERSION` and `VER` in `index.html`, add `docs/release-notes-v<version>.md` and a `CHANGELOG.md` section, and push to `main`. The workflow updates the web version and creates the GitHub release.
