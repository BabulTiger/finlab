#!/usr/bin/env node
'use strict';
/**
 * finlab CLI
 *   finlab <command> '<json>'          run a deterministic calculator (56 commands)
 *   finlab list [--json]               list commands
 *   finlab research <sub> ...          live keyless data (company, macro, fred, fx, crypto, papers, entity, brief)
 *   finlab selftest                    run the 190-check self-test
 *   finlab bench                       run the micro-benchmark
 *   finlab version | help
 */
const path = require('path');
const { spawnSync } = require('child_process');
const { engine, research, VERSION, commandNames } = require('../src/index.js');

const GROUPS = {
  'Savings & goals': ['sip', 'stepup-sip', 'goal-sip', 'goal-stepup-sip', 'lumpsum', 'cagr', 'xirr', 'inflation', 'rule72', 'si-ci', 'compare', 'swp', 'swp-corpus', 'ppf', 'epf', 'nps', 'ssy', 'nsc', 'kvp', 'scss', 'fd', 'rd', 'retirement', 'goal-plan', 'budget', 'emergency-fund'],
  'Loans': ['emi', 'amortize', 'prepayment', 'flat-rate', 'loan-eligibility', 'prepay-vs-invest'],
  'Tax & salary (India FY 2026-27)': ['tax', 'tax-both', 'capital-gains', 'hra', 'gst', 'salary', 'gratuity', 'advance-tax'],
  'Business & valuation': ['business', 'breakeven', 'ratios', 'npv-irr', 'xnpv', 'mirr', 'dcf', 'ddm', 'bond', 'option-bs', 'wacc', 'capm'],
  'Markets & property': ['metrics', 'var', 'portfolio', 'rent-vs-buy'],
};

function pad(s, n) { return String(s).length >= n ? String(s) : String(s) + ' '.repeat(n - String(s).length); }
function fmtNum(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v);
  const a = Math.abs(v);
  if (a >= 1e7) return (v / 1e7).toFixed(2) + ' Cr';
  if (a >= 1e5) return (v / 1e5).toFixed(2) + ' L';
  return String(Math.round(v * 100) / 100);
}

function usage() {
  console.log(`finlab ${VERSION} — zero-dependency finance engine + keyless research data

USAGE
  finlab <command> '<json>'            run a calculator        e.g. finlab sip '{"monthly":10000,"rate":12,"years":10}'
  finlab list [--json]                 list all ${commandNames.length} commands
  finlab research <sub> [args]         live data: company | macro | fred | fx | crypto | papers | entity | brief
  finlab selftest                      run the self-test suite (${VERSION})
  finlab bench                         micro-benchmark (ops/sec)
  finlab version | help

OPTIONS (calculators)
  --compact      single-line JSON output
  --out <file>   also write the JSON result to a file

EXAMPLES
  finlab sip '{"monthly":10000,"rate":12,"years":10}'
  finlab tax-both '{"income":1500000,"salaried":true,"deductions":{"sec80C":150000}}'
  finlab option-bs '{"spot":100,"strike":100,"rate":6,"vol":25,"years":1,"type":"call"}'
  finlab research company AAPL
  finlab research macro IND SP.POP.TOTL
  finlab research papers "discounted cash flow" --limit 5

Docs: https://github.com/babultiger/finlab`);
}

function listCommands(asJson) {
  if (asJson) {
    console.log(JSON.stringify({ version: VERSION, count: commandNames.length, commands: commandNames }, null, 2));
    return;
  }
  console.log(`finlab ${VERSION} — ${commandNames.length} commands\n`);
  const seen = new Set();
  for (const [g, list] of Object.entries(GROUPS)) {
    const present = list.filter((c) => commandNames.includes(c));
    present.forEach((c) => seen.add(c));
    if (present.length) console.log(pad(g + ':', 34) + present.join(', '));
  }
  const rest = commandNames.filter((c) => !seen.has(c));
  if (rest.length) console.log(pad('Other:', 34) + rest.join(', '));
}

async function runResearch(argv) {
  const sub = (argv[0] || '').toLowerCase();
  const flags = { json: argv.includes('--json'), limit: null };
  const li = argv.indexOf('--limit');
  if (li >= 0 && argv[li + 1]) flags.limit = Number(argv[li + 1]);
  const args = argv.slice(1).filter((a, i, arr) => !a.startsWith('--') && !(i > 0 && arr[i - 1] === '--limit'));
  const out = (obj, text) => { if (flags.json) console.log(JSON.stringify(obj, null, 2)); else text(obj); };

  switch (sub) {
    case 'company':
    case 'brief': {
      if (!args[0]) throw new Error(`usage: finlab research ${sub} <TICKER|CIK> [--json]`);
      const c = sub === 'brief' ? await research.brief(args[0]) : await research.company(args[0]);
      out(c, (x) => {
        const fmtFact = (f) => {
          if (!f) return '—';
          const v = f.value;
          if (f.unit === 'USD') return v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${v}`;
          if (f.unit === 'shares') return `${(v / 1e6).toFixed(1)}M shares`;
          if (f.unit === 'USD/shares') return `$${Number(v).toFixed(2)}`;
          return String(v);
        };
        console.log(`${x.entityName} (${x.ticker || '-'}) · CIK ${x.cik} · ${x.sicDescription || ''}`);
        console.log(`Exchanges: ${(x.exchanges || []).join(', ')} · FY end: ${x.fiscalYearEnd || '-'}`);
        console.log('\nLatest 10-K facts:');
        for (const [k, f] of Object.entries(x.facts)) {
          if (!f) { console.log(`  ${pad(k, 18)} —`); continue; }
          console.log(`  ${pad(k, 18)} ${pad(fmtFact(f), 20)} FY${f.fy ?? ''} ${f.form} end ${f.end}  [${f.tag}]`);
        }
        console.log('\nRecent filings:');
        for (const fl of x.recentFilings.slice(0, 5)) console.log(`  ${pad(fl.form, 5)} filed ${fl.filed}  ${fl.url}`);
        console.log('\nSources:'); x.sources.forEach((s) => console.log(`  ${s.name}: ${s.url}`));
      });
      return;
    }
    case 'macro': {
      if (!args[0] || !args[1]) throw new Error('usage: finlab research macro <ISO3 country> <indicator> [--json]');
      const m = await research.macro(args[0], args[1]);
      out(m, (x) => {
        console.log(`${x.latest.country} · ${x.latest.indicator} · latest ${x.latest.date}: ${x.latest.value}`);
        console.log('Recent: ' + x.series.slice(0, 8).map((r) => `${r.date}=${Math.round(r.value * 100) / 100}`).join('  '));
        console.log(`Source: ${x.source.url}`);
      });
      return;
    }
    case 'fred': {
      if (!args[0]) throw new Error('usage: finlab research fred <SERIES_ID> [--json]');
      const f = await research.fred(args[0]);
      out(f, (x) => {
        console.log(`FRED ${x.series} · latest ${x.latest.date}: ${x.latest.value}`);
        console.log('Recent: ' + x.observations.map((o) => `${o.date}=${o.value}`).join('  '));
        console.log(`Source: ${x.source.url}`);
      });
      return;
    }
    case 'fx': {
      const f = await research.fx(args[0] || 'USD');
      out(f, (x) => {
        console.log(`1 ${x.base} → (${x.date})`);
        for (const [c, r] of Object.entries(x.rates).slice(0, 20)) console.log(`  ${pad(c, 5)} ${r}`);
        console.log(`Source: ${x.source.url}`);
      });
      return;
    }
    case 'crypto': {
      const c = await research.crypto(args.join(',') || 'bitcoin');
      out(c, (x) => {
        for (const p of x.prices) console.log(`${pad(p.id, 12)} USD ${p.usd}  EUR ${p.eur}  INR ${p.inr}`);
        console.log(`Source: ${x.source.url}`);
      });
      return;
    }
    case 'papers': {
      const q = args.join(' ');
      if (!q) throw new Error('usage: finlab research papers "<query>" [--source arxiv] [--limit 5]');
      const src = argv.includes('--source') ? argv[argv.indexOf('--source') + 1] : 'crossref';
      const p = await research.papers(q, { source: src, limit: flags.limit || 5 });
      out(p, (x) => {
        x.items.forEach((it, i) => {
          console.log(`${i + 1}. ${it.title} (${x.sourceName}${it.year ? ', ' + it.year : ''}, ${it.authors ? it.authors.slice(0, 3).join(', ') : ''})`);
          console.log(`   ${it.doi ? 'https://doi.org/' + it.doi : it.id || it.url || ''}`);
        });
        console.log(`Source: ${x.source.url}`);
      });
      return;
    }
    case 'entity': {
      const name = args.join(' ');
      if (!name) throw new Error('usage: finlab research entity "<company name>" [--json]');
      const e = await research.entity(name, { limit: flags.limit || 5 });
      out(e, (x) => {
        x.entities.forEach((it) => console.log(`${pad(it.lei, 22)} ${it.name} — ${it.city || ''}, ${it.country || ''} (${it.status || ''})`));
        console.log(`Source: ${x.source.url}`);
      });
      return;
    }
    default:
      throw new Error('unknown research subcommand. Use: company | brief | macro | fred | fx | crypto | papers | entity');
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const first = (argv[0] || '').toLowerCase();
  if (!first || first === 'help' || first === '--help' || first === '-h') return usage();
  if (first === 'version' || first === '--version' || first === '-v') return console.log(`finlab ${VERSION}`);
  if (first === 'list' || first === '--list') return listCommands(argv.includes('--json'));
  if (first === 'selftest') {
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'selftest.js')], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  if (first === 'bench') {
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'bench', 'bench.js')], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  if (first === 'research') {
    try { await runResearch(argv.slice(1)); process.exitCode = 0; return; } catch (e) {
      console.error(`finlab research: ${e.message}`);
      process.exitCode = 1; return;
    }
  }
  if (first === '--handshake' || first === 'handshake') { console.log(JSON.stringify(engine.handshake(), null, 2)); return; }

  // calculator command
  const cmd = first;
  if (!Object.prototype.hasOwnProperty.call(engine.COMMANDS, cmd)) {
    console.error(`finlab: unknown command "${cmd}". Run: finlab list`);
    process.exit(2);
  }
  const positional = argv.slice(1).filter((a, i, arr) => !a.startsWith('--') && !(i > 0 && (arr[i - 1] === '--out')));
  const raw = positional[0] || '{}';
  let input;
  try { input = raw.trim().startsWith('{') ? JSON.parse(raw) : JSON.parse(require('fs').readFileSync(raw, 'utf8')); }
  catch (e) { console.error(`finlab: input is not valid JSON (${e.message}). Example: finlab ${cmd} '{"amount":100}'`); process.exit(2); }
  try {
    const res = engine.COMMANDS[cmd](input);
    const compact = argv.includes('--compact');
    const text = JSON.stringify(res, null, compact ? 0 : 2);
    console.log(text);
    const oi = argv.indexOf('--out');
    if (oi >= 0 && argv[oi + 1]) require('fs').writeFileSync(argv[oi + 1], JSON.stringify(res, null, 2));
  } catch (e) {
    console.error(JSON.stringify({ error: e.message, command: cmd }, null, 2));
    process.exit(1);
  }
}

main().catch((e) => { console.error('finlab:', e && e.message ? e.message : e); process.exit(1); });
