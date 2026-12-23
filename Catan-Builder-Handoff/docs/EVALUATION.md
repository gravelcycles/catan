# How good are the forecasts?

**The winning shares stay labeled experimental.** They were scored on synthetic self-play, not on real games. No permitted real games were available.

240 complete games were generated. 96 fitted the simple baselines and 144 were held out. One position per game was scored at each stage, using only what the active seat could know: public events, its own cards and sampled guesses for the rest. The figures are in [evaluation.json](evaluation.json).

Brier score, lower is better. Equal shares score 0.750. Brackets are 95% ranges.

| Stage | Best simple baseline | Full model | Full model picks the winner |
|---|---|---|---|
| After placements | 0.738 (0.708–0.771), speed to five | 0.692 (0.649–0.744) | 39% |
| Early | 0.685 (0.651–0.721), Production* | 0.651 (0.592–0.712) | 47% |
| Middle | 0.627 (0.576–0.677), speed to five | 0.575 (0.508–0.647) | 52% |
| Late | 0.542 (0.478–0.617), points and pips | 0.386 (0.326–0.462) | 71% |

The model scored best at every stage. Only the late lead is clear. At the other three stages the ranges overlap.

## Why this flatters the model

The games were played by the same policies the model assumes. Real opponents differ, so expect worse results on real games.

## Policy tuning

The three policies are assumptions, not fitted to people. One weight was tuned by self-play: development cards at 2.2 times the first value won 58% (±4) against the untuned version. If a plan beats adaptive play by a lot, the policy may be weak there. Check it with **Rerun under other settings**.

## What would justify a probability label

Permitted real games, grouped by game, with a later period held out and calibration reported by stage.
