#!/usr/bin/env node
'use strict';
/**
 * finlab engine 1.0.0 — zero dependency, keyless, deterministic.
 * Every number is computed here, never guessed. 56 commands.
 *
 * CLI:   finlab <command> '<json>'   |   finlab list   |   finlab --help
 * Node:  const { engine } = require('finlab');  engine.sip({ monthly: 10000, rate: 12, years: 10 })
 *
 * Tax tables: India FY 2026-27 (Tax Year 2026-27, AY 2027-28 under the Income-tax Act, 2025).
 * Slabs, 87A rebate, standard deduction: unchanged from FY 2025-26 (Finance Act 2026).
 */
const NAME = 'finlab';
const VERSION = '1.0.0';
const TAX_YEAR = 'India FY 2026-27 (AY 2027-28)';

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const r4 = (n) => Math.round((n + Number.EPSILON) * 10000) / 10000;
const r6 = (n) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

function need(obj, key, fallback) {
  const v = obj[key];
  if (v === undefined || v === null || v === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`missing input: ${key}`);
  }
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`input ${key} is not a number`);
  return n;
}

/* ------------------------------------------------------------------ */
/* 1. SIP — monthly investment, optional yearly step-up                */
/* ------------------------------------------------------------------ */
function sip(inp) {
  const monthly = need(inp, 'monthly');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const stepUpPct = need(inp, 'stepUpPct', 0);
  const timing = inp.timing === 'end' ? 'end' : 'start';

  const r = ratePct / 1200;
  const months = Math.round(years * 12);
  let bal = 0, invested = 0, contrib = monthly;
  const schedule = [];
  for (let m = 1; m <= months; m++) {
    if (timing === 'start') {
      bal = (bal + contrib) * (1 + r);
      invested += contrib;
    } else {
      bal = bal * (1 + r) + contrib;
      invested += contrib;
    }
    if (m % 12 === 0) schedule.push({ year: m / 12, invested: r2(invested), corpus: r2(bal) });
    if (stepUpPct && m % 12 === 0) contrib = contrib * (1 + stepUpPct / 100);
  }
  const closedForm = stepUpPct === 0 && r > 0
    ? monthly * ((Math.pow(1 + r, months) - 1) / r) * (timing === 'start' ? 1 + r : 1)
    : null;

  return {
    command: 'sip',
    inputs: { monthly, ratePct, years, stepUpPct, timing },
    result: { invested: r2(invested), corpus: r2(bal), gain: r2(bal - invested), gainPct: r2(((bal - invested) / invested) * 100) },
    formula: timing === 'start' ? 'FV = P \\times \\frac{(1+r)^n - 1}{r} \\times (1+r)' : 'FV = P \\times \\frac{(1+r)^n - 1}{r}',
    values: { P: monthly, r: r4(r), n: months },
    closedFormCheck: closedForm === null ? null : r2(closedForm),
    schedule,
    note: 'timing=start (default) is the Indian SIP convention; use timing=end for an ordinary annuity.'
  };
}

/* Sip needed for a target corpus (annuity-due by default). */
function goalSip(inp) {
  const target = need(inp, 'target');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const timing = inp.timing === 'end' ? 'end' : 'start';
  const r = ratePct / 1200;
  const n = Math.round(years * 12);
  const f = r === 0 ? n : ((Math.pow(1 + r, n) - 1) / r) * (timing === 'start' ? 1 + r : 1);
  const monthly = target / f;
  return {
    command: 'goal-sip',
    result: { monthlyNeeded: r2(monthly), totalInvested: r2(monthly * n), totalGain: r2(target - monthly * n) },
    formula: 'P = \\frac{FV \\cdot r}{((1+r)^n - 1) \\times (1+r)}',
    values: { FV: target, r: r4(r), n },
    note: 'Round up to the next ₹100 in real life.'
  };
}

/* SIP needed for a target corpus when the monthly amount steps up every year (bisection, then verified by the SIP loop). */
function goalStepupSip(inp) {
  const target = need(inp, 'target');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const stepUpPct = need(inp, 'stepUpPct', 10);
  const timing = inp.timing === 'end' ? 'end' : 'start';
  let lo = 0, hi = target / Math.max(1, years * 12), mid = hi;
  for (let i = 0; i < 90; i++) {
    mid = (lo + hi) / 2;
    const fv = sip({ monthly: mid, rate: ratePct, years, stepUpPct, timing }).result.corpus;
    if (fv < target) lo = mid; else hi = mid;
  }
  const check = sip({ monthly: mid, rate: ratePct, years, stepUpPct, timing });
  return {
    command: 'goal-stepup-sip',
    result: { startingMonthly: r2(mid), finalMonthly: r2(mid * Math.pow(1 + stepUpPct / 100, Math.max(0, Math.round(years) - 1))), totalInvested: check.result.invested, corpus: check.result.corpus, gain: check.result.gain, stepUpPct },
    formula: 'FV = \\sum_{y=0}^{n-1} P(1+s)^y \\cdot \\frac{(1+r)^{12}-1}{r}(1+r)^{12(n-y)}',
    values: { FV: target, r: r4(ratePct / 1200), n: Math.round(years * 12), s: stepUpPct / 100 },
    note: 'Starting amount; it rises by stepUpPct every 12 months. Verified by re-running the SIP loop.'
  };
}

/* ------------------------------------------------------------------ */
/* 2. Lumpsum / CAGR / XIRR / inflation                                */
/* ------------------------------------------------------------------ */
function lumpsum(inp) {
  const principal = need(inp, 'principal');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const fv = principal * Math.pow(1 + ratePct / 100, years);
  return {
    command: 'lumpsum',
    result: { futureValue: r2(fv), gain: r2(fv - principal), multiple: r4(fv / principal) },
    formula: 'FV = P \\times (1+r)^n',
    values: { P: principal, r: r4(ratePct / 100), n: years }
  };
}

function cagr(inp) {
  const begin = need(inp, 'begin');
  const end = need(inp, 'end');
  const years = need(inp, 'years');
  if (begin <= 0) throw new Error('begin must be > 0');
  const g = Math.pow(end / begin, 1 / years) - 1;
  return {
    command: 'cagr',
    result: { cagrPct: r4(g * 100), absolutePct: r2(((end - begin) / begin) * 100), multiple: r4(end / begin) },
    formula: 'CAGR = \\left(\\frac{End}{Begin}\\right)^{1/n} - 1',
    values: { End: end, Begin: begin, n: years }
  };
}

function xirr(inp) {
  const flows = inp.cashflows;
  if (!Array.isArray(flows) || flows.length < 2) throw new Error('cashflows array needed');
  const pts = flows.map((f) => ({ t: new Date(f.date).getTime(), v: Number(f.amount) }));
  if (pts.some((p) => !Number.isFinite(p.t) || !Number.isFinite(p.v))) throw new Error('bad cashflow');
  const t0 = Math.min(...pts.map((p) => p.t));
  const days = pts.map((p) => (p.t - t0) / 86400000);
  const npv = (rate) => pts.reduce((s, p, i) => s + p.v / Math.pow(1 + rate, days[i] / 365), 0);
  let lo = -0.9999, hi = 10;
  if (npv(lo) * npv(hi) > 0) throw new Error('xirr did not bracket; check signs of cashflows');
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid; else hi = mid;
  }
  const rate = (lo + hi) / 2;
  const invested = pts.filter((p) => p.v < 0).reduce((s, p) => s + -p.v, 0);
  const returned = pts.filter((p) => p.v > 0).reduce((s, p) => s + p.v, 0);
  return {
    command: 'xirr',
    result: { xirrPct: r4(rate * 100), invested: r2(invested), returned: r2(returned), gain: r2(returned - invested) },
    formula: 'NPV = \\sum \\frac{C_t}{(1+IRR)^{d_t/365}} = 0',
    note: 'XIRR handles irregular dates. Use it for real portfolio returns, CAGR only for single in/out.'
  };
}

function inflation(inp) {
  const amount = need(inp, 'amount');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const futureCost = amount * Math.pow(1 + ratePct / 100, years);
  const realValue = amount / Math.pow(1 + ratePct / 100, years);
  return {
    command: 'inflation',
    result: {
      futureCostOfSameThing: r2(futureCost),
      todaysMoneyWorthAfterYears: r2(realValue),
      purchasingPowerLostPct: r2((1 - realValue / amount) * 100)
    },
    formula: 'FV = PV \\times (1+i)^n \\quad;\\quad PV_{real} = \\frac{FV}{(1+i)^n}',
    note: 'Real return ≈ nominal − inflation. Exact: (1+n)/(1+i) − 1.'
  };
}

function rule72(inp) {
  const ratePct = need(inp, 'rate');
  if (ratePct <= 0) throw new Error('rate must be > 0');
  return {
    command: 'rule72',
    result: { yearsToDouble: r2(72 / ratePct), exactYears: r4(Math.log(2) / Math.log(1 + ratePct / 100)) },
    formula: 't \\approx \\frac{72}{r\\%}'
  };
}

/* Simple vs compound interest side by side. */
function siCi(inp) {
  const principal = need(inp, 'principal');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const perYear = { yearly: 1, halfyearly: 2, quarterly: 4, monthly: 12 }[inp.compounding || 'yearly'];
  if (!perYear) throw new Error('compounding must be yearly|halfyearly|quarterly|monthly');
  const si = principal * (ratePct / 100) * years;
  const ci = principal * Math.pow(1 + ratePct / 100 / perYear, perYear * years) - principal;
  return {
    command: 'si-ci',
    result: { simpleInterest: r2(si), compoundInterest: r2(ci), extraFromCompounding: r2(ci - si), simpleMaturity: r2(principal + si), compoundMaturity: r2(principal + ci) },
    formula: 'SI = P r t \\quad;\\quad CI = P\\left(1+\\frac{r}{m}\\right)^{mt} - P',
    values: { P: principal, r: r4(ratePct / 100), t: years, m: perYear }
  };
}

/* ------------------------------------------------------------------ */
/* 3. Loans — EMI, amortization, prepayment, flat↔reducing             */
/* ------------------------------------------------------------------ */
function emiCore(principal, ratePct, months) {
  const r = ratePct / 1200;
  if (r === 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}

function emi(inp) {
  const principal = need(inp, 'principal');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years', 0);
  const months = inp.months != null ? Math.round(Number(inp.months)) : Math.round(years * 12);
  if (months <= 0) throw new Error('months must be > 0');
  const e = emiCore(principal, ratePct, months);
  const total = e * months;
  return {
    command: 'emi',
    result: {
      emi: r2(e),
      totalPayment: r2(total),
      totalInterest: r2(total - principal),
      interestSharePct: r2(((total - principal) / total) * 100),
      months
    },
    formula: 'EMI = \\frac{P \\times r \\times (1+r)^n}{(1+r)^n - 1}',
    values: { P: principal, r: r4(ratePct / 1200), n: months },
    note: 'Rate is annual reducing-balance. Flat-rate loans use a different formula (see flat-rate).'
  };
}

function amortize(inp) {
  const principal = need(inp, 'principal');
  const ratePct = need(inp, 'rate');
  const months = inp.months != null ? Math.round(Number(inp.months)) : Math.round(need(inp, 'years') * 12);
  const extra = need(inp, 'extraMonthly', 0);
  const e = emiCore(principal, ratePct, months);
  const r = ratePct / 1200;
  let bal = principal, paid = 0, interest = 0, m = 0;
  const years = [];
  let yInt = 0, yPrin = 0;
  while (bal > 0.5 && m < months * 3) {
    m++;
    const i = bal * r;
    let prin = e + extra - i;
    if (prin <= 0) throw new Error('EMI does not cover interest');
    if (prin > bal) prin = bal;
    bal -= prin;
    paid += prin + i;
    interest += i;
    yInt += i; yPrin += prin;
    if (m % 12 === 0 || bal <= 0.5) {
      years.push({ year: Math.ceil(m / 12), principalPaid: r2(yPrin), interestPaid: r2(yInt), balance: r2(bal) });
      yInt = 0; yPrin = 0;
    }
  }
  const baseMonths = months;
  const baseInterest = e * baseMonths - principal;
  return {
    command: 'amortize',
    result: {
      emi: r2(e), monthsTaken: m, totalPaid: r2(paid), totalInterest: r2(interest),
      monthsSaved: r2(Math.max(0, baseMonths - m)), interestSaved: r2(Math.max(0, baseInterest - interest))
    },
    formula: 'I_m = B_{m-1} \\times r \\quad;\\quad B_m = B_{m-1} - (EMI - I_m)',
    yearly: years,
    note: 'extraMonthly=0 gives the plain schedule; >0 shows prepayment benefit.'
  };
}

function prepayment(inp) {
  const principal = need(inp, 'principal');
  const ratePct = need(inp, 'rate');
  const months = inp.months != null ? Math.round(Number(inp.months)) : Math.round(need(inp, 'years') * 12);
  const yearlyExtra = need(inp, 'yearlyExtra', 0);
  const base = amortize({ principal, rate: ratePct, months });
  const withExtra = amortize({ principal, rate: ratePct, months, extraMonthly: yearlyExtra / 12 });
  return {
    command: 'prepayment',
    result: {
      baseEmi: base.result.emi,
      baseInterest: base.result.totalInterest,
      newInterest: withExtra.result.totalInterest,
      interestSaved: withExtra.result.interestSaved,
      monthsSaved: withExtra.result.monthsSaved
    },
    formula: '\\Delta I = I_{base} - I_{prepaid}',
    note: 'Assumes extra amount goes to principal, no prepayment penalty.'
  };
}

/* Flat rate → EMI → the true reducing-balance rate. The Indian car/personal-loan trap. */
function flatRate(inp) {
  const principal = need(inp, 'principal');
  const flatRatePct = need(inp, 'flatRate');
  const years = need(inp, 'years', 0);
  const months = inp.months != null ? Math.round(Number(inp.months)) : Math.round(years * 12);
  const flatInterest = principal * (flatRatePct / 100) * (months / 12);
  const emiFlat = (principal + flatInterest) / months;
  // bisection: find monthly rate r such that emiCore(P, r*1200, n) == emiFlat
  let lo = 0, hi = 1;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const e = mid === 0 ? principal / months : emiCore(principal, mid * 1200, months);
    if (e > emiFlat) hi = mid; else lo = mid;
  }
  const monthly = (lo + hi) / 2;
  const nominal = monthly * 1200;
  const effective = (Math.pow(1 + monthly, 12) - 1) * 100;
  return {
    command: 'flat-rate',
    result: {
      months, flatInterest: r2(flatInterest), flatEmi: r2(emiFlat), totalPayment: r2(emiFlat * months),
      trueNominalRatePct: r4(nominal), trueEffectiveRatePct: r4(effective), hiddenExtraInterest: r2(flatInterest - (emiCore(principal, nominal, months) * months - principal))
    },
    formula: 'EMI_{flat} = \\frac{P + P \\cdot r_{flat} \\cdot t}{n} \\;=\\; \\frac{P \\cdot r (1+r)^n}{(1+r)^n - 1} \\Rightarrow r',
    values: { P: principal, flatRatePct, t: years, n: months },
    note: 'A "9% flat" car loan is roughly a 16–17% reducing-balance loan. Compare on the true rate, not the flat rate.'
  };
}

/* Maximum loan a given monthly EMI (or FOIR % of income) can service. */
function loanEligibility(inp) {
  const income = need(inp, 'monthlyIncome', 0);
  const foirPct = need(inp, 'foirPct', 40);
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years', 0);
  const months = inp.months != null ? Math.round(Number(inp.months)) : Math.round(years * 12);
  const affordableEmi = inp.maxEmi != null ? Number(inp.maxEmi) : income * foirPct / 100;
  const r = ratePct / 1200;
  const f = Math.pow(1 + r, months);
  const principal = r === 0 ? affordableEmi * months : (affordableEmi * (f - 1)) / (r * f);
  return {
    command: 'loan-eligibility',
    result: { affordableEmi: r2(affordableEmi), maxLoan: r2(principal), totalPayment: r2(affordableEmi * months), totalInterest: r2(affordableEmi * months - principal), months },
    formula: 'P_{max} = EMI \\times \\frac{(1+r)^n - 1}{r(1+r)^n}',
    values: { EMI: r2(affordableEmi), r: r4(r), n: months },
    note: 'FOIR = fixed obligations to income ratio. Lenders also cap by credit score, age and LTV; this is a math ceiling, not an approval.'
  };
}

/* Prepay the loan vs invest the same extra money. Compares net worth at end of the ORIGINAL term. */
function prepayVsInvest(inp) {
  const principal = need(inp, 'principal');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years', 0);
  const months = inp.months != null ? Math.round(Number(inp.months)) : Math.round(years * 12);
  const extra = need(inp, 'extraMonthly');
  const investReturnPct = need(inp, 'investReturn', 8);
  const taxOnGainsPct = need(inp, 'taxOnGainsPct', 12.5);
  const emiBase = emiCore(principal, ratePct, months);
  const pre = amortize({ principal, rate: ratePct, months, extraMonthly: extra });
  const savedMonths = Math.round(pre.result.monthsSaved);
  const postTaxReturn = (investReturnPct * (1 - taxOnGainsPct / 100)) / 100;
  const rA = postTaxReturn / 12;
  // A) Prepay path: every month the full budget (EMI + extra) goes to the loan until it closes, then to investments.
  //    In the closing month only the remaining balance + interest is paid; the unspent remainder is invested too.
  const budget = emiBase + extra;
  const rL = ratePct / 1200;
  let balA = principal, valA = 0;
  for (let m = 0; m < months; m++) {
    let toLoan = 0;
    if (balA > 0.005) {
      const interest = balA * rL;
      toLoan = Math.min(budget, balA + interest);
      balA = Math.max(0, balA + interest - toLoan);
    }
    valA = valA * (1 + rA) + (budget - toLoan);
  }
  const interestSaved = pre.result.interestSaved;
  // B) Invest path: pay the base EMI for the whole term and invest the extra every month
  let valB = 0;
  for (let m = 0; m < months; m++) valB = valB * (1 + rA) + extra;
  const gap = valA + interestSaved - valB;
  return {
    command: 'prepay-vs-invest',
    result: {
      baseEmi: r2(emiBase), extraMonthly: extra, postTaxInvestReturnPct: r2(postTaxReturn * 100),
      prepay: { monthsSaved: savedMonths, interestSaved: r2(interestSaved), investedAfterLoanEnds: r2(valA), totalBenefit: r2(valA + interestSaved) },
      invest: { futureValue: r2(valB) },
      netDifferencePrepayMinusInvest: r2(gap),
      winner: gap > 0 ? 'prepay' : 'invest'
    },
    formula: 'A = I_{saved} + FV\\left(EMI+e,\\ r_{post},\\ n - n_{pre}\\right) \\quad vs \\quad B = FV\\left(e,\\ r_{post},\\ n\\right)',
    values: { P: principal, loanRatePct: ratePct, n: months, e: extra, rPost: r4(postTaxReturn) },
    note: 'Assumes the same post-tax investment return throughout and that money not prepaid is actually invested. Prepaying is a risk-free return equal to the loan rate.'
  };
}

/* ------------------------------------------------------------------ */
/* 4. Deposits — FD, RD, PPF, EPF, SWP, NPS, SSY, NSC, KVP, SCSS      */
/* ------------------------------------------------------------------ */
function fd(inp) {
  const principal = need(inp, 'principal');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const comp = inp.compounding || 'quarterly';
  const perYear = { simple: 1, monthly: 12, quarterly: 4, halfyearly: 2, yearly: 1 }[comp];
  if (!perYear) throw new Error('compounding must be simple|monthly|quarterly|halfyearly|yearly');
  const maturity = comp === 'simple'
    ? principal * (1 + (ratePct / 100) * years)
    : principal * Math.pow(1 + ratePct / 100 / perYear, perYear * years);
  return {
    command: 'fd',
    result: { maturity: r2(maturity), interest: r2(maturity - principal), effectiveAnnualPct: comp === 'simple' ? ratePct : r4((Math.pow(1 + ratePct / 100 / perYear, perYear) - 1) * 100) },
    formula: comp === 'simple' ? 'A = P \\times (1 + rt)' : 'A = P \\times \\left(1 + \\frac{r}{m}\\right)^{m \\cdot t}',
    values: { P: principal, r: r4(ratePct / 100), m: perYear, t: years },
    note: 'Banks compound FD interest quarterly by default. TDS applies above the ₹40,000/₹50,000 interest limit.'
  };
}

function rd(inp) {
  const monthly = need(inp, 'monthly');
  const ratePct = need(inp, 'rate');
  const months = inp.months != null ? Math.round(Number(inp.months)) : Math.round(need(inp, 'years') * 12);
  const i = ratePct / 400; // quarterly rate, banks compound RD interest quarterly
  const quarters = months / 3;
  // Bank RD closed form: M = P * ((1+i)^n - 1) / (1 - (1+i)^(-1/3))
  const bal = i === 0 ? monthly * months : monthly * ((Math.pow(1 + i, quarters) - 1) / (1 - Math.pow(1 + i, -1 / 3)));
  const invested = monthly * months;
  return {
    command: 'rd',
    result: { maturity: r2(bal), invested: r2(invested), interest: r2(bal - invested) },
    formula: 'M = P \\times \\frac{(1+i)^n - 1}{1 - (1+i)^{-1/3}} \\;,\\; i = \\frac{r}{400}',
    values: { P: monthly, i: r4(i), n: r2(quarters) },
    method: 'bank RD closed form, quarterly compounding',
    note: 'Matches the formula Indian banks publish. Interest is taxable; TDS above the ₹40,000/₹50,000 limit.'
  };
}

function ppf(inp) {
  const yearly = need(inp, 'yearly');
  const years = Math.round(need(inp, 'years', 15));
  const ratePct = need(inp, 'rate', 7.1);
  if (yearly > 150000) throw new Error('PPF limit is ₹1,50,000 per financial year');
  let bal = 0;
  const schedule = [];
  for (let y = 1; y <= years; y++) {
    bal = (bal + yearly) * (1 + ratePct / 100);
    if (y % 5 === 0 || y === years) schedule.push({ year: y, invested: yearly * y, balance: r2(bal) });
  }
  const invested = yearly * years;
  return {
    command: 'ppf',
    result: { maturity: r2(bal), invested, interest: r2(bal - invested), taxFree: true },
    formula: 'M = \\sum_{k=1}^{n} P (1+r)^{n-k+1}',
    values: { P: yearly, r: ratePct / 100, n: years },
    schedule,
    note: 'Deposit counts if made before 5 April for that year’s interest. EEE status: contribution, interest and maturity all tax-free. Rate is notified quarterly — pass the current rate.'
  };
}

function epf(inp) {
  const basic = need(inp, 'basicMonthly');
  const years = need(inp, 'years');
  const ratePct = need(inp, 'rate', 8.25);
  const employeePct = need(inp, 'employeePct', 12);
  const employerPct = need(inp, 'employerPct', 12);
  const wageCeiling = need(inp, 'wageCeiling', 15000);
  const epsShare = Math.min(basic, wageCeiling) * 0.0833;
  const employee = basic * employeePct / 100;
  const employerEpf = basic * employerPct / 100 - epsShare;
  const monthlyTotal = employee + employerEpf;
  const r = ratePct / 1200;
  const n = Math.round(years * 12);
  let bal = 0;
  for (let m = 1; m <= n; m++) bal = (bal + monthlyTotal) * (1 + r);
  return {
    command: 'epf',
    result: {
      monthlyEmployee: r2(employee), monthlyEmployerToEpf: r2(employerEpf), monthlyEps: r2(epsShare),
      monthlyTotal: r2(monthlyTotal), corpus: r2(bal), invested: r2(monthlyTotal * n), interest: r2(bal - monthlyTotal * n)
    },
    formula: 'B_n = (B_{n-1} + c) \\times (1 + r/12)',
    note: 'EPS 8.33% is diverted and does not earn EPF interest. Actual rate is declared yearly by EPFO.'
  };
}

function swp(inp) {
  const corpus = need(inp, 'corpus');
  const monthlyWithdrawal = need(inp, 'monthlyWithdrawal');
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const r = ratePct / 1200;
  const n = Math.round(years * 12);
  let bal = corpus, withdrawn = 0, lasted = 0;
  for (let m = 1; m <= n; m++) {
    bal *= (1 + r);
    if (bal < monthlyWithdrawal) break;
    bal -= monthlyWithdrawal;
    withdrawn += monthlyWithdrawal;
    lasted = m;
  }
  return {
    command: 'swp',
    result: { monthsLasted: lasted, totalWithdrawn: r2(withdrawn), balanceLeft: r2(bal), corpusSurvived: lasted === n },
    formula: 'B_m = (B_{m-1} \\times (1+r)) - W',
    note: 'Withdrawal is at month-end. Returns are not guaranteed; sequence risk matters.'
  };
}

/* SWP planning: corpus needed for a monthly withdrawal, or the safe monthly withdrawal from a corpus. */
function swpCorpus(inp) {
  const ratePct = need(inp, 'rate');
  const years = need(inp, 'years');
  const r = ratePct / 1200;
  const n = Math.round(years * 12);
  const growth = r === 0 ? 1 : (1 - Math.pow(1 + r, -n)) / r;
  let corpusNeeded = null, sustainableMonthly = null;
  // round corpus NEED up and the sustainable withdrawal DOWN to the paisa, so the plan is conservative
  if (inp.monthlyWithdrawal != null) corpusNeeded = Math.ceil(Number(inp.monthlyWithdrawal) * growth * 100) / 100;
  if (inp.corpus != null) sustainableMonthly = Math.floor((r === 0 ? Number(inp.corpus) / n : Number(inp.corpus) / growth) * 100) / 100;
  if (corpusNeeded === null && sustainableMonthly === null) throw new Error('give monthlyWithdrawal or corpus');
  return {
    command: 'swp-corpus',
    result: { corpusNeeded: corpusNeeded === null ? null : r2(corpusNeeded), sustainableMonthly: sustainableMonthly === null ? null : r2(sustainableMonthly), months: n, growthFactor: r4(growth) },
    formula: 'C = W \\times \\frac{1-(1+r)^{-n}}{r}',
    values: { r: r4(r), n },
    note: 'Withdrawals at month-end from a corpus earning a fixed monthly return. Real markets vary — plan a buffer.'
  };
}

/* Retirement / FIRE plan: corpus needed, projected corpus, gap and the SIP that closes it. */
function retirement(inp) {
  const currentAge = need(inp, 'currentAge', 30);
  const retireAge = need(inp, 'retireAge', 60);
  const lifeExpectancy = need(inp, 'lifeExpectancy', 85);
  const monthlyExpenseNow = need(inp, 'monthlyExpenseNow');
  const inflationPct = need(inp, 'inflation', 6);
  const preReturnPct = need(inp, 'preReturn', 12);
  const postReturnPct = need(inp, 'postReturn', 8);
  const existing = need(inp, 'existingCorpus', 0);
  const monthlySip = need(inp, 'monthlySip', 0);
  const n = retireAge - currentAge;       // years to retirement
  const m = lifeExpectancy - retireAge;   // years in retirement
  if (n <= 0) throw new Error('retireAge must be greater than currentAge');
  if (m <= 0) throw new Error('lifeExpectancy must be greater than retireAge');

  const monthlyExpenseAtRetirement = monthlyExpenseNow * Math.pow(1 + inflationPct / 100, n);
  const annualExpenseAtRetirement = monthlyExpenseAtRetirement * 12;
  const rr = (1 + postReturnPct / 100) / (1 + inflationPct / 100) - 1; // real return in retirement
  const corpusNeeded = Math.abs(rr) < 1e-9
    ? annualExpenseAtRetirement * m
    : annualExpenseAtRetirement * (1 + rr) * (1 - Math.pow(1 + rr, -m)) / rr; // withdrawals at start of each year
  const growth = Math.pow(1 + preReturnPct / 100, n);
  const existingAtRetirement = existing * growth;
  const sipAtRetirement = monthlySip > 0 ? sip({ monthly: monthlySip, rate: preReturnPct, years: n }).result.corpus : 0;
  const projectedCorpus = existingAtRetirement + sipAtRetirement;
  const gap = corpusNeeded - projectedCorpus;
  const sipNeededTotal = goalSip({ target: corpusNeeded, rate: preReturnPct, years: n }).result.monthlyNeeded;
  const extraSipNeeded = gap > 0 ? goalSip({ target: (corpusNeeded - existingAtRetirement), rate: preReturnPct, years: n }).result.monthlyNeeded : 0;
  return {
    command: 'retirement',
    result: {
      yearsToRetirement: n, yearsInRetirement: m,
      monthlyExpenseAtRetirement: r2(monthlyExpenseAtRetirement), annualExpenseAtRetirement: r2(annualExpenseAtRetirement),
      realReturnInRetirementPct: r2(rr * 100),
      corpusNeeded: r2(corpusNeeded), existingAtRetirement: r2(existingAtRetirement), sipAtRetirement: r2(sipAtRetirement),
      projectedCorpus: r2(projectedCorpus), surplusOrGap: r2(-gap), onTrack: gap <= 0,
      sipNeededFromToday: r2(sipNeededTotal), extraMonthlySipNeeded: r2(extraSipNeeded)
    },
    formula: 'C_{needed} = E\\cdot(1+i)^n \\times (1+rr)\\frac{1-(1+rr)^{-m}}{rr} \\;,\\; rr=\\frac{1+r_{post}}{1+i}-1',
    values: { n, m, i: r4(inflationPct / 100), rPre: r4(preReturnPct / 100), rPost: r4(postReturnPct / 100), rr: r4(rr) },
    note: 'Corpus at retirement funds the first year’s expense at the start of each year, growing with inflation. Not a guarantee; sequence risk in the first years of retirement is the biggest danger.'
  };
}

/* NPS: accumulate to 60, then 40% minimum annuity → monthly pension estimate. */
function nps(inp) {
  const age = need(inp, 'age', 30);
  const retireAge = need(inp, 'retireAge', 60);
  const monthlyEmployee = need(inp, 'monthlyEmployee', 0);
  const monthlyEmployer = need(inp, 'monthlyEmployer', 0);
  const returnPct = need(inp, 'returnPct', 10);
  const annuityRatePct = need(inp, 'annuityRatePct', 6);
  const annuitySharePct = clampNum(need(inp, 'annuitySharePct', 40), 40, 100);
  const years = retireAge - age;
  if (years <= 0) throw new Error('retireAge must be greater than age');
  const totalMonthly = monthlyEmployee + monthlyEmployer;
  const acc = totalMonthly > 0 ? sip({ monthly: totalMonthly, rate: returnPct, years }).result : { corpus: 0, invested: 0, gain: 0 };
  const annuityCorpus = acc.corpus * annuitySharePct / 100;
  const lumpSum = acc.corpus - annuityCorpus;
  const annualPension = annuityCorpus * annuityRatePct / 100;
  return {
    command: 'nps',
    result: {
      years, monthlyContribution: r2(totalMonthly), invested: r2(acc.invested), corpusAt60: r2(acc.corpus),
      annuitySharePct, annuityCorpus: r2(annuityCorpus), taxFreeLumpSum: r2(lumpSum),
      annualPension: r2(annualPension), monthlyPension: r2(annualPension / 12)
    },
    formula: 'Corpus = P\\frac{(1+r)^n - 1}{r}(1+r) \\;,\\quad Pension = Corpus \\times s_{annuity} \\times r_a',
    values: { P: r2(totalMonthly), r: r4(returnPct / 1200), n: Math.round(years * 12) },
    note: 'At least 40% of the NPS corpus must buy an annuity (annuity rate assumed, varies by insurer). Lump sum is tax-free on exit after 60. Returns are not guaranteed.'
  };
}

function clampNum(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

/* Sukanya Samriddhi: deposits for 15 years, interest continues to year 21. */
function ssy(inp) {
  const yearly = need(inp, 'yearly');
  const depositYears = Math.round(need(inp, 'depositYears', 15));
  const years = Math.round(need(inp, 'years', 21));
  const ratePct = need(inp, 'rate', 8.2);
  if (yearly > 150000) throw new Error('SSY yearly limit is ₹1,50,000');
  let bal = 0; const schedule = [];
  for (let y = 1; y <= years; y++) {
    if (y <= depositYears) bal += yearly;
    bal *= (1 + ratePct / 100);
    if (y % 5 === 0 || y === years) schedule.push({ year: y, invested: yearly * Math.min(y, depositYears), balance: r2(bal) });
  }
  const invested = yearly * depositYears;
  return {
    command: 'ssy',
    result: { maturity: r2(bal), invested, interest: r2(bal - invested), taxFree: true },
    formula: 'B_y = (B_{y-1} + P [y \\le d]) \\times (1+r)',
    values: { P: yearly, r: ratePct / 100, d: depositYears, n: years },
    schedule,
    note: 'Deposit for 15 years, maturity at 21 years (or on marriage). Rate is notified quarterly — pass the current rate.'
  };
}

/* NSC / KVP / SCSS: small-savings certificates. */
function nsc(inp) {
  const principal = need(inp, 'principal');
  const years = need(inp, 'years', 5);
  const ratePct = need(inp, 'rate', 7.7);
  const maturity = principal * Math.pow(1 + ratePct / 100, years);
  return {
    command: 'nsc',
    result: { maturity: r2(maturity), interest: r2(maturity - principal), years },
    formula: 'A = P \\times (1+r)^n',
    values: { P: principal, r: r4(ratePct / 100), n: years },
    note: 'NSC compounds annually and is taxable on interest (reinvested annually under old 80C). Rate is notified quarterly — pass the current rate.'
  };
}

function kvp(inp) {
  const principal = need(inp, 'principal');
  const years = need(inp, 'years', 10);
  const ratePct = need(inp, 'rate', 7.5);
  const maturity = principal * Math.pow(1 + ratePct / 100, years);
  return {
    command: 'kvp',
    result: { maturity: r2(maturity), interest: r2(maturity - principal), years, interestTaxFree: true },
    formula: 'A = P \\times (1+r)^n',
    values: { P: principal, r: r4(ratePct / 100), n: years },
    note: 'KVP doubles money over its term; maturity proceeds are tax-free. Rate is notified quarterly — pass the current rate.'
  };
}

function scss(inp) {
  const principal = need(inp, 'principal');
  const ratePct = need(inp, 'rate', 8.2);
  const years = need(inp, 'years', 5);
  if (principal > 3000000) throw new Error('SCSS maximum is ₹30,00,000 per account');
  const annual = principal * ratePct / 100;
  return {
    command: 'scss',
    result: { principal, annualPayout: r2(annual), quarterlyPayout: r2(annual / 4), monthlyEquivalent: r2(annual / 12), totalPayoutOverTerm: r2(annual * years), principalReturned: principal },
    formula: 'Payout = P \\times r \\quad (quarterly: \\frac{P \\times r}{4})',
    values: { P: principal, r: r4(ratePct / 100), years },
    note: 'SCSS pays interest quarterly and returns the principal at the end of the term. Interest is taxable; 80C benefit and TDS rules apply.'
  };
}

function compare(inp) {
  const total = need(inp, 'total');
  const years = need(inp, 'years');
  const ratePct = need(inp, 'rate');
  const lump = lumpsum({ principal: total, rate: ratePct, years });
  const sipRes = sip({ monthly: total / (years * 12), rate: ratePct, years, timing: 'start' });
  return {
    command: 'compare',
    result: {
      invested: total,
      lumpsum: lump.result.futureValue,
      sip: sipRes.result.corpus,
      winner: lump.result.futureValue > sipRes.result.corpus ? 'lumpsum' : 'sip',
      difference: r2(Math.abs(lump.result.futureValue - sipRes.result.corpus))
    },
    formula: 'FV_{lump} = P(1+r)^n \\; vs \\; FV_{sip} = \\frac{P}{n}\\frac{(1+r)^{n}-1}{r}(1+r)',
    note: 'Same total money, same rate. Lumpsum wins on math; SIP wins on cash-flow reality and rupee-cost averaging.'
  };
}

/* ------------------------------------------------------------------ */
/* 5. Tax — India FY 2026-27 (AY 2027-28)                              */
/* ------------------------------------------------------------------ */
const NEW_SLABS = [[400000, 0], [800000, 0.05], [1200000, 0.10], [1600000, 0.15], [2000000, 0.20], [2400000, 0.25], [Infinity, 0.30]];
const OLD_SLABS = {
  below60: [[250000, 0], [500000, 0.05], [1000000, 0.20], [Infinity, 0.30]],
  senior: [[300000, 0], [500000, 0.05], [1000000, 0.20], [Infinity, 0.30]],
  superSenior: [[500000, 0], [1000000, 0.20], [Infinity, 0.30]]
};

function slabTax(income, slabs) {
  let tax = 0, prev = 0;
  const rows = [];
  for (const [cap, rate] of slabs) {
    if (income <= prev) break;
    const amt = Math.min(income, cap) - prev;
    const t = amt * rate;
    if (amt > 0) rows.push({ from: prev, to: Math.min(income, cap), ratePct: rate * 100, tax: r2(t) });
    tax += t;
    prev = cap;
  }
  return { tax, rows };
}

function surcharge(tax, income, regime) {
  let rate = 0;
  if (income > 50000000) rate = regime === 'old' ? 0.37 : 0.25;
  else if (income > 20000000) rate = 0.25;
  else if (income > 10000000) rate = 0.15;
  else if (income > 5000000) rate = 0.10;
  if (!rate) return { rate: 0, amount: 0, marginalRelief: 0 };
  let amount = tax * rate;
  // marginal relief: tax+surcharge cannot exceed tax at threshold + income above threshold
  const threshold = income > 50000000 ? 50000000 : income > 20000000 ? 20000000 : income > 10000000 ? 10000000 : 5000000;
  const atThreshold = slabTax(threshold, regime === 'old' ? OLD_SLABS.below60 : NEW_SLABS).tax;
  const prevRate = threshold === 50000000 ? (regime === 'old' ? 0.37 : 0.25) : threshold === 20000000 ? 0.25 : threshold === 10000000 ? 0.15 : 0.10;
  const cap = atThreshold * (1 + prevRate) + (income - threshold);
  let relief = 0;
  if (tax + amount > cap) { relief = tax + amount - cap; amount -= relief; }
  return { rate, amount, marginalRelief: relief };
}

function incomeTax(inp) {
  const income = need(inp, 'income');
  const regime = (inp.regime || 'new').toLowerCase();
  const salaried = inp.salaried !== false;
  const age = need(inp, 'age', 30);
  const d = inp.deductions || {};
  const stdNew = 75000, stdOld = 50000;

  let deductions = 0;
  const dedRows = [];
  if (salaried) {
    const std = regime === 'new' ? stdNew : stdOld;
    deductions += std;
    dedRows.push({ name: 'Standard deduction', amount: std });
  }
  if (regime === 'old') {
    const c80 = Math.min(need(d, 'sec80C', 0), 150000);
    const dCap = age >= 60 ? 50000 : 25000;
    const c80d = Math.min(need(d, 'sec80D', 0), dCap);
    const nps = Math.min(need(d, 'nps80CCD1B', 0), 50000);
    const home = Math.min(need(d, 'homeLoanInterest', 0), 200000);
    const hra = need(d, 'hraExempt', 0);
    const other = need(d, 'other', 0);
    for (const [name, amt] of [['80C', c80], [`80D (cap ₹${dCap.toLocaleString('en-IN')})`, c80d], ['80CCD(1B) NPS', nps], ['Home loan interest 24(b)', home], ['HRA exemption', hra], ['Other', other]]) {
      if (amt > 0) { deductions += amt; dedRows.push({ name, amount: amt }); }
    }
  } else {
    // the new regime keeps a few deductions: employer NPS 80CCD(2) and let-out property interest 24(b)
    const npsEmp = need(d, 'npsEmployer', 0);
    const letOut = need(d, 'letOutInterest', 0);
    for (const [name, amt] of [['80CCD(2) employer NPS', npsEmp], ['24(b) let-out interest', letOut]]) {
      if (amt > 0) { deductions += amt; dedRows.push({ name, amount: amt }); }
    }
  }
  const taxable = Math.max(0, income - deductions);
  const slabs = regime === 'new' ? NEW_SLABS : OLD_SLABS[age >= 80 ? 'superSenior' : age >= 60 ? 'senior' : 'below60'];
  const { tax: baseTax, rows } = slabTax(taxable, slabs);

  // Section 87A rebate
  let rebate = 0, marginalRelief87A = 0;
  if (regime === 'new') {
    if (taxable <= 1200000) rebate = Math.min(baseTax, 60000);
    else {
      const cap = taxable - 1200000;
      if (baseTax > cap) { marginalRelief87A = baseTax - cap; }
    }
  } else if (taxable <= 500000) rebate = Math.min(baseTax, 12500);

  let taxAfterRebate = Math.max(0, baseTax - rebate - marginalRelief87A);
  const sc = surcharge(taxAfterRebate, taxable, regime);
  const cess = (taxAfterRebate + sc.amount) * 0.04;
  const totalTax = taxAfterRebate + sc.amount + cess;

  return {
    command: 'tax',
    inputs: { income, regime, salaried, age },
    result: {
      grossIncome: income, totalDeductions: deductions, taxableIncome: r2(taxable),
      slabTax: r2(baseTax), rebate87A: r2(rebate), marginalRelief: r2(marginalRelief87A),
      surcharge: r2(sc.amount), surchargeRatePct: sc.rate * 100, cess: r2(cess),
      totalTax: r2(totalTax), effectiveRatePct: r2((totalTax / income) * 100), netIncome: r2(income - totalTax),
      monthlyTds: r2(totalTax / 12)
    },
    slabs: rows, deductionsUsed: dedRows,
    formula: 'Tax = \\left(\\sum slab\\ tax - 87A\\right) + surcharge + 4\\%\\ cess',
    note: `FY 2026-27 (AY 2027-28). Slabs unchanged from FY 2025-26 (Finance Act 2026). New regime is default. Special-rate income (capital gains, lottery) is excluded from the 87A rebate.`
  };
}

/* Both regimes for the same income → which is cheaper and by how much. */
function taxBoth(inp) {
  const income = need(inp, 'income');
  const salaried = inp.salaried !== false;
  const age = need(inp, 'age', 30);
  const deductions = inp.deductions || {};
  const nw = incomeTax({ income, regime: 'new', salaried, age, deductions });
  const old = incomeTax({ income, regime: 'old', salaried, age, deductions });
  const diff = old.result.totalTax - nw.result.totalTax;
  return {
    command: 'tax-both',
    result: {
      income, newRegimeTax: nw.result.totalTax, oldRegimeTax: old.result.totalTax,
      cheaperRegime: diff > 0 ? 'new' : diff < 0 ? 'old' : 'tie',
      saving: r2(Math.abs(diff)), newRegimeTaxable: nw.result.taxableIncome, oldRegimeTaxable: old.result.taxableIncome,
      newEffectiveRatePct: nw.result.effectiveRatePct, oldEffectiveRatePct: old.result.effectiveRatePct
    },
    formula: 'Saving = |T_{new} - T_{old}|',
    newRegime: nw.result, oldRegime: old.result,
    note: 'Old-regime numbers use only the deductions passed in. Include every deduction you actually claim before choosing.'
  };
}

function hra(inp) {
  const basic = need(inp, 'basicAnnual');
  const hraReceived = need(inp, 'hraAnnual');
  const rent = need(inp, 'rentAnnual');
  const metro = inp.metro !== false;
  const a = hraReceived;
  const b = Math.max(0, rent - 0.10 * basic);
  const c = basic * (metro ? 0.50 : 0.40);
  const exempt = Math.min(a, b, c);
  return {
    command: 'hra',
    result: { exempt: r2(exempt), taxableHra: r2(Math.max(0, hraReceived - exempt)), rule1_hraReceived: r2(a), rule2_rentMinus10PctBasic: r2(b), rule3_cityLimit: r2(c) },
    formula: 'Exempt = \\min(HRA,\\ Rent - 10\\%\\ of\\ basic,\\ 50\\%/40\\%\\ of\\ basic)',
    note: 'HRA exemption is only in the old regime.'
  };
}

function gst(inp) {
  const amount = need(inp, 'amount');
  const rate = need(inp, 'rate');
  const inclusive = inp.inclusive === true;
  const base = inclusive ? amount / (1 + rate / 100) : amount;
  const tax = base * rate / 100;
  return {
    command: 'gst',
    result: { taxableValue: r2(base), gst: r2(tax), total: r2(base + tax), cgst: r2(tax / 2), sgst: r2(tax / 2), igst: r2(tax) },
    formula: 'GST = \\frac{Value \\times rate}{100}',
    note: 'Intra-state = CGST + SGST (half each). Inter-state = IGST (full).'
  };
}

/* Salary break-up: CTC → gross → deductions → TDS → monthly in-hand. */
function salary(inp) {
  const ctc = need(inp, 'ctc');
  const basicPct = need(inp, 'basicPct', 40);
  const hraPctOfBasic = need(inp, 'hraPctOfBasic', 50);
  const pfPct = need(inp, 'pfPct', 12);
  const regime = (inp.regime || 'new').toLowerCase();
  const age = need(inp, 'age', 30);
  const professionalTax = need(inp, 'professionalTax', 2400);
  const deductions = inp.deductions || {};
  const bonus = need(inp, 'bonus', 0);

  const basic = ctc * basicPct / 100;
  const hra = basic * hraPctOfBasic / 100;
  const employerPf = Math.min(basic * pfPct / 100, 1800 * 12 * 2); // employer PF on basic (no statutory cap at 12%; cap only matters for EPS)
  const gratuityProvision = basic * 0.0481;
  const special = Math.max(0, ctc - basic - hra - employerPf - gratuityProvision);
  const grossSalary = basic + hra + special + bonus;
  const employeePf = basic * pfPct / 100;
  const jobDeductions = { ...deductions };
  if (regime === 'old') jobDeductions.sec80C = Number(jobDeductions.sec80C || 0) + employeePf;
  const taxRes = incomeTax({ income: grossSalary, regime, salaried: true, age, deductions: jobDeductions });
  const annualTakeHome = grossSalary - employeePf - professionalTax - taxRes.result.totalTax;
  return {
    command: 'salary',
    result: {
      ctc, basic: r2(basic), hra: r2(hra), specialAllowance: r2(special), employerPf: r2(employerPf), gratuityProvision: r2(gratuityProvision),
      grossSalary: r2(grossSalary), employeePf: r2(employeePf), professionalTax, tdsAnnual: taxRes.result.totalTax,
      annualTakeHome: r2(annualTakeHome), monthlyTakeHome: r2(annualTakeHome / 12), monthlyGross: r2(grossSalary / 12),
      effectiveTaxRatePct: r2(taxRes.result.effectiveRatePct), regime
    },
    formula: 'Take\\ home = Gross - employee\\ PF - PT - TDS',
    values: { CTC: ctc, basicPct, hraPctOfBasic, pfPct },
    breakdown: taxRes.slabs || [],
    note: 'Employer PF and gratuity provision are part of CTC but not monthly cash. Old regime includes employee PF under 80C. Actual structure varies by employer; this is a planning model.'
  };
}

/* Gratuity under the Payment of Gratuity Act: 15/26 × last salary × years (max ₹20 lakh). */
function gratuity(inp) {
  const lastSalaryMonthly = need(inp, 'lastBasicDa');
  const yearsRaw = need(inp, 'years');
  const years = Math.floor(yearsRaw) + (yearsRaw - Math.floor(yearsRaw) > 0.5 ? 1 : 0); // >6 months counts as a full year
  const cap = 2000000;
  const raw = (15 / 26) * lastSalaryMonthly * years;
  const payable = Math.min(raw, cap);
  return {
    command: 'gratuity',
    result: { countedYears: years, rawGratuity: r2(raw), taxExemptGratuity: r2(payable), cappedAt20L: raw > cap },
    formula: 'G = \\frac{15}{26} \\times \\text{last salary} \\times \\text{years}',
    values: { salary: lastSalaryMonthly, years },
    note: 'Applies to employers covered by the Payment of Gratuity Act after 5 years of continuous service. Exempt up to ₹20 lakh for non-government employees; balance is taxable as salary.'
  };
}

/* Advance-tax instalments (15% / 45% / 75% / 100%) for the tax not covered by TDS. */
function advanceTax(inp) {
  const annualTaxLiability = need(inp, 'annualTaxLiability');
  const tdsExpected = need(inp, 'tdsExpected', 0);
  const due = Math.max(0, annualTaxLiability - tdsExpected);
  const applies = due >= 10000;
  const rows = [
    { by: '15 June', cumulativePct: 15 }, { by: '15 September', cumulativePct: 45 },
    { by: '15 December', cumulativePct: 75 }, { by: '15 March', cumulativePct: 100 }
  ].map((x, i, arr) => ({ ...x, cumulativeAmount: r2(applies ? due * x.cumulativePct / 100 : 0), instalment: r2(applies ? due * (x.cumulativePct - (i ? arr[i - 1].cumulativePct : 0)) / 100 : 0) }));
  return {
    command: 'advance-tax',
    result: { annualTaxLiability, tdsExpected, netAdvanceTaxDue: r2(due), advanceTaxApplies: applies },
    instalments: rows,
    formula: 'Instalment_i = Due \\times (cum_i - cum_{i-1})',
    note: 'Advance tax applies when net liability ≥ ₹10,000. Salaried people usually have it covered by TDS; for capital gains or business income it falls due in the same year. Late/short payment attracts interest (1%/month).'
  };
}

/* Capital gains tax (post-23 July 2024 rules). */
function capitalGains(inp) {
  const buy = need(inp, 'buy');
  const sell = need(inp, 'sell');
  const units = need(inp, 'units', 1);
  const type = String(inp.type || 'equity_ltcg').toLowerCase();
  const otherIncome = need(inp, 'otherIncome', 0);
  const gain = (sell - buy) * units;
  let taxable = 0, ratePct = 0, tax = 0, note = '';
  if (type === 'equity_stcg') { taxable = Math.max(0, gain); ratePct = 20; tax = taxable * 0.20; note = 'Listed equity STCG = 20% when held ≤ 12 months.'; }
  else if (type === 'equity_ltcg') { const exemption = need(inp, 'exemption', 125000); taxable = Math.max(0, gain - exemption); ratePct = 12.5; tax = taxable * 0.125; note = 'Listed equity LTCG = 12.5% above ₹1,25,000 exemption per year (holding > 12 months).'; }
  else if (type === 'other_ltcg') { taxable = Math.max(0, gain); ratePct = 12.5; tax = taxable * 0.125; note = 'Other assets LTCG = 12.5% without indexation (holding > 24 months).'; }
  else if (type === 'slab') { taxable = Math.max(0, gain); const t = incomeTax({ income: otherIncome + taxable, regime: inp.regime || 'new', salaried: inp.salaried !== false }); const baseT = incomeTax({ income: otherIncome, regime: inp.regime || 'new', salaried: inp.salaried !== false }); tax = t.result.totalTax - baseT.result.totalTax; ratePct = taxable > 0 ? r2((tax / taxable) * 100) : 0; note = 'Debt gains taxed at slab rates (shorter holding for debt MFs as per current law — verify the scheme).'; }
  else throw new Error('type must be equity_stcg|equity_ltcg|other_ltcg|slab');
  const cess = type === 'slab' ? 0 : tax * 0.04;
  return {
    command: 'capital-gains',
    result: { type, gain: r2(gain), taxableGain: r2(taxable), ratePct, taxBeforeCess: r2(tax), cess: r2(cess), totalTax: r2(tax + cess), netProceeds: r2(sell * units - (tax + cess)) },
    formula: 'Tax = (Sell - Buy) \\times units \\times rate',
    values: { buy, sell, units, otherIncome },
    note: note + ' Special-rate gains are excluded from the 87A rebate in the new regime and need surcharge if income is above ₹50L — check before filing.'
  };
}

/* ------------------------------------------------------------------ */
/* 6. Budget + goals                                                   */
/* ------------------------------------------------------------------ */
function budget(inp) {
  const income = need(inp, 'income');
  const needs = need(inp, 'needs', income * 0.5);
  const wants = need(inp, 'wants', income * 0.3);
  const savings = need(inp, 'savings', income * 0.2);
  const spend = needs + wants + savings;
  return {
    command: 'budget',
    result: {
      income, needs: r2(needs), wants: r2(wants), savings: r2(savings),
      needsPct: r2((needs / income) * 100), wantsPct: r2((wants / income) * 100), savingsPct: r2((savings / income) * 100),
      surplus: r2(income - spend), savingsRatePct: r2((savings / income) * 100),
      recommended: { needs: r2(income * 0.5), wants: r2(income * 0.3), savings: r2(income * 0.2) }
    },
    formula: 'Savings\\ rate = \\frac{Savings}{Income} \\times 100',
    note: '50/30/20 is a starting rule, not a law. Emergency fund first: 6 months of expenses.'
  };
}

function emergencyFund(inp) {
  const monthlyExpense = need(inp, 'monthlyExpense');
  const months = need(inp, 'months', 6);
  const have = need(inp, 'have', 0);
  const target = monthlyExpense * months;
  return {
    command: 'emergency-fund',
    result: { target: r2(target), have: r2(have), gap: r2(Math.max(0, target - have)), monthsCovered: r4(have / monthlyExpense) },
    formula: 'Target = monthly\\ expense \\times months',
    note: 'Freelancers and single earners: 9–12 months.'
  };
}

/* Multi-goal SIP plan: inflate each goal, compute the SIP, allocate capacity in time order. */
function goalPlan(inp) {
  const goalsIn = inp.goals;
  if (!Array.isArray(goalsIn) || goalsIn.length === 0) throw new Error('goals array needed: [{name, targetToday, years, inflation}]');
  const ratePct = need(inp, 'rate', 12);
  const capacity = need(inp, 'monthlyCapacity');
  const inflationDefault = need(inp, 'inflation', 6);
  const goals = goalsIn.map((g) => {
    const targetToday = Number(g.targetToday);
    const years = Number(g.years);
    const infl = g.inflation != null ? Number(g.inflation) : inflationDefault;
    const futureTarget = targetToday * Math.pow(1 + infl / 100, years);
    const monthlyNeeded = goalSip({ target: futureTarget, rate: ratePct, years }).result.monthlyNeeded;
    return { name: g.name || 'goal', years, targetToday, futureTarget: r2(futureTarget), monthlyNeeded };
  }).sort((a, b) => a.years - b.years);
  let left = capacity;
  let totalNeeded = 0, totalAllocated = 0;
  for (const g of goals) {
    g.allocated = r2(Math.min(left, g.monthlyNeeded));
    g.fundedPct = g.monthlyNeeded > 0 ? r2((g.allocated / g.monthlyNeeded) * 100) : 100;
    g.status = g.allocated >= g.monthlyNeeded - 0.5 ? 'funded' : g.allocated > 0 ? 'partial' : 'unfunded';
    left -= g.allocated;
    totalNeeded += g.monthlyNeeded; totalAllocated += g.allocated;
  }
  return {
    command: 'goal-plan',
    result: { monthlyCapacity: capacity, totalMonthlyNeeded: r2(totalNeeded), totalAllocated: r2(totalAllocated), unallocated: r2(left), feasible: left >= 0, shortfallMonthly: r2(Math.max(0, totalNeeded - capacity)) },
    goals,
    formula: 'P_g = \\frac{Target_g(1+i)^{n_g} \\cdot r}{((1+r)^{12n_g}-1)(1+r)}',
    note: 'Goals are funded in order of how soon they arrive. Partial means you need more capacity or a lower target.'
  };
}

/* ------------------------------------------------------------------ */
/* 7. Business                                                         */
/* ------------------------------------------------------------------ */
function business(inp) {
  const revenue = need(inp, 'revenue');
  const cogs = need(inp, 'cogs', 0);
  const opex = need(inp, 'opex', 0);
  const depreciation = need(inp, 'depreciation', 0);
  const interest = need(inp, 'interest', 0);
  const taxRate = need(inp, 'taxRate', 25);
  const gross = revenue - cogs;
  const ebitda = gross - opex;
  const ebit = ebitda - depreciation;
  const pbt = ebit - interest;
  const tax = Math.max(0, pbt) * taxRate / 100;
  const pat = pbt - tax;
  return {
    command: 'business',
    result: {
      grossProfit: r2(gross), grossMarginPct: r2((gross / revenue) * 100),
      ebitda: r2(ebitda), ebitdaMarginPct: r2((ebitda / revenue) * 100),
      ebit: r2(ebit), pbt: r2(pbt), tax: r2(tax), pat: r2(pat), netMarginPct: r2((pat / revenue) * 100)
    },
    formula: 'PAT = (Revenue - COGS - Opex - Dep - Interest) \\times (1 - tax)',
    note: 'Margins are on revenue, not on cost.'
  };
}

function breakEven(inp) {
  const fixed = need(inp, 'fixedCost');
  const price = need(inp, 'pricePerUnit');
  const varCost = need(inp, 'variableCostPerUnit');
  const cm = price - varCost;
  if (cm <= 0) throw new Error('price must be above variable cost');
  const units = fixed / cm;
  return {
    command: 'breakeven',
    result: {
      contributionPerUnit: r2(cm), contributionMarginPct: r2((cm / price) * 100),
      breakEvenUnits: Math.ceil(units), breakEvenRevenue: r2(units * price),
      unitsForTargetProfit: inp.targetProfit ? Math.ceil((fixed + Number(inp.targetProfit)) / cm) : null
    },
    formula: 'Q = \\frac{Fixed\\ cost}{Price - Variable\\ cost}',
    note: 'Break-even ignores tax and financing cost.'
  };
}

function ratios(inp) {
  const ca = need(inp, 'currentAssets', 0), cl = need(inp, 'currentLiabilities', 0);
  const inv = need(inp, 'inventory', 0);
  const debt = need(inp, 'totalDebt', 0), equity = need(inp, 'equity', 0);
  const pat = need(inp, 'pat', 0), revenue = need(inp, 'revenue', 0), assets = need(inp, 'totalAssets', 0);
  const ebit = need(inp, 'ebit', 0), interest = need(inp, 'interest', 0);
  const cash = need(inp, 'cash', 0), monthlyBurn = need(inp, 'monthlyBurn', 0);
  const debtService = need(inp, 'annualDebtService', 0);
  return {
    command: 'ratios',
    result: {
      currentRatio: cl ? r2(ca / cl) : null,
      quickRatio: cl ? r2((ca - inv) / cl) : null,
      debtToEquity: equity ? r2(debt / equity) : null,
      roePct: equity ? r2((pat / equity) * 100) : null,
      roaPct: assets ? r2((pat / assets) * 100) : null,
      netMarginPct: revenue ? r2((pat / revenue) * 100) : null,
      interestCoverage: interest ? r2(ebit / interest) : null,
      dscr: debtService ? r2((ebit + need(inp, 'depreciation', 0)) / debtService) : null,
      runwayMonths: monthlyBurn ? r2(cash / monthlyBurn) : null
    },
    formula: 'Current = \\frac{CA}{CL};\\ D/E = \\frac{Debt}{Equity};\\ DSCR = \\frac{EBITDA}{Debt\\ service}',
    note: 'DSCR below 1.0 means cash flow does not cover debt service. Runway below 6 months is a red flag.'
  };
}

/* ------------------------------------------------------------------ */
/* 8. Valuation & markets — NPV/IRR, DCF, DDM, bond, option, WACC      */
/* ------------------------------------------------------------------ */
function npvIrr(inp) {
  const flows = inp.cashflows;
  if (!Array.isArray(flows) || flows.length < 2) throw new Error('cashflows array needed');
  const cfs = flows.map((f) => (typeof f === 'number' ? f : Number(f.cf ?? f.amount)));
  if (cfs.some((x) => !Number.isFinite(x))) throw new Error('bad cashflow');
  const discPct = need(inp, 'rate', 10);
  const r = discPct / 100;
  let npv = 0;
  for (let t = 0; t < cfs.length; t++) npv += cfs[t] / Math.pow(1 + r, t);
  const f = (rate) => cfs.reduce((s, cf, t) => s + cf / Math.pow(1 + rate, t), 0);
  let lo = -0.9999, hi = 10;
  let irr = null;
  if (f(lo) * f(hi) < 0) {
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
    irr = (lo + hi) / 2;
  }
  let cum = 0, payback = null, dcum = 0, dPayback = null;
  for (let t = 0; t < cfs.length; t++) {
    cum += cfs[t];
    if (payback === null && t > 0 && cum >= 0) payback = t;
    dcum += cfs[t] / Math.pow(1 + r, t);
    if (dPayback === null && t > 0 && dcum >= 0) dPayback = t;
  }
  return {
    command: 'npv-irr',
    result: { npv: r2(npv), irrPct: irr === null ? null : r4(irr * 100), discountRatePct: discPct, paybackYears: payback, discountedPaybackYears: dPayback, totalInflow: r2(cfs.filter((x) => x > 0).reduce((s, x) => s + x, 0)), totalOutflow: r2(-cfs.filter((x) => x < 0).reduce((s, x) => s + x, 0)) },
    formula: 'NPV = \\sum_{t=0}^{n} \\frac{CF_t}{(1+r)^t} \\;,\\quad IRR:\\ NPV = 0',
    values: { r: r4(r), n: cfs.length - 1 },
    note: 'Accept when NPV > 0 and IRR exceeds the cost of capital. IRR assumes reinvestment at IRR; use NPV for ranking.'
  };
}

function dcf(inp) {
  const fcf0 = need(inp, 'fcf0');
  const waccPct = need(inp, 'wacc');
  const growthPct = need(inp, 'growth', 10);
  const years = Math.round(need(inp, 'years', 5));
  const terminalGrowthPct = need(inp, 'terminalGrowth', 4);
  const netDebt = need(inp, 'netDebt', 0);
  const shares = need(inp, 'shares', 0);
  const wacc = waccPct / 100, g = growthPct / 100, tg = terminalGrowthPct / 100;
  if (wacc <= tg) throw new Error('WACC must be greater than terminal growth');
  let pv = 0, fcf = fcf0;
  const rows = [];
  for (let t = 1; t <= years; t++) {
    fcf = fcf * (1 + g);
    const d = fcf / Math.pow(1 + wacc, t);
    pv += d;
    rows.push({ year: t, fcf: r2(fcf), discountFactor: r4(1 / Math.pow(1 + wacc, t)), presentValue: r2(d) });
  }
  const tv = (fcf * (1 + tg)) / (wacc - tg);
  const pvTV = tv / Math.pow(1 + wacc, years);
  const ev = pv + pvTV;
  const equity = ev - netDebt;
  return {
    command: 'dcf',
    result: { enterpriseValue: r2(ev), pvExplicit: r2(pv), terminalValue: r2(tv), pvTerminal: r2(pvTV), terminalSharePct: r2((pvTV / ev) * 100), equityValue: r2(equity), valuePerShare: shares > 0 ? r2(equity / shares) : null },
    formula: 'EV = \\sum_{t=1}^{n} \\frac{FCF_0(1+g)^t}{(1+WACC)^t} + \\frac{TV_n}{(1+WACC)^n},\\ TV_n = \\frac{FCF_n(1+g_\\infty)}{WACC - g_\\infty}',
    values: { fcf0, g: r4(g), wacc: r4(wacc), tg: r4(tg), n: years },
    schedule: rows,
    note: 'A model, not a truth: most of the value sits in the terminal term — change g or WACC and see how much it moves. Net debt = debt − cash.'
  };
}

function ddm(inp) {
  const requiredPct = need(inp, 'requiredReturn');
  const growthPct = need(inp, 'growth', 5);
  const r = requiredPct / 100, g = growthPct / 100;
  if (r <= g) throw new Error('required return must be greater than dividend growth for the Gordon model');
  let d1;
  if (inp.d1 != null) d1 = Number(inp.d1);
  else d1 = need(inp, 'd0') * (1 + g);
  const price = d1 / (r - g);
  return {
    command: 'ddm',
    result: { d1: r2(d1), valuePerShare: r2(price), impliedDividendYieldPct: r2((d1 / price) * 100), impliedTotalReturnPct: r2(((d1 / price) + g) * 100) },
    formula: 'P_0 = \\frac{D_1}{r - g}',
    values: { D1: r2(d1), r: r4(r), g: r4(g) },
    note: 'Gordon growth model: only for stable dividend payers with g < r. High-growth firms need a multi-stage model.'
  };
}

function bond(inp) {
  const face = need(inp, 'face', 1000);
  const couponPct = need(inp, 'coupon');
  const years = need(inp, 'years');
  const freq = Math.round(need(inp, 'freq', 2));
  const ytmGiven = inp.ytm != null ? Number(inp.ytm) : null;
  const priceGiven = inp.price != null ? Number(inp.price) : null;
  const n = Math.round(years * freq);
  const c = face * (couponPct / 100) / freq;
  const priceAt = (y) => { let p = 0; for (let t = 1; t <= n; t++) p += c / Math.pow(1 + y, t); return p + face / Math.pow(1 + y, n); };
  let y = ytmGiven != null ? ytmGiven / 100 / freq : null;
  if (y === null) {
    if (priceGiven === null) throw new Error('give ytm or price');
    let lo = 0, hi = 1;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (priceAt(mid) > priceGiven) lo = mid; else hi = mid; }
    y = (lo + hi) / 2;
  }
  const price = priceGiven !== null && ytmGiven === null ? priceGiven : priceAt(y);
  let mac = 0, conv = 0;
  for (let t = 1; t <= n; t++) {
    const pv = (t === n ? c + face : c) / Math.pow(1 + y, t);
    mac += t * pv;
    conv += t * (t + 1) * pv;
  }
  mac = mac / price / freq; // years
  const mod = mac / (1 + y);
  const convexity = conv / (price * Math.pow(1 + y, 2)) / (freq * freq);
  return {
    command: 'bond',
    result: { price: r2(price), ytmPct: r4(y * freq * 100), couponPerPeriod: r2(c), periods: n, currentYieldPct: r2((face * couponPct / 100 / price) * 100), macaulayDurationYears: r4(mac), modifiedDuration: r4(mod), convexity: r4(convexity) },
    formula: 'P = \\sum_{t=1}^{n} \\frac{c}{(1+y)^t} + \\frac{F}{(1+y)^n} \\;,\\quad D_{mod} = \\frac{D_{Mac}}{1+y}',
    values: { face, couponPct, years, freq, yPeriod: r6(y) },
    note: 'If yields rise 1%, price falls ≈ modified duration % (convexity softens it). Verify day-count and settlement conventions for a real trade.'
  };
}

function erfApprox(x) {
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return sign * y;
}
function normCdf(x) { return 0.5 * (1 + erfApprox(x / Math.SQRT2)); }
function normPdf(x) { return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI); }

function optionBS(inp) {
  const S = need(inp, 'spot');
  const K = need(inp, 'strike');
  const r = need(inp, 'rate') / 100;
  const sigma = need(inp, 'vol') / 100;
  const T = need(inp, 'years');
  const q = need(inp, 'divYield', 0) / 100;
  const type = String(inp.type || 'call').toLowerCase();
  if (!(T > 0) || !(sigma > 0) || !(S > 0) || !(K > 0)) throw new Error('spot, strike, vol, years must be > 0');
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);
  const disc = Math.exp(-r * T), dq = Math.exp(-q * T);
  const call = S * dq * normCdf(d1) - K * disc * normCdf(d2);
  const put = K * disc * normCdf(-d2) - S * dq * normCdf(-d1);
  const isCall = type === 'call';
  const delta = isCall ? dq * normCdf(d1) : dq * (normCdf(d1) - 1);
  const gamma = (dq * normPdf(d1)) / (S * sigma * Math.sqrt(T));
  const vega = (S * dq * normPdf(d1) * Math.sqrt(T)) / 100;
  const theta = (isCall
    ? (-S * dq * normPdf(d1) * sigma / (2 * Math.sqrt(T)) - r * K * disc * normCdf(d2) + q * S * dq * normCdf(d1))
    : (-S * dq * normPdf(d1) * sigma / (2 * Math.sqrt(T)) + r * K * disc * normCdf(-d2) - q * S * dq * normCdf(-d1))) / 365;
  const rho = (isCall ? K * T * disc * normCdf(d2) : -K * T * disc * normCdf(-d2)) / 100;
  return {
    command: 'option-bs',
    result: { type, price: r2(isCall ? call : put), delta: r4(delta), gamma: r6(gamma), vegaPer1PctVol: r4(vega), thetaPerDay: r4(theta), rhoPer1PctRate: r4(rho), parityCheckCallMinusPut: r2(call - put), forwardMinusStrikePV: r2(S * dq - K * disc) },
    formula: 'C = S e^{-qT}N(d_1) - K e^{-rT}N(d_2),\\quad d_{1,2} = \\frac{\\ln(S/K) + (r-q \\pm \\tfrac{1}{2}\\sigma^2)T}{\\sigma\\sqrt{T}}',
    values: { S, K, r: r4(r), sigma: r4(sigma), T, q: r4(q) },
    note: 'European option, no early exercise, constant vol and rate. Real markets: vol smile, transaction costs, and IV moves dominate. Parity check must equal forward − strike PV.'
  };
}

function wacc(inp) {
  const E = need(inp, 'equity');
  const D = need(inp, 'debt', 0);
  const taxPct = need(inp, 'taxRate', 25);
  let kePct = inp.costEquity != null ? Number(inp.costEquity) : null;
  if (kePct === null) {
    const rf = need(inp, 'rf', 7), beta = need(inp, 'beta', 1), mrp = need(inp, 'mrp', 6);
    kePct = rf + beta * mrp;
  }
  const kdPct = need(inp, 'costDebt', 8);
  const V = E + D;
  if (V <= 0) throw new Error('equity + debt must be > 0');
  const wE = E / V, wD = D / V;
  const waccPct = wE * kePct + wD * kdPct * (1 - taxPct / 100);
  return {
    command: 'wacc',
    result: { weightEquityPct: r2(wE * 100), weightDebtPct: r2(wD * 100), costEquityPct: r2(kePct), afterTaxCostDebtPct: r2(kdPct * (1 - taxPct / 100)), waccPct: r2(waccPct) },
    formula: 'WACC = \\frac{E}{V}k_e + \\frac{D}{V}k_d(1-t)',
    values: { E, D, t: r4(taxPct / 100), kd: r4(kdPct / 100) },
    note: 'Weights at market value, not book value. If costEquity was not given it is computed from CAPM: rf + beta × market risk premium.'
  };
}

function capm(inp) {
  const rf = need(inp, 'rf');
  const beta = need(inp, 'beta');
  const mrp = need(inp, 'mrp');
  return {
    command: 'capm',
    result: { expectedReturnPct: r2(rf + beta * mrp), riskFreePct: rf, beta, marketRiskPremiumPct: mrp, equityRiskPremiumUsedPct: r2(beta * mrp) },
    formula: 'E[R] = r_f + \\beta (E[R_m] - r_f)',
    values: { rf, beta, mrp },
    note: 'CAPM is a one-factor model: beta is estimated from history and the risk premium is an assumption. Treat the output as a range, not a point.'
  };
}

/* Return-series statistics: annualised return, volatility, Sharpe, Sortino, max drawdown, calmar. */
function metrics(inp) {
  const rets = (inp.returns || []).map(Number);
  if (rets.length < 2 || rets.some((x) => !Number.isFinite(x))) throw new Error('returns array (percent per period) needed');
  const ppy = need(inp, 'periodsPerYear', 12);
  const rf = need(inp, 'rf', 6) / 100;
  const dec = rets.map((x) => x / 100);
  const n = dec.length;
  const mean = dec.reduce((s, x) => s + x, 0) / n;
  let prod = 1; for (const x of dec) prod *= 1 + x;
  const geom = Math.pow(prod, ppy / n) - 1;
  const arith = mean * ppy;
  const variance = dec.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1);
  const vol = Math.sqrt(variance) * Math.sqrt(ppy);
  const down = dec.filter((x) => x < 0);
  const downsideDev = down.length ? Math.sqrt(down.reduce((s, x) => s + x * x, 0) / n) * Math.sqrt(ppy) : 0;
  let wealth = 1, peak = 1, maxDD = 0;
  for (const x of dec) { wealth *= 1 + x; if (wealth > peak) peak = wealth; const dd = 1 - wealth / peak; if (dd > maxDD) maxDD = dd; }
  return {
    command: 'metrics',
    result: {
      periods: n, periodsPerYear: ppy, cagrPct: r2(geom * 100), arithmeticAnnualPct: r2(arith * 100), volatilityAnnualPct: r2(vol * 100),
      sharpe: vol > 0 ? r2((arith - rf) / vol) : null, sortino: downsideDev > 0 ? r2((arith - rf) / downsideDev) : null,
      maxDrawdownPct: r2(maxDD * 100), calmar: maxDD > 0 ? r2(geom / maxDD) : null,
      positivePeriodsPct: r2((dec.filter((x) => x > 0).length / n) * 100), riskFreePct: r2(rf * 100)
    },
    formula: 'Sharpe = \\frac{\\bar{r}_{ann} - r_f}{\\sigma_{ann}} \\;,\\quad MDD = \\max_t\\left(1 - \\frac{W_t}{\\max_{s\\le t} W_s}\\right)',
    values: { n, ppy },
    note: 'Sample volatility (n−1). Sharpe uses the arithmetic annual mean; CAGR is the compounded growth. Max drawdown is peak-to-trough on the wealth index.'
  };
}

/* Two-asset portfolio: expected return, risk, diversification benefit. */
function portfolio(inp) {
  const w1 = need(inp, 'w1Pct', 60) / 100;
  const w2 = 1 - w1;
  const r1 = need(inp, 'r1'), s1 = need(inp, 's1');
  const r2in = need(inp, 'r2'), s2 = need(inp, 's2');
  const corr = need(inp, 'corr', 0.3);
  if (corr < -1 || corr > 1) throw new Error('corr must be between -1 and 1');
  const ret = w1 * r1 + w2 * r2in;
  const vol = Math.sqrt(w1 * w1 * s1 * s1 + w2 * w2 * s2 * s2 + 2 * w1 * w2 * s1 * s2 * corr);
  const weightedVol = w1 * s1 + w2 * s2;
  return {
    command: 'portfolio',
    result: { weights: [r2(w1 * 100), r2(w2 * 100)], expectedReturnPct: r2(ret), volatilityPct: r2(vol), weightedAverageVolPct: r2(weightedVol), diversificationBenefitPct: r2(weightedVol - vol), returnPerUnitRisk: vol > 0 ? r2(ret / vol) : null },
    formula: '\\sigma_p = \\sqrt{w_1^2\\sigma_1^2 + w_2^2\\sigma_2^2 + 2w_1w_2\\sigma_1\\sigma_2\\rho}',
    values: { w1: r4(w1), r1, s1, r2: r2in, s2, rho: corr },
    note: 'Lower correlation = bigger diversification benefit. Correlation is not stable — it rises in crashes.'
  };
}

/* Rent vs buy: monthly cash-flow simulation of both paths to the same horizon. */
function rentVsBuy(inp) {
  const price = need(inp, 'propertyPrice');
  const downPct = need(inp, 'downPaymentPct', 20);
  const loanRate = need(inp, 'loanRate', 8.5);
  const loanYears = need(inp, 'loanYears', 20);
  const stampPct = need(inp, 'stampDutyPct', 7);
  const monthlyRent = need(inp, 'monthlyRent');
  const rentGrowthPct = need(inp, 'rentGrowthPct', 5);
  const appreciationPct = need(inp, 'appreciationPct', 6);
  const investReturnPct = need(inp, 'investReturnPct', 10);
  const maintenancePct = need(inp, 'maintenancePct', 1);
  const horizon = Math.round(need(inp, 'horizonYears', 10));
  const sellCostPct = need(inp, 'sellingCostPct', 2);
  const down = price * downPct / 100;
  const stamp = price * stampPct / 100;
  const loan = price - down;
  const n = Math.round(loanYears * 12);
  const emiM = emiCore(loan, loanRate, n);
  const rL = loanRate / 1200;
  const rI = investReturnPct / 1200;
  const maintM0 = price * maintenancePct / 100 / 12;
  const appM = Math.pow(1 + appreciationPct / 100, 1 / 12) - 1;
  const rentG = Math.pow(1 + rentGrowthPct / 100, 1 / 12) - 1;
  let bal = loan, home = price, port = down + stamp, rent = monthlyRent, ownerOut = 0, renterOut = 0;
  let contributions = down + stamp;
  const timeline = [];
  for (let m = 1; m <= horizon * 12; m++) {
    // owner month
    const int = bal * rL;
    const prin = Math.min(bal, emiM - int);
    const loanPay = bal > 0.5 ? emiM : 0;
    const maint = maintM0 * Math.pow(1 + 0.04 / 12, m - 1);
    bal = Math.max(0, bal - prin);
    home *= 1 + appM;
    ownerOut = loanPay + maint;
    // renter month
    const rentPay = rent;
    const diff = ownerOut - rentPay;
    port = port * (1 + rI) + diff;
    if (diff < 0) contributions += -diff;
    rent *= 1 + rentG;
    renterOut = rentPay;
    if (m % 12 === 0) {
      const ownerNet = home * (1 - sellCostPct / 100) - bal;
      timeline.push({ year: m / 12, ownerNetWorth: r2(ownerNet), renterNetWorth: r2(port) });
    }
  }
  const ownerNet = home * (1 - sellCostPct / 100) - bal;
  let crossoverYear = null;
  for (const t of timeline) if (crossoverYear === null && t.ownerNetWorth >= t.renterNetWorth) crossoverYear = t.year;
  return {
    command: 'rent-vs-buy',
    result: {
      horizonYears: horizon, emi: r2(emiM), downPayment: r2(down), stampDuty: r2(stamp), loanAmount: r2(loan),
      homeValueAtEnd: r2(home), loanBalanceAtEnd: r2(bal), ownerNetWorth: r2(ownerNet), renterNetWorth: r2(port),
      differenceOwnerMinusRenter: r2(ownerNet - port), winner: ownerNet > port ? 'buy' : 'rent', crossoverYear
    },
    formula: 'Owner = Home_T(1-\\text{sell cost}) - Loan_T \\;,\\quad Renter = FV(Down + Stamp + \\Sigma(EMI + Maint - Rent))',
    values: { price, downPct, loanRate, loanYears, monthlyRent, rentGrowthPct, appreciationPct, investReturnPct, horizon },
    timeline,
    note: 'Every number is an assumption. Change appreciation and invest return and the winner often flips. Rent is assumed to grow yearly; the renter invests the difference monthly; no tax on gains, no rent inflation cap.'
  };
}


/* ------------------------------------------------------------------ */
/* 9. Research-grade additions: XNPV, MIRR, VaR/CVaR                   */
/* ------------------------------------------------------------------ */
function xnpv(inp) {
  const flows = inp.cashflows;
  if (!Array.isArray(flows) || flows.length < 2) throw new Error('cashflows array needed: [{date, amount}]');
  const discPct = need(inp, 'rate');
  const pts = flows.map((f) => ({ t: new Date(f.date).getTime(), v: Number(f.amount) }));
  if (pts.some((p) => !Number.isFinite(p.t) || !Number.isFinite(p.v))) throw new Error('bad cashflow');
  const t0 = Math.min(...pts.map((p) => p.t));
  const years = pts.map((p) => (p.t - t0) / 86400000 / 365);
  const r = discPct / 100;
  const npvVal = pts.reduce((s, p, i) => s + p.v / Math.pow(1 + r, years[i]), 0);
  const invested = pts.filter((p) => p.v < 0).reduce((s, p) => s + -p.v, 0);
  const returned = pts.filter((p) => p.v > 0).reduce((s, p) => s + p.v, 0);
  return {
    command: 'xnpv',
    result: { xnpv: r2(npvVal), discountRatePct: discPct, invested: r2(invested), returned: r2(returned), netGain: r2(returned - invested), spanYears: r4(Math.max(...years)) },
    formula: 'XNPV = \\sum \\frac{C_t}{(1+r)^{d_t/365}}',
    values: { r: r4(r), n: pts.length },
    note: 'XNPV discounts on actual dates (365-day year) — the companion of XIRR. Positive XNPV at your hurdle rate = value creating.'
  };
}

function mirr(inp) {
  const flows = inp.cashflows;
  if (!Array.isArray(flows) || flows.length < 2) throw new Error('cashflows array needed (t=0..n, equal periods)');
  const cfs = flows.map((f) => (typeof f === 'number' ? f : Number(f.cf ?? f.amount)));
  if (cfs.some((x) => !Number.isFinite(x))) throw new Error('bad cashflow');
  if (!cfs.some((x) => x < 0) || !cfs.some((x) => x > 0)) throw new Error('need at least one negative and one positive cashflow');
  const finPct = need(inp, 'financeRate', 10);
  const reinPct = need(inp, 'reinvestRate', finPct);
  const n = cfs.length - 1;
  const rf = finPct / 100, rr = reinPct / 100;
  let pvNeg = 0, fvPos = 0;
  for (let t = 0; t <= n; t++) {
    if (cfs[t] < 0) pvNeg += cfs[t] / Math.pow(1 + rf, t);
    else fvPos += cfs[t] * Math.pow(1 + rr, n - t);
  }
  const mirrVal = Math.pow(fvPos / -pvNeg, 1 / n) - 1;
  return {
    command: 'mirr',
    result: { mirrPct: r4(mirrVal * 100), financeRatePct: finPct, reinvestRatePct: reinPct, pvNegatives: r2(pvNeg), fvPositives: r2(fvPos), periods: n },
    formula: 'MIRR = \\left(\\frac{FV(positive\\ CF,\\ r_{rein})}{-PV(negative\\ CF,\\ r_{fin})}\\right)^{1/n} - 1',
    values: { rf: r4(rf), rr: r4(rr), n },
    note: 'MIRR fixes IRR’s reinvestment assumption: positive flows grow at reinvestRate, negative flows discount at financeRate. Use MIRR when IRR looks too good.'
  };
}

function varRisk(inp) {
  const rets = (inp.returns || []).map(Number);
  if (rets.length < 5 || rets.some((x) => !Number.isFinite(x))) throw new Error('returns array (percent per period, at least 5) needed');
  const ppy = need(inp, 'periodsPerYear', 252);
  const conf = need(inp, 'confidence', 0.95);
  if (!(conf > 0.5 && conf < 1)) throw new Error('confidence must be between 0.5 and 1');
  const n = rets.length;
  const sorted = [...rets].sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(n - 1, Math.floor((1 - conf) * n) - 0));
  const varHist = -sorted[idx]; // positive number = loss
  const tail = sorted.slice(0, Math.max(1, idx + 1));
  const cvar = -tail.reduce((s, x) => s + x, 0) / tail.length;
  const mean = rets.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(rets.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1));
  const zMap = { 0.9: 1.2816, 0.95: 1.6449, 0.975: 1.96, 0.99: 2.3263 };
  const z = zMap[conf] || 1.6449;
  const varParam = -(mean - z * sd);
  return {
    command: 'var',
    result: {
      confidence: conf, periodsPerYear: ppy,
      varHistoricalPct: r2(varHist), cvarHistoricalPct: r2(cvar), varParametricPct: r2(varParam),
      varHistoricalBasis: 'per period', varAdaptive: null,
      varHistoricalScaledToPeriodPct: r2(varHist),
      worstPeriodPct: r2(sorted[0]), bestPeriodPct: r2(sorted[n - 1]), observations: n
    },
    formula: 'VaR_{\\alpha} = -q_{1-\\alpha}(R) \\,;\\quad CVaR = -E[R \\mid R \\le q_{1-\\alpha}] \\,;\\quad VaR_{param} = -(\\mu - z_{\\alpha}\\sigma)',
    values: { n, ppy, conf, z },
    note: 'Made simple: inputs are percent per period (e.g. daily %). VaR is a loss threshold at the given confidence; CVaR is the average loss beyond it. Historical VaR uses the empirical quantile; parametric assumes normality and understates fat tails.'
  };
}

/* ------------------------------------------------------------------ */
/* CLI + registry                                                      */
/* ------------------------------------------------------------------ */
const COMMANDS = {
  sip, 'stepup-sip': sip, 'goal-sip': goalSip, 'goal-stepup-sip': goalStepupSip, lumpsum, cagr, xirr, inflation, 'rule72': rule72, 'si-ci': siCi,
  emi, amortize, prepayment, 'flat-rate': flatRate, 'loan-eligibility': loanEligibility, 'prepay-vs-invest': prepayVsInvest,
  fd, rd, ppf, epf, swp, 'swp-corpus': swpCorpus, retirement, nps, ssy, nsc, kvp, scss, compare,
  tax: incomeTax, 'tax-both': taxBoth, hra, gst, salary, gratuity, 'advance-tax': advanceTax, 'capital-gains': capitalGains,
  budget, 'emergency-fund': emergencyFund, 'goal-plan': goalPlan,
  business, breakeven: breakEven, ratios,
  'npv-irr': npvIrr, xnpv, mirr, dcf, ddm, bond, 'option-bs': optionBS, wacc, capm, metrics, var: varRisk, portfolio, 'rent-vs-buy': rentVsBuy
};

function handshake() {
  return {
    name: NAME, version: VERSION, engine: 'node ' + process.versions.node,
    keyless: true, dependencies: 0,
    commands: Object.keys(COMMANDS).length,
    list: Object.keys(COMMANDS).sort(),
    taxYear: TAX_YEAR,
    status: 'OK'
  };
}

if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (!cmd || cmd === '--handshake' || cmd === 'handshake') {
      process.stdout.write(JSON.stringify(handshake(), null, 2) + '\n');
    } else if (cmd === '--help' || cmd === '-h') {
      console.log(NAME + ' ' + VERSION);
      console.log('usage: node finance.cjs <command> \'<json>\'');
      console.log(Object.keys(COMMANDS).sort().join(', '));
    } else if (COMMANDS[cmd]) {
      const input = arg ? JSON.parse(arg) : {};
      process.stdout.write(JSON.stringify(COMMANDS[cmd](input), null, 2) + '\n');
    } else {
      console.error('unknown command: ' + cmd);
      process.exit(2);
    }
  } catch (e) {
    console.error(JSON.stringify({ error: e.message, command: cmd }, null, 2));
    process.exit(1);
  }
}

module.exports = {
  ...COMMANDS,
  sip, goalSip, goalStepupSip, lumpsum, cagr, xirr, inflation, siCi, emi, amortize, prepayment, flatRate, loanEligibility, prepayVsInvest,
  fd, rd, ppf, epf, swp, swpCorpus, retirement, nps, ssy, nsc, kvp, scss, compare,
  tax: incomeTax, taxBoth, hra, gst, salary, gratuity, advanceTax, capitalGains,
  budget, emergencyFund, goalPlan, business, breakEven, ratios,
  npvIrr, xnpv, mirr, dcf, ddm, bond, optionBS, wacc, capm, metrics, varRisk, portfolio, rentVsBuy,
  handshake, VERSION, NAME, COMMANDS, r2, TAX_YEAR
};
