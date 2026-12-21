# Catan Replay Lab
## Product and engineering specification · 1.0 · 21 December 2026

**Handoff to the builder.** Build a postgame analysis tool that answers three questions. Who had the strongest economy at a chosen moment? How much did the dice help or hurt each seat? Which decision would have been better across many possible continuations? Start from the supplied working reference. Keep an offline path and make the calculations inspectable. Finish the workflows and acceptance tests in this document. A static design, an opening score, or a functioning importer alone does not complete the assignment.

**Primary user.** A competitive four-player base-game player who wants to review close games, test placements, compare city and port timing, and understand when an apparently unlucky loss was a sound decision. The baseline assumes self-sufficiency. Allow occasional trades as a sensitivity test. A user should be able to change one assumption and see which conclusion changes.

**Deliverables.** A working responsive postgame analyzer, a local analysis engine callable without a browser, a versioned file contract, automated tests with redistributable fixtures, a short user guide and a reproducible evaluation report. Preserve the existing working calculations as a comparison baseline. Use original diagrams, typography, symbols and controls. The product analyzes completed games. It does not host playable games or interact with a live match.

### Read this first

| Area | In the supplied reference | Required for the complete product |
|---|---|---|
| Position | Four-seat map, current hands, settlements, cities, ports, candidate sites, build orders | Point-and-select editing of every edge, piece and public card count. Confirm legality before analysis. |
| Income | Exact pips, recipe capacity, milestones, shared-roll forecasts | Continuous chart through each decision, conditional uncertainty and resource bottleneck attribution |
| Replay | Historical four-player Colonist eventHistory v0 file, turn-by-turn reconstruction, observed payout audit | Versioned adapters, event-level rewind, completeness flags, repair UI, privacy-preserving export |
| Decisions | Paired plan comparison, order permutations, snapshot to forecast | Branch immediately before an individual decision. Optimize both sides fairly and use only information then available. |
| Space | Legal sites by extra roads, threats, longest trail, simulated contention | Site-specific arrival probabilities, fallback losses, cut risks and forced blocking alternatives |
| Endgame | Experimental reactive rollouts with recorded hands, points, card effects, awards and trade toggles | Completely enforced rules, player-view sampling, stronger policies and validation before publishing win predictions |
| Accounts and data | Local files in memory, no service dependency | Opt-in local project save and delete. Enable provider sync only through a permitted interface. |

## 1. The user journey

The first screen offers **Import completed game**, **Enter a position** and **Explore a worked example**. A short caption explains what each input can support. Arriving with only a web link must never lead to a made-up game.

1. Choose a completed game file, paste a record, use a saved project, or open the synthetic example. Inspect map, play order, opening grants, number of dice rolls, available hands and warning count before committing. A rejected file leaves the last good project intact.
2. Select your seat. Distinguish the role of the observer from which seat the charts highlight. Default to the information that the selected player knew at the chosen event. Label an omniscient replay **Hindsight** throughout, including exported comparisons.
3. Scrub the timeline. Jump to the end of placements, a roll, a trade, a city, a port, a lost site, a robber move, an award transfer or the end. Show the previous event, the next decision and whose turn it is. Include a keyboard path and a touch path for every operation.
4. Read the four-seat comparison. Show gross production, goal-adjusted production, expected cards by a common horizon, time to the next build, time to five building points, production at five and each seat's probability of arriving first. Mark records that never reached a milestone. Use a separate line for actual points including awards.
5. Choose **Compare a decision**. Branch immediately before the action. Pin the historical choice, select one or more legal alternatives, and run paired continuations. Show the benefit in table rolls, cards, chances of winning the site, and eventually win probability with uncertainty. Explain which inputs drove it. The original timeline stays unchanged.
6. Change trades, robber pressure, deck assumptions, planning policy or dice law. Preserve a visible baseline. State whether the conclusion holds under each setting.
7. Save a local review, export a redacted report or resume a branch. Keep a reproducible run manifest with every result.

**Golden example.** Seat 1 produces 13 sheep, 6 wheat and 4 ore pips with zero wood and brick. The sheep port is one road and one settlement away. Compare both cities before the port with the port before both cities. The reader should understand how a 53-pip destination can have two very different arrival distributions. Then enable scarce player trades and see why the preferred order can change.

## 2. Scope and language

Start with standard four-player base games, 10 points, 19 land hexes including one desert, 54 intersections, 72 edges and nine ports. Use 15 roads, 5 settlements and 4 cities per seat. Total stock is 19 of each resource. Keep setup order, initial resources, next active seat and phase explicit. Importers must identify variants. Unsupported maps, expansions, 1v1, custom win targets and discard rules get a specific explanation instead of silent conversion to base rules.

| Term | Exact meaning |
|---|---|
| Table roll | A single roll by any player. Four table rolls make one round in normal cyclic play. |
| Event | A state change such as buying a development card. One roll can contain many decisions. A turn can end in a win before a roll. |
| Building points | Settlement count plus twice the city count. The default economic midpoint is five of these. |
| Public points | Building points plus currently held public awards, and any points already revealed under the rules. |
| Actual points | Public points plus applicable unrevealed points in the true state. Hide this field in player view. |
| Gross cards | Cards due from the dice before blocks and shortages. Grants, theft, trades and card effects stay in separate ledgers. |
| Received from rolls | Gross minus blocked production and supply shortfalls, cross-checked against recorded distributions. |
| Rollout | One simulated continuation from a fixed checkpoint under stated decisions and policies. |
| Threshold by H | Probability that the threshold was first hit at or before H, including unfinished trials in the denominator. |
| First by H | Probability a seat reaches the milestone before all opponents by H. The four values sum to at most 100%. Show unresolved mass. |

Do not treat five points from buildings, first to five total points and first to ten as interchangeable. When five is already reached at the input, show elapsed replay milestones or move the race target to seven. Do not silently score a new first-to-five race. Allow 20, 40, 60, 80 and 100 rolls as comparison presets, with custom horizons. A horizon is a scenario choice, never a claim about typical game length.

## 3. Product surfaces

### Review

On a wide display, put the original map on the left and the selected trend with a four-seat readout on the right. Align the timeline to both. On mobile, show a compact turn header with previous/next, then map, selected readout, chart and event list. Show seat name or number, shape and color together. Include a zoomed node picker so the player never has to tap a 12-pixel vertex.

- Mark owned roads, settlements, cities, robber, port endpoints, potential sites and imminent cut points. A site inspector lists adjacent payouts, conversion rates, remaining road cost and closest rival. Never infer a road from the mere presence of two structures.
- Align chart views for cumulative income, pips, usable production by recipe, probability of reaching a milestone and signed dice surprise. Allow toggling each seat and selecting a common checkpoint. Show measured history as a solid line and simulated future as a labeled distribution. Separate a path's 10th–90th percentiles from Monte Carlo error in the mean.
- Jump to the previous or next meaningful change. Include the action order within a turn. In a no-spoilers review, hide all later actions, final positions, winner, final hand, later chart points and future-derived recommendations.
- Provide a ledger by seat and by resource. Show setup, unblocked expectation, gross, blocks, shortages, logged receipt, unexplained gap, theft in and out, trade legs, development effects, discards and spend. Unknown or partially observed amounts stay visibly unknown.

### Compare

The selected event anchors each branch. The branch screen shows the legal choice, required ingredients, timing and location. Support specific node and path targets, city versus port, road versus save, dev versus city, use a knight now versus wait, trade versus decline, and alternate initial settlement pairs with legal opponent responses.

Present one line per alternative with the probability of finishing first, median and 10th–90th time to the goal, probability of taking a contested site, expected gross cards at H, Production* for the chosen recipe, and the change from the pinned baseline. Explain the three largest mechanisms with units. An example explanation is “The city adds 12 pips on roll 17. The port saves three conversion cards, but waiting for brick delays the upgrade.” Generate such text from the current run's measured facts. Do not invent causality from a single correlation.

### Position editor

Use a guided 3–4–5–4–3 tile editor with a paste shortcut. Support all legal coastal port rotations and every seat order. A player can also enter a direct payout list without geometry for economic analysis. Explain that direct lists cannot support spatial claims. Offer undo/redo, a start-hand picker, known/unknown hand fields, visible development-card counts and played knights, remaining pieces, robber, next seat, current event phase and awards. Distinguish a free initial road from an unpaid road.

Show invalid input next to the relevant field. Flag duplicate tiles, wrong inventory, adjacent occupied nodes, inconsistent ownership, conflicting roads, exhausted pieces, impossible card totals and unaccounted trades. Offer a correction preview. Never invent missing hands, map locations or event order. A manually corrected replay becomes a derived project with a change log.

## 4. Architecture and data model

Treat the supplied Node/JavaScript modules as executable reference implementations. Retain the algorithms that pass acceptance tests. A reasonable production default is strict TypeScript with a framework-independent analysis core, a browser worker pool, an IndexedDB project store, and a small responsive client. Keep rules, source adapters and rendering separate. No server, login or external model is required for local review. Use a faster compiled core only if profiling justifies it.

| Boundary | Responsibility | Minimum API |
|---|---|---|
| Import | Identify file family, validate, sanitize, map coordinates, produce diagnostics | `inspect(bytes)`, `decode(bytes, options)` |
| Replay | Apply events, maintain visibility, index checkpoints, reconcile outputs | `reduce(state,event)`, `seek(cursor)`, `viewFor(seat,cursor)` |
| Rules | Legal alternatives, costs, stock, public/private effects | `legalActions(view)`, `transition(world,action,chance)` |
| Economy | Exact payout vectors, portfolios, hand affordability and rates | `production(state)`, `capacity(p,k,c)`, `payOptions(hand,cost)` |
| Space | Legal expansion paths, reach time, trail and awards | `routes(board,seat)`, `longestTrail(board,seat)` |
| Uncertainty | Sample consistent hidden information and chance tapes | `sampleWorld(view,trial)`, `randomAt(stream,key)` |
| Policy | Goal selection, contingent decisions and trade preferences | `choose(view,legal,policy)` |
| Experiments | Paired simulations, aggregations, uncertainty, cancellation | `run(manifest)`, `compare(branches)`, `cancel(runId)` |
| Presentation | Screen state, accessibility, provenance, redacted export | `openProject`, `saveBranch`, `exportReview` |

### Canonical records

Use stable internal IDs. Seats are 0–3 in play order. Preserve source colors separately. Resource vectors are always ordered **wood, brick, sheep, wheat, ore**. Quantities are integers for real states. Use decimals only for expected values and probabilities. Mark unknowns explicitly. Zero is observed zero.

```ts
type Seat = 0 | 1 | 2 | 3
type R5 = [number, number, number, number, number]
type Phase = 'setup' | 'preRoll' | 'roll' | 'discard' | 'robber' | 'tradeBuild' | 'end'
type Cursor = { event: number, rollCount: number, phase: Phase, active: Seat }
type Visibility = 'public' | 'observer' | 'hindsight' | 'missing'
type Known<T> = { value: T | null, visibility: Visibility, source: string }
type Edge = [number, number]  // sorted node pair
type Position = {
  cursor: Cursor, colorBySeat: number[], rules: Rules,
  tiles: Tile[], ports: Port[], roads: Array<{ edge: Edge, owner: Seat }>,
  buildings: Array<{ node: number, owner: Seat, city: boolean, acquired: number }>,
  robber: number | null, bank: Known<R5>, players: PlayerState[],
  roadHolder: Seat | null, armyHolder: Seat | null, deckCount: Known<number>
}
type Event = {
  seq: number, sourceIndex: number, cursor: Cursor, kind: EventKind,
  actor: Seat | null, publicPayload: object, privatePayloadBySeat?: object,
  provenance: 'recorded' | 'inferred' | 'corrected' | 'simulated'
}
```

Complete these conceptual types with runtime checks. PlayerState includes public hand size, known cards, dev count, buy-turn eligibility, played dev kinds, used-this-turn status, remaining pieces and award history. A tile has axial coordinates, face and token. A port has an explicit coastal edge and bank-rate type. Rules declare variant, win target, dice law, supply, discard threshold and timing.

Use immutable event order as the source of truth. Cache optional checkpoints every 16–32 events. The cursor identifies a boundary immediately before a specified event. Replaying a prefix from the beginning and from its nearest checkpoint must give the same visible state. Keep private truth and decision views physically separate. Neither an analytics query nor the simulator may read the recorded suffix when selecting a move.

## 5. Colonist import contract

**Shipping path.** Read a single local UTF-8 JSON file selected or pasted by the user. Recognize historical four-player base records by shape. Accept `{data:{playOrder, gameSettings, eventHistory}}` or the unwrapped data object. Require `eventHistory.initialState.mapState` and ordered `eventHistory.events[]`. The tested historical version field is 0. Missing versions with the same shape require an explicit compatibility warning. Unknown versions fail closed. Preserve a separate format for the prototype's position-only JSON. A position file lacks the moves needed to reconstruct a game.

**Provider boundary.** Colonist's help center reports no public detailed-game API or export. Its current terms restrict scraping, internal endpoints, collecting service data for separate products and certain model uses. Do not scrape profiles or replays, collect credentials, intercept traffic, automate a live client or assume permission to train on game histories. Use authorized files for local analysis. Do not advise players to install a recorder. A user may get a replay in the site UI without obtaining a compatible JSON file.

**Link UX.** Treat a pasted URL as a reference only. Explain that the analyzer cannot fetch the moves from it, offer file import or manual reconstruction, and retain no query secrets. Provide an adapter seam for a future licensed provider. Enable remote ingestion only after documented permission and an interface are available. Specify scopes, allowed purposes, retention, version, revocation, per-user authorization, user confirmation, rate limits, retries, deletion and provider contract tests before enabling it. An account login or profile summary does not supply replay events.

**Alternative input paths.** Always support manual placement and a roll sequence. A roll histogram can support a fixed-position gross check, but cannot recover build timing. A screenshot-assisted editor can propose tiles, tokens, roads and seat colors. Require a confirmation overlay for every uncertain item. A final screenshot cannot determine historical locations or turns. Never fabricate missing history from final scores.

### Historical adapter detail

1. Limit files to 8 MiB, 12,000 changes and 500 dice rolls for this adapter. Validate JSON structure, finite integers, bounded arrays, seats, supported rules and coordinate bijections before state changes. Parse untrusted content as data. Never execute embedded text, fetch embedded URLs, or inject names or chat into HTML. Drop chat, tokens, account identifiers, timestamps and undisplayed transport information.
2. Map `playOrder` colors through an explicit dictionary. Colors can exceed 4 and may be nonconsecutive. Never use color minus one as seat ID. The first regular turn follows setup. A conventional setup includes eight placements before normal rolls. Some records count those as turns. Count actual dice events directly. A final pre-roll win can add a turn with no roll.
3. Read `tileHexStates`, `tileCornerStates`, `tileEdgeStates` and `portEdgeStates`. Index keys are source references, not geometric order. For tile (x,y) use axial (q,r) = (x,y) and scaled center (2q+r, 3r). Walk the six offsets (0,−2), (1,−1), (1,1), (0,2), (−1,1), (−1,−1). Merge identical integer vertices and connect consecutive vertices. Number internal nodes 1–54 by increasing scaled y and then x. Sort internal tiles by axial r then q. A source corner (x,y,z) maps to (2x+y, 3y−2) when z=0 and (2x+y, 3y+2) when z=1. Edge orientations 0,1,2 select the upper-left, left and lower-left sides of the referenced center, which can be outside the land. Ports are edges in that same coordinate system. Never hard-code one port rotation.
4. For this observed family, land codes 0–5 mean desert, wood, brick, sheep, wheat, ore. Port 1 means generic, then 2–6 follow the resource order. Settlement type 1, city 2. Dev kinds used by this adapter are 11 knight, 12 VP, 13 monopoly, 14 road building, 15 year of plenty. A hidden back must not be interpreted as a known kind. These mappings are adapter-specific. Public tables for other encodings conflict. Lock mappings with test vectors for grants, costs, yields, port ratios and awards.
5. Apply sparse `event.stateChange` patches in source array order. A city patch can omit owner. Inherit it from the settlement. Read placement and road ownership from map changes. Never charge for both a map change and its explanatory log. Arrays such as hands are replacements. Missing fields mean unchanged in a verified full-history profile. Nulls and redactions must be handled per field. Never assume a partial hand is complete.
6. Use a type 10 log with `firstDice`, `secondDice` and `playerColor` to identify a roll. Snapshot immediately before awarding production. Type 47 with `distributionType=0` is a setup grant. Type 47 with `distributionType=1` records dice receipts. Type 48 may specify insufficient stock. `mechanicRobberState.locationTileIndex` changes the blocked tile. Separate grants, theft and transfers from rolled income. Verify results against every per-resource distribution and independent final dice histogram. Count a die equal to the previous die even when the sparse diceState patch omits that value.
7. In this profile, 115/116 log executed player/bank trades. 117/118 can be proposals. A theft may produce multiple seat-specific representations of one transfer. Deduplicate by event, visibility and participants. Use state deltas as authority where available. Do not infer the contents of another hand from a private receipt outside that observer's view.
8. Track actual points from built pieces, current award flags and applicable VP cards. Derive and cross-check longest trail, played knight totals, end position and winning seat against endGameState. Do not hard-code ambiguous numeric victory-point categories. Ignore endGameState when deriving earlier positions.
9. Produce diagnostics with severity, code, source event, roll, field path, expected, observed, permitted analyses and recovery. Reject unsafe or structurally contradictory input. Mark missing payouts and partial histories. Keep both logged and calculated figures. Unknown events that affect ownership, timing or cards disable dependent analysis from the first unreliable checkpoint. A later trustworthy checkpoint can resume it. Never silently replace a failed import with demo data.

**Regression evidence.** The reference reader was exercised against seven archived four-seat records containing 463 dice rolls in total. The corresponding histograms and terminal building counts reconciled, and longest-road lengths agreed at all 1,880 seat checkpoints. A four-wood shortage when stock was three accounted for two initially mismatched player payouts. The package contains an independently constructed 24-roll example and no external match files. Passing these checks does not imply compatibility across all Colonist versions.


## 6. Economic model and the dice audit

### 6.1 Exact current income

Use independent fair six-sided dice by default. Their sum has a triangular distribution, with probability `w[d] = (6 − |7−d|) / 36` for 2–12. Seven produces no resource. For every seat i and resource r, build a lookup `Y[i,d,r]` of whole cards a total d would pay before robber and supply effects. Add one unit per adjacent settlement, two per adjacent city. Multiple producing tiles on the same number add in the same row.

| Quantity | Formula | Display unit |
|---|---|---|
| Pips by resource | `p[i,r] = 36 × Σd w[d] Y[i,d,r]` | gross cards per 36 rolls |
| Total income | `μ[i] = Σr p[i,r] / 36` | gross cards per roll |
| Payout variance | `Σd w[d] (Σr Y[i,d,r] − μ[i])²` | cards squared per roll |
| Cross-covariance | `Σd w[d] Y[i,d,r] Y[j,d,s] − p[i,r] p[j,s] / 36²` | shared exposure |
| Fixed board, H rolls | `H μ[i]`, with variance `H Var(Ytotal)` | expected cards and spread |

Show a number-by-resource grid alongside the pip total. A 21-pip opening has expected gross income of 35 cards in 60 rolls if the buildings stay fixed. Identical pips can still produce different first purchases. Starting empty, one wood and one brick both on six arrive together after 7.2 rolls on average. Splitting them between six and eight takes 3.6 rolls in expectation to hit either, then another 7.2 for the other. This gives 10.8 before waiting for a turn. In the first case the ingredients arrive earlier on average, but there are also more rolls that pay nothing.

Use one common dice sequence for the entire table. For each value of d compute the whole joint payout. Sampling separate wood, brick or player counts destroys exactly the dependence this example measures. For a fixed position, exact bounded-horizon distributions can be computed by repeated discrete convolution. Use that as a test oracle for simulation.

Keep **fair dice** as a reproducible benchmark even when a replay recorded another dice mode. Identify the source mode when known. Support a distinct history-dependent law only with a documented, tested implementation. In that case compute conditional expectations using its current probabilities. Never assume a specific balancing algorithm based on roll frequencies alone.

### 6.2 Was the player unlucky?

Fix each pre-roll board from the observed prefix. For each seat, sum the following over time and retain every resource separately. Here d is the observed roll, B is the blocked payout and S is the supply shortfall.

- Expected gross equals `Σt E[Yt | pre-roll state]`.
- Direct dice surprise equals `Σt (Yt(d) − E[Yt | pre-roll state])`. Positive means above expectation.
- Expected loss to the robber equals the probability-weighted blocked yield on the same pre-roll boards. Realized loss to the robber equals `Σt Bt(d)`. Keep both. A never-rolled block has zero realized loss but positive expected exposure.
- Expected receipt can be computed by enumerating the eleven totals and applying both blockage and simultaneous stock rules to each. Realized modeled receipt equals `Σt (Yt(d) − Bt(d) − St(d))`.
- Reconcile `logged receipt = expected gross + direct surprise − realized blocks − realized shortages + unexplained residual`. Do not mix the expected loss and realized loss in this identity. Preserve unknown receipts as unknown.

A useful reference scale is the square root of the sum of conditional variances. For seat differences use the variance of the difference on the same roll. Show a standardized gap only for positive variance. Avoid claiming an exact tail probability from fixed exposure when builds respond to past dice. A counterfactual about a delayed city requires rerunning choices and later boards. A replay ledger alone measures the immediate effect of the rolls.

### 6.3 Production* measures how well income funds a plan

For each seat use the smallest available conversion cost `k[r]` for spending resource r. Set 4 by default, 3 with a generic port, 2 with that resource's specialty port. The cost applies to the card given up. Select one nonzero cost vector c.

| Goal | Wood | Brick | Sheep | Wheat | Ore |
|---|---:|---:|---:|---:|---:|
| Road | 1 | 1 | 0 | 0 | 0 |
| Settlement | 1 | 1 | 1 | 1 | 0 |
| One road plus settlement | 2 | 2 | 1 | 1 | 0 |
| City upgrade | 0 | 0 | 0 | 2 | 3 |
| Development card | 0 | 0 | 1 | 1 | 1 |
| City plus two development cards | 0 | 0 | 2 | 4 | 5 |

Find the maximum sustainable number q of bundles per 36 rolls under fractional bank exchange. Reserve direct ingredients first. Solve the following monotone feasibility test by bisection over `[0, sum(p)/sum(c)]` until error is below 1e−8.

```text
demand(q)   = Σr max(q c[r] − p[r], 0)
exchange(q) = Σr max(p[r] − q c[r], 0) / k[r]
feasible(q) = demand(q) ≤ exchange(q)
Production* = q × sum(c)
efficiency  = Production* / sum(p)   when sum(p) > 0
```

Report q, Production*, the two largest deficits at q, and the change in q from a port while holding buildings fixed. A resource with no natural production can still be obtained through the bank. For 8 wood and 2 brick pips, the sustainable road rate is 3.2 at 4:1 and 4 at the wood port. A balanced 5 and 5 buys 5 roads. All three profiles have ten pips. The port's pure gain is 0.8 roads or 1.6 usable cards per 36 rolls. Display port acquisition cost and new site income separately.

For a real hand h and immediate cost c, require `Σr max(c[r] − h[r], 0) ≤ Σr floor(max(h[r] − c[r], 0) / k[r])` with sufficient bank stock. Floor the surplus of **each** resource before summing. Enumerate legal payment choices, including the resources left over and stock changes. Prefer one that preserves the next purchase when possible. A mixed plan adds its ingredient costs and runs the same calculation once. Adding five separate capacities spends the same income repeatedly. A road rate measures purchasing power. A development-card rate alone cannot predict largest army.

### 6.4 Speed, compounding and the midpoint

For each trajectory record the first legal purchase of each type, each planned upgrade, every new port and the time T when building points first reach the target. Record the post-action pips at that instant. If two builds happen on one turn, store both action indices. A new building counts from the next roll for income.

- At horizon H report `Pr(T ≤ H)`, `Pr(first by H)`, the 10th, 50th and 90th percentiles and `E[min(T,H)] = Σ(t=0…H−1) Pr(T>t)`. Quantiles use all trials. Write “beyond H” when the relevant fraction never finishes. Show the probability of no winner by H explicitly.
- Show mean pips conditional on reaching five, along with the fraction that reached it. Also show pips and income at the same fixed horizon for all players. Comparing only the quickest paths creates selection bias.
- For independent fair rolls estimate cumulative gross as `E[Σ(t=1…H) pips_before(t) / 36]`. Cross-check with the average simulated gross. Equivalently, start with `H × initialPips / 36` and add `E[Δpips_j × max(H − T_j,0)] / 36` for each acquisition j. Keep timing and size together when they are dependent.
- A 12-pip upgrade bought 15 rolls earlier pays five extra expected cards over that span. To assess the rest of the snowball, compare full paired continuations including the purchases those cards funded.
- Keep fixed-horizon economics and race-to-victory results separate. In a fixed-plan benchmark production continues after the last planned purchase. In a race, stop at the legal win and report gross until termination with game length. Never let a shorter game masquerade as an inferior production engine.

### 6.5 Reproducible worked case

Use `node src/experiment.js 30000` with the bundled board, seed 137 and the protected discard setting. The two digits refer to starting settlements by acquisition order. A means one paid road followed by a settlement on the sheep port. Both build orders finish at 53 pips. These numbers benchmark the fixed policy.

| Opportunity for a reciprocal trade | Seat 1 plan | Median to five | Reached five by 60 | First by 60 | Expected gross through 60 | Mean swaps |
|---|---|---:|---:|---:|---:|---:|
| Off | Both cities, then A | 49 | 76.5% | 21.4% | 63.49 | 0 |
| Off | A, then both cities | 57 | 57.6% | 10.3% | 48.60 | 0 |
| 25% of active turns | Both cities, then A | 41 | 88.5% | 20.5% | 66.69 | 1.79 |
| 25% of active turns | A, then both cities | 37 | 94.4% | 22.4% | 61.35 | 2.83 |

The port-first order reaches five sooner at the median under the second trade assumption, while cities first still earns more cards. The app should make that disagreement easy to see. In the no-swap example the 22-pip second seat was first to five in 44.8% of trials versus 21.4% for the 23-pip opening with cities first. Never use raw pips to break a strategic tie automatically.


## 7. Simulating the game from a position

### 7.1 Three levels of analysis

1. **Static income** is exact. Use measured payouts, expected exposure and recipe capacity. This is available even with no hands or recorded choices.
2. **Economic race** estimates timing for declared plans. Seat policies follow listed goals, spend on the active seat's turn and stop spending after the list ends. Include the grant, hand, legal bank conversions, optional safety trades, discards and optional scarce trades. Hold target sites available for the isolated comparison and show which sites assumed away a conflict. For a competitive result rerun with contention. The supplied plan editor supports `A` and `B` for expansions with unpaid roads, settlement digits for upgrades, `R` for a road and `D` for a development purchase.
3. **Competitive race** uses one shared world per trajectory. Each seat observes only its own view and revises targets as circumstances change. Track real victory, public points, held awards, blocked sites and all card effects. The supplied `race.js` is an experimental baseline for this layer. It uses recorded hands, heuristic target selection, up to four additional roads in site search, unlimited forecast stock, and simplified card timing. It chooses the first eligible action card after rolling. It does not implement the complete target rules below.

### 7.2 Rules engine

Every action has preconditions, resource and piece deltas, public events, observer-specific events and a deterministic next phase given a source of chance. Enforce the ruleset declared in the manifest. A debug build checks conservation after every transition.

1. For a new game use forward and reverse order for the two placements, each with a legal adjacent road. Grant one card per productive adjacent hex at the second settlement. At a midgame cursor resume the exact pending action. Never issue setup grants twice or roll again after an observed roll.
2. At the active player's turn start, check victory. Allow a legal pre-roll action card, including a knight that moves a robber before production. A pre-roll win may finish without another roll. Distinguish revealed victory points from played action cards.
3. On 2–6 or 8–12, compute all demands after removing blocked yield. Settle each resource simultaneously. If multiple claimants exceed stock no one receives that resource. If a single claimant exceeds stock, give available cards under the chosen base profile. Transfer cards from the bank. Verify variant-specific exceptions in fixtures.
4. On seven, hands larger than seven discard half rounded down. Resolve all discards before moving the robber and stealing one random resource from an eligible adjacent opponent, uniformly over actual cards. A knight moves and steals without discards. Track blocks and theft separately.
5. In trade/build phase enumerate legal bank exchanges, peer offers and acceptance, individual roads, settlements, upgrades, development buys, an eligible action card if permitted, pass and end-turn. Allow combinations in the same turn. Transfer paid resources to stock. Cities return a settlement piece. Never allow a literal loop of zero-value actions.
6. Development deck starts with 14 knights, five victory points and two each of Monopoly, Road Building and Year of Plenty. Draw without replacement. Enforce one action card per turn, no same-turn use of purchased action cards, and the victory-point exception. Resolve Monopoly against all opponents, Road Building with legal available pieces and edges, Year of Plenty from available stock. Preserve play timing, deck exhaustion and revealed information.
7. Award two points each for longest road and largest army. Minimums are five connected edges and three played knights respectively. Retain the incumbent on a tie if still eligible and maximal. Otherwise give a unique eligible leader the award, or leave it vacant on a tie. Recompute affected awards immediately, including after a rival settlement splits a road.
8. Check for ten actual points on the active seat's turn at all legal boundaries. Someone who gains points out of turn must still qualify on their own turn. Stop a race at the win. If the simulated horizon expires, mark the trial unresolved. If an engine guard is hit, count it separately as an error and prevent publication of that run.

### 7.3 Space, roads and expansion competition

Use a graph with buildable vertices and road edges. For each seat, seed all owned buildings and all extendable endpoints of owned roads. An enemy building can end the seat's road but cannot transmit connectivity. Existing own edges are free, unclaimed edges cost one road, and enemy roads are closed. Use 0–1 breadth-first search or the equivalent multi-source search with owned edges already seeded. Respect remaining pieces. A buildable destination is empty, meets the distance rule and has a path for the active seat. Allow a planned upgrade to release a settlement piece.

Return each candidate's edge sequence, alternate shortest and near-shortest routes, additional road count, pips, number overlap, new resources, port, change in Production*, and which opponents threaten it. Threats include occupying the site, settling a neighboring vertex, taking an essential edge or splitting the route. Recompute legal paths after every interfering change. Calculate longest road by depth-first search over each possible endpoint and a used-edge mask. Vertices may be revisited. Edges may not. Stop traversing at an opponent building reached from an edge.

Estimate site ownership by H, closure by H, time to acquire and the loss when blocked under paired policies. Report separate probabilities for direct loss, distance-rule closure and remaining open. Track temporary detours separately. Count a reopened approach as a detour, never as a lost site. Give both sides credible fallback routes. The value of space is the change in expected results if that route is unavailable, with the same fallback budget. Such a forced closure is a sensitivity test. A legal blocking move can additionally be evaluated as an actual decision.

### 7.4 Trades and opponents

- Default to bank and ports only. Sensitivity presets allow a reciprocal 1:1 offer on 10% or 25% of active turns. An opportunity can fail. The example uses a deterministic search for a complementary surplus above each participant's next bundle requirement. Display actual accepted trades per seat, not just offer settings.
- For the stronger model, the active seat proposes using only its view. Other seats independently decide on the information available to them. Require a legal exchange with the active player and conserve both hands. Never inspect a hidden hand to decide which opponent to ask in player view.
- Show a partner matrix. For each pair and direction report complementary supply, expected successful deals, number of opportunities and the paired benefit to both players. Distinguish low production elsewhere from actual demand, and refusals from no opportunity. Offer a sensitivity where players decline a trade that lets a visible leader win immediately.
- Provide robber scenarios for no intervention, blocking at the current hex only, and moving robber plus theft. A default reactive policy should compare public leader threat, new income blocked, self-harm and a legal theft. Include a targeted-leader scenario. Label all frequencies and weights as assumptions until validated.

### 7.5 Development and finish paths

For K knights among M remaining cards, the chance of at least one knight in n draws is `1 − C(M−K,n)/C(M,n)`, where C denotes combinations. For more than one, sum the hypergeometric probabilities. On a fresh deck the first card is a knight with probability 14/25. Unknown opposing purchases require averaging over possible deck compositions. Never subtract an unknown card as a known knight.

Record the roll and own turn of the next legal knight play, chances of obtaining and keeping army, road length changes, hidden points and winning mechanism. In the action chooser compare building to ten, taking or defending road, buying toward army and buying for a hidden point. Count the cost of delayed cities and lost sites. Classify finishes using the actual terminal state. A seat can hold both awards. Labels may overlap unless the chart explicitly uses exclusive categories.

## 8. Evaluating a decision fairly

### 8.1 Information boundaries

**Player view** is the default for judging a decision in the finished product. Start from the selected observer's known cards and public events through the cursor. Only reveal resource production, offers, spending, purchases, hand sizes, blocks and played cards to the extent visible in that ruleset. An opponent's future purchase, later reveal or winning status cannot be used to infer their earlier hand. Feed the policy its own observation and draw outcomes only after it commits.

**Hindsight** uses full recorded hands, held cards and known public history at that point. Shuffle the remaining deck anew. Keep future dice, future purchases, original deck order and final score out of every forecast. Give hindsight results a persistent badge. A baseline with zero cards is a separate hypothetical scenario. Never describe an assumed empty hand as an estimate of an unknown one.

For missing private state, implement a sequential sampler over feasible worlds.

1. Initialize particles from the setup grants or explicit known counts and remaining inventory. Sample unknown resource and development allocations without replacement. Preserve observer knowledge.
2. Apply public and observer-visible events in sequence. Branch or sample hidden steals, discards and draws. Weight according to the observation model. Reject particles violating hand size, known costs, ownership, visibility or remaining stock. A public play of a known kind constrains earlier hidden cards only if the play precedes the requested cursor.
3. Normalize weights. Show the effective sample size `1/Σw²` for normalized weights. Resample below half the particle count, rejuvenating unknown allocations under the same observations. Start with 1,024 particles as a tuning default and test sensitivity. A documented prior is required. Hidden decisions such as discards need a policy, with alternatives for sensitivity.
4. If every particle is rejected, retry with constrained enumeration of the latest ambiguous transition or a larger budget. If still infeasible, identify the first inconsistent event, ask for a correction or disable the affected comparison. Preserve the economy and board views.
5. Draw one compatible world per trial and reuse that same initial world for all sibling branches. When combining repeated continuations per hidden world, estimate uncertainty by clustering on the original world. Show how strongly the result changes under alternative plausible hands.

### 8.2 Search and pairing

Enumerate legal choices at the decision boundary. Distinguish an immediately affordable action from a priority such as “save for a city.” Include passing, changing the targeted vertex and taking an intermediate trade. A prescribed action must be legal under the specified information and phase. A priority includes a stopping condition, fallback and time limit. If a branch cannot execute, report why. Record how often each priority was actually completed.

For an opening comparison, support two separate questions. After setup, compare economies conditional on those placements. Before a placement, rerun remaining draft picks and adjacent roads under equal-strength opponent policies. A prior opponent choice can be held fixed. A later opponent placement that the alternative makes illegal cannot be fixed.

Start with fixed production plans, then a reactive chooser that scores legal bundles and their fallback value. Add bounded lookahead across consequential choices using sampled hands, public state and fresh future rolls. Generate several plausible city, port, expansion, road, development and save lines. Give every seat comparable search depth and compute. Search may not use the test trial's tape to select a candidate. Use disjoint seeds to shortlist actions and to evaluate the finalists. Keep opponent policies identical between branches while letting them react to changed circumstances. Test sensitivity to different opponent priorities.

```text
for each independent evaluation trial j
    world = drawCompatibleWorld(view, seed, j)
    tape  = makeChanceSource(seed, j)
    for each legal candidate a
        state = copy(world)
        apply candidate a or install its stated priority
        until victory, horizon, or an invalid transition
            resolve chance from tape or choose an action from the actor's current view
            update exact resources, topology, awards and measured outcomes
        store outcome[j,a] with finish or censoring reason
summarize the paired differences against the historical choice
```

Use stable random streams for hidden allocations, table dice, deck permutation, trades, robber theft, policy ties and search. Key dice by future table roll, deck cards by draw index and other events by type, seat, turn and ordinal. A new trade must never shift all subsequent dice. Fix algorithm and seed versions. A run must reproduce across batching and worker counts.

For metric f calculate `D[j] = f(alternative,j) − f(baseline,j)`. Report mean D, sample standard deviation divided by √n, and a 95% interval using a paired bootstrap or a large-sample approximation for sufficiently populated trials. Express probability differences in percentage points. For a time advantage use capped time with an explicit sign convention. For medians, bootstrap the difference of the two empirical quantiles and flag censoring. No scientific meaning should attach to a difference smaller than its uncertainty or one that reverses across plausible settings.

Offer a 1,000-trial preview, 10,000-trial comparison and configurable precision run. At 10,000 independent trials the worst-case single-probability 95% sampling half-width is approximately one percentage point. Paired differences need their own error calculation. Sampling error does not capture uncertain policies, missing information or incorrect rules. Avoid declaring a winner from a noisy search over many alternatives. Mark the best observed action as **best among tested choices**.

### 8.3 A postgame explanation

Answer in this order. What did the seat expect to produce at the relevant times? Which ingredients ran hot or cold? How did blocks, shortages and transfers change receipts? Which milestones were delayed compared with a new simulation from the earlier position? Which legal alternatives improved the outcome across those possible futures? Which conclusion survives changing the trading and robber assumptions?

Optionally rerun the chosen policies with the historical dice as a diagnostic, sharing dice by future table roll only. Historical dice are a single realized sequence. For decision grading always use fresh sequences. Keep direct luck, consequences of luck and modeled action value in separate rows. They need not add to a single decomposition of a win.


## 9. Storage, interface contracts and performance

Use a versioned local project for resumable analysis. A project stores normalized events, provenance and diagnostics, the active cursor, the observer, branches keyed by parent and cursor, run settings and summarized results. Omit the original file by default. Keep the existing position-only format importable. Use an explicit migration for every schema change. Reject a future schema with a useful message while preserving the original file.

The following is a target request shape for the worker interface. The supplied reference takes simpler options directly in JavaScript. Resolve policy and rules IDs in a versioned registry. Document all defaults in the manifest.

```json
{
  "schemaVersion": 1,
  "runId": "review-12",
  "projectId": "local-example",
  "revision": 3,
  "cursor": {"event": 42, "rollCount": 12, "phase": "tradeBuild", "active": 3},
  "observer": 3,
  "knowledge": "player",
  "mode": "economic",
  "rules": "base-four-1",
  "objective": {"kind": "buildingPoints", "target": 5},
  "trials": 10000,
  "horizonRolls": 60,
  "seed": 137,
  "rngVersion": 1,
  "dice": "fair",
  "tradeOpportunity": 0.1,
  "robber": "moving",
  "policies": ["reactive-1", "reactive-1", "reactive-1", "reactive-1"],
  "baseline": {"type": "priority", "goal": "city"},
  "alternatives": [{"type": "priority", "goal": "port"}]
}
```

- A worker accepts `start`, `cancel` and `inspect`. It emits `progress`, `result`, `cancelled` or `error` with run ID and project revision. Ignore stale messages. Abort queued work on cursor change. Do not mix results across assumptions or histories. Cache by normalized prefix, revision, observer, rule and policy versions, candidate, seed and all settings.
- A result contains manifest, visibility level, policy limitations, completed trial count, invalid count, unresolved count, seat-level curves and quantiles, measured trade counts, award and win probabilities where applicable, paired differences and standard errors. Represent an unobserved quantile as null plus a censoring flag. Keep unrounded data for export.
- Export per-roll CSV with seat, resource, pre-roll pips, expectation, gross, direct surprise, blocks, shortage, recorded receipt and residual. The bundled CSV includes 20 data rows per roll. A shareable report strips private cards, raw file, chat, user IDs and source query strings. Clearly mark a report that depended on private state.
- Keep projects in memory until the user chooses **Save locally**. Provide delete, clear-all and a storage-use estimate. Clearing a project must also clear pasted text, derived positions, worker caches and object URLs. Avoid remote analytics, session recording, external fonts and crash payloads containing a game. Validate JSON nesting, array lengths and field types. Neutralize formula injection in any free-text spreadsheet field.
- Show a progress indicator by 150 ms, allow cancellation within 250 ms, and aim for p95 cached roll seek under 50 ms and opening a 2 MiB archive in under two seconds on a documented reference laptop. These are engineering targets. Benchmark before claiming them. Stream batches of 128–512 trials. Store milestone histograms and paired sums instead of every full world. Maintain a debug trace for selected trials only.
- Test keyboard controls, focus management, screen-reader labels, reduced motion, contrast and explicit seat shapes at 320, 390, 768 and 1280 pixels. Data tables should remain usable on touch screens. No hover-only explanations. Test the final browser bundle on desktop Chromium, Safari, iOS Safari and a second engine. A viewport emulation run alone cannot prove device compatibility.

## 10. Implementation sequence and release gates

Build the following slices in order. The first release is usable for production analysis before predictive win modeling is ready. Carry later slices through to completion and document any blocked item with the specific missing capability or evidence.

| ID | Deliverable | Acceptance condition |
|---|---|---|
| A1 | Establish baseline | Unzip into a clean directory, run the supplied tests, rebuild the HTML, reproduce Section 6.5 and document runtime. Preserve original test vectors before refactoring. |
| A2 | Source adapters and replay | Decode the fixture, explain malformed and unsupported files, round-trip a normalized project and seek to any event without future leakage. Keep stable board, seat and source IDs. |
| A3 | Editor and economic dashboard | Enter an opening or midgame manually, preview legal sites, change plans, price ports, calculate all four seats and export a resource ledger. Unknown hands leave static analysis usable. |
| A4 | Paired economic comparisons | Compare orders across horizons and trade rates with shared dice, censored finish times, uncertainty and reproducible settings. Replicate the worked reversal. |
| B1 | Rules and spatial competition | Enforce exact pieces, bank, turn order, action timing, trades, development cards, cuts, awards and victory. Replay redistributable edge cases and prove conservation. |
| B2 | Event-level decisions | Pin a historical choice, enumerate legal alternatives and apply comparable contingent policies. Branch with no change to the original. Support a forced-site race and an opening re-draft. |
| B3 | Player-view analysis | Sample feasible hidden hands, present uncertainty and show sensitivity. Verify that changing hidden truth or the recorded suffix cannot change an identical visible input. |
| B4 | Complete review experience | Responsive accessible UI, local save/delete, sanitized export, offline run, worker progress, cancellation and reproducible issue report. |
| C1 | Competitive evaluation | Publish the held-out report with baselines, uncertainty, limitations and whether calibration supports a win-probability label. Keep unsupported scenarios labeled experimental. |
| C2 | Optional provider integration | Remote game import remains off until an authorized source supplies moves. Document integration readiness. The local analyzer must remain useful without a provider partnership. |

### Required regression cases

| Area | Input | Expected result |
|---|---|---|
| Geometry | Standard base shape, arbitrary index permutation, rotated port set | 19 distinct tiles, 54 nodes, 72 edges and 18 distinct port endpoints, with identical mapped payouts |
| Import | `fixtures/illustrative-history.json` | 24 rolls, 25 checkpoints, opening pips 23/22/19/16, ending pips 35/41/36/31, no fabricated winner |
| Ledger | Full example | Receipts 20/22/20/16, blocks 7/1/0/0, zero residual and 480 CSV rows plus header |
| Rejection | URL, summary, broken JSON, bogus version, repeated color, incomplete setup, unsupported inventory | Specific explanation with the previous good project intact |
| Partial visibility | Unknown hand, absent deck data, missing distribution | Preserve geometry. Mark unknown numbers and disable unsupported forecasts. No fabricated zeroes. |
| Dice | Enumerate 36 outcomes. Compare the same 21-pip board over 60 rolls. | Exact triangular probabilities, 35 expected gross, covariance check, seven pays nothing |
| Timing | City purchased after roll 8. Two purchases on one turn. | First increased payout can occur on roll 9. Both action boundaries are accessible. |
| Bank | Four units of wood owed to two players with three in stock | Zero paid to those claimants, four recorded as unavailable and no unexplained gap |
| Ports | Wood/brick at 8/2 pips, with and without wood port | 4 versus 3.2 road bundles. A finite hand with unrelated surpluses cannot pool fractional trades. |
| Space | Six-edge ring, two opposing cuts, Y junction, alternate site now within one vertex of an opponent | Lengths 6, 3 and 2, respectively. Illegal destination removed. Recalculate holder after cuts. |
| Deck | Fresh deck, two draws, play limit, just-purchased knight, VP on winning turn | Knight probability `1 − 11×10/(25×24)`. Enforce play timing and VP exception. |
| Censoring | No one reaches a target | First-place mass 0, unresolved 1, missing median, restricted mean H |
| Pairing | Identical policy and actions in both branches | Exactly zero paired difference and standard error. Adding an attempted trade leaves the dice tape unchanged. |
| Visibility | Change only later winner, hand or builds. Swap unrevealed dev types between opponents. | Earlier player-view analysis identical under a fixed seed. Hindsight may respond to a different actual hand at the cursor. |
| State integrity | Random legal sequences, save/reopen, seek forward/back, fork branch, cancel worker, repeat | No negative inventory, duplicated roads, lost cards, hidden leaks, mutation of the baseline or stale branch results |

Use randomized legal-transition tests in addition to the examples. Independently enumerate small hands to check bank affordability and small graphs to check longest trail. For simulations with known answers use prespecified tolerances based on their standard errors. Do not make a test pass by changing the seed after seeing a failure.

### Validation of predicted wins

Do not require a trained model to ship the analytical tools. When permitted completed-game data is available, separate evaluation from fitting or policy tuning. Group all snapshots from a game together. Use an untouched later time period when feasible. Evaluate placement, early, midgame and late checkpoints separately. Avoid weighting long games more heavily by giving each game equal weight within a checkpoint class.

Compare equal shares, visible points alone, gross pips alone, points plus pips, speed to five, Production* and the full model. Report calibration by probability band with sample sizes, multiclass Brier score `mean_games Σi (p_i − winner_i)²`, log loss, first-place accuracy and confidence intervals resampled by game. Equal 25% predictions have a multiclass Brier score of 0.75. Include unresolved mass explicitly when measuring win-by-H. For eventual victory, extend runs to completion or report censoring bounds. Do not rescale away unresolved games and present the result as unconditional.

Review failures by skill bracket if lawfully available, missing-data level, seat order, dice mode, model version and board style. Retain the experimental label if no lawful validation set exists, if calibration is weak or if the model fails to improve meaningfully over a simple baseline. Accurate outcome prediction alone cannot prove an alternate action was better. Report action comparisons as conditional on the specified policies.

### Definition of done

Deliver a reproducible build, test and profiling instructions, a schema and migration guide, a short user walkthrough, a compatibility matrix for every adapter, fixture provenance, a report of test results and a checklist mapping A1–C2 to code and evidence. Show a recorded example of the workflow from import to audit to branch comparison to redacted export. Identify any forecast that uses hidden information. A truthful “insufficient information” is an acceptable result where history cannot identify the answer.

## 11. Sources and provenance

- [Colonist game data and gameplay analysis](https://colonist.instantdocsbase.com/doc/access-game-data-gameplay-analysis) describes availability of APIs and exports. Recheck before enabling any new ingestion channel.
- [Colonist terms](https://colonist.io/terms) cover replay, profile, automated collection and data-use restrictions. Obtain any necessary permission before using service data.
- [Base rules](https://colonist.io/catan-rules/) and [balanced dice discussion](https://blog.colonist.io/designing-balanced-dice/) inform the rules and choice of benchmark.
- [Historical game data overview](https://github.com/OrgadYron/catan_43k_games_dataset) documents a related family of game records. Its enum tables are insufficient for this adapter. Confirm field interpretations using effects on state.
- [Public university coursework repository](https://github.com/kchen3490/cmsc471-final) supplied historical inputs for compatibility checks only. The seven checked entries are at zero-based offsets 0, 1, 4, 10, 35, 70 and 95 in the [valid index](https://github.com/kchen3490/cmsc471-final/blob/main/preprocessed-data/valid-index.json) as inspected for this handoff. No external records, account information or third-party project code are included in this package.
- [Guhe and Lascarides on game strategies](https://www.pure.ed.ac.uk/ws/files/19351482/CIG2014_GS.pdf) provide background on estimating time to build. [Catanatron's environment documentation](https://catanatron.readthedocs.io/en/latest/catanatron.gym.envs.html) is an alternative coordinate reference.
- Production*, the scenario priorities, benchmark settings, proposed UI and release targets here are design choices for this analyzer. They are not official Colonist ratings.

