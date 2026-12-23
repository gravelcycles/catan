# Catan Replay Lab · builder handoff

> **The finished product is [Catan-Analyzer.html](Catan-Analyzer.html).** Start with the [guide](docs/GUIDE.md), then the [A1 to C2 checklist](docs/CHECKLIST.md) and the [forecast evaluation](docs/EVALUATION.md). The rest of this file describes the original reference in `src/`, which is unchanged.

The full product specification is [Catan-Builder-Spec.md](Catan-Builder-Spec.md). This package contains a runnable reference, source, a synthetic replay and tests. The reference is intentionally versioned separately from the target specification. There is no dependency on another conversation, project or previous prototype.

## Give the builder this prompt

> Read Catan-Builder-Spec.md and inspect the supplied working code. Reproduce the baseline and run the test suite before modifying it. Build the completed postgame analysis product in Section 10, delivering each slice as working code with tests. Prioritize a trustworthy Colonist import, event-level reconstruction, a usable economic comparison at any checkpoint and an information-correct decision review. Keep the four-seat shared dice and trade assumptions inspectable. Preserve the existing benchmark. Keep the public player view isolated from hidden state, and distinguish retrospective estimates from validated predictions throughout. Continue through the remaining local workflows, including space, trades, development cards, endgame and reproducibility. Use the synthetic fixtures to test offline. Do not fetch private data, scrape a provider, publish a site, or collect account credentials. Leave remote import off until authorized. Finish with run instructions, test evidence, a compatibility matrix and a checklist against A1–C2, clearly identifying any unverified claims.

## Open the reference

Open [Catan-Replay-Lab.html](Catan-Replay-Lab.html) in a browser with JavaScript enabled. If a viewer shows source or a static preview, save the HTML and open it directly in a browser. The page has no external runtime dependencies. The supplied diagrams and example are original.

1. Choose **Import game** and **Try a 24-roll example**. This constructed partial record is intended to exercise the importer. It has no recorded winner. To use your own compatible file choose **Replay JSON** or **Paste game JSON instead**.
2. Scrub to 12. The map shows the position immediately before roll 13, including actions in between. The cumulative ledger ends at roll 12. The line chart and match header show the full record. Try the ore filter and **Save full dice audit · CSV**.
3. Pick a seat under **Which expansion is at risk?** Check the closest rival and the road cost of a candidate site. The replay lists up to eight sites within three new roads.
4. Use **Compare to ten** on a checkpoint with complete hands. Change that seat's priority, trade setting or robber behavior. This runs paired retrospective projections under simple policies for up to 120 more rolls. These trial frequencies are experimental.
5. Return to **Opening** and choose **Use position in forecast**. This starts a separate fixed-plan analysis with fresh dice. The default uses the second settlement grant at opening and assumes empty hands at later checkpoints. The recorded-hand option uses private information when present. Generated plans are examples you can edit.
6. In **Board & plans** or **Setup**, load the worked position using the example reset, apply the city-first plan `12A` for seat 1 and compare it with `A12` on **Forecast**. Use **Production*** to change the goal to roads, a road plus site, cities, development cards or a custom bundle. Section 6.5 of the spec gives reproducible results.
7. Use the position JSON box to export or re-import an economic setup. This format is separate from replay records. Position exports may contain private hands if that option was selected. Nothing is saved automatically. Keep sensitive data local. Close the page to clear the session.

## Compatibility

| Input | Current behavior |
|---|---|
| Authorized, local historical Colonist four-seat base `eventHistory` v0 JSON | Reads the outer `data` wrapper or its contents. Reconstructs from the empty board through the recorded events. Expects the verified geometry, log types and patch conventions. |
| Same recognized shape without a version | Infers v0 and displays a warning. Verify payouts and opening holdings before use. |
| Incomplete game after setup | Can show a partial audit when rolls exist. Warns about a missing recorded winner. This does not certify completeness. |
| Hidden card entries | Known redactions disable dependent hindsight functions. Unknown absent patches in unfamiliar layouts can be ambiguous. Check the source profile. |
| URL, nickname, ID, screenshot, profile summary or dice histogram | Cannot supply a move history. Enter a position under Setup. Use Audit for a manual sequence of rolls and build timings. |
| Other game versions, custom boards or expansion games | Outside the tested scope. The importer rejects unsupported versions and incompatible base settings. |
| Position JSON from this package | Use the separate Setup editor or `src/run.js`. No replay events are implied. |

Colonist's [help page](https://colonist.instantdocsbase.com/doc/access-game-data-gameplay-analysis) describes the lack of a public API and data download. Its [terms](https://colonist.io/terms) restrict scraping and private endpoints. The reader works on compatible files you already have permission to analyze. It does not retrieve a match by URL or log into an account.

## Rebuild and verify

Use Node.js 20 or later from the extracted project root. No npm dependency installation is needed for the app, CLI or Node tests.

```sh
node --test src/model.test.js tests/review.test.js
node src/build.js
node src/run.js
node src/experiment.js 30000
```

The build combines the source and fixture into the single HTML file at the project root. Edit the sources, then rebuild. `npm test` and `npm run build` are equivalent shortcuts. The test fixture can be regenerated with `node tests/make-demo.js`.

### Local CLI

The import command writes machine-readable output to stdout and status or warnings to stderr. Checkpoint 0 means before the opening roll. Checkpoint 6 means six completed rolls. For a record of N rolls the last forecastable checkpoint is N−1. Use a new destination for each redirection.

```sh
node src/import.js fixtures/illustrative-history.json 6 > position.json
node src/run.js position.json 5000
node src/import.js fixtures/illustrative-history.json 6 --recorded > private-position.json
node src/import.js fixtures/illustrative-history.json --audit > audit.csv
node tests/check-history.js fixtures/illustrative-history.json
```

The CSV has one row per seat and resource for each roll, excluding names, hand contents and chat. The `logged` column adds recorded distribution entries. When logs are missing it can read zero even if a payout was due. Inspect discrepancies. The checker accepts multiple authorized file paths and prints diagnostic counts without names or cards.

### Optional browser check

If Python Playwright and its Chromium binary are available, run `python tests/browser_smoke.py`. Set `CHROMIUM` to a local browser executable if needed. The test exercises file and paste inputs, rejection of a link with the prior review intact, slider seeking, the ten-point comparison, CSV download, position transfer, export, re-import and clearing at three viewport widths. It asserts no external requests during those flows. It is separate from the Node-only tests.

## Source map

| Path | Responsibility |
|---|---|
| `src/model.js`, `src/ECONOMY.md` | Math, board graph, production, payments, fixed plans, shared-roll forecasts and manual audit |
| `src/replay.js`, `src/import.js` | Local historical v0 decoding, snapshots, payout reconciliation, CSV and command-line import |
| `src/space.js` | Expansion paths, longest trails, deck counts and conversion to a fixed-plan input |
| `src/race.js` | Experimental reactive comparison to ten, awards and development effects |
| `src/report.*`, `src/review.*`, `src/build.js` | HTML templates, layout, controls and standalone build |
| `src/example.json`, `src/experiment.js`, `src/run.js` | Reproducible position, paired benchmark and local evaluator |
| `fixtures/illustrative-history.json`, `tests/make-demo.js` | Original historical-format fixture and generator |
| `src/model.test.js`, `tests/review.test.js` | Economic, geometry, parser, privacy, censoring, CSV and pairing regressions |
| `tests/check-history.js`, `tests/browser_smoke.py` | Additional compatibility checks and optional browser automation |

## Evidence and limits

The reference was checked with 26 passing Node tests and Chromium viewport checks at 1260, 390 and 320 pixels. Seven historical four-player files yielded 463 rolls with no unexplained per-resource payouts and 1,880 matching seat-level road lengths across 470 positions. These records are outside the package. Section 11 identifies the source. These are compatibility checks, with no claim of empirical win calibration or support for every current replay format.

Key unfinished product work includes event-by-event rewind, manual road editing, complete rules and stock conservation in forecasts, no-spoiler player views, hidden-hand sampling, stronger action search, worker cancellation, project persistence and held-out validation. The fixed plans ignore changing robber positions and site races. Race to ten uses recorded hidden hands, unlimited forecast stock and heuristic spending and card timing. New estimates should keep these distinctions visible. Section 10 of the specification defines the completion tests.

