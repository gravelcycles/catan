# Production and build timing in Catan

This guide covers the fixed-order benchmark in `model.js`. For replay import, spatial analysis and the separate retrospective race to ten, see [the project guide](../README.md).

Use this model to ask how a proposed set of buildings performs across a distribution of fair dice. The four seats share rolls. The same seed also reproduces the same dice for a competing plan. All example positions are constructed. No game histories, copyrighted artwork or online account access are needed.

## Run locally

Use Node.js 20 or later. No package install is required. Run these commands from the `src` directory.

```sh
node --test model.test.js
node run.js
node experiment.js 30000
node build.js ../Catan-Replay-Lab.html
```

The last command makes `Catan-Replay-Lab.html` at the project root. Open it in a browser with JavaScript enabled. The HTML includes all model code and example data. The reference links are optional. No data leaves the page. Copy exported JSON to preserve changes. Closing the page clears unsaved edits.

The forecast uses 100 rolls in the report. The worked comparison uses results at roll 60 with 30,000 independent trials, seed 137. Change the browser trial count to 30,000 to reproduce that table. The first-purchase benchmark uses at most 5,000 trials per recipe and the order comparison uses at most 2,500 per order. Use the paired comparison to recheck any small advantage at full precision. A simulation of 1,000 rolls in one run is not equivalent to 1,000 independent opening races.

## Files

| File | Purpose |
|---|---|
| `model.js` | Coordinate map, state preparation, affordability, paired Monte Carlo, production quality and dice audit |
| `example.json` | All editable inputs, including four example seats and a worked realisable map |
| `run.js` | Evaluate a JSON position, optionally followed by an observed roll history |
| `experiment.js` | Compare the opening plans under four discard and trade assumptions |
| `model.test.js` | Twelve tests of rules, geometry, analytics, roll timing, replay and pairing |
| `report.html`, `report.css`, `report.js` | Browser template, styling and analysis controls |
| `build.js` | Assemble a single offline report |

## Start with your own board

1. In **Board & plans** on desktop or **Setup** on mobile, type the 19 tiles left to right in rows of 3, 4, 5, 4, 3. Use L for lumber or wood, B for brick, S for sheep, W for wheat, O for ore. Write `6L` for wood on six. The desert is `-`. The editor checks tokens, not the physical tile inventory.
2. Enter nine port codes in the order shown. Use `3` for generic, a resource letter for its 2:1, and `-` for none. Preview the map. Its 54 intersections are numbered from top to bottom and left to right. The order is internal to this tool.
3. Put your seat in the right turn order. Record the occupied sites, ordered by placement. `10 40` is two settlements, while `*10 40 11` gives a city and two settlements. Add `@S` to override a site to a sheep port or `@-` to remove port access. The override applies to calculations. The map shows the default port locations.
4. For a shortcut, skip the map and write a site using its tiles. The first example seat is `6S,10S,5O 8S,5W,3W` with expansion `10S,9L@S`. Space separates sites and commas separate tiles. A direct site carries its own port information and has no spatial coordinates.
5. The hand `auto` means one card per productive hex by the second settlement. Use a string of cards for a later position, such as `LLBWO`, or `-` for empty. If opponents' hands are hidden, try several plausible hands. Enter the state just before a roll and set the next seat to roll.
6. Enter potential expansion sites A and B. Road counts are the number still unpaid. Example routes start with one free road in place, followed by one paid road. A digit upgrades an existing settlement by its acquisition order. `12A` upgrades both starting settlements and then settles A. `A12` settles A before the same two upgrades. `A3` settles A and then upgrades it from a two-site start. `R` buys a road, `D` buys a dev card. Do not separately count a road already included in A or B. An empty plan freezes the position.
7. Compare through the same roll count and record the time to five, the gross production by the checkpoint and the production mix after building. Vary trades and discard protection. Try alternate routes separately. The order test permutes a fixed two-to-four-step plan. The opportunity to adapt after seeing the hand is outside this fixed-order comparison.

For command-line analysis, copy the example input or save the browser export as `my-position.json`. The optional fourth command argument is a plain-text roll history.

```sh
node run.js my-position.json 30000
node run.js my-position.json 30000 rolls.txt
```

`first` is zero-based, `trade` is the probability of seeking a 1:1 swap on each active turn and `protect` defaults to true. The CLI accepts horizons of 1–1,000 and up to 1,000,000 trials. Start small. The browser uses its fixed 100-roll horizon and listed values for trials and trade frequency.

## Interpretation and formulas

**Production today.** Store payout `Y[i,d,r]` for player i, roll d and resource r. For one resource, `p[r] = sum_d (6 − |7−d|) Y[i,d,r]` is the expected number of cards per 36 rolls. Seven pays zero. Pips already capture cities if each city contributes two units. Current gross income per roll is `sum(p)/36`. With no changes, 21 pips yield 35 gross cards in 60 rolls, which is 15 rounds for four players.

**Correlation.** Evaluate a whole payout vector per roll. The mean is additive, but the payout variance is `sum_d Pr(d) Ytotal(d)^2 − mean^2`. A shared roll can pay complementary ingredients simultaneously. Starting empty, the time to a wood and a brick is 7.2 rolls if both are on six, versus 10.8 rolls if split across six and eight, with no trades or spending. These are ingredient arrival times before the next-turn restriction. To compare two seats' luck directly, apply the same variance calculation to their payout difference.

**Build timing.** Use a fixed plan π and let T be the first roll after whose action phase the seat owns five points in buildings. The distribution is measured on table rolls, with several purchases permitted on a player's own turn. An unfinished run stays in the denominator. The displayed median is the first time the empirical cumulative probability reaches 50%. A missing quantile is reported as −1 by the CLI. This avoids averaging only the fastest completed cases. To give late finishes a finite cost use `E[min(T,H)] = sum(t=0 to H−1) Pr(T>t)` and report the fraction censored too.

**Production through H.** Average the sum of pre-roll pips divided by 36 over many paths. An equivalent expression is `H × initial_pips/36 + sum_j Δpips_j × E[max(H−T_j,0)]/36` when the production increments are fixed for the plan. If increments vary with the roll path, put the product inside the expectation. Starting resources, trading, stolen cards and discards never count as gross income. They can still affect acquisition timing if modeled. Simulated raw payouts are also available as `r.gross[t]` to cross-check the pre-roll-rate estimate `r.cards[t]`.

**Production* and ports.** This proposed score answers one question at a time. Let k be the effective bank rate for each resource, usually 4, 3 for generic and 2 for a specialty. For a nonnegative cost vector c, find the largest q with

```text
sum_r max(q c[r] − p[r], 0)  ≤  sum_r max(p[r] − q c[r], 0) / k[r]
```

Both sides are in desired cards per 36 rolls. Direct ingredients get reserved first. The model bisects on q between zero and total pips divided by recipe size. Then `P* = q × sum(c)`. The port's pure conversion value for that goal is the change in P* at the same buildings. This separates rate improvements from the yield of a new site. For the finite-hand simulation, the right side is a sum of individually floored trades, and the left side is a count of whole missing cards. The fluid result ignores timing, discards, limits and finite supply. Do not add P* across alternative recipes. For a mixed strategy, combine the costs into one recipe, e.g. one city and two devs require 0 wood, 0 brick, 2 sheep, 4 wheat and 5 ore.

**A worked reversal.** The 23-pip seat produces no wood or brick initially. It has 13 sheep, 6 wheat and 4 ore pips. The port is one road and one settlement away. The final sites produce 53 pips with either order. The first city on node 10 adds 12 pips, including 4 ore pips. The sheep port eventually raises that final position's sustainable road purchases from 8.125 to 11.75 per 36 rolls, holding buildings fixed. This is purchasing power, not a forecast of physically placing 12 roads.

| Player swap opportunity | Order | Median roll to five | Reached five by 60 | First by 60 | Gross cards through 60 | Mean swaps involving this seat |
|---|---|---:|---:|---:|---:|---:|
| Off | 12A | 49 | 76.5% | 21.4% | 63.49 | 0 |
| Off | A12 | 57 | 57.6% | 10.3% | 48.60 | 0 |
| 25% of active turns | 12A | 41 | 88.5% | 20.5% | 66.69 | 1.79 |
| 25% of active turns | A12 | 37 | 94.4% | 22.4% | 61.35 | 2.83 |

The same 30,000 sequences were used in each comparison. Discards, ports and protective bank trades were enabled. The paired city-first gain in expected cards was 14.888 with estimated Monte Carlo standard error 0.047 without trades, and 5.343 with standard error 0.043 with occasional opportunities. Model misspecification can be much larger than these sampling errors. For example, disabling discards with no player trades reduced that gap to 10.187. The trade effect depends on the chosen matching policy. It is not a measured frequency from ranked play.

## Roll audit

The following example assumes the example plans. The vertical bar separates the numbers of plan symbols completed by each player from actual dice totals. Put a new prefix only after a real change in exposure. A line with no prefix continues the previous exposure. The very first line can also just be a list of rolls.

```text
0 0 0 0 | 6 9 2 7 11 8 10 5 5 3 6 4 11 4
0 1 0 0 | 8 6 5
1 1 0 0 | 9 10 5 6
```

Each roll contributes its payout minus the pre-roll conditional expectation. This zero-mean surprise captures direct dice luck. It deliberately omits the later impact of delayed construction. The square root of the sum of the pre-roll variances is a descriptive scale for this path. For example, a small total gap could conceal excess sheep and missing ore. Inspect the resource rows as well. If the robber matters, maintain a separate blocked-hex ledger. When replaying historical choices, use only information known at the decision time.

## Simulation details and boundaries

- All seats receive common rolls from two fair six-sided dice. The model does not reproduce a balanced-dice algorithm. Separate trial seeds preserve paired comparisons when inputs or the horizon change.
- With discards on, a seven removes half of a hand above seven, rounded down, prioritizing surpluses. The fixed-plan model excludes robber movement, blocking, theft, bank stockouts, card effects, army and road awards.
- Each turn has at most one reciprocal player trade. The active seat looks clockwise for a partner with complementary needs. Each player offers one card above their next bundle requirement in exchange for one missing card. The search uses the model's actual hands, with deterministic tie breaking. Trades with players whose plan has ended stop. The bank operates independently. Early bank conversion is used for zero-production deficits or hands of eight or more. The policy is a heuristic.
- Plan order is fixed. Multiple purchases on the same turn are allowed. The simulation enforces settlement and city piece limits for planned builds. Road availability and distances are inputs. Roads do not compete, and the deck is not depleted. The separate first-purchase test isolates the cost of each recipe and ignores piece limits and player trades.
- A completed plan stops spending. Income continues to accrue on its final sites, and the remaining hands may still discard. The CLI's late hand-size and discard fields therefore describe an idle hand for finished seats. Do not interpret them as ordinary late-game play.
- To compare actual positions, give every seat comparable plan-search effort. Avoid optimizing only your own line against weak fixed orders. Test shortlisted plans on a new seed after selection. Freeze opponents' policies for a move comparison, but let later choices react to the information then available.

## Extensions to the fixed-order benchmark

1. The separate replay module already identifies contested sites using the map's edge graph. A shortest-path search charges zero for owned roads, one for open edges and excludes blocked paths. Check the distance rule and rival structures. Estimate the chance of arriving first under shared rolls and give the loser a fallback route. Compare the paired outcomes with the site available versus blocked. For the road award, resolve the longest legal trail with no repeated edge.
2. Add information about trade partners by measuring how often both hands contain complementary surpluses, then fitting acceptance to replay data. Sample plausible hands consistent with public moves.
3. For the development deck, draw without replacement and enforce play timing. For K knights among M remaining cards, the chance of at least one knight in n draws from that pool is `1 − choose(M−K,n)/choose(M,n)`. Tracking played knights, remaining turns and rival counts is necessary for the army race.
4. Model full game endpoints before estimating wins. Compare simple points-and-pips baselines to richer scores on held-out games grouped by match. Report win-probability calibration and Brier score. A model trained on observed choices estimates results under those choices. It does not by itself identify the causal value of changing one move.

## References

- [Colonist base rules](https://colonist.io/catan-rules/)
- [Colonist on balanced dice](https://blog.colonist.io/designing-balanced-dice/)
- [Guhe and Lascarides, 2014, Game strategies for The Settlers of Catan](https://www.pure.ed.ac.uk/ws/files/19351482/CIG2014_GS.pdf)
- [Justin S. Lee’s Monte Carlo calculator](https://www.columbia.edu/~jsl2239/catan.html)
- [Catanatron coordinate reference](https://catanatron.readthedocs.io/en/latest/catanatron.gym.envs.html)

