#!/usr/bin/env node
'use strict';
/**
 * finlab tour — run: node examples/basic.js
 * Deterministic engine examples (offline). Live research examples are in examples/research.js.
 */
const { engine } = require('../src/index.js');
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const pct = (n) => n.toFixed(2) + '%';

console.log(`finlab ${engine.VERSION} — ${engine.handshake().commands} commands, zero dependencies\n`);

// 1. SIP: ₹10,000/month, 12%, 10 years
const sip = engine.sip({ monthly: 10000, rate: 12, years: 10 });
console.log('SIP 10k x 12% x 10y      →', inr(sip.result.corpus), '| invested', inr(sip.result.invested), '| gain', inr(sip.result.gain));

// 2. Tax: old vs new (FY 2026-27)
const tb = engine.taxBoth({ income: 1500000, salaried: true, deductions: { sec80C: 150000, sec80D: 25000, hraExempt: 200000, homeLoanInterest: 200000 } });
console.log('Tax ₹15L salaried        → new', inr(tb.result.newRegimeTax), '| old', inr(tb.result.oldRegimeTax), '| cheaper:', tb.result.cheaperRegime, '| saving', inr(tb.result.saving));

// 3. Loan: EMI and prepayment
const emi = engine.emi({ principal: 5000000, rate: 8.6, years: 20 });
const pre = engine.prepayment({ principal: 5000000, rate: 8.6, years: 20, yearlyExtra: 120000 });
console.log('Home loan ₹50L @8.6% 20y → EMI', inr(emi.result.emi), '| total interest', inr(emi.result.totalInterest));
console.log('  + ₹1.2L/yr prepayment   → interest saved', inr(pre.result.interestSaved), '| months saved', Math.round(pre.result.monthsSaved));

// 4. Flat-rate trap
const fr = engine.flatRate({ principal: 500000, flatRate: 9, years: 5 });
console.log('9% flat loan             → true nominal', pct(fr.result.trueNominalRatePct), '| effective', pct(fr.result.trueEffectiveRatePct));

// 5. Retirement
const ret = engine.retirement({ currentAge: 30, retireAge: 60, lifeExpectancy: 85, monthlyExpenseNow: 80000, existingCorpus: 1000000, monthlySip: 20000 });
console.log('Retirement 30→60, ₹80k/mo→ corpus needed', inr(ret.result.corpusNeeded), '| projected', inr(ret.result.projectedCorpus), '| extra SIP needed', inr(ret.result.extraMonthlySipNeeded), '/mo');

// 6. Corporate valuation & option
const dcf = engine.dcf({ fcf0: 1000, wacc: 10, growth: 8, years: 5, terminalGrowth: 4, netDebt: 2000, shares: 500 });
console.log('DCF (FCF0 1000, 8%, WACC 10%) → EV', dcf.result.enterpriseValue, '| per share', dcf.result.valuePerShare, '| terminal share', pct(dcf.result.terminalSharePct));
const opt = engine.optionBS({ spot: 100, strike: 100, rate: 6, vol: 25, years: 1, type: 'call' });
console.log('ATM call (S=K=100, σ=25%, r=6%) → price', opt.result.price, '| delta', opt.result.delta, '| parity ok:', opt.result.parityCheckCallMinusPut === opt.result.forwardMinusStrikePV);

// 7. Portfolio risk
const m = engine.metrics({ returns: [1, -2, 3, 0.5, -1, 2, 1.5, -0.5, 2.5, 1, -1.5, 2], periodsPerYear: 12, rf: 6 });
console.log('Metrics (12 monthly %)   → CAGR', pct(m.result.cagrPct), '| vol', pct(m.result.volatilityAnnualPct), '| Sharpe', m.result.sharpe, '| maxDD', pct(m.result.maxDrawdownPct));
const v = engine.varRisk({ returns: [1, -2, 3, 0.5, -1, 2, 1.5, -0.5, 2.5, 1, -1.5, 2], periodsPerYear: 12, confidence: 0.95 });
console.log('VaR 95% (per month)      → historical', pct(v.result.varHistoricalPct), '| CVaR', pct(v.result.cvarHistoricalPct), '| parametric', pct(v.result.varParametricPct));

console.log('\nAll numbers above come from src/engine.js. Formula:', sip.formula, '| values:', JSON.stringify(sip.values));
