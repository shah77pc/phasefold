# Phasefold robustness supplement

This supplement tests whether finite context-memory decay and validation-selected temperature improve the original Phasefold event-order classifier under timing jitter. It uses synthetic, balanced four-spike trials and compares matched LIF and analog leaky readouts with the same eight features and nine fitted coefficients. The original experiment source is included unchanged.

**Measured result:** Validation chose frozen memory and temperature 2 for all five seeds in both families. The selected finite-memory gain is therefore zero. On fresh held-out trials, LIF and analog each reached 100% accuracy on clean and phase-shift conditions. Under ±4 ms jitter, LIF reached 78.98% accuracy versus analog 91.56%; under ±10 ms jitter, 53.13% versus 65.94%. Severe-jitter calibrated log loss was 0.8449 for LIF and 0.9845 for analog, both worse than the 0.6931 constant-probability reference. Finite time constants reduced severe-jitter loss in some test cells descriptively, but validation did not select them.

![Measured held-out accuracy and log loss](artifacts/phasefold-robustness.svg)

## Run

Node.js 24.24.0 and built-in libraries only. Use a fresh output directory; `prepare` refuses to overwrite a validation lock.

```sh
node --test phasefold.test.mjs
node phasefold.mjs prepare new-artifacts
node phasefold.mjs test new-artifacts
node render.mjs new-artifacts
```

The [full methods and results](METHODS.md) explain the validation lock, all grid cells, controls, threshold correction, and interpretation. The [predeclared protocol](PROTOCOL.md), [per-seed metrics](artifacts/metrics.csv), [summary](artifacts/summary.csv), [paired comparisons](artifacts/paired.csv), [test results](artifacts/test-results.json), and [validation lock](artifacts/validation-lock.json) are included.
