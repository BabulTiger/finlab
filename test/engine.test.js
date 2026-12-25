'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { engine, COMMANDS, commandNames, VERSION } = require('../src/index.js');

test('package surface', () => {
  assert.equal(VERSION, '1.0.0');
  assert.equal(typeof engine.sip, 'function');
  assert.ok(commandNames.length >= 56, `expected >= 56 commands, got ${commandNames.length}`);
  assert.equal(commandNames.length, Object.keys(COMMANDS).length);
  const h = engine.handshake();
  assert.equal(h.name, 'finlab');
  assert.equal(h.status, 'OK');
  assert.equal(h.keyless, true);
  assert.equal(h.dependencies, 0);
});

test('every command is callable and returns {command, result, formula}', () => {
  for (const name of commandNames) assert.equal(typeof COMMANDS[name], 'function', name);
  const c = COMMANDS.emi({ principal: 1000000, rate: 8.5, years: 20 });
  assert.equal(c.command, 'emi');
  assert.equal(typeof c.formula, 'string');
  assert.ok(c.result && typeof c.result === 'object');
});

test('golden values — savings', () => {
  const sip = engine.sip({ monthly: 10000, rate: 12, years: 10 });
  assert.equal(sip.result.corpus, 2323390.76);
  assert.equal(sip.result.corpus, sip.closedFormCheck);
  assert.equal(engine.fd({ principal: 100000, rate: 7, years: 5 }).result.maturity, 141477.82);
  assert.equal(engine.cagr({ begin: 100000, end: 250000, years: 5 }).result.cagrPct, 20.1124);
});

test('golden values — loans', () => {
  const e = engine.emi({ principal: 1000000, rate: 8.5, years: 20 });
  assert.equal(e.result.emi, 8678.23);
  const fr = engine.flatRate({ principal: 500000, flatRate: 9, years: 5 });
  assert.ok(fr.result.trueNominalRatePct > 15.5 && fr.result.trueNominalRatePct < 16);
  assert.ok(Math.abs(engine.emi({ principal: 500000, rate: fr.result.trueNominalRatePct, months: 60 }).result.emi - fr.result.flatEmi) < 0.1);
});

test('golden values — India tax FY 2026-27', () => {
  const t = engine.tax({ income: 2000000, regime: 'new', salaried: true });
  assert.equal(t.result.taxableIncome, 1925000);
  assert.equal(t.result.totalTax, 192400);
  assert.equal(engine.tax({ income: 1275000, regime: 'new', salaried: true }).result.totalTax, 0);
  assert.equal(engine.tax({ income: 1300000, regime: 'new', salaried: true }).result.totalTax, 26000);
  const old = engine.tax({ income: 1200000, regime: 'old', salaried: true, deductions: { sec80C: 150000, sec80D: 25000 } });
  assert.equal(old.result.totalTax, 111800);
  const both = engine.taxBoth({ income: 1500000, salaried: true });
  assert.ok(['new', 'old', 'tie'].includes(both.result.cheaperRegime));
});

test('golden values — corporate finance', () => {
  assert.equal(engine.wacc({ equity: 600, debt: 400, costEquity: 14, costDebt: 8, taxRate: 25 }).result.waccPct, 10.8);
  assert.equal(engine.ddm({ d0: 20, growth: 6, requiredReturn: 11 }).result.valuePerShare, 424);
  assert.equal(engine.capm({ rf: 7, beta: 1.2, mrp: 6 }).result.expectedReturnPct, 14.2);
  const b = engine.bond({ face: 1000, coupon: 7, years: 10, ytm: 8, freq: 2 });
  assert.ok(Math.abs(b.result.price - 932.05) < 0.35);
  assert.equal(engine.bond({ face: 1000, coupon: 8, years: 10, ytm: 8 }).result.price, 1000);
});

test('golden values — option pricing & parity', () => {
  const call = engine.optionBS({ spot: 100, strike: 100, rate: 6, vol: 25, years: 1, type: 'call' });
  const put = engine.optionBS({ spot: 100, strike: 100, rate: 6, vol: 25, years: 1, type: 'put' });
  assert.ok(Math.abs(call.result.price - 12.85) <= 0.06);
  assert.ok(Math.abs((call.result.price - put.result.price) - (100 - 100 * Math.exp(-0.06))) < 0.03);
  assert.ok(Math.abs(call.result.delta - put.result.delta - 1) < 1e-3);
});

test('research-grade additions: xnpv, mirr, var', () => {
  const xn = engine.xnpv({ cashflows: [{ date: '2020-01-01', amount: -100000 }, { date: '2025-01-01', amount: 150000 }], rate: 8 });
  const days = (Date.parse('2025-01-01') - Date.parse('2020-01-01')) / 86400000;
  assert.ok(Math.abs(xn.result.xnpv - (150000 / Math.pow(1.08, days / 365) - 100000)) < 0.1);
  const m = engine.mirr({ cashflows: [-1000, 300, 400, 500, 300], financeRate: 10, reinvestRate: 12 });
  assert.ok(Math.abs(m.result.mirrPct - 15.5586) < 0.01);
  const v = engine.varRisk({ returns: [1, -2, 3, 0.5, -1, 2, 1.5, -0.5, 2.5, 1, -1.5, 2], periodsPerYear: 12, confidence: 0.95 });
  assert.equal(v.result.varHistoricalPct, 2);
  assert.ok(v.result.cvarHistoricalPct >= v.result.varHistoricalPct);
});

test('validation fails loudly on bad input', () => {
  assert.throws(() => engine.sip({ rate: 12, years: 10 }), /missing input: monthly/);
  assert.throws(() => engine.sip({ monthly: 'abc', rate: 12, years: 10 }), /not a number/);
  assert.throws(() => engine.ppf({ yearly: 200000 }), /1,50,000/);
  assert.throws(() => engine.ddm({ d0: 20, growth: 6, requiredReturn: 6 }), /greater than/);
  assert.throws(() => engine.emi({ principal: 1000, rate: 9, months: 0 }), /months must be > 0/);
});

test('CLI — version, list, calculator, errors', () => {
  const cli = path.join(__dirname, '..', 'bin', 'finlab.js');
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  const v = run('--version');
  assert.equal(v.status, 0);
  assert.match(v.stdout, /finlab 1\.0\.0/);
  const l = run('list', '--json');
  assert.equal(l.status, 0);
  const lj = JSON.parse(l.stdout);
  assert.ok(lj.count >= 56);
  const s = run('sip', '{"monthly":10000,"rate":12,"years":10}', '--compact');
  assert.equal(s.status, 0);
  assert.equal(JSON.parse(s.stdout).result.corpus, 2323390.76);
  const bad = run('sip', '{not json');
  assert.equal(bad.status, 2);
  const unknown = run('no-such-command', '{}');
  assert.equal(unknown.status, 2);
});
