#!/usr/bin/env node
'use strict';
/**
 * finlab live research tour — run: node examples/research.js AAPL
 * Needs network. Every call returns its source URL (and throws FetchError on failure — nothing is faked).
 */
const { research } = require('../src/index.js');

(async () => {
  const ticker = process.argv[2] || 'AAPL';
  console.log(`finlab research tour — ${ticker}\n`);

  const c = await research.brief(ticker);
  console.log(`${c.entityName} (${c.ticker}) · CIK ${c.cik} · ${c.sicDescription || ''}`);
  const f = c.facts;
  const show = (name, x) => console.log(`  ${name.padEnd(16)} ${x ? (x.value / 1e9).toFixed(2) + 'B ' + (x.unit === 'USD' ? 'USD' : x.unit) + ` FY${x.fy} (${x.form}, end ${x.end})` : '—'}`);
  show('revenue', f.revenue);
  show('netIncome', f.netIncome);
  show('assets', f.assets);
  show('equity', f.equity);
  console.log('  FX date:', c.fx.date, '| 1 USD =', c.fx.USD.INR, 'INR');

  const wb = await research.macro('IND', 'SP.POP.TOTL');
  console.log(`\nWorld Bank · ${wb.latest.indicator} (${wb.latest.country}) ${wb.latest.date}: ${wb.latest.value.toLocaleString('en-US')}`);

  const fx = await research.fx('USD');
  console.log(`ECB FX ${fx.date}: USD→INR ${fx.rates.INR}, USD→EUR ${fx.rates.EUR}`);

  const p = await research.papers('discounted cash flow valuation', { limit: 3 });
  console.log('\nCrossref top 3:');
  for (const it of p.items) console.log('  -', it.title, it.year ? `(${it.year})` : '', it.doi ? `doi:${it.doi}` : '');

  console.log('\nSources:'); c.sources.forEach((s) => console.log(' ', s.name, '→', s.url));
})().catch((e) => { console.error('research tour failed:', e.message); process.exit(1); });
