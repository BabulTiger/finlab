# India income tax — FY 2026-27 (Tax Year 2026-27 / AY 2027-28)

Verified 25 Dec 2026 against 5 independent sources (listed at the bottom). **Slabs, the 87A rebate,
the standard deduction and the small-savings style limits are UNCHANGED from FY 2025-26** — the
Finance Act 2026 kept them as they were. The new Income-tax Act, 2025 took effect on 1 April 2026:
income from 1 Apr 2026 to 31 Mar 2027 is called **tax year 2026-27** in the new Act (the year older
articles call AY 2027-28).

> Check the date before reuse. Slabs change every Budget — if the date is not FY 2026-27, re-verify.

## New regime (default, section 115BAC)

| Taxable income | Rate |
|---|---|
| Up to ₹4,00,000 | Nil |
| ₹4,00,001 – ₹8,00,000 | 5% |
| ₹8,00,001 – ₹12,00,000 | 10% |
| ₹12,00,001 – ₹16,00,000 | 15% |
| ₹16,00,001 – ₹20,00,000 | 20% |
| ₹20,00,001 – ₹24,00,000 | 25% |
| Above ₹24,00,000 | 30% |

- Standard deduction: ₹75,000 (salary/pension only). A salaried person earning up to ₹12,75,000
  therefore pays zero tax.
- 87A rebate: up to ₹60,000 when taxable income ≤ ₹12,00,000. Slab tax at ₹12L is exactly
  ₹60,000 → nil tax. Marginal relief just above ₹12L: tax cannot exceed (income − ₹12,00,000)
  until roughly ₹12,70,588.
- Surcharge: 10% above ₹50L, 15% above ₹1Cr, 25% above ₹2Cr (no 37% in the new regime);
  marginal relief built into the engine.
- Deductions that stay in the new regime: employer NPS 80CCD(2) (up to 14% of salary),
  24(b) interest on a let-out property, 80CCH (Agniveer). **No 80C, 80D, HRA, self-occupied home-loan
  interest, or LTA.**
- Special-rate income (capital gains under 111A/112, lottery) gets **no 87A rebate**.

## Old regime

| Taxable income | Below 60 | 60–79 (resident) | 80+ (resident) |
|---|---|---|---|
| Nil up to | ₹2,50,000 | ₹3,00,000 | ₹5,00,000 |
| 5% band | 2.5–5L | 3–5L | — |
| 20% band | 5–10L | 5–10L | 5–10L |
| 30% above | ₹10,00,000 | ₹10,00,000 | ₹10,00,000 |

- Standard deduction ₹50,000.
- 87A rebate ₹12,500 when taxable income ≤ ₹5,00,000.
- Surcharge: 10/15/25/37% (37% above ₹5Cr).
- Deductions the engine accepts: `sec80C` (cap ₹1.5L), `sec80D` (cap ₹25,000; ₹50,000 if
  age ≥ 60), `nps80CCD1B` (cap ₹50k), `homeLoanInterest` (cap ₹2L), `hraExempt`, `other`.

## Cess and surcharge mechanics

Tax = (slab tax − 87A rebate ± marginal relief) + surcharge + 4% health & education cess.
Surcharge marginal relief is built in; the engine returns `surcharge`, `marginalRelief`,
`cess`, `totalTax`.

## Capital gains (post-23 July 2024, unchanged for FY 2026-27)

- Listed equity / equity MF: STCG 20% (≤ 12 months); LTCG 12.5% above ₹1,25,000 per year (> 12 months).
- Other assets: LTCG 12.5% without indexation (> 24 months).
- These are special-rate incomes: excluded from the 87A rebate; surcharge applies on high income.
- Engine: `capital-gains` with `type`: `equity_stcg` | `equity_ltcg` | `other_ltcg` | `slab`.
- Verify the sale date and the applicable law before quoting.

## TDS / compliance limits

- 80C overall cap ₹1,50,000 (PF, PPF, ELSS, life premium, principal, tuition).
- PPF: ₹500 minimum, ₹1,50,000 maximum per FY; 15-year maturity, EEE.
- FD/RD interest TDS: ₹40,000 (₹50,000 for senior citizens) per bank per FY.
- Advance tax: 15/45/75/100% by 15 Jun / 15 Sep / 15 Dec / 15 Mar; applies if net liability ≥ ₹10,000.
- ITR deadlines (Budget 2026 stagger): ITR-1/ITR-2 31 July; ITR-3/ITR-4 (no audit) 31 August;
  audit cases 31 October. Belated/revised 31 December.

## GST

Slabs 5%, 12%, 18%, 28% (plus 0% and special rates). Intra-state: CGST + SGST (half each).
Inter-state: IGST (full). Composition and exempt categories exist; never assume a rate — ask or verify.

## Small savings rates (pass the current rate — notified quarterly)

PPF ~7.1%, NSC ~7.7%, KVP ~7.5%, SCSS ~8.2%, Sukanya Samriddhi ~8.2% (last notified quarter before
this check). The engine has defaults for convenience; **always pass the quarter's notified rate** and
state the quarter you used.

## Common traps

1. Using the old regime by habit — the new regime is the default.
2. Forgetting the ₹75,000 standard deduction for salaried taxpayers.
3. Applying the 87A rebate to capital gains.
4. Using the 80D cap of ₹25,000 for a senior citizen (₹50,000) or vice versa.
5. Comparing pre-tax returns across instruments with different tax treatment.
6. Quoting a slab without FY — FY 2024-25 slabs were different from FY 2025-26 and FY 2026-27.
7. Treating "tax year 2026-27" and "AY 2027-28" as different years of income — they are the same year.

## Sources checked on 25 Dec 2026

1. TaxGuru, "Income Tax Calculator 2026-27: Old vs New Regime" (updated 27 Nov 2026) — slabs, 87A,
   standard deduction. https://taxguru.in/income-tax-calculator/comment-page-1/
2. Business Today, "Tax slabs FY 2026–27: What Budget 2026 changed for individual taxpayers"
   (1 Feb 2026) — slabs unchanged, ₹12.75L zero-tax threshold.
   https://www.businesstoday.in/personal-finance/tax/story/tax-slabs-fy-2026-27-what-budget-2026-changed-for-individual-taxpayers-and-which-regime-works-best-514044-2026-02-01
3. Oquilia Newsroom, "Union Budget 2026-27: Tax Slabs and Standard Deduction Unchanged"
   (1 Feb 2026, corrected 16 Jul 2026) — no changes to slabs/standard deduction/87A/NPS 50k;
   ITR deadlines staggered; new Income-tax Act 2025 effective 1 Apr 2026.
   https://www.oquilia.com/news/union-budget-2026-new-tax-slabs
4. Priyanka Personal Finance, "Income Tax Slabs 2026-27" (verified 10 Jul 2026) — slabs and ₹60,000
   rebate unchanged. https://www.priyankapersonalfinance.com/tax-changes-2026/income-tax-slabs-2026
5. Univest, "New Tax Regime Slabs FY 2026-27" (16 Dec 2026) — slab table, ₹12L rebate, 87A excluded
   on special-rate income. https://univest.in/blogs/new-tax-regime-slabs-fy-2026-27
