'use strict';
/**
 * finlab research — keyless live data fetchers with pure parsers.
 * Sources: SEC EDGAR (company facts, submissions, ticker map), World Bank, FRED (FRED CSV),
 * ECB FX (Frankfurter), CoinGecko, Crossref, arXiv, GLEIF.
 *
 * Every fetcher returns { ...data, source: {name, url, fetchedAt} } so an answer can cite exactly
 * where the number came from. Parsers are exported for offline tests.
 */
const VERSION = '1.0.0';
const UA = 'finlab/1.0.0 open-source research tool contact finlab@example.com';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const clip = (s, n = 300) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

class FetchError extends Error {
  constructor(message, status, url) {
    super(message);
    this.name = 'FetchError';
    this.status = status;
    this.url = url;
  }
}

async function http(url, { headers = {}, timeoutMs = 20000, retries = 1, as = 'json' } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json, text/csv, text/plain, */*;q=0.8', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if (!res.ok) {
        const err = new FetchError(`HTTP ${res.status} from ${new URL(url).host}`, res.status, url);
        if (res.status === 429 || res.status >= 500) { lastErr = err; if (attempt < retries) { await sleep(700 * (attempt + 1)); continue; } }
        throw err;
      }
      return as === 'json' ? await res.json() : await res.text();
    } catch (e) {
      lastErr = e;
      if (attempt < retries && (e.name === 'TimeoutError' || e.name === 'AbortError' || /fetch failed/i.test(String(e.message)))) {
        await sleep(700 * (attempt + 1));
        continue;
      }
      throw e;
    }
  }
  throw lastErr;
}

const stamp = (name, url) => ({ name, url, fetchedAt: new Date().toISOString() });

/* ------------------------------------------------------------------ SEC EDGAR */

function normCik(x) {
  const digits = String(x).replace(/\D/g, '');
  if (!digits) throw new Error(`invalid CIK: ${x}`);
  return digits.padStart(10, '0');
}

function parseTickerMap(json) {
  const out = {};
  for (const k of Object.keys(json || {})) {
    const row = json[k];
    if (row && row.ticker && row.cik_str != null) out[String(row.ticker).toUpperCase()] = { cik: normCik(row.cik_str), title: row.title || '' };
  }
  return out;
}

let _tickers = null;
async function loadTickerMap() {
  if (_tickers) return _tickers;
  const json = await http('https://www.sec.gov/files/company_tickers.json', { headers: { Accept: 'application/json' }, timeoutMs: 25000 });
  _tickers = parseTickerMap(json);
  return _tickers;
}

function nodesForTag(facts, tag) {
  const out = [];
  for (const ns of ['us-gaap', 'dei', 'ifrs-full']) {
    const node = facts && facts[ns] ? facts[ns][tag] : null;
    if (node) out.push(node);
  }
  return out;
}

/** Latest annual (10-K / FY) fact across ALL candidate tags: the most recent period wins, not the first tag. */
function latestAnnual(facts, tags, unit = 'USD') {
  let best = null;
  for (const tag of tags) {
    for (const node of nodesForTag(facts, tag)) {
      const units = node.units && node.units[unit] ? node.units[unit] : null;
      if (!units) continue;
      for (const v of units) {
        if (v.form !== '10-K' || v.fp !== 'FY' || v.val == null || !v.end) continue;
        const cand = { tag, label: node.label || tag, value: v.val, unit, fy: v.fy ?? null, fp: v.fp, form: v.form, end: v.end, filed: v.filed, frame: v.frame || null };
        if (!best || cand.end > best.end || (cand.end === best.end && String(cand.filed || '') > String(best.filed || ''))) best = cand;
      }
    }
  }
  return best;
}

/** Most recent reported value (any form — 10-Q included) across the candidate tags. */
function latestAny(facts, tags, unit = 'USD') {
  let best = null;
  for (const tag of tags) {
    for (const node of nodesForTag(facts, tag)) {
      const units = node.units && node.units[unit] ? node.units[unit] : null;
      if (!units) continue;
      for (const v of units) {
        if (v.val == null || !v.end) continue;
        const cand = { tag, label: node.label || tag, value: v.val, unit, fy: v.fy ?? null, fp: v.fp, form: v.form, end: v.end, filed: v.filed, frame: v.frame || null };
        if (!best || cand.end > best.end || (cand.end === best.end && String(cand.filed || '') > String(best.filed || ''))) best = cand;
      }
    }
  }
  return best;
}

function parseCompanyFacts(json, tickerMap) {
  const us = (json && json.facts && json.facts['us-gaap']) || {};
  const deps = (json && json.facts && json.facts.dei) || {};
  const sharesOut = latestAny(json.facts, ['EntityCommonStockSharesOutstanding'], 'shares');
  const tags = (list, unit) => latestAnnual(json.facts, list, unit);
  const facts = {
    revenue: tags(['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'], 'USD'),
    netIncome: tags(['NetIncomeLoss', 'ProfitLoss'], 'USD'),
    operatingIncome: tags(['OperatingIncomeLoss'], 'USD'),
    assets: tags(['Assets'], 'USD'),
    liabilities: tags(['Liabilities'], 'USD'),
    equity: tags(['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'], 'USD'),
    cash: tags(['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'], 'USD'),
    epsDiluted: tags(['EarningsPerShareDiluted', 'EarningsPerShareBasic'], 'USD/shares'),
    longTermDebt: latestAny(json.facts, ['LongTermDebtNoncurrent', 'LongTermDebt'], 'USD'),
    sharesOutstanding: sharesOut,
    latestRevenue: latestAny(json.facts, ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet'], 'USD'),
  };
  return {
    cik: json.cik, entityName: json.entityName, factsCount: Object.keys(us).length,
    ticker: tickerMap && tickerMap[String(json.entityName || '').toUpperCase()] ? tickerMap[String(json.entityName || '').toUpperCase()].ticker : null,
    facts,
  };
}

async function company(identifier) {
  if (!identifier) throw new Error('company(identifier): give a ticker (AAPL) or a CIK (0000320193)');
  const raw = String(identifier).trim();
  let cik, ticker = null, name = null;
  if (/^\d{1,10}$/.test(raw)) cik = normCik(raw);
  else {
    const map = await loadTickerMap();
    const hit = map[raw.toUpperCase()];
    if (!hit) throw new Error(`ticker not found in SEC company_tickers.json: ${raw} (pass a CIK number instead)`);
    cik = hit.cik; ticker = raw.toUpperCase(); name = hit.title;
  }
  const subUrl = `https://data.sec.gov/submissions/CIK${cik}.json`;
  const factsUrl = `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`;
  const [subs, factsJson] = await Promise.all([
    http(subUrl, { timeoutMs: 25000 }),
    http(factsUrl, { timeoutMs: 40000 }),
  ]);
  const f = parseCompanyFacts(factsJson, null);
  const recent = (subs.filings && subs.filings.recent) || {};
  const forms = recent.form || [];
  const filings = [];
  for (let i = 0; i < Math.min(forms.length, 60); i++) {
    if (forms[i] === '10-K' || forms[i] === '10-Q' || forms[i] === '8-K') {
      filings.push({ form: forms[i], filed: recent.filingDate?.[i], period: recent.reportDate?.[i], accession: recent.accessionNumber?.[i], document: recent.primaryDocument?.[i], url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${String(recent.accessionNumber?.[i] || '').replace(/-/g, '')}/${recent.primaryDocument?.[i] || ''}` });
      if (filings.length >= 8) break;
    }
  }
  return {
    query: raw, ticker: ticker || (subs.tickers && subs.tickers[0]) || null, cik,
    entityName: factsJson.entityName || subs.name,
    sic: subs.sic, sicDescription: subs.sicDescription, exchanges: subs.exchanges, fiscalYearEnd: subs.fiscalYearEnd,
    facts: f.facts,
    recentFilings: filings,
    sources: [stamp('SEC submissions', subUrl), stamp('SEC companyfacts (XBRL)', factsUrl)],
  };
}

/* ------------------------------------------------------------------ World Bank */

function parseWorldBank(json) {
  if (!Array.isArray(json) || json.length < 2) return { meta: null, rows: [], latest: null };
  const meta = json[0] || {};
  const rows = (json[1] || []).map((r) => ({
    country: r.country && r.country.value, iso3: r.countryiso3code, indicator: r.indicator && r.indicator.value, indicatorId: r.indicator && r.indicator.id,
    date: r.date, value: r.value,
  }));
  const latest = rows.filter((r) => r.value != null).sort((a, b) => Number(b.date) - Number(a.date))[0] || null;
  return { meta: { page: meta.page, pages: meta.pages, perPage: meta.per_page, total: meta.total, lastUpdated: meta.lastupdated }, rows, latest };
}

async function macro(country, indicator, { years = 15 } = {}) {
  if (!country || !indicator) throw new Error('macro(country, indicator): e.g. macro("IND", "SP.POP.TOTL")');
  const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(country)}/indicator/${encodeURIComponent(indicator)}?format=json&per_page=${Math.max(1, Math.min(100, years))}`;
  const json = await http(url);
  const p = parseWorldBank(json);
  return { country, indicator, latest: p.latest, series: p.rows.filter((r) => r.value != null), meta: p.meta, source: stamp('World Bank Indicators API', url) };
}

/* ------------------------------------------------------------------ FRED */

function parseFredCsv(text) {
  const lines = String(text || '').trim().split(/\r?\n/);
  if (lines.length < 2) return { header: [], observations: [], latest: null };
  const header = lines[0].split(',');
  const observations = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',');
    const date = parts[0];
    const raw = parts[1];
    const value = raw === '.' || raw === '' || raw == null ? null : Number(raw);
    observations.push({ date, value: Number.isFinite(value) ? value : null });
  }
  const valid = observations.filter((o) => o.value != null);
  return { header, observations, latest: valid.length ? valid[valid.length - 1] : null };
}

async function fred(seriesId, { last = 12 } = {}) {
  if (!seriesId) throw new Error('fred(seriesId): e.g. fred("GDP")');
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`;
  const csv = await http(url, { as: 'text', timeoutMs: 25000 });
  const p = parseFredCsv(csv);
  return { series: String(seriesId).toUpperCase(), latest: p.latest, observations: p.observations.slice(-last), count: p.observations.length, source: stamp('FRED (St. Louis Fed) CSV', url) };
}

/* ------------------------------------------------------------------ FX / crypto */

function parseFrankfurter(json) {
  return { base: json.base, date: json.date, rates: json.rates || {} };
}

async function fx(base = 'USD') {
  const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(String(base).toUpperCase())}`;
  const json = await http(url);
  const p = parseFrankfurter(json);
  return { base: p.base, date: p.date, rates: p.rates, source: stamp('Frankfurter (ECB reference rates)', url) };
}

function parseCoinGecko(json) {
  return Object.keys(json || {}).map((id) => {
    const d = json[id];
    return { id, usd: d.usd ?? null, eur: d.eur ?? null, inr: d.inr ?? null, lastUpdatedAt: d.last_updated_at ? new Date(d.last_updated_at * 1000).toISOString() : null };
  });
}

async function crypto(ids) {
  const list = Array.isArray(ids) ? ids.join(',') : String(ids || 'bitcoin');
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(list)}&vs_currencies=usd,eur,inr&include_last_updated_at=true`;
  const json = await http(url);
  return { ids: list, prices: parseCoinGecko(json), source: stamp('CoinGecko simple price', url) };
}

/* ------------------------------------------------------------------ papers */

function parseArxivXml(xml) {
  const out = [];
  const entries = String(xml || '').split(/<entry[>\s]/).slice(1);
  for (const e of entries) {
    const pick = (tag) => {
      const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(e);
      return m ? m[1].replace(/\s+/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim() : '';
    };
    out.push({ id: pick('id'), title: pick('title'), summary: pick('summary'), published: pick('published').slice(0, 10), updated: pick('updated').slice(0, 10), authors: [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => m[1].trim()).slice(0, 6) });
  }
  return out;
}

function parseCrossref(json) {
  const items = (json && json.message && json.message.items) || [];
  return items.map((x) => ({
    doi: x.DOI || null, title: clip((x.title || [''])[0], 240), url: x.URL || null,
    year: (x.issued && x.issued['date-parts'] && x.issued['date-parts'][0] && x.issued['date-parts'][0][0]) || null,
    container: (x['container-title'] || [''])[0] || null,
    authors: (x.author || []).slice(0, 5).map((a) => `${a.given || ''} ${a.family || ''}`.trim()),
    abstract: x.abstract ? clip(String(x.abstract).replace(/<[^>]+>/g, ' '), 400) : null,
    citations: x['is-referenced-by-count'] ?? null,
  }));
}

async function papers(query, { source = 'crossref', limit = 5 } = {}) {
  if (!query) throw new Error('papers(query, {source: crossref|arxiv})');
  const n = Math.max(1, Math.min(20, Number(limit) || 5));
  if (source === 'arxiv') {
    const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&max_results=${n}`;
    const xml = await http(url, { as: 'text' });
    return { query, sourceName: 'arXiv', count: parseArxivXml(xml).length, items: parseArxivXml(xml), source: stamp('arXiv API', url) };
  }
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${n}&select=DOI,title,author,issued,container-title,abstract,URL,is-referenced-by-count`;
  const json = await http(url);
  const items = parseCrossref(json);
  return { query, sourceName: 'Crossref', count: items.length, items, source: stamp('Crossref REST API', url) };
}

/* ------------------------------------------------------------------ GLEIF */

function parseGleif(json) {
  return ((json && json.data) || []).map((r) => {
    const a = r.attributes || {};
    const e = a.entity || {};
    return {
      lei: a.lei, name: e.legalName ? e.legalName.name : null, status: a.registration ? a.registration.status : null,
      jurisdiction: e.jurisdiction || null, legalForm: e.legalForm ? String(e.legalForm.id || '').replace('_', ':') : null,
      city: e.legalAddress ? e.legalAddress.city : null, country: e.legalAddress ? e.legalAddress.country : null,
      registrationDate: a.registration ? a.registration.initialRegistrationDate : null,
    };
  });
}

async function entity(name, { limit = 5 } = {}) {
  if (!name) throw new Error('entity(name): e.g. entity("Tata Steel")');
  const url = `https://api.gleif.org/api/v1/lei-records?filter[fulltext]=${encodeURIComponent(name)}&page[size]=${Math.max(1, Math.min(20, limit))}`;
  const json = await http(url);
  return { query: name, entities: parseGleif(json), source: stamp('GLEIF LEI API', url) };
}

/* ------------------------------------------------------------------ brief */

/** One-call research brief for a listed company: SEC facts + filings + USD FX rates. */
async function brief(ticker) {
  const c = await company(ticker);
  const rates = await fx('USD');
  return {
    ticker: c.ticker, cik: c.cik, entityName: c.entityName, sicDescription: c.sicDescription, exchanges: c.exchanges, fiscalYearEnd: c.fiscalYearEnd,
    facts: c.facts, recentFilings: c.recentFilings, fx: { date: rates.date, USD: rates.rates },
    sources: [...c.sources, rates.source],
    note: 'SEC XBRL facts are as filed by the company (US GAAP taxonomy). A missing fact means the tag was not filed — it is not zero.',
  };
}

module.exports = {
  VERSION, FetchError,
  company, macro, fred, fx, crypto, papers, entity, brief, loadTickerMap,
  // pure parsers (unit-tested offline)
  parseTickerMap, parseCompanyFacts, parseWorldBank, parseFredCsv, parseFrankfurter, parseCoinGecko, parseArxivXml, parseCrossref, parseGleif,
  _http: http,
};
