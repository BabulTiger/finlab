# Sources — primary first

Checked 25 Dec 2026 (FY 2026-27 tax rules cross-checked against 5 sources — see
`INDIA-TAX-2026-27.md`). Rates and rules change; re-check before quoting a date-
sensitive number.

## Live research feeds used by `src/research.js`

| Feed | Endpoint | Auth | Used for |
|---|---|---|---|
| SEC EDGAR company facts (XBRL) | `https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json` | none (descriptive User-Agent required) | `research.company`, `research.brief` |
| SEC EDGAR submissions | `https://data.sec.gov/submissions/CIK##########.json` | none | recent filings, SIC, exchanges |
| SEC ticker map | `https://www.sec.gov/files/company_tickers.json` | none | ticker → CIK |
| World Bank Indicators API v2 | `https://api.worldbank.org/v2/country/{iso3}/indicator/{code}?format=json` | none | `research.macro` |
| FRED series CSV | `https://fred.stlouisfed.org/graph/fredgraph.csv?id={series}` | none | `research.fred` |
| Frankfurter (ECB reference rates) | `https://api.frankfurter.app/latest?from={base}` | none | `research.fx` |
| CoinGecko simple price | `https://api.coingecko.com/api/v3/simple/price` | none | `research.crypto` |
| Crossref REST API | `https://api.crossref.org/works?query=…` | none | `research.papers` |
| arXiv Atom API | `https://export.arxiv.org/api/query?search_query=…` | none | `research.papers --source arxiv` |
| GLEIF LEI API | `https://api.gleif.org/api/v1/lei-records?filter[fulltext]=…` | none | `research.entity` |

API documentation checked: SEC EDGAR APIs page (`sec.gov/search-filings/edgar-application-programming-interfaces`),
World Bank API docs (`datahelpdesk.worldbank.org`), FRED API docs (`fred.stlouisfed.org/docs/api/fred/`),
Crossref REST API doc repository (`github.com/Crossref/rest-api-doc`), arXiv API (`info.arxiv.org/help/api`),
GLEIF API docs (`gleif.org/en/about-lei/api-for-leis`), OpenAlex docs (`docs.openalex.org`) — see the research corpus
(`research/REPORT.md`).

## Tax and law (India)

| Fact | Source | URL |
|---|---|---|
| Slabs FY 2026-27: unchanged from FY 2025-26 (Finance Act 2026); Income-tax Act 2025 from 1 Apr 2026 | TaxGuru calculator (27 Nov 2026) + Business Today (1 Feb 2026) + Oquilia correction (16 Jul 2026) + Priyanka PF (10 Jul 2026) + Univest (16 Dec 2026) | see `india-tax-2026-27.md` for the 5 URLs |
| Slabs FY 2025-26, 87A, surcharge, cess | Income Tax Department | https://incometaxindia.gov.in/Charts%20%20Tables/TAX%20RATES.htm |
| Budget 2025 changes, ₹12L / ₹60,000 rebate | PIB press release 2098406 (1 Feb 2025) | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2098406 |
| e-filing portal, regime comparison | Income Tax Department | https://www.incometax.gov.in |
| CGST/SGST/IGST rates | CBIC | https://cbic-gst.gov.in |
| PPF/NSC/KVP/SCSS rates (quarterly) | Dept of Economic Affairs, small savings | https://www.nsiindia.gov.in |
| Gratuity formula & ₹20L exemption (Payment of Gratuity Act) | Ministry of Labour & Employment | https://labour.gov.in |

## Money, markets, macro

| Fact | Source | URL |
|---|---|---|
| Policy repo rate, inflation target | RBI | https://www.rbi.org.in |
| Mutual fund NAV, AUM, TER | AMFI | https://www.amfiindia.com |
| Stock price, filings, corporate actions | NSE / BSE | https://www.nseindia.com , https://www.bseindia.com |
| SEBI regulations, RIA rules | SEBI | https://www.sebi.gov.in |
| EPF interest rate, EPS | EPFO | https://www.epfindia.gov.in |
| US filings, XBRL facts | SEC EDGAR | https://data.sec.gov/api/xbrl/companyfacts |
| US macro series | FRED | https://fred.stlouisfed.org |
| GDP, CPI, IIP | MoSPI | https://www.mospi.gov.in |

## Secondary (for context and cross-check only)

Reuters, Bloomberg, CNBC-TV18, Mint, Business Standard, The Ken, S&P Global,
McKinsey Global Institute, CRISIL, ICRA.

## Rules for using a source

1. Name the exact page, not the homepage.
2. Record the date of the data, not only the date you read it.
3. Prefer the PDF/table over a news summary of it.
4. Two sources for every external number, at least one primary.
5. If the two disagree, show both and say which one you trust and why.
