# Phasefold robustness: full methods and results

This private extension asks whether an explicit finite context-memory time constant improves the held-out phase and event-jitter behavior of the original LIF motif bank relative to an equally sized analog leaky readout. It extends the original negative accuracy result without editing the frozen original source or its artifacts.

**Main finding:** Across all five seeds and both model families, validation selected **frozen memory and temperature 2**. Thus finite memory was never selected and the predeclared selected-versus-frozen contrast is exactly zero. The analog model remained more accurate under jitter. Confidence scaling and finite memory show some descriptive loss tradeoffs, but do not rescue a spiking-specific accuracy claim.

[Measured held-out robustness grid](artifacts/phasefold-robustness.svg)

## Reproduction

Node.js 24.24.0, built-in libraries only. Run in a fresh output directory because the pre-test validation lock is never overwritten.

```sh
node --test phasefold.test.mjs
node phasefold.mjs prepare new-artifacts
node phasefold.mjs test new-artifacts
node render.mjs new-artifacts
```

The [protocol](PROTOCOL.md) was written and hashed before training or test generation. The exact original experiment source is included as `original-experiment.mjs` (SHA-256 2d3c7e7bbf8e9a87bab07a03bfd9e8444a0bb720bce7bd7117d77ae4a84ed984) and imported without changes. Independent fresh streams at each seed generate 1,024 train, 256 validation and 512 held-out trials. Clean test onset supports 41–43 and 104–106 ms are disjoint even from the original experiment's test supports. All perturbations retain four spikes/trial, exact label-conditioned full motif marginals and the known slot boundaries.

As specified, first-context evidence decays by exp(−elapsed/tau), measuring elapsed between the last event in each motif. Tau ∈ {12,24,48,96 ms,frozen}. Matched LIF and analog representations use the same eight engineered features, plus intercept, logistic optimization and train-only scaling. No claim is made that the context register represents learned or biological memory.

For each seed/family/tau, temperature ∈ {0.5,1,2,4,8} was selected on the mean natural-log loss over four equally weighted validation conditions (clean, phase, jitter ±4, ±10); tau selected using that validation score. The [lock](artifacts/validation-lock.json) SHA-256 is 3aa7345ffc9db815749c219409497e89c5739efc2a8e7aec89084a235f2f2dd0, saved before any held-out generation. Test evaluates all grid cells and the locked choice, never reselecting. The fixed controls use temperature 1.

## Selected held-out performance

Mean over five seeds; loss is natural-log cross entropy, ECE is 10-equal-width-bin positive-class calibration error.

| Condition | LIF accuracy | Analog accuracy | LIF cal. loss | Analog cal. loss | LIF cal. ECE | Analog cal. ECE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Fresh held-out clean | 100.00% | 100.00% | 0.1036 | 0.1236 | 0.0984 | 0.1145 |
| Independent phase shift | 100.00% | 100.00% | 0.1036 | 0.1236 | 0.0984 | 0.1145 |
| Jitter ±4 ms | 78.98% | 91.56% | 0.3983 | 0.3922 | 0.0218 | 0.1365 |
| Jitter ±10 ms | 53.13% | 65.94% | 0.8449 | 0.9845 | 0.1453 | 0.2370 |
| Order scramble | 50.00% | 50.00% | 1.2111 | 1.2155 | 0.4016 | 0.3855 |

Both count-only and LIF-reset controls remain exactly 50% accuracy, 0.6931 loss and zero ECE in every test condition; every grid representation is exactly 50% on order scramble. This is a construction check, not evidence of empirical physiology.

The selected LIF is 12.58 percentage points below selected analog under ±4 ms jitter and 12.81 pp below it under ±10 ms. Under severe jitter the LIF selected loss is lower than analog (0.8449 vs 0.9845), but **both exceed the 0.6931 constant-probability reference**, despite accuracy above chance. Neither has a robust advantage across metrics.

Temperature 2 softens predictions without changing their mathematical threshold choices. For selected LIF, raw → calibrated loss is 0.4431→0.3983 under ±4 ms and 1.2083→0.8449 under ±10 ms, but clean loss worsens from 0.0118→0.1036. Analog losses likewise improve from 0.5059→0.3922 and 1.5943→0.9845 under jitter but worsen from 0.0226→0.1236 clean. ECE does not uniformly improve: for example analog ±4 ms ECE increases from 0.0665 to 0.1365. Calibration on validation does not ensure reliability after distribution shift.

## All predeclared memory time constants: jitter cells

Mean accuracy (%) and calibrated log loss. These are descriptive test outcomes, not a test-selected model ranking.

| Family | Tau (ms) | ±4 ms acc | ±4 ms loss | ±10 ms acc | ±10 ms loss |
|---|---:|---:|---:|---:|---:|
| LIF | 12 | 79.30 | 0.4736 | 52.50 | 0.7646 |
| LIF | 24 | 79.57 | 0.4269 | 53.40 | 0.7905 |
| LIF | 48 | 79.18 | 0.4097 | 53.09 | 0.8119 |
| LIF | 96 | 79.10 | 0.4032 | 53.09 | 0.8266 |
| LIF | Frozen | 78.98 | 0.3983 | 53.13 | 0.8449 |
| Analog | 12 | 91.41 | 0.4935 | 65.98 | 0.7544 |
| Analog | 24 | 91.45 | 0.4221 | 66.25 | 0.8501 |
| Analog | 48 | 91.91 | 0.3960 | 65.90 | 0.9230 |
| Analog | 96 | 91.84 | 0.3930 | 65.63 | 0.9511 |
| Analog | Frozen | 91.56 | 0.3922 | 65.94 | 0.9845 |

Some finite time constants reduce severe-jitter loss descriptively in both families, with no clear LIF-specific benefit and little accuracy gain. Frozen memory has lower clean/phase loss, and is exactly the rule selected from validation. The finite variants were not selected after seeing severe-jitter outcomes.

## Verification and numerical transparency

The first held-out invocation stopped before emitting any result rows because positive temperature scaling caused rounding of near-zero sigmoid probabilities to exactly 0.5, producing inconsistent threshold classifications. The failed-run diagnostic is retained in the private source archive; its stack trace contains a local workspace path, so it is excluded here. I corrected only the predicted-class calculation to use raw-logit sign, mathematically invariant to a positive temperature, and added a near-zero regression case. No generator, test examples, grid, fitting weights, validation losses, or selection changed. The original pre-test lock was preserved byte-for-byte. Test execution with the locked parameters then passed the controls, emitted 300 per-seed result rows, 70 summary rows, and 50 paired rows. All six automated checks passed. Validation ran in about 3.54 seconds, held-out evaluation about 0.57 seconds on this host.

The original lock includes descriptive validation accuracy fields calculated before the threshold-sign correction; its selection uses only log loss, which is unchanged. A clean repeat using corrected score code is compared in the verification receipt.

- [All per-seed results](artifacts/metrics.csv)
- [All summary grid cells](artifacts/summary.csv)
- [Paired seed deltas](artifacts/paired.csv)
- [Full test results and protocol identity](artifacts/test-results.json)
- [Validation-only parameter lock](artifacts/validation-lock.json)

## Context

The original benchmark includes a separate artificial bid-update/ask-update same-order illustration. The present extension changes only the context/temperature evaluation, not the synthetic quote illustration or any real market model. No market quotes, prediction of returns, trading signals, or broker integration are involved.

Related primary work: [Yu, Sun & Goodman (2026)](https://doi.org/10.1088/2634-4386/ae46d5), [source code](https://github.com/neural-reckoning/temporal-shd), [Victor & Purpura (1996)](https://pubmed.ncbi.nlm.nih.gov/8871238/), and [jitter methodological caution](https://pubmed.ncbi.nlm.nih.gov/22087303/). This limited synthetic comparison establishes neither novelty priority nor biological realism. The code and report were created with AI assistance. This supplement has not been independently reviewed.

