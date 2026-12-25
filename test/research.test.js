'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/research.js');

test('parseTickerMap normalises tickers and zero-pads CIK', () => {
  const map = R.parseTickerMap({ '0': { cik_str: 320193, ticker: 'aapl', title: 'Apple Inc.' }, '1': { cik_str: 789019, ticker: 'MSFT', title: 'Microsoft' } });
  assert.deepEqual(map.AAPL, { cik: '0000320193', title: 'Apple Inc.' });
  assert.equal(map.MSFT.cik, '0000789019');
});

test('parseWorldBank extracts latest non-null observation', () => {
  const json = [
    { page: 1, pages: 1, per_page: 5, total: 3 },
    [
      { country: { value: 'India' }, countryiso3code: 'IND', indicator: { id: 'SP.POP.TOTL', value: 'Population, total' }, date: '2023', value: 1417173173 },
      { country: { value: 'India' }, countryiso3code: 'IND', indicator: { id: 'SP.POP.TOTL', value: 'Population, total' }, date: '2024', value: null },
    ],
  ];
  const p = R.parseWorldBank(json);
  assert.equal(p.latest.date, '2023');
  assert.equal(p.latest.value, 1417173173);
  assert.equal(p.rows.length, 2);
  assert.equal(p.meta.total, 3);
});

test('parseFredCsv handles missing values (.) and finds latest', () => {
  const p = R.parseFredCsv('observation_date,GDP\n2024-01-01,28000.1\n2024-04-01,.\n2024-07-01,29000.5\n');
  assert.deepEqual(p.header, ['observation_date', 'GDP']);
  assert.equal(p.observations.length, 3);
  assert.equal(p.observations[1].value, null);
  assert.deepEqual(p.latest, { date: '2024-07-01', value: 29000.5 });
});

test('parseFrankfurter & parseCoinGecko', () => {
  const f = R.parseFrankfurter({ base: 'USD', date: '2026-12-24', rates: { INR: 88.2, EUR: 0.92 } });
  assert.equal(f.rates.INR, 88.2);
  const c = R.parseCoinGecko({ bitcoin: { usd: 50000, eur: 46000, inr: 4400000, last_updated_at: 1798130893 } });
  assert.equal(c[0].id, 'bitcoin');
  assert.equal(c[0].inr, 4400000);
  assert.match(c[0].lastUpdatedAt, /^2026-/);
});

test('parseCrossref maps items', () => {
  const items = R.parseCrossref({ message: { items: [{ DOI: '10.1/x', title: ['A paper'], URL: 'https://doi.org/10.1/x', issued: { 'date-parts': [[2024]] }, author: [{ given: 'A', family: 'B' }], 'is-referenced-by-count': 7 }] } });
  assert.equal(items[0].doi, '10.1/x');
  assert.equal(items[0].year, 2024);
  assert.equal(items[0].citations, 7);
  assert.deepEqual(items[0].authors, ['A B']);
});

test('parseArxivXml parses entries', () => {
  const xml = `<feed><entry><id>http://arxiv.org/abs/1234.5678</id><updated>2024-01-02T00:00:00Z</updated><published>2024-01-01T00:00:00Z</published><title>  Valuation   and DCF </title><summary> We study NPV. </summary><author><name>Jane Doe</name></author><author><name>John Roe</name></author></entry></feed>`;
  const e = R.parseArxivXml(xml);
  assert.equal(e.length, 1);
  assert.equal(e[0].title, 'Valuation and DCF');
  assert.equal(e[0].published, '2024-01-01');
  assert.deepEqual(e[0].authors, ['Jane Doe', 'John Roe']);
});

test('parseGleif maps entities', () => {
  const out = R.parseGleif({ data: [{ attributes: { lei: 'X', registration: { status: 'ISSUED', initialRegistrationDate: '2015-01-01' }, entity: { legalName: { name: 'ACME' }, jurisdiction: 'IN', legalForm: { id: 'ABC_XYZ' }, legalAddress: { city: 'Mumbai', country: 'IN' } } } }] });
  assert.equal(out[0].name, 'ACME');
  assert.equal(out[0].legalForm, 'ABC:XYZ');
  assert.equal(out[0].city, 'Mumbai');
});

test('parseCompanyFacts picks latest 10-K annual facts', () => {
  const facts = {
    cik: 320193, entityName: 'Apple Inc.',
    facts: { 'us-gaap': {
      RevenueFromContractWithCustomerExcludingAssessedTax: { label: 'Revenue', units: { USD: [
        { form: '10-K', fp: 'FY', fy: 2023, end: '2023-09-30', filed: '2023-11-03', val: 383285 },
        { form: '10-K', fp: 'FY', fy: 2024, end: '2024-09-28', filed: '2024-11-01', val: 391035 },
        { form: '10-Q', fp: 'Q1', fy: 2025, end: '2024-12-28', filed: '2025-01-31', val: 124300 },
      ] } },
      NetIncomeLoss: { label: 'Net income', units: { USD: [
        { form: '10-K', fp: 'FY', fy: 2024, end: '2024-09-28', filed: '2024-11-01', val: 93736 },
      ] } },
    } },
  };
  const p = R.parseCompanyFacts(facts, null);
  assert.equal(p.facts.revenue.value, 391035);
  assert.equal(p.facts.revenue.fy, 2024);
  assert.equal(p.facts.netIncome.value, 93736);
  assert.equal(p.facts.revenue.tag, 'RevenueFromContractWithCustomerExcludingAssessedTax');
  assert.equal(p.facts.assets, null);
  // latestRevenue uses any recent filing (quarterly accepted)
  assert.equal(p.facts.latestRevenue.end, '2024-12-28');
});

test('live smoke (set FINLAB_LIVE=1 to run against the network)', { skip: process.env.FINLAB_LIVE !== '1' }, async () => {
  const fx = await R.fx('USD');
  assert.ok(fx.rates && Object.keys(fx.rates).length > 5);
  const wb = await R.macro('IND', 'SP.POP.TOTL');
  assert.ok(wb.latest && wb.latest.value > 0);
});
