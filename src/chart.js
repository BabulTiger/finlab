#!/usr/bin/env node
'use strict';
/**
 * finlab chart 1.0.0 (adapted from finance-master chart by the same author) — dependency-free SVG/HTML chart card.
 * node chart.cjs <spec.json> [out-basename]
 * Spec: {title, subtitle, type:'line'|'bar', x:[], series:[{name,values,color}],
 *        stats:[{label,value,format:'inr'|'pct'|'num'}], formula, note, yUnit}
 * Writes <out>.html and <out>.svg in the out/ folder.
 */
const fs = require('fs');
const path = require('path');

const W = 900, H = 420, PAD = { l: 82, r: 40, t: 28, b: 56 };

const fmt = (v, kind) => {
  const n = Number(v);
  if (kind === 'inr') {
    if (Math.abs(n) >= 1e7) return '₹' + (n / 1e7).toFixed(2) + ' Cr';
    if (Math.abs(n) >= 1e5) return '₹' + (n / 1e5).toFixed(2) + ' L';
    return '₹' + Math.round(n).toLocaleString('en-IN');
  }
  if (kind === 'pct') return n.toFixed(1) + '%';
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

function niceMax(v) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (v <= m * exp) return m * exp;
  return 10 * exp;
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderSvg(spec, card) {
  const type = spec.type === 'bar' ? 'bar' : 'line';
  const x = spec.x || [];
  const series = spec.series || [];
  const all = series.flatMap((s) => s.values.map(Number));
  const maxY = niceMax(Math.max(...all, 1));
  const minY = 0;
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const xAt = (i) => PAD.l + (x.length <= 1 ? 0 : (i / (x.length - 1)) * plotW);
  const yAt = (v) => PAD.t + plotH - ((Number(v) - minY) / (maxY - minY)) * plotH;

  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const y = PAD.t + plotH - f * plotH;
    const val = minY + f * (maxY - minY);
    return `<line class="grid" x1="${PAD.l}" y1="${y.toFixed(1)}" x2="${W - PAD.r}" y2="${y.toFixed(1)}" stroke="#e6e2d8" stroke-width="1"/>` +
      `<text x="${PAD.l - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="tick">${esc(fmt(val, spec.yFormat || 'num'))}</text>`;
  }).join('');

  const xticks = x.map((label, i) => {
    const step = Math.ceil(x.length / 8);
    if (i % step !== 0 && i !== x.length - 1) return '';
    return `<text x="${xAt(i).toFixed(1)}" y="${H - PAD.b + 22}" text-anchor="middle" class="tick">${esc(label)}</text>`;
  }).join('');

  const colors = ['#2f6f6a', '#c2703d', '#4e79a7', '#8a5a8f'];

  const body = series.map((s, si) => {
    const color = s.color || colors[si % colors.length];
    if (type === 'bar') {
      const bw = Math.max(6, (plotW / x.length) * 0.5);
      return s.values.map((v, i) => `<rect x="${(xAt(i) - bw / 2).toFixed(1)}" y="${yAt(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(PAD.t + plotH - yAt(v)).toFixed(1)}" rx="4" fill="${color}" opacity="0.9"/>`).join('');
    }
    const pts = s.values.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
    const area = `${PAD.l},${PAD.t + plotH} ${pts} ${(W - PAD.r)},${PAD.t + plotH}`;
    const last = s.values.length - 1;
    const grad = `<linearGradient id="g${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.22"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient>`;
    return `<defs>${grad}</defs>` +
      (spec.area === false ? '' : `<polygon points="${area}" fill="url(#g${si})"/>`) +
      `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<text x="${(xAt(last) - 6).toFixed(1)}" y="${(yAt(s.values[last]) - 14).toFixed(1)}" text-anchor="end" class="label" fill="${color}">${esc(s.name + ' ' + fmt(s.values[last], spec.yFormat || 'num'))}</text>`;
  }).join('');

  const stats = (spec.stats || []).map((s) => `<div class="stat"><span class="k">${esc(s.label)}</span><span class="v">${esc(fmt(s.value, s.format || 'num'))}</span></div>`).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(spec.title)}">
<style>
.tick{font:12px system-ui,sans-serif;fill:#6b6b6b}
.label{font:13px Georgia,serif}
.title{font:600 22px Georgia,serif;fill:#161616}
.sub{font:13px system-ui,sans-serif;fill:#6b6b6b}
.note{font:12px system-ui,sans-serif;fill:#8a8a8a}
.formula{font:14px Georgia,serif;fill:#3d3d3d}
</style>
<rect class="bg" width="${W}" height="${H}" fill="#fffff8"/>
${card ? '' : `<text x="${PAD.l}" y="30" class="title">${esc(spec.title)}</text>`}
${card ? '' : `<text x="${PAD.l}" y="50" class="sub">${esc(spec.subtitle || '')}</text>`}
${grid}${xticks}${body}
</svg>`;

  return svg;
}

function renderHtml(spec) {
  const stats = (spec.stats || []).map((s) => `<div class="stat"><span class="k">${esc(s.label)}</span><span class="v">${esc(fmt(s.value, s.format || 'num'))}</span></div>`).join('');
  return `<!doctype html><meta charset="utf-8"><title>${esc(spec.title)}</title>
<style>
:root{color-scheme:light dark}
body{margin:0;padding:32px;background:#f4f1e8;font-family:system-ui,sans-serif;color:#161616}
.card{max-width:940px;margin:0 auto;background:#fffff8;border-radius:20px;padding:28px 28px 22px;box-shadow:0 2px 24px rgba(0,0,0,.07)}
h1{font:600 22px Georgia,serif;margin:0 0 4px}
.sub{color:#6b6b6b;font-size:13px;margin:0 0 18px}
.stats{display:flex;gap:28px;margin:0 0 8px;flex-wrap:wrap}
.stat .k{display:block;font-size:12px;color:#6b6b6b}
.stat .v{font-size:20px;font-variant-numeric:tabular-nums;font-weight:600}
svg{width:100%;height:auto;display:block}
.formula{margin:14px 0 0;font-family:Georgia,serif;font-size:14px;color:#3d3d3d;white-space:pre-wrap}
.note{margin:10px 0 0;font-size:12px;color:#8a8a8a}
@media (prefers-color-scheme:dark){body{background:#151515;color:#ddd}.card{background:#1b1b1b}.sub,.stat .k,.note{color:#9a9a9a}.formula{color:#bbb}svg .bg{fill:#1b1b1b}svg .tick{fill:#9a9a9a}svg .grid{stroke:#333}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style>
<div class="card">
<h1>${esc(spec.title)}</h1><p class="sub">${esc(spec.subtitle || '')}</p>
<div class="stats">${stats}</div>
${renderSvg(spec, true)}
<p class="formula">${esc(spec.formula || '')}</p>
<p class="note">${esc(spec.note || '')}</p>
</div>`;
}

function build(spec) {
  return { svg: renderSvg(spec, false), html: renderHtml(spec) };
}

if (require.main === module) {
  const specPath = process.argv[2];
  if (!specPath) { console.error('usage: node chart.cjs <spec.json> [out-basename]'); process.exit(2); }
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const base = process.argv[3] || 'chart';
  const outDir = path.join(__dirname, '..', 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const { svg, html } = build(spec);
  const svgPath = path.join(outDir, base + '.svg');
  const htmlPath = path.join(outDir, base + '.html');
  fs.writeFileSync(svgPath, svg);
  fs.writeFileSync(htmlPath, html);
  console.log(JSON.stringify({ ok: true, svg: svgPath, html: htmlPath }, null, 2));
}

module.exports = { build, fmt };
