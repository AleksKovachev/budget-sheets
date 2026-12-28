# Budget Sheets

A mobile-first web app over a shared household budget kept in Google Sheets: who paid what, who owes whom,
month by month, plus a statistics page. It reads and writes the spreadsheet directly with the Google Sheets
API, and the spreadsheet must keep working on its own exactly as before.

Read these too: [README.md](README.md) (overview), [SETUP.md](SETUP.md) (Google Cloud setup, running
locally) and [SHEET_LAYOUT.md](SHEET_LAYOUT.md) (the spreadsheet's layout and the rules the app follows
when it writes to it).

## Stack

- Plain HTML, CSS and JavaScript ES modules. No build step, no dependencies, no package manager.
- Google sign-in with Google Identity Services, in the browser only (no server of our own).
- Hosted on GitHub Pages from the `main` branch: a push is live after about a minute. Phones with the
  installed app may show a cached copy until the page is reloaded.
- Python is used only for the local server and the helper scripts in `tools/`.

## Running and testing locally

- `python serve.py`, then open http://localhost:8000. The server sends correct MIME types and disables
  caching.
- On localhost the app uses test data from `private/fixture.json` instead of signing in to Google (a
  striped bar says so). Changes stay in the browser tab and are lost on reload. Add `?real` to the address
  to try the real sign-in (see SETUP.md).
- The fixture is made from an .xlsx export of the spreadsheet:
  `python tools/xlsx_to_fixture.py "private/<export>.xlsx"`.
- Test pages: `tests/parser.html` (the parser against the sheet's own balance for every year tab),
  `tests/placement.html` (where new entries go) and `tests/search.html` (what a search finds, and its order).
- Dev pages: `dev/phone.html` (the app in a phone frame; the "Phone view" button on localhost),
  `dev/icons.html` (every icon, category badge and chart colour) and `dev/default-sheet.html` (makes the
  encrypted default-spreadsheet values for `js/config.js`). Add `?widthcheck` to any page to see what
  sticks out past the screen's edges.
- Test-data hooks in the browser console (localhost only, `js/fixture.js`): `__fixtureRows`,
  `__fixtureTab`, `__fixtureSet` (simulates an edit made in Google Sheets), `__fixtureInsertRow`,
  `__fixtureFail` (makes the next call of an API method fail) and `__fixtureCalls`.
- The test data can't recalculate the sheet's formulas, so after an edit the app's totals may differ from
  the sheet's totals there. The real spreadsheet recalculates by itself.

## Files

| File | What it does |
|---|---|
| `index.html`, `js/app.js` | Main page: period picker, search bar (results replace the month cards), balance card, totals table, month cards with entries, swiping rows (right: insert above/below and duplicate; left: delete), the entry menu (right-click, or press and hold), undo/redo. |
| `js/editor.js` | Every edit made from the main page: dates, categories, descriptions, amounts, adding, inserting, duplicating and deleting entries. |
| `js/search.js` | Finds records of the shown period by parts of their descriptions, in either alphabet ("Billa" also finds "Била"), and sorts them by relevance or recency. |
| `raw.html`, `js/raw.js` | Raw data page: a year tab as an editable grid. |
| `stats.html`, `js/stats.js` | Statistics page: dashboard gauges, expenses by category, expenses over time, period to period comparison, expenses report, and filters that apply to all of them. |
| `js/charts.js` | SVG charts for the statistics page (gauge, donut, stacked columns, lines). |
| `js/budget.js` | Parses year tabs, totals, where entries go (`placeEntry`, `rowsToDelete`, `staysInPlace`), what each person paid (`spending`), EUR/BGN conversion. |
| `js/history.js` | Undo and redo for both editing pages (whole-row snapshots, conflict checks). |
| `js/sheets.js`, `js/fixture.js` | Google Sheets API calls, and the test-data stand-in for them. |
| `js/auth.js`, `js/sync.js` | Sign-in and sign-out after inactivity; re-reading the sheet every few seconds. |
| `js/ui.js` | Shared helpers: theme, dialogs, tooltips, loading overlay, undo buttons. |
| `js/period.js`, `js/calendar.js` | The period picker and the calendar. |
| `js/config.js` | Google client ID, the two people, categories (sheet colours, icons, chart colours), currency rate. |
| `js/keypad.js`, `js/yeartabs.js`, `js/secret.js`, `js/dates.js`, `js/icons.js`, `js/storage.js` | Calculator keypad, creating a year tab, encrypting the default spreadsheet, date conversions, icons, browser storage. |
| `css/style.css` | All styles. Dark theme by default, light theme under `[data-theme="light"]`; colours are CSS variables defined at the top. |
| `manifest.webmanifest`, `assets/icons/` | Installing the app on a phone; app icons are made with `tools/app_icons.py`. |

## Working with the spreadsheet

- The app never changes the sheet's formulas, dropdowns, formatting or logic. The main page writes only
  entry cells (columns A to I); the raw data page can change any cell that isn't a formula or in the
  header rows. New entries go where SHEET_LAYOUT.md says: sorted by date, one blank row between months.
- Before every write, both pages read the row again and refuse to write if it differs from what the page
  showed (on the main page: `checkUnchanged` in `js/editor.js`), so a change made meanwhile is never
  overwritten.
- Every change made from the app is recorded for undo (`js/history.js`).
- Year tabs before 2026 are in BGN, from 2026 in EUR, converted at the fixed rate 1 EUR = 1.95583 BGN.
- A new category needs an entry in `CATEGORIES` and `CHART_COLOURS` in `js/config.js`; otherwise it gets
  a grey tag icon and a grey chart colour.

## UI conventions

- Mobile first: the app is used mostly on phones. Check every UI change at phone width (about 360 to
  430 px) as well as on a wide screen, and in both themes.
- A choice between two values is a toggle button, not a dropdown. Three or more values are a segmented
  switch (`.seg`).
- Every control has a hover effect and a pressed (or open) effect, as phones have no hover.
- Icons are simple and one colour, defined in `js/icons.js`. The only exception is a category picture
  with its own colours (the Dog category).
- Dates are shown and typed as dd.mm.yyyy, and weeks start on Monday.
- The name is written "Budget Sheets", with a space.
- The statistics page's switches and filters are not remembered: every page load starts at their defaults.

## Code style

- Match the surrounding code: its naming, idioms and comment density.
- Comments are short and say what the code does and, when it isn't obvious, why. They don't describe how
  something used to work, and don't refer to conversations or requests.
- Line length: aim for 100 characters, up to 120 when needed, never more than 135.
- No em dashes anywhere, and mostly ASCII. UI text keeps the typographic characters it already uses (an
  en dash in date ranges, the math signs on the keypad).
- UI text is plain, short English.

## Checking a change

- Run it on the local server with the test data, and look at the result at phone width and on a wide
  screen.
- For numbers on the statistics page, a short read-only Python script over `private/fixture.json` gives
  an independent result to compare with (row 4 of the 2022 tab is a real entry, not a carry-over).
- Say what was checked and what wasn't: real phones and the real Google spreadsheet can't be tested
  locally.

## Git

- `private/` holds real budget data (spreadsheet exports, the fixture): it is git-ignored and must never
  be committed. So are `*.xlsx`, `*.csv` and `.claude/`.
- Commit and push only when asked. Work goes straight to `main`, which is what GitHub Pages serves.
- Never unstage files (no `git restore --staged` or `git reset`): staged files are used to compare the
  staged and unstaged versions of a file. Stage only the files of the change being committed.
- Commit messages: a short subject line in plain English, and a body when it helps.
