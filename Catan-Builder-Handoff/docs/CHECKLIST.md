# Checklist, A1 to C2

Checked on macOS, Apple M5, Node 26.3.0.

| Slice | Status | Code | Evidence |
|---|---|---|---|
| A1 Baseline | Done | `src/` unchanged | 26 of 26 original tests. Rebuilt HTML is byte-identical. Section 6.5 values reproduced at 30,000 runs |
| A2 Import and replay | Done | `core/colonist.js`, `replay.js`, `project.js` | `replay.test.js`. 25 checkpoints equal the reference reader. 120 generated games survive a round trip, except monopolies that took nothing |
| A3 Editor and dashboard | Done | `ui/app.js`, `core/economy.js`, `ledger.js` | Browser checks. Ledger CSV is byte-identical to the reference export |
| A4 Economic comparison | Done | `core/plans.js` | The page shows the published 30,000-run figures, including the worked reversal |
| B1 Rules and space | Done | `core/rules.js` | `rules.test.js`. 170,645 random legal moves in 200 games, no card or piece lost |
| B2 Decisions | Done | `core/decide.js`, `sim.js` | `decide.test.js`. All 112 recorded choices replay as legal. Site race and opening re-draft in browser checks |
| B3 Player view | Done | `core/belief.js` | Changing hidden cards or later events changes nothing. The true hands were covered in 240 of 240 views |
| B4 Review experience | Done, with untested devices | `ui/`, `core/runner.js` | 32 Chrome checks. Four WebKit widths. No outside requests |
| C1 Evaluation | Done on synthetic games only | `core/evaluate.js` | [EVALUATION.md](EVALUATION.md) |
| C2 Remote import | Off, as required | `core/providers.js` | [PROVIDERS.md](PROVIDERS.md) |

## Speed against the targets

| Target | Measured |
|---|---|
| Progress shown by 150 ms | Indicator 1 ms after the click in Chrome |
| Cancel within 250 ms | 2 ms in Chrome, workers idle after 28 ms |
| Roll seek under 50 ms, 95th percentile | 0.03 ms for the data. Screen drawing was not timed |
| Open a 2 MiB file in under 2 s | 32 ms in Node |

Comparing two choices takes about 2 s at 1,000 runs and 11 to 15 s at 10,000, on 8 workers. The last benchmark is in [benchmark.json](benchmark.json). It ran while the machine was busy with other work, so its run times are higher than the figures above, which come from a quiet run of the previous version. The two versions took the same time side by side.

## Review fixes

A review after the first build found 19 problems, including two ways for a crafted project file to run script. All are fixed. `regressions.test.js` and the `edge` part of the browser checks cover them.

## Not verified

- **Real match files.** The importer was tested on synthetic files in the historical format. The handoff reports checks on seven real records, but those files were not supplied, so this importer has not read one.
- **Forecast accuracy on real games.** See [EVALUATION.md](EVALUATION.md).
- **Safari app, iOS Safari, Firefox, physical phones and screen readers.**
- **Current Colonist file format and terms.** Neither was checked online.
- The reference's Python browser test was not run, because Playwright is not installed.
