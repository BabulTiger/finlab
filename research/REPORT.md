# Research base — 3,379 fetched pages

finlab's formulas, constants, tax tables and API contracts were cross-checked against a crawled
corpus of **3,379 successfully fetched pages** (of 3,414 URLs attempted — 99.0% OK) collected on
**25 December 2026** with the WebHarvest parallel fetcher (v2.3.0, crash-safe/resumable).

| Metric | Value |
|---|---|
| URLs attempted | 3,414 |
| Pages fetched OK | **3,379** |
| Failed / unreachable | 35 (404s, timeouts, dead hosts — listed below) |
| Extracted words | **16.67 million** |
| Stored bytes | 402 MB |
| Chunks (jobs) | 23 × 150 URLs, all completed, 0 pending after retry |
| Hosts | 33 |

Raw archive (text + per-page JSON) lives outside this repo (≈400 MB); a compact `corpus-stats.json`
with the per-job counts is included next to this file.

## What was collected

**1. DBpedia (encyclopaedia layer) — 3,333 of 3,350 OK.** Reference pages for the concepts behind
every command. Seeds were 100 core finance articles (Finance, Financial economics, Corporate finance,
Personal finance, Valuation, Discounted cash flow, Net present value, IRR, Time value of money,
Compound interest, Annuity, Modern portfolio theory, CAPM, Beta, Sharpe ratio, Black–Scholes model,
Option, Derivative, Bond valuation, Yield to maturity, Duration, Convexity, Credit risk, Value at
risk, Hedge fund, Private equity, Mutual fund, ETF, Financial statement, Balance sheet, Income
statement, Cash flow statement, Financial ratio, Accounting, Taxation in India, Income tax in India,
GST (India), RBI, SEBI, NPS, PPF, EPFO, Insurance in India, Econometrics, Macroeconomics, Monetary
policy, Inflation, CPI, GDP, PPP, Volatility, Real options, Monte Carlo option pricing, M&A, Capital
structure, Cost of capital, WACC, DDM, EBITDA, FCF, ROIC, ROE, D/E, Current ratio, Quick ratio,
Interest coverage, Cryptocurrency, Central bank, Systemic risk, Diversification, …) followed through
`dbo:wikiPageWikiLink`, plus 34 finance/economics categories
(`Category:Finance`, `Category:Financial_economics`, `Category:Corporate_finance`,
`Category:Personal_finance`, `Category:Valuation_(finance)`, `Category:Derivatives_(finance)`,
`Category:Options_(finance)`, `Category:Bonds_(finance)`, `Category:Taxation_in_India`,
`Category:Banking_in_India`, `Category:Mathematical_finance`, `Category:Portfolio_theories`,
`Category:Economics_of_India`, …). After de-duplication 7,396 candidates were found and a
deterministic slice of 3,350 was fetched.

**2. Official docs and regulator pages — 46 of 64 OK.** numpy-financial API pages (fv, pv, npv, irr,
mirr, nper, pmt, ipmt, ppmt, rate), Excel financial-function references (exceljet: pmt, npv, irr,
xirr, fv, pv, rate, nper, duration, yield, sln, db, effect, nominal, xnpv), OpenAlex docs, Crossref
REST API docs, FRED API docs, World Bank Indicators API docs, SEC EDGAR API pages + live JSON
endpoints, incometaxindia.gov.in, RBI, SEBI, EPFO, NPS, NSI (small savings), AMFI, NSE, BSE, PIB,
MoSPI, BIS, IMF data, OECD data, Eurostat, investor.gov compound-interest calculator,
TreasuryDirect, Federal Reserve data, BLS CPI, NerdWallet/Bankrate reference calculators.
Failed (19): bot-blocked or dead — e.g. `prosperity.investopedia.com` (dead), `www.nsiindia.gov.in`
(TLS chain), `www.npsindia.gov.in` (connection refused), several FRED doc pages (timeout).

## How it was harvested (and why it matters)

- `webharvest_urls` (WebHarvest v2.3.0): 5 concurrent fetches, 5 per host, 25 s timeout, 420 s
  deadline per 150-URL chunk; half-open circuit breaker; crash-safe incremental results.
- The orchestrator (`harvest-all.cjs`) is **resumable and detached**: a killed chunk keeps its
  `pages.partial.jsonl` and the next run continues from where it stopped (proved during the run:
  u18/u23 were retried and merged).
- 23 of 23 chunks completed; 2 chunks reported `pending=1` and `pending=5` — 6 URLs that stayed
  unreachable after 3 attempts (timeouts to dbpedia/fred, dead hosts). They are counted as failed,
  not hidden.

## What the corpus was used for

1. **Formula verification** — each calculator's closed form and convention (e.g. SIP = annuity-due,
   RD quarterly compounding closed form, Macaulay/modified duration, Black–Scholes N(d1)/N(d2),
   WACC, Gordon growth) was matched against at least one encyclopaedic source + one tool/docs source.
2. **Tax rules (India FY 2026-27)** — cross-checked against 5 independent sources (see
   `docs/SOURCES.md`): slabs unchanged from FY 2025-26 after Finance Act 2026, ₹60,000 87A rebate,
   ₹75,000 standard deduction, new Income-tax Act 2025 effective 1 Apr 2026.
3. **API contracts** — SEC EDGAR XBRL `companyfacts`/`submissions` shapes (tag names, `units`,
   `form`/`fp`/`fy`, `end`/`filed`), World Bank v2 `[meta, rows]` envelope, FRED CSV header/missing `.`,
   Frankfurter `{base,date,rates}`, Crossref `message.items`, arXiv Atom entries, GLEIF JSON:API.
   The "latest 10-K across all candidate tags" bug in SEC facts was found live and fixed.
4. **Benchmarking the engine** — the `bench/bench.js` numbers in the README were produced on this
   machine (Node 24.18, Windows) after the build.

## Sources list (hosts, 33)

api.crossref.org · data.oecd.org · data.sec.gov · datahelpdesk.worldbank.org · dbpedia.org ·
docs.openalex.org · ec.europa.eu · en.wikipedia.org · exceljet.net · fred.stlouisfed.org ·
github.com · numpy.org · prosperity.investopedia.com · www.amfiindia.com · www.bankrate.com ·
www.bis.org · www.bls.gov · www.bseindia.com · www.epfindia.gov.in · www.federalreserve.gov ·
www.imf.org · www.incometaxindia.gov.in · www.investor.gov · www.mospi.gov.in · www.nerdwallet.com ·
www.npsindia.gov.in · www.nseindia.com · www.nsiindia.gov.in · www.pib.gov.in · www.rbi.org.in ·
www.sebi.gov.in · www.sec.gov · www.treasurydirect.gov

## Limits

- Encyclopaedia pages describe concepts; they are not a substitute for the statute text. Tax answers
  therefore cite the 5 FY 2026-27 sources directly and carry the FY + regime in the output note.
- The research is **as of 25 Dec 2026**; rates, rules and APIs change — re-verify before quoting.
- Research feeds used by `research.*` are keyless public endpoints and subject to their upstream
  rate limits (handled with `FetchError`, retries and clear messages).
