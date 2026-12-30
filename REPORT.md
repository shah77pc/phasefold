# Phase-relational spike coding: controlled synthetic benchmark

## Research question

Can a fixed, small LIF coincidence representation with retained first-motif context identify whether the relative order of two independently time-translated spike motifs matches? Does it outperform matched nonspiking or absolute-time alternatives?

This is not a claim to have discovered temporal coding. The experiment targets a relation across motifs, not simply classification of one spike interval. Primary prior work already establishes timing-sensitive synthetic tasks with matched counts and perturbations:

- Yu, Sun & Goodman (2026), [Beyond rate coding: surrogate gradients enable spike timing learning in spiking neural networks](https://doi.org/10.1088/2634-4386/ae46d5), and their [public implementation](https://github.com/neural-reckoning/temporal-shd).
- Victor & Purpura (1996), [Nature and precision of temporal coding in visual cortex](https://pubmed.ncbi.nlm.nih.gov/8871238/), distinguishes spike counts, spike timing and interspike intervals.
- [Identifying temporal codes in spontaneously active sensory neurons](https://pubmed.ncbi.nlm.nih.gov/22087303/) demonstrates that artificial jitter can also degrade information in rate codes. This motivates exact matched count and marginal controls here, rather than interpreting jitter degradation alone as evidence of temporal coding.

A limited literature/repository check cannot establish unprecedented novelty or absence of related phase-relative XOR tasks.

## Protocol and leakage controls

- Two slots in 128 ms (slot boundary 64 ms), each containing one A and one B event. Six trainable models are **not** implied: five fixed representations use a trainable readout; the sixth evaluation is an analytical order oracle.
- Each factorial block shares its two independently sampled onsets and gaps across all four orientations (A before B or B before A in each slot). The binary target is 1 when the two latent orders agree. Each label receives both orientations in either slot equally often; every trial has exactly four spikes, one per channel per slot. Full within-slot observed timestamp pair marginals are identical across labels.
- Five deterministic seeds 11, 23, 47, 71, 97. Each seed uses independent procedural train/validation/test RNG streams: 1,024 training, 256 validation and 512 clean held-out trials from 256/64/128 four-trial blocks respectively. The four trials sharing nuisance values form a block, not independent samples.
- Training and validation onset supports are 12–22 and 68–78 ms; held-out supports are 34–40 and 94–100 ms. The within-motif interspike gap remains 4–10 ms in every split. The test holds out onset ranges only; training, validation and test use the same synthetic generator and task rules. No training uses held-out onsets or perturbations.
- Test conditions are clean held-out, independent whole-motif translations uniformly between −6 and +6 ms (order preserved), independent per-event integer jitter uniformly between −4 and +4 ms or −10 and +10 ms (observed order may change), and an order-scramble negative control where both observed motif directions are drawn independently of the target and shared across all four block members.
- Each perturbation draws independently across event types/slots but shares the nuisance vector across the four factorial block members. This preserves exact label marginals and matched spike counts. No event is clipped, wrapped or moved across slots. Ties across A/B channels are allowed and order-ambiguous.
- Models receive only the two motif timestamps, not the synthetic ground-truth order, target, block ID, seeds or onset/gap generation fields. The task supplies slot membership to all representations. Segmentation itself is not learned. Data checks reject count, balance, marginal and interval violations.

## Mechanism and matched baselines

The event-driven bank has two opposing LIF coincidence units per motif. A presynaptic eligibility trace decays with a fixed 10 ms time constant. The event-driven direct input is 0.65, plus 0.8 times the other channel's residual trace. Membrane state leaks with 3 ms time constant and emits a spike/reset at threshold 0.9 (arbitrary model units). Same-time A/B events do not establish an order.

The context variant uses a deliberately engineered two-component register holding the first motif result until the second motif. This register is frozen across the interval, not a learned recurrent or physiological memory. The reset ablation clears it. The representation plus explicit cross interactions is designed to make the relational XOR readable, not to claim a spontaneous learned neuron mechanism.

Each trainable decoder uses exactly eight features (two per motif and their four cross-products), an intercept, and the same deterministic L2-regularized logistic training procedure (300 full-batch epochs, step 0.25, L2 0.001). Standardization is fit only on training rows. No validation selection, parameter search, or test tuning.

| Representation | Input features |
|---|---|
| LIF + context | Two directional binary spike outputs per motif plus frozen first-context memory |
| LIF reset | Same output and feature budget, first context set to zero |
| Analog leaky | Same coincidence drives/time constants, continuous normalized excess above direct-event level rather than threshold/reset |
| Count only | Per-channel/per-slot event counts; no timing |
| Absolute bins | Two 4 ms quantized absolute timestamp features per motif and same interaction budget |
| Relative-order oracle | Untrained direct comparison of observed order across motifs; tie predicts 0.5, otherwise 0.01/0.99 confidence |

The oracle is an analytical observed-order comparator, not a calibrated Bayesian upper bound under jitter. It assigns an arbitrary fixed confidence for descriptive finite log loss. Accuracy above the oracle in some perturbation cells is not a contradiction because tied observations and perturbed order can have a different optimal distribution.

## Measured results

Results generated with Node.js 24.24.0 on a CPU-only private cloud run, five seeds, 180 metric rows. Final benchmark runtime was approximately 1.7 seconds; 9 independent automated invariants passed. The exact run timing depends on host and concurrency.

**Mean accuracy over five seeds**:

| Condition | LIF context | Reset | Analog | Count | Absolute bin | Order oracle |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Held-out clean | 100.00% | 50.00% | 100.00% | 50.00% | 100.00% | 100.00% |
| Independent phase shift | 100.00% | 50.00% | 100.00% | 50.00% | 100.00% | 100.00% |
| Per-event jitter ±4 ms | 79.06% | 50.00% | 90.51% | 50.00% | 86.09% | 90.63% |
| Per-event jitter ±10 ms | 54.06% | 50.00% | 66.95% | 50.00% | 64.61% | 66.76% |
| Order scramble | 50.00% | 50.00% | 50.00% | 50.00% | 50.00% | 50.00% |

**Mean binary log loss (natural logarithms):**

| Condition | LIF context | Reset | Analog | Count | Absolute bin | Order oracle |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Held-out clean | 0.0118 | 0.6931 | 0.0206 | 0.6931 | 0.6242 | 0.0101 |
| Independent phase shift | 0.0118 | 0.6931 | 0.0206 | 0.6931 | 0.6270 | 0.0101 |
| Per-event jitter ±4 ms | 0.4722 | 0.6931 | 0.5755 | 0.6931 | 0.6278 | 0.3667 |
| Per-event jitter ±10 ms | 1.1685 | 0.6931 | 1.5336 | 0.6931 | 0.6384 | 1.4382 |
| Order scramble | 2.2269 | 0.6931 | 2.2511 | 0.6931 | 0.6965 | 2.3076 |

The LIF context representation exceeded its reset ablation by 50 percentage points on clean and phase-shifted trials. That is a useful control for the supplied first-motif memory, not evidence of a uniquely spiking capability. Both nonspiking analog and absolute-bin alternatives matched clean accuracy. Under ±4 ms jitter, LIF accuracy was 11.45 pp below analog and 7.03 pp below absolute bins; under ±10 ms it was 12.89 pp and 10.55 pp lower, respectively. The ±4 ms LIF accuracy sample SD was 2.30 pp; ±10 ms SD 3.91 pp. All deterministic classifiers reached exactly chance on the scramble control. As expected, confident predictions can yield worse-than-chance log loss when order is destroyed.

Jitter causes observed order ties in 4.65% (±4 ms; 119/2,560 trials) and 6.21% (±10 ms; 159/2,560 trials). Observed-order agreement with the original label on non-tied trials is 92.59% (2,260/2,441) and 67.85% (1,629/2,401), respectively. Across all trials, with ties counted as no agreement, the corresponding rates are 88.28% and 63.63%. These are measurements of the procedural stimulus, not biological effects.

The original strong hypothesis of a LIF-specific accuracy benefit was **not supported**. Cleaner confidence on unperturbed inputs does not establish a robust or calibrated advantage, and severe jitter gives high loss. No confidence interval or inferential significance claim is made for five seeds or their internally dependent factorial blocks.

## Separate artificial quote-event example

The 32-row CSV is eight synthetic quote sequences with four events per trial. It maps A and B to BID_UPDATE and ASK_UPDATE, starts each artificial bid/ask pair at 1.1000/1.1004, and increases one quote by one pip at each event. The positive spread is mechanical. No price paths, labels, event frequencies or assumptions are drawn from actual markets. The score repeated on each trial's rows is computed after observing both motifs, classifying whether the update ordering matches; it is not a causal online signal or a forecast. These values cannot support trading, execution, market accuracy, or return conclusions.

## Limits and verification

- Fixed artificially separable event patterns, explicit slots and engineered interaction features. The LIF mechanism and first-motif memory are not learned, and the fixed threshold is not fit to biology.
- This test investigates matched-count relative coding under controlled nuisance variation. It does not establish metabolic efficiency, biological realism, neuroscience discovery, general language learning, or trading utility.
- Exact observed distributions and counts are checked under each perturbation. Models do not receive ground-truth metadata.
- Tests verify deterministic seed generation, exact factorial margins, phase invariance, same-time ambiguity, matched readout size, count/reset/scramble negative controls, deliberate marginal-leak rejection, synthetic quote illustration and aggregate statistics.
- See the actual CSV, JSON, SVG, PNG and test output generated by the commands in the README. This work has not been peer reviewed or independently reviewed. Package provenance is recorded in [PROVENANCE.md](PROVENANCE.md). This original package is released under MIT.

