# finlab

**Zero-dependency finance engine + keyless live research data — one CLI, one library.**

[![CI](https://github.com/BabulTiger/finlab/actions/workflows/ci.yml/badge.svg)](https://github.com/BabulTiger/finlab/actions/workflows/ci.yml)
[![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](package.json)
[![tests](https://img.shields.io/badge/selftest-185%2F185%20pass-brightgreen)](scripts/selftest.js)
[![node](https://img.shields.io/badge/node-%3E%3D18-blue)](package.json)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

`finlab` does the math and fetches the numbers:

- **56 deterministic calculators** — SIP, XIRR, EMI, prepayment, flat-rate loans, FD/RD/PPF/EPF/NPS/SSY/SCSS, retirement/FIRE, India income tax FY 2026-27 (old vs new), capital gains, salary break-up, gratuity, GST, DCF/DDM/bonds/options/WACC/CAPM, NPV/IRR/XNPV/MIRR, Sharpe/Sortino/VaR, rent-vs-buy, goal planning.
- **8 keyless live research feeds** — SEC EDGAR XBRL company facts, World Bank indicators, FRED series, ECB FX (Frankfurter), CoinGecko, Crossref, arXiv, GLEIF legal entities — every response carries its source URL.
- **Zero dependencies, keyless, offline math.** Pure Node ≥ 18. The engine never calls an LLM and never guesses: every answer is reproducible.
- **Tested hard.** 185 self-test assertions (known answers + independent cross-method checks) and 19 Node test-runner tests, including a deterministic Black-Scholes / put-call parity check and a month-by-month rent-vs-buy simulation.

> Research base: the formulas, tax tables and API contracts in this repo were verified against a **3,400+ page crawled corpus** (3,073+ pages fetched OK — see [`research/REPORT.md`](research/REPORT.md)). Educational tool. Not financial, tax or investment advice.

---

## Quick start

```bash
git clone https://github.com/babultiger/finlab.git
cd finlab
node bin/finlab.js --version        # finlab 1.0.0
node scripts/selftest.js            # PASS 185 / 185
node --test                         # 19 tests (1 live smoke skipped by default)
```

No install step, no build step, no API keys.

### CLI — calculators

```bash
finlab sip '{"monthly":10000,"rate":12,"years":10}'
finlab tax-both '{"income":1500000,"salaried":true,"deductions":{"sec80C":150000,"sec80D":25000}}'
finlab option-bs '{"spot":100,"strike":100,"rate":6,"vol":25,"years":1,"type":"call"}'
finlab rent-vs-buy '{"propertyPrice":10000000,"monthlyRent":30000,"horizonYears":10}'
finlab list                         # all 56 commands
```

Every calculator prints JSON: `{ command, result, formula, values, note }` (+ `schedule`/`yearly`/`timeline`/`goals`/`instalments` when relevant).
Flags: `--compact` (single-line JSON), `--out file.json`.

### CLI — live research data

```bash
finlab research company AAPL                 # SEC EDGAR: latest 10-K facts + recent filings
finlab research brief AAPL                   # company + USD FX rates in one object
finlab research macro IND SP.POP.TOTL        # World Bank indicator time series
finlab research fred GDP                     # FRED series (CSV endpoint, keyless)
finlab research fx USD                       # ECB reference rates
finlab research crypto bitcoin,ethereum      # CoinGecko spot
finlab research papers "discounted cash flow" --source arxiv --limit 5
finlab research entity "Tata Steel"          # GLEIF LEI records
```

All research commands accept `--json` for machine-readable output.

### Library

```js
const { engine, research } = require('finlab');

const sip = engine.sip({ monthly: 10000, rate: 12, years: 10 });
console.log(sip.result.corpus);                     // 2323390.76
console.log(engine.taxBoth({ income: 1500000, salaried: true }).result);

const aapl = await research.company('AAPL');        // SEC EDGAR facts (Node 18+ fetch)
console.log(aapl.facts.revenue);                    // { tag, value, fy, form, end, filed, ... }
```

---

## What's inside — 56 commands

| Group | Commands |
|---|---|
| **Savings & goals** | `sip`, `stepup-sip`, `goal-sip`, `goal-stepup-sip`, `lumpsum`, `cagr`, `xirr`, `inflation`, `rule72`, `si-ci`, `compare`, `swp`, `swp-corpus`, `ppf`, `epf`, `nps`, `ssy`, `nsc`, `kvp`, `scss`, `fd`, `rd`, `retirement`, `goal-plan`, `budget`, `emergency-fund` |
| **Loans** | `emi`, `amortize`, `prepayment`, `flat-rate`, `loan-eligibility`, `prepay-vs-invest` |
| **Tax & salary (India FY 2026-27)** | `tax`, `tax-both`, `capital-gains`, `hra`, `gst`, `salary`, `gratuity`, `advance-tax` |
| **Business & valuation** | `business`, `breakeven`, `ratios`, `npv-irr`, `xnpv`, `mirr`, `dcf`, `ddm`, `bond`, `option-bs`, `wacc`, `capm` |
| **Markets & property** | `metrics`, `var`, `portfolio`, `rent-vs-buy` |

See [`docs/FORMULAS.md`](docs/FORMULAS.md) for the formula behind every command, and `finlab list` for the full list.

---

## Worked examples (real outputs)

**Tax — which regime, FY 2026-27** (₹15 L salaried, old-regime deductions 80C ₹1.5 L + 80D ₹25 k):

```bash
$ finlab tax-both '{"income":1500000,"salaried":true,"deductions":{"sec80C":150000,"sec80D":25000}}'
```
```json
"result": { "newRegimeTax": 97500, "oldRegimeTax": 202800, "cheaperRegime": "new", "saving": 105300 }
```

**The flat-rate trap** (₹5 L, 9% flat, 5 years → the true reducing-balance rate):

```bash
$ finlab flat-rate '{"principal":500000,"flatRate":9,"years":5}'
```
`trueNominalRatePct: 15.7146`, `trueEffectiveRatePct: 16.8973` — a "9% flat" loan is a ~15.7% reducing-balance loan.

**Retirement / FIRE** (age 30 → 60, ₹80 k/month today, 6% inflation, 12% pre / 8% post):

```bash
$ finlab retirement '{"currentAge":30,"retireAge":60,"lifeExpectancy":85,"monthlyExpenseNow":80000,"existingCorpus":1000000,"monthlySip":20000}'
```
`corpusNeeded: 111150292.17`, `projectedCorpus: 100558197.60`, `surplusOrGap: -10592094.57`, `extraMonthlySipNeeded: 23000.67`.

**Option pricing with a built-in parity check** (S=K=100, r=6%, σ=25%, T=1):

```bash
$ finlab option-bs '{"spot":100,"strike":100,"rate":6,"vol":25,"years":1,"type":"call"}'
```
`price: 12.85`, `delta: 0.6424`, `gamma: 0.014929`, `vegaPer1PctVol: 0.3732`, `parityCheckCallMinusPut: 5.82 == forwardMinusStrikePV: 5.82`.

**Company facts straight from SEC EDGAR (XBRL, keyless):**

```bash
$ finlab research company AAPL
Apple Inc. (AAPL) · CIK 0000320193 · Electronic Computers
  revenue            $478.83B   FY2026 10-K end 2026-09-26  [RevenueFromContractWithCustomerExcludingAssessedTax]
  netIncome          $132.18B   FY2026 10-K end 2026-09-26  [NetIncomeLoss]
  assets             $404.55B   FY2026 10-K end 2026-09-26  [Assets]
  epsDiluted         $8.98      FY2026 10-K end 2026-09-26  [EarningsPerShareDiluted]
  sharesOutstanding  14532.2M shares  ...
```
Values are as filed by the company in the latest 10-K (the most recent period across all candidate tags wins — not the first tag found).

---

## Accuracy

- **185 self-test assertions** (`node scripts/selftest.js`) — known answers plus *independent* recomputation of the same quantity a second way. Examples:
  - `flat-rate` solves the true rate by bisection, then `emi()` at that rate must reproduce the flat EMI.
  - `swp-corpus` feeds its own answer into the month-by-month `swp()` loop → corpus survives exactly 240 months.
  - `bond`: coupon == ytm → price == face; zero-coupon Macaulay duration == years; modified = Macaulay / (1 + y).
  - `option-bs`: put-call parity C − P = S − K·e^(−rT) is asserted inside the output **and** in the test; call delta − put delta = 1 (q = 0); gamma/vega equal for call and put.
  - `dcf`: EV = PV(explicit) + PV(terminal); DCF with zero growth reduces to FCF/(1+w) + (FCF/w)/(1+w).
  - `xnpv` equals `npv-irr` for 365-day-spaced dates; `mirr` equals IRR when finance rate = reinvest rate = IRR.
  - tax: known slab totals for the new regime (₹20 L → ₹1,92,400), 87A marginal relief at ₹13 L (₹26,000), old regime ₹12 L with 80C+80D (₹1,11,800), 80D caps (₹25 k / ₹50 k senior), new-regime 80CCD(2).
  - `rent-vs-buy`: deterministic static case (price flat, 0% returns) reproduces hand-computed owner and renter net worth.
- **19 Node test-runner tests** (`node --test`) covering the API surface, golden values, validation errors, CLI exit codes and every pure research parser (`parseCompanyFacts` picks the **latest 10-K** across candidate tags; `parseWorldBank` ignores null years; `parseFredCsv` handles missing `.` values).
- **Tax year pinned and sourced.** India **FY 2026-27 (Tax Year 2026-27 / AY 2027-28)**: slabs, ₹60,000 87A rebate, ₹75,000 standard deduction and surcharge bands **unchanged from FY 2025-26** (Finance Act 2026). Cross-checked on 25 Dec 2026 against 5 independent sources — full list in [`docs/SOURCES.md`](docs/SOURCES.md).
- **What is NOT claimed:** no live market data beyond the listed feeds; no assumptions about your specific lender's rounding; small-savings rates (PPF/NSC/KVP/SCSS/SSY) are passed as inputs (defaults are labelled assumptions — rates are notified quarterly); models (DCF, rent-vs-buy, retirement, NPS) are only as good as the assumptions printed next to them.

Full evidence: [`docs/ACCURACY.md`](docs/ACCURACY.md).

---

## Performance

`node bench/bench.js` (Node 24, Windows, pure CPU, no network) — ops/sec:

| command | ops/sec | µs/op |
|---|---:|---:|
| emi | 7,805,443 | 0.13 |
| option-bs | 1,863,719 | 0.54 |
| dcf | 1,621,753 | 0.62 |
| sip | 1,294,720 | 0.77 |
| tax (new) | 1,128,986 | 0.89 |
| bond | 819,478 | 1.22 |
| amortize | 571,297 | 1.75 |
| retirement | 387,361 | 2.58 |
| tax-both | 350,125 | 2.86 |
| flat-rate | 131,536 | 7.60 |
| rent-vs-buy (20y) | 74,197 | 13.48 |
| goal-stepup-sip | 13,220 | 75.64 |
| xirr | 19,289 | 51.84 |

Numbers from a single run (`node bench/bench.js 120`); re-run on your machine for local figures. Everything is synchronous CPU math except the research fetchers.

---

## Research data (keyless)

| Feed | Endpoint | Notes |
|---|---|---|
| **SEC EDGAR** | `data.sec.gov` + `www.sec.gov/files/company_tickers.json` | XBRL company facts + submissions; a descriptive `User-Agent` is sent as SEC requires. Companies only (US listings) |
| **World Bank** | `api.worldbank.org/v2` | Any indicator, any country (ISO3). Latest non-null year is picked |
| **FRED** | `fred.stlouisfed.org/graph/fredgraph.csv` | Keyless CSV; series ids like `GDP`, `CPIAUCSL`, `DGS10` |
| **ECB FX** | `api.frankfurter.app` | Reference rates, base currency of your choice |
| **CoinGecko** | `api.coingecko.com/api/v3` | Spot prices USD/EUR/INR (rate-limited, keyless) |
| **Crossref** | `api.crossref.org/works` | Paper metadata, DOI, citation counts |
| **arXiv** | `export.arxiv.org/api/query` | Atom feed, parsed to `{id, title, summary, authors, published}` |
| **GLEIF** | `api.gleif.org/api/v1` | Legal entity identifiers (LEI) |

Rate limits and blocks are reported as clear errors (`FetchError` with status + URL). A missing XBRL fact is reported as `null` — it means the tag was not filed, it is **not** zero.

---

## Architecture

```
finlab/
├─ bin/finlab.js            CLI (calculators, list, research, selftest, bench)
├─ src/
│  ├─ index.js              package surface: { engine, research, VERSION, COMMANDS, commandNames }
│  ├─ engine.js             56 deterministic calculators + chart helpers (pure functions, JSON in/out)
│  ├─ research.js           8 keyless fetchers + exported pure parsers (unit-testable offline)
│  └─ chart.js              dependency-free SVG/HTML chart card (line/bar)
├─ scripts/selftest.js      185 assertions: known answers + independent cross-checks
├─ test/                    node:test suites — API, CLI, parsers (node --test)
├─ bench/bench.js           ops/sec micro-benchmark
├─ examples/basic.js        runnable tour of the main commands
├─ docs/                    FORMULAS.md · SOURCES.md · ACCURACY.md
├─ research/REPORT.md       the 3,000+ page research corpus & method
└─ .github/workflows/ci.yml CI: node 18/20/22/24 → selftest + node --test + CLI smoke
```

Design rules: one command = one pure function (JSON in → JSON out with `result`, `formula`, `values`, `note`); fail loudly on bad input (`missing input: monthly`, `input rate is not a number`); no hidden global state; research fetchers never silently fabricate — a failed call throws `FetchError`.

## Roadmap

- [ ] `finlab serve` — optional local HTTP API over the same functions
- [ ] More jurisdictions for tax (start with a data-driven slab table file)
- [ ] `finlab research compare AAPL MSFT` — multi-company SEC compare
- [ ] Optional XLSX/CSV export of schedules

## Contributing & licence

Issues and PRs welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md). Add a command → add the formula to `docs/FORMULAS.md` → add selftest assertions (independent cross-check, not a copy) → `node scripts/selftest.js && node --test`.
MIT © babultiger — see [`LICENSE`](LICENSE). **Educational use only; not financial, tax or investment advice.**
