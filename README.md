# Phasefold

### Two motifs. One relationship to decode.

Each synthetic trial has two time separated motifs. Each motif contains one A event and one B event; the target says whether their orders agree. Four events appear in every trial.

```mermaid
flowchart LR
    subgraph same["Same order → label 1"]
        S1["Motif 1: A then B"] --> S2["Motif 2: A then B"]
    end
    subgraph opposite["Opposite order → label 0"]
        O1["Motif 1: A then B"] --> O2["Motif 2: B then A"]
    end
```

The motifs begin independently, so the task is to compare *within-motif order* across two windows. Train and validation onsets occupy 12–22 ms and 68–78 ms; test onsets occupy held-out ranges of 34–40 ms and 94–100 ms. The A/B gap remains 4–10 ms in all splits. Trials share the same synthetic generator and task rule, and the slot boundaries are supplied to every representation. [Full protocol and leakage checks](REPORT.md#protocol-and-leakage-controls).

## The comparison

The fixed LIF coincidence bank retains the first motif’s result in a frozen context register until the second motif. A logistic readout combines the two motifs. Matched eight-feature readouts use an analog leaky representation or absolute 4 ms timestamp bins; reset and count-only controls test whether context and timing matter.

**The LIF circuit works on clean held-out onsets and whole-motif phase shifts, but it has no accuracy advantage over the analog or absolute-bin comparators.** All three reach 100% mean accuracy on those two conditions. Independent jitter on each event reduces LIF accuracy more.

![Measured accuracy and log loss across the original Phasefold conditions. The table below gives exact held-out accuracy values.](artifacts/phase-relational-results.png)

### Held-out accuracy as individual events jitter

The table shows mean accuracy across **five seeds**, each with **512 held-out trials per condition** (2,560 trials per condition). Four trials within each factorial block share nuisance values, so these trial counts are not independent replicates. The clean column uses the held-out onsets; ±4 ms and ±10 ms independently jitter each event. An A/B timestamp tie is order-ambiguous: ties occurred in 119/2,560 and 159/2,560 jittered trials, respectively.

| Representation | Clean | Event jitter ±4 ms | Event jitter ±10 ms |
| :--- | ---: | ---: | ---: |
| LIF + retained context | 100.00% | 79.06% | 54.06% |
| Analog leaky | 100.00% | 90.51% | 66.95% |
| Absolute 4 ms bins | 100.00% | 86.09% | 64.61% |
| LIF reset control | 50.00% | 50.00% | 50.00% |
| Count-only control | 50.00% | 50.00% | 50.00% |

Values come from the committed [aggregate CSV](artifacts/summary.csv). The [per-seed CSV](artifacts/metrics.csv) and [full result object](artifacts/results.json) contain the underlying measurements. The [report’s results section](REPORT.md#measured-results) also covers log loss, the observed-order oracle, whole-motif phase shifts and an order-scramble control. The negative comparison is specific to held-out onsets within this synthetic generator.

## Run

Node.js 22+ and built-in modules only; the committed run used Node.js 24.24.0.

```sh
node --test experiment.test.mjs
node experiment.mjs artifacts
node render.mjs artifacts
```

The renderer generates the measured SVG. Inkscape is needed to regenerate the committed PNG. See the [run log](run-log.txt), [test log](test-log.txt) and [render source](render.mjs).

## Follow-up

The [robustness supplement](supplements/robustness/README.md) tests finite context-memory decay and validation-selected temperature on fresh synthetic trials. Validation selected frozen memory for all five seeds in both LIF and analog families; it found no selected finite-memory gain.

A separate [synthetic quote-event illustration](artifacts/synthetic-fx-events.csv) maps A/B to bid/ask updates and scores the order relationship after both motifs have occurred. It measures no price forecast or trading outcome.

## Read further

The [report](REPORT.md) gives methods, limitations and related research. [Package provenance](PROVENANCE.md) records preparation and authorship. Released under the [MIT License](LICENSE).
