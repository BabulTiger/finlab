# L5 — what it takes to reach institutional grade (free-only bring list)

Status today: **L4 professional open-source toolkit** (56 commands, 185-check selftest, CI green, 8 keyless
feeds). L5 = *institutional*: third-party audit · optimizer + Monte Carlo · intraday feeds ·
multi-jurisdiction tax · team + users. Everything below is **free**; each row says who brings what.

Verified 25 Dec 2026 (see sources at the bottom).

## 1. What YOU bring (all free) — and how to hand it over safely

| # | What | Where (free) | Free limit (Dec 2026) | How you hand it to finlab | Not needed? |
|---|---|---|---|---|---|
| A1 | **Finnhub** API key (free account, no card) | finnhub.io/register | 60 calls/min, real-time US quotes, 50 WebSocket symbols; historical candles are premium | `setx FINLAB_FINNHUB_KEY "…"` on this PC, then tell me "key set" (**never paste the key in chat**) | — |
| A2 | **Twelve Data** API key (Basic) | twelvedata.com/pricing | 8 credits/min, 800/day, 1-min bars, real-time US (internal, non-display licence) | `setx FINLAB_TWELVEDATA_KEY "…"` | optional if A1 is enough |
| A3 | **Alpaca** (optional, paper account fine) | alpaca.markets | 200 historical calls/min, 30 WS symbols, US history from 2016 (latest 15 min excluded), real-time IEX only | `setx FINLAB_ALPACA_KEY "…"` and `FINLAB_ALPACA_SECRET "…"` | optional |
| B1 | **npm account** (free) | npmjs.com/signup | publish public `finlab` package | run `npm login` on this PC (or `setx NPM_TOKEN "…"`), then say "done" | only for `npm i finlab` |

**Zero-key intraday (no account, I can build today):** Binance klines 1m ✅, CoinGecko OHLC ✅,
Yahoo Finance chart 1m ✅ (unofficial; personal use only, do not redistribute), Frankfurter FX ✅.
Tested on this machine 25 Dec 2026.

**Do NOT bring / not available free:** reliable official NSE/BSE intraday API (unofficial endpoints get
blocked), paid terminals, Colab SSH tunnels (banned), Alpha Vantage intraday (premium; free = 25/day EOD only).

## 2. What I build with zero input from you (free, today)

| Gap | Deliverable | Notes |
|---|---|---|
| **Optimizer** | `optimize` command — mean-variance: max-Sharpe / min-variance / target-return, N assets, box constraints (no shorts option), efficient frontier points | zero-dep (projected-gradient + simplex projection); cross-checked against scipy in CI |
| **Monte Carlo** | `monte-carlo` command — seeded GBM / bootstrap, SIP + retirement + goal probability (P10/P50/P90, success rate, sequence-risk path), 10k–100k paths in ms | deterministic with `seed` (tests reproducible) |
| **Intraday (keyless)** | `research candles` — Binance (crypto 1m), CoinGecko OHLC, Yahoo (equity 1m, unofficial) → `{t,o,h,l,c,v}[]` | UTC timestamps, source URL in every response |
| **Intraday (with your free key)** | same command auto-uses Finnhub quote / Twelve Data `time_series&interval=1min` when `FINLAB_FINNHUB_KEY` / `FINLAB_TWELVEDATA_KEY` is set | read from env only; never written to disk |
| **Multi-jurisdiction tax** | `tax-us` (US federal: single/married, standard deduction, brackets), `tax-uk` (England/Wales/NI: personal allowance, 20/40/45%, NI) — official tables as data files; tell me which 2 more countries (Singapore, Australia, UAE?) | each table cites the official source + date; India FY 2026-27 already done |
| **Third-party numeric audit (free)** | CI workflow: compare finlab vs **numpy-financial** (fv, pv, npv, irr, mirr, nper, pmt, rate) and **scipy** (optimizer) on fixed fixtures → `docs/AUDIT.md` auto-generated | independent implementation ≠ self-test |
| **Security audit (free)** | **CodeQL** workflow (free on public repos), **OpenSSF Scorecard** workflow, Dependabot config, SECURITY.md, CODE_OF_CONDUCT, issue templates | all free GitHub features |
| **Release + distribution** | GitHub Release `v1.0.0` with changelog, topics, Discussions enabled | free |

## 3. What needs a human (you)

| Gap | How | Cost |
|---|---|---|
| **Independent human review** | Post the repo for review: r/quant, r/algotrading, Hacker News "Show HN", QuantLib mailing list; ask 1–2 reviewers to open issues; apply for **OpenSSF Best Practices Badge** (self-certified, free) | free, 30–60 min of posting |
| **Team** | Add collaborators in GitHub → Settings → Collaborators (they get write access) | free |
| **Users** | Share the link (LinkedIn / X / WhatsApp groups / dev.to post); publish to npm (B1) so `npm i finlab` works; optional Product Hunt launch | free |

## 4. Order of work (fastest path to L5)

1. **Day 1 (me, no input):** Monte Carlo + optimizer + keyless intraday + US/UK tax + CodeQL/Scorecard/Dependabot + v1.0.0 release. → L5 on 4 of 5 axes except *external* audit/users.
2. **Day 1 (you, 2 min):** Finnhub key in env (real-time quotes) + npm login (`npm publish`).
3. **Week 1 (you, 1 h):** OpenSSF badge + 3 community posts + 1–2 reviewers' issues → *third-party audit*.
4. **Ongoing:** users/stars/collaborators; reviews answered; quarterly re-verify tax tables and free API limits.

## 5. Honest level after step 1 (if done)

| Dimension | Now | After step 1 | After step 3 |
|---|---|---|---|
| Math coverage | 9 | **9.5** (optimizer, MC) | 9.5 |
| Verification | 9 | **9.5** (numpy/scipy audit) | **10** (external review) |
| Live data | 8 | **9** (intraday + real-time key) | 9 |
| Tax | 8 (India) | **9** (India + US + UK) | 9 |
| Docs/CI | 8.5 | 9 | 9 |
| Adoption | 2 | 2–3 (npm + release) | **6–7** (users, badge) |

## Sources (checked 25 Dec 2026)

- cors.dev/guides/free-stock-api (Oct 2026): Alpha Vantage 25/day (EOD only), Twelve Data 8/min & 800/day, Finnhub 60/min real-time US quotes.
- twelvedata.com/stocks: free Basic — 800 req/day, 1-min to 1-month intervals, real-time US, no card.
- younesa.com/learn/free-vs-paid-stock-data-apis (4 Dec 2026): FMP 250/day, EODHD 20/day, Tiingo 50/h 1,000/day, Finnhub 50 WS symbols.
- stashgamma.com/stock-market-api-comparison (3 Dec 2026): Alpaca free (200 calls/min, 30 WS symbols, 2016 history minus 15 min, IEX real-time); Massive 5/min, 2y, minute aggregates.
- Live probes on this PC: Binance `klines?interval=1m` 200 OK; CoinGecko `coins/bitcoin/ohlc?days=1` 200 OK; Yahoo `v8/finance/chart/AAPL?interval=1m` 200 OK; stooq 403 (blocked).
