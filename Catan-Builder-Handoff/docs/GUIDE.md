# Game review: guide

`Catan-Analyzer.html` is the finished product. It is one file, works offline and makes no network requests. `Catan-Replay-Lab.html` and `src/` are the original reference and are unchanged. They serve as the benchmark.

## Run it

Open `Catan-Analyzer.html` in a browser. Nothing needs installing. To build, test or use the command line you need Node.js 20 or later.

```sh
npm run build          # rebuilds both HTML files
npm test               # reference and analyzer tests, about 8 s
npm run test:browser   # drives installed Chrome through the page, about 30 s
npm run test:webkit    # same page in the macOS WebKit engine, needs Xcode tools
npm run bench          # writes docs/benchmark.json
npm run evaluate       # writes docs/evaluation.json, about 90 s
```

Run `npm run bench` with nothing heavy alongside, because it measures speed.

To profile, use `node --cpu-prof analyzer/tools/bench.js` and open the `.cpuprofile` in Chrome DevTools.

Command line:

```sh
node analyzer/cli.js inspect fixtures/synthetic-full-game.json
node analyzer/cli.js audit fixtures/synthetic-full-game.json > ledger.csv
node analyzer/cli.js choices fixtures/synthetic-full-game.json --event 190
node analyzer/cli.js compare fixtures/synthetic-full-game.json --event 190 --trials 1000
node analyzer/cli.js report fixtures/synthetic-full-game.json --event 190 > report.json
```

## Walkthrough

The pictures are from an automated run on the synthetic game.

1. **Import.** Choose a file, or **Complete synthetic game**. Check the board, turn order, opening grants, roll count and warnings, then open it. [Picture](walkthrough/1-import-check.png)
2. **Audit.** Move along the timeline. The map, chart, four-seat table and ledger all show the same moment. Later play stays hidden until you untick **Hide what happens next**. [Picture](walkthrough/2-review.png)
3. **Compare.** Stop at a choice and press **Compare this decision**. The recorded choice is pinned. Pick alternatives and run. Each result gives the winning share, its error, timing and the three largest measured differences. [Picture](walkthrough/4-compare.png)
4. **Test it.** **Rerun under other settings** repeats the best alternative with other trade, robber, rival and hidden-card assumptions, and says whether the answer holds.
5. **Keep it.** **Keep in project** lists the comparison under **Kept comparisons**, where it can be shown again. Save the project to keep the list.
6. **Export.** **Redacted report** leaves out names and rival hands. [Example](walkthrough/decision-report.html)

**Plans** compares two fixed build orders. [Picture](walkthrough/5-plans.png) **Position** enters a board by hand. After opening it, use **Correct or extend the record** to add any event: rolls, discards, robber moves, thefts, trades, builds and cards. Unknown cards can stay unknown. [Picture](walkthrough/6-position.png)

## Which results use hidden information

- **What you knew** (default) uses your cards and public events up to that moment. Rival hands are sampled from what fits those events.
- **Hindsight** uses every recorded card. A yellow banner marks it, and its exports begin with HINDSIGHT.
- **Project file, all cards** and `cli.js position` contain every recorded hand. Share the redacted report instead.

## Compatibility

| Input | Status | What works |
|---|---|---|
| Colonist `eventHistory` v0 JSON, four seats, base rules | Supported | Everything. Tested on original synthetic files only in this build |
| The same without a version field | Supported, with a warning | Everything. Check payouts first |
| The same recorded from one seat, other hands hidden | Supported | Everything except hindsight. Unknown hands are never read as zero |
| Unfinished record | Supported | Everything up to the last event |
| Project file, schema 1 | Supported | Everything |
| Position file, schema 1, and the reference's position JSON | Supported | Production, sites, plans, forecasts, manual recording |
| Manual entry | Supported | Same as a position, plus the ledger from that point on |
| Web link, nickname, screenshot, score summary, dice histogram | Refused with a reason | Nothing. These hold no moves |
| Other history versions, expansions, custom maps, other player counts | Refused with a reason | Nothing |
| Remote import | Off | See [PROVIDERS.md](PROVIDERS.md) |

| Browser | Checked |
|---|---|
| Chrome 159, macOS | Full workflow, 320, 390, 768 and 1280 px, light and dark |
| WebKit engine, macOS | Import, review, compare, plans and editor at the same four widths |
| Safari app, iOS Safari, Firefox, any physical phone | **Not checked** |
| Screen readers | **Not checked.** Labels, focus and keyboard use were checked |

## Known gaps in the source format

- Bank exchanges are not logged. They are worked out from hand changes and port rates, and marked inferred.
- A monopoly that takes nothing leaves no trace, so it cannot be recovered.
- Dice are judged against fair dice, whatever mode the game used.

## File formats and migration

| File | `kind` | Version |
|---|---|---|
| Project | `catan-analyzer-project` | 1 |
| Position | `catan-position` | 1 |
| Redacted report | `catan-analyzer-report` | 1 |

A project holds `position`, `start`, `order`, `events`, `win`, `diagnostics`, `changeLog`, `cursor`, `observer`, `branches` and `results`. Each event is `{seq, src, roll, kind, actor, pub, priv?, see?, prov}`. `pub` is what everyone saw. `priv` is hidden, and `see` lists the seats that saw it. `prov` says whether the event was recorded, inferred or entered by hand.

Version 1 is the first schema, so there are no migrations yet. To change it:

1. Raise `SCHEMA` in `analyzer/core/project.js`.
2. Add `MIGRATIONS[1] = project => ({...project, schemaVersion: 2})` with your change.
3. Keep a version 1 file as a test fixture.

Newer files are refused and left as they are. Reference position files convert when opened.

Corrections never edit a project. They make a copy with a `parent` and a change log.

Every field of an opened project is checked first. A file with unexpected values is refused and nothing in it runs.

## Publishing

`.github/workflows/pages.yml` in the repository root tests every pull request. On `main` it also publishes `Catan-Analyzer.html` to GitHub Pages as the only page.

## Fixtures

| File | Origin |
|---|---|
| `fixtures/illustrative-history.json` | Supplied with the handoff. Synthetic, 24 rolls |
| `fixtures/synthetic-full-game.json` | Made here by `node analyzer/tests/make-full-game.js 21`. Self-play, 69 rolls, 281 events |

No recorded match is included, and none was used or fetched.

## Design choices

- **Plain JavaScript, not the suggested TypeScript.** The handoff builds with no installs, and this keeps that.
- `analyzer/core` has no browser code. The page, workers, command line and tests share it.
- Dice depend only on the seed, trial and roll number. A trade or theft in one branch cannot change the dice in another.
