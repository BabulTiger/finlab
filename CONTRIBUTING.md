# Contributing to finlab

Thanks for helping. finlab is deliberately small: zero dependencies, pure Node ≥ 18, JSON in → JSON out.

## Ground rules

1. **No dependencies.** Standard library only (`node:test` for tests).
2. **One command = one pure function.** Input object → `{ command, result, formula, values, note }` (add `schedule`/`yearly`/`timeline` when useful). No hidden state, no I/O inside `src/engine.js`.
3. **Fail loudly.** Missing or non-numeric inputs throw `Error('missing input: x')` / `Error('input x is not a number')`. Never return `NaN`.
4. **Every formula is documented** in `docs/FORMULAS.md` (Math style) with a worked example and the common mistake.
5. **Every new command needs proof.** Add assertions to `scripts/selftest.js` — a known answer **and** an independent second computation where possible (e.g. bisection result fed back into the forward function). Copying the engine's own arithmetic does not count.
6. **Research fetchers:** return `source: { name, url, fetchedAt }`; put parsing in a pure exported function so it can be tested offline; throw `FetchError` with status + URL; never fabricate data.
7. **No secrets.** No API keys, no personal data, no tokens.

## Development

```bash
node scripts/selftest.js     # must print PASS 185 / 185 (or more)
node --test                  # node:test suites
FINLAB_LIVE=1 node --test    # optional live smoke (network)
node bench/bench.js          # ops/sec
node bin/finlab.js list
```

## Adding a command (checklist)

- [ ] function in `src/engine.js` (sectioned, small helpers, `need()` for inputs)
- [ ] registered in `COMMANDS` and `module.exports`
- [ ] grouped in `bin/finlab.js` `GROUPS`
- [ ] formula + example + mistake in `docs/FORMULAS.md`
- [ ] row in README command table
- [ ] selftest assertions (known value + independent check) and a `node:test` case
- [ ] `CHANGELOG.md` entry

## Commit messages

`feat: add …`, `fix: …`, `docs: …`, `test: …` — one logical change per commit.

## Reporting issues

Include: command + JSON input, expected vs actual, Node version, and `node scripts/selftest.js` output if the engine is involved.
