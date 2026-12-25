# Accuracy notes — how the numbers are verified

`finlab` never asks an LLM for a number. Every figure is produced by `src/engine.js` from explicit
inputs, and every external fact is tied to a source URL. This file records what was checked, how,
and what is deliberately **not** claimed.

## 1. Self-test: 185 assertions (`node scripts/selftest.js`)

Two kinds of checks:

**(a) Known answers** — a published / independently computed value.
Examples: SIP ₹10,000 × 12% × 10y = ₹23,23,390.76; FD ₹1,00,000 at 7% quarterly 5y = ₹1,41,477.82;
EMI ₹10,00,000 at 8.5% 20y = ₹8,678.23; WACC 60/40 E/D at 14%/8% with 25% tax = 10.8%;
DDM D0=20, g=6%, r=11% → ₹424; Black-Scholes ATM call = 12.85 (put 7.02);
new-regime tax ₹20L salaried = ₹1,92,400; 87A marginal relief at ₹13L = ₹26,000;
old-regime ₹12L with 80C ₹1.5L + 80D ₹25k = ₹1,11,800; bond 7% coupon at 8% YTM = ₹932.05.

**(b) Independent cross-method checks** — the same quantity recomputed a second way, inside the test:

| Command | Independent second computation |
|---|---|
| `sip` | month-by-month loop vs closed-form annuity-due |
| `goal-stepup-sip` | bisection result fed back into the SIP loop → corpus hits the target |
| `flat-rate` | solve true rate → `emi()` at true rate must equal the flat EMI (₹12,083.33) |
| `loan-eligibility` | max loan → `emi()` at that principal = affordable EMI |
| `prepay-vs-invest` | interest saved equals `prepayment()`; zero-rate case gives gap 0 |
| `swp-corpus` | corpus fed into `swp()` loop → survives exactly 240 months; balance ≈ 0 |
| `ssy` | loop vs independent closed form Σ P(1.082)^(21−y+1) |
| `tax-both` | each side equals the standalone `tax()` call; saving = abs difference |
| `salary` | components sum to CTC; TDS equals `tax(grossSalary)`; monthly × 12 = annual |
| `dcf` | EV = PV(explicit) + PV(terminal); zero-growth case reduces to the textbook closed form |
| `bond` | coupon = ytm → price 1000; zero-coupon Macaulay = years; YTM back-solved from price |
| `option-bs` | put–call parity C − P = S − K·e^(−rT); ΔC − ΔP = 1; same gamma and vega for call & put |
| `npv-irr` | NPV by direct sum; IRR re-substituted → NPV ≈ 0; one-period IRR = 10% |
| `xnpv` / `mirr` | XNPV == NPV for 365-day-spaced dates; MIRR == IRR when finance = reinvest = IRR |
| `metrics` | volatility and Sharpe recomputed from the raw returns in the test |
| `portfolio` | ρ=1 → vol = weighted average; ρ=−1 with equal vols → 0 |
| `rent-vs-buy` | static case: price flat, 0% returns → hand-computed owner and renter net worth |
| `goal-plan` | allocations never exceed capacity; funded goals in time order |
| `tax` | 80D caps (₹25k, ₹50k senior); new-regime 80CCD(2) deduction; `tax-both` consistency |

Output: `PASS 185 / 185 (fail 0)`.

## 2. Node test-runner: 19 tests (`node --test`)

- package surface (`56` commands, handshake name/version/keyless/dependencies 0);
- every command is a callable function;
- golden values for savings, loans, tax, corporate finance, options + parity, xnpv/mirr/var;
- validation errors are loud (`missing input: monthly`, `not a number`, PPF limit, DDM r > g, months > 0);
- CLI: `--version`, `list --json`, calculator with `--compact`, invalid JSON → exit 2, unknown command → exit 2;
- research parsers offline: ticker map (zero-padded CIK), World Bank (null year skipped), FRED CSV
  (missing `.`), Frankfurter, CoinGecko, Crossref, arXiv Atom, GLEIF, and SEC company facts picking the
  **latest 10-K across candidate tags** (not the first tag found — a real bug caught by the live run:
  Apple revenue had returned FY2018 `Revenues` instead of FY2026 revenue).
- one live smoke test, skipped unless `FINLAB_LIVE=1`.

## 3. Tax year (India FY 2026-27) — 5 sources, checked 25 Dec 2026

Slabs unchanged from FY 2025-26 after Finance Act 2026: 0–4L nil, 4–8L 5%, 8–12L 10%, 12–16L 15%,
16–20L 20%, 20–24L 25%, above 24L 30%; standard deduction ₹75,000; 87A up to ₹60,000 (taxable ≤ ₹12L)
with marginal relief; surcharge 10/15/25% (new regime), 10/15/25/37% (old). The new Income-tax Act,
2025 applies from 1 April 2026 (tax year 2026-27 = AY 2027-28). URLs in [`SOURCES.md`](SOURCES.md) and
[`INDIA-TAX-2026-27.md`](INDIA-TAX-2026-27.md).

## 4. Live research fetchers

- Every response includes `source: { name, url, fetchedAt }`.
- SEC EDGAR requires a descriptive User-Agent; finlab sends one. SEC XBRL facts are **as filed**;
  a missing tag returns `null` (not zero).
- World Bank / FRED: the latest non-null observation is selected (years with no data are skipped).
- Failures throw `FetchError` with status and URL — never a made-up value.
- Live CLI checks done on 25 Dec 2026: `fx USD` (2026-12-24 ECB rates), `macro IND SP.POP.TOTL`
  (latest 2025), `company AAPL` (FY2026 10-K facts), `papers "discounted cash flow valuation"`
  (Crossref DOIs).

## 5. Not claimed

- Not financial, tax or investment advice; no guaranteed returns; no buy/sell calls.
- Model outputs (`dcf`, `rent-vs-buy`, `retirement`, `nps`, `prepay-vs-invest`) are functions of the
  assumptions printed next to them — change the assumption and the answer moves.
- Bank-specific rounding, day-count conventions and fees are not modelled; small-savings rates are
  quarterly and must be passed in.
- Research feeds reflect their upstream sources at fetch time (rate limits apply; see `docs/SOURCES.md`).

## Reproduce

```bash
node scripts/selftest.js         # PASS 185 / 185
node --test                      # 19 tests, 18 pass, 1 live smoke skipped
FINLAB_LIVE=1 node --test        # adds the live FX + World Bank smoke
node bench/bench.js              # ops/sec table
```
