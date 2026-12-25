#!/usr/bin/env node
'use strict';
/**
 * finlab micro-benchmark — ops/sec of the hot commands (zero deps, pure CPU).
 * Usage: node bench/bench.js [iterations]   (default 20000 per command, auto-tuned)
 */
const E = require('../src/engine.js');

const cases = [
  ['sip', { monthly: 10000, rate: 12, years: 10 }],
  ['sip (40y)', { monthly: 10000, rate: 12, years: 40 }],
  ['goal-stepup-sip', { target: 10000000, rate: 12, years: 15, stepUpPct: 10 }],
  ['emi', { principal: 1000000, rate: 8.5, years: 20 }],
  ['amortize', { principal: 1000000, rate: 8.5, years: 20 }],
  ['flat-rate', { principal: 500000, flatRate: 9, years: 5 }],
  ['retirement', { currentAge: 30, retireAge: 60, lifeExpectancy: 85, monthlyExpenseNow: 80000, existingCorpus: 1000000, monthlySip: 20000 }],
  ['tax (new)', { income: 2000000, regime: 'new', salaried: true }],
  ['tax-both', { income: 1500000, salaried: true, deductions: { sec80C: 150000, sec80D: 25000 } }],
  ['xirr', { cashflows: [{ date: '2020-01-01', amount: -100000 }, { date: '2022-06-01', amount: -50000 }, { date: '2025-01-01', amount: 200000 }] }],
  ['npv-irr', { cashflows: [-100000, 30000, 40000, 40000, 40000], rate: 10 }],
  ['dcf', { fcf0: 1000, wacc: 10, growth: 8, years: 5, terminalGrowth: 4, netDebt: 2000, shares: 500 }],
  ['bond', { face: 1000, coupon: 7, years: 10, ytm: 8, freq: 2 }],
  ['option-bs', { spot: 100, strike: 100, rate: 6, vol: 25, years: 1, type: 'call' }],
  ['metrics (252)', { returns: Array.from({ length: 252 }, (_, i) => Math.sin(i) * 2), periodsPerYear: 252, rf: 6 }],
  ['var (252)', { returns: Array.from({ length: 252 }, (_, i) => Math.sin(i) * 2), periodsPerYear: 252, confidence: 0.95 }],
  ['rent-vs-buy (20y)', { propertyPrice: 10000000, monthlyRent: 30000, horizonYears: 20 }],
];

function bench(fn, input, minMs) {
  // warm-up
  for (let i = 0; i < 50; i++) fn(input);
  let n = 0;
  const t0 = process.hrtime.bigint();
  let elapsed = 0n;
  const limit = BigInt(Math.round(minMs * 1e6));
  while (elapsed < limit) {
    for (let i = 0; i < 25; i++) fn(input);
    n += 25;
    elapsed = process.hrtime.bigint() - t0;
  }
  const sec = Number(elapsed) / 1e9;
  return { n, sec, ops: n / sec, us: (sec / n) * 1e6 };
}

const minMs = Number(process.argv[2]) || 150;
console.log(`finlab bench — engine ${E.VERSION}, node ${process.version}, ${new Date().toISOString()}\n`);
console.log(`${'command'.padEnd(20)} ${'ops/sec'.padStart(12)} ${'µs/op'.padStart(10)}`);
console.log('-'.repeat(46));
const rows = [];
for (const [name, input] of cases) {
  const fn = E.COMMANDS[name.replace(/ \(.*\)$/, '')] || E.sip;
  const r = bench(fn, input, minMs);
  rows.push({ name, ops: Math.round(r.ops), us: Number(r.us.toFixed(2)) });
  console.log(`${name.padEnd(20)} ${String(Math.round(r.ops)).padStart(12)} ${r.us.toFixed(2).padStart(10)}`);
}
const totalOps = rows.reduce((s, r) => s + r.ops, 0);
console.log('-'.repeat(46));
console.log(`total: ${totalOps.toLocaleString('en-US')} ops/sec across ${rows.length} cases`);
