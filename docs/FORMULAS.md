# Formulas, worked example, common mistake

Every formula here is implemented in `src/engine.js` (command name in backticks). Use the engine, not
this file, to get numbers. This file is for explaining and for spotting errors.

## 1. SIP (annuity due, Indian convention)

$$FV = P \times \frac{(1+r)^n - 1}{r} \times (1+r)$$

- $P$ monthly amount, $r$ monthly rate = annual/12, $n$ months.
- ₹10,000, 12%, 10y: $r = 0.01$, $n = 120$, FV = ₹23,23,390.76; invested
  ₹12,00,000; gain ₹11,23,390.76.
- Mistake: using the annual rate directly, or dropping `(1+r)` and calling it
  "SIP" when you meant an ordinary annuity. The default bank/AMC calculator uses
  the due form.

Step-up SIP: contribution rises by `stepUpPct` every 12 months; compute month by
month, never with a single closed form.

## 2. EMI (reducing balance)

$$EMI = \frac{P \cdot r \cdot (1+r)^n}{(1+r)^n - 1}$$

- ₹10,00,000, 8.5%, 240 months: ₹8,678.23; total interest ₹10,82,775.76.
- Flat-rate loans: interest = P × rate × years; EMI = (P + interest)/n. A 8.5%
  flat loan costs roughly 15–16% reducing-balance. Say this when comparing.
- Prepayment: saving = base interest − interest with extra principal. Engine
  simulates month by month.

## 3. FD

$$A = P\left(1 + \frac{r}{m}\right)^{mt}$$

$m$ = 4 for quarterly (bank default). ₹1,00,000 at 7% for 5y → ₹1,41,477.82.
Effective annual yield = $(1+r/m)^m - 1$ = 7.19%.

## 4. RD (bank closed form)

$$M = P \times \frac{(1+i)^n - 1}{1 - (1+i)^{-1/3}}, \quad i = \frac{r}{400}$$

$n$ = months/3. ₹5,000 at 7% for 12 months → ₹62,307. Interest is taxable.

## 5. PPF

Deposit at the start of each year, annual compounding:

$$M = P \times \frac{(1+r)^n - 1}{r} \times (1+r)$$

₹1,50,000 × 15 years at 7.1% → ₹40,68,209. EEE: contribution, interest and
maturity are all tax-free.

## 6. CAGR vs XIRR

$$CAGR = \left(\frac{End}{Begin}\right)^{1/n} - 1$$

CAGR is for one entry and one exit. XIRR solves
$\sum C_t/(1+IRR)^{d_t/365} = 0$ and handles many dated cashflows — use it for
SIP portfolios. Absolute return is not annualised; never compare it to CAGR.

## 7. Inflation / real return

Future cost = $PV(1+i)^n$; today's money after n years = $FV/(1+i)^n$.
Exact real return = $(1+nominal)/(1+inflation) - 1$.

## 8. Tax

Slab tax is cumulative, not flat: income in each band is taxed at that band's
rate. Effective rate = total tax / gross income (always below the top slab).
Marginal rate = rate on the next rupee (the top slab).

## 9. Business

- Gross margin = (Revenue − COGS)/Revenue
- EBITDA margin = (Gross profit − Opex)/Revenue
- PAT = (EBIT − Interest) × (1 − tax)
- Break-even units = Fixed cost / (Price − Variable cost per unit)
- Break-even revenue = Fixed cost / contribution margin ratio
- Current ratio = CA/CL (healthy ≈ 1.5–2)
- Quick ratio = (CA − Inventory)/CL (≥ 1)
- D/E = Total debt / Equity (heavy above 2 for most businesses)
- Interest coverage = EBIT/Interest (below 2 is fragile)
- DSCR = EBITDA / Annual debt service (below 1.0 = default risk)
- Runway = Cash / monthly burn (below 6 months is a red flag)
- Rule of 40 (SaaS): growth% + profit margin% ≥ 40

## 10. Goal planning order

1. Emergency fund: 6 months of expenses (9–12 for freelancers).
2. Clear high-interest debt (credit card 30–40%, personal loan 12–20%).
3. Insure: term life = 10–15× annual income; health cover ≥ ₹5–10L.
4. Invest: equity for 7+ years, debt for 3–7, liquid for < 3.
5. Review yearly; rebalance when the mix drifts more than 5%.

## 11. Step-up SIP and goal with step-up

Starting SIP $P$ rising by $s$ every year:

$$FV = \sum_{y=0}^{n-1} P(1+s)^y \cdot \frac{(1+r)^{12}-1}{r}(1+r) \cdot (1+r)^{12(n-1-y)}$$

Engine: `goal-stepup-sip` finds $P$ by bisection on the month-by-month SIP loop and re-verifies.
₹1 Cr in 15y at 12% with 10% step-up → start ₹11,516/mo (flat SIP needs ₹19,819).

## 12. SWP planning

Corpus needed for a monthly withdrawal $W$ (month-end) over $n$ months at monthly rate $r$:

$$C = W \cdot \frac{1-(1+r)^{-n}}{r} \qquad W_{safe} = \frac{C \cdot r}{1-(1+r)^{-n}}$$

Engine: `swp-corpus` (rounds corpus UP and withdrawal DOWN to the paisa, then `swp` verifies).

## 13. Retirement / FIRE corpus

With $n$ years to retirement, $m$ years in retirement, inflation $i$, post-retirement return $r_p$:

$$rr = \frac{1+r_p}{1+i} - 1, \quad E = 12 \cdot E_0 (1+i)^n, \quad C_{needed} = E (1+rr)\frac{1-(1+rr)^{-m}}{rr}$$

Engine: `retirement` (returns corpus needed, projected corpus, gap, extra monthly SIP).
Mistake: using nominal return in retirement (the corpus looks 2–3× too big) or ignoring that the
first years of retirement carry sequence risk.

## 14. Flat rate → reducing rate

$$\text{EMI}_{flat} = \frac{P + P \cdot r_{flat} \cdot t}{n} = \frac{P r (1+r)^n}{(1+r)^n - 1} \Rightarrow r$$

Engine: `flat-rate` solves $r$ by bisection and returns nominal + effective rate.
₹5L at 9% flat for 5y → true nominal ≈ 15.7%, effective ≈ 16.9%.

## 15. Prepay vs invest

Same monthly budget (EMI + extra) on both paths:
- Prepay: pay the loan off, then invest the full budget at post-tax return $r_{post}$.
- Invest: pay the EMI for the full term and invest the extra at $r_{post}$.

Engine: `prepay-vs-invest` (month-by-month; closing-month surplus is invested too).
Mistake: comparing "interest saved" with "investment corpus" — the two paths have different timing.

## 16. Loan eligibility (EMI → principal)

$$P_{max} = EMI \cdot \frac{(1+r)^n - 1}{r(1+r)^n}$$

Engine: `loan-eligibility` (FOIR % of income or `maxEmi`).

## 17. Valuation & markets

- NPV = $\sum CF_t/(1+r)^t$; IRR solves NPV=0 (`npv-irr`).
- DCF: $EV = \sum \frac{FCF_0(1+g)^t}{(1+WACC)^t} + \frac{TV_n}{(1+WACC)^n}$,
  $TV_n = \frac{FCF_n(1+g_\infty)}{WACC - g_\infty}$ (`dcf`). Check the terminal share of EV — above ~80% means the answer is mostly assumption.
- DDM (Gordon): $P_0 = D_1/(r-g)$ (`ddm`), r must exceed g.
- Bond: $P=\sum c/(1+y)^t + F/(1+y)^n$; $D_{mod}=D_{Mac}/(1+y)$; convexity (`bond`).
- Black–Scholes: $C = S e^{-qT}N(d_1) - K e^{-rT}N(d_2)$ (`option-bs`); parity
  $C - P = S e^{-qT} - K e^{-rT}$ is checked inside the output.
- WACC = $\frac{E}{V}k_e + \frac{D}{V}k_d(1-t)$ (`wacc`), CAPM $E[R]=r_f+\beta \cdot MRP$ (`capm`).
- Return stats (`metrics`): Sharpe = $(\bar r_{ann}-r_f)/\sigma_{ann}$, Sortino uses downside
  deviation, max drawdown on the wealth index, Calmar = CAGR/MDD.
- Portfolio: $\sigma_p = \sqrt{w_1^2\sigma_1^2 + w_2^2\sigma_2^2 + 2w_1w_2\sigma_1\sigma_2\rho}$ (`portfolio`).

## 18. Rent vs buy, salary, small savings

- Rent vs buy: month-by-month both paths (`rent-vs-buy`). Every input is an assumption — show
  appreciation and invest return; the winner flips when they change.
- Salary: `salary` builds basic/HRA/special/employer PF/gratuity from CTC, then TDS from `tax`.
  Old regime automatically adds employee PF to 80C.
- Gratuity: $G = \frac{15}{26} \times \text{last salary} \times \text{years}$ (years > 6 months
  rounds up; exempt up to ₹20L) — `gratuity`.
- SSY: deposit 15 years, interest to 21 years (`ssy`). NSC/KVP: annual compounding (`nsc`, `kvp`).
  SCSS: quarterly payout (`scss`).

## 19. XNPV, MIRR, VaR/CVaR

- XNPV: $XNPV = \sum C_t/(1+r)^{d_t/365}$ on actual dates (`xnpv`) — companion of XIRR. For cashflows
  spaced exactly 365 days it equals `npv-irr`.
- MIRR: $MIRR = \left(\frac{FV(\text{positive } CF,\ r_{rein})}{-PV(\text{negative } CF,\ r_{fin})}\right)^{1/n} - 1$
  (`mirr`). When $r_{fin} = r_{rein} = IRR$ the MIRR equals the IRR (asserted in the self-test).
- VaR / CVaR (`var`): historical VaR $= -q_{1-\alpha}(R)$ (positive = loss), CVaR = mean loss beyond it,
  parametric VaR $= -(\mu - z_\alpha \sigma)$ with $z_{0.95}=1.6449$, $z_{0.99}=2.3263$. Inputs are
  percent per period (e.g. daily %). Historical VaR never assumes a distribution; parametric does —
  use both and say which you quote.

## Mistakes to call out

- Comparing an FD's pre-tax return with an equity fund's post-tax return.
- Mixing monthly and annual rates in one formula.
- Using CAGR for a SIP.
- Ignoring inflation in long goals (₹1 Cr in 20 years is not ₹1 Cr today).
- Quoting an EMI without the total interest — that is the real cost.
