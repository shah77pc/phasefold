# Phase-Relational Spike Coding

I explored whether a small fixed spiking coincidence circuit can preserve relative spike order across two separately translated events, without using event onset as a class cue. This benchmark studies **a synthetic same/opposite-order task**. It is not a biological recording, a learned model of real neural computation, or a market prediction system.

**The important result is negative:** the LIF-context representation reached 100% mean accuracy on held-out onset ranges and phase shifts within the same synthetic generator, but matched-size analog leaky and absolute-bin readouts also reached 100%. Independent spike jitter impaired the LIF representation more than those comparators. The experiment does not demonstrate a spiking-specific accuracy advantage.

![Accuracy and log loss across five seeded synthetic timing runs. LIF context matches analog and binned baselines on clean and phase-shifted trials but has lower accuracy under independent jitter.](artifacts/phase-relational-results.png)

## Reproduce

Node.js 22+; tested with Node.js 24.24.0. No npm install, external package, GPU, account, downloaded data, or network service. The committed PNG is rendered from the measured SVG; Inkscape is only needed to regenerate the PNG.

```sh
node --test experiment.test.mjs
node experiment.mjs artifacts
node render.mjs artifacts
```

- [Protocol, measured results and limitations](REPORT.md)
- [Per-seed measurements](artifacts/metrics.csv)
- [Aggregate measurements](artifacts/summary.csv)
- [Configuration, measurements and fitted readout parameters](artifacts/results.json)
- [Synthetic FX quote-event illustration](artifacts/synthetic-fx-events.csv)

The FX illustration reuses the artificial timing task: bid-update and ask-update events are generated from invented quote values, and the target is whether the event order matches across two windows. The probability is emitted only after both windows are observed. It is **not** a forecast of FX prices, returns, execution, or trading performance. No external market or account data is used.

## License and sources

Released under the [MIT License](LICENSE). The [report](REPORT.md) cites related research and gives the protocol and limitations. [Provenance](PROVENANCE.md) records how this package was prepared.

