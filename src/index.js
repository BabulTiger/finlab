'use strict';
/**
 * finlab — zero-dependency finance engine + keyless research fetchers.
 *
 *   const { engine, research } = require('finlab');
 *   engine.sip({ monthly: 10000, rate: 12, years: 10 });      // deterministic math
 *   await research.company('AAPL');                            // live SEC EDGAR facts
 */
const engine = require('./engine.js');
const research = require('./research.js');

const VERSION = engine.VERSION;
const COMMANDS = engine.COMMANDS;
const commandNames = Object.keys(COMMANDS).sort();

module.exports = { engine, research, VERSION, COMMANDS, commandNames };
