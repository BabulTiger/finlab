# Changelog

All notable changes to `finlab`. Format follows [Keep a Changelog](https://keepachangelog.com/); versioning follows [SemVer](https://semver.org/).

## [1.0.0] — 2026-12-25

First public release.

### Engine — 56 deterministic commands (`src/engine.js`)

- **Savings & goals (26):** `sip`, `stepup-sip`, `goal-sip`, `goal-stepup-sip`, `lumpsum`, `cagr`, `xirr`, `inflation`, `rule72`, `si-ci`, `compare`, `swp`, `swp-corpus`, `ppf`, `epf`, `nps`, `ssy`, `nsc`, `kvp`, `scss`, `fd`, `rd`, `retirement`, `goal-plan`, `budget`, `emergency-fund`.
- **Loans (6):** `emi`, `amortize`, `prepayment`, `flat-rate` (flat → true reducing rate), `loan-eligibility`, `prepay-vs-invest`.
- **Tax & salary, India FY 2026-27 (8):** `tax`, `tax-both`, `capital-gains`, `hra`, `gst`, `salary`, `gratuity`, `advance-tax`.
- **Business & valuation (12):** `business`, `breakeven`, `ratios`, `npv-irr`, `xnpv`, `mirr`, `dcf`, `ddm`, `bond`, `option-bs`, `wacc`, `capm`.
- **Markets & property (4):** `metrics`, `var`, `portfolio`, `rent-vs-buy`.
- India tax tables updated to **FY 2026-27** (slabs unchanged from FY 2025-26 per Finance Act 2026). 80D cap fixed (₹25k; ₹50k senior). New-regime `80CCD(2)` and `24(b)` let-out interest supported.

### Research — 8 keyless live feeds (`src/research.js`)

- `company` / `brief` (SEC EDGAR XBRL companyfacts + submissions), `macro` (World Bank), `fred` (FRED CSV), `fx` (ECB / Frankfurter), `crypto` (CoinGecko), `papers` (Crossref, arXiv), `entity` (GLEIF).
- Pure parsers exported and unit-tested offline.
- SEC fact selection picks the **most recent period across all candidate tags**.

### CLI (`bin/finlab.js`)

- `finlab <command> '<json>'` with `--compact` / `--out`; `finlab list [--json]`; `finlab research <sub>`; `finlab selftest`; `finlab bench`; `finlab version | help`.

### Tests & tools

- `scripts/selftest.js`: **185 assertions** (known answers + independent cross-method checks) → `PASS 185 / 185`.
- `test/`: **19 `node:test` tests** (API, CLI, parsers; 1 live smoke gated by `FINLAB_LIVE=1`).
- `bench/bench.js`: ops/sec micro-benchmark (e.g. `emi` ≈ 7.8M ops/s, `option-bs` ≈ 1.9M ops/s, `sip` ≈ 1.3M ops/s).
- `src/chart.js`: dependency-free SVG/HTML chart card.
- CI workflow for Node 18 / 20 / 22 / 24.
- Research corpus: 3,000+ fetched pages used to cross-check formulas, tax rules and API contracts (`research/REPORT.md`).
