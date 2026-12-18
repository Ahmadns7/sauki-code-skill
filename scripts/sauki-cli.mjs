#!/usr/bin/env node
// Sauki Code CLI — check a file or stdin for simplicity weight.
// Usage:
//   node scripts/sauki-cli.mjs path/to/file.ts [--kind code|prompt|plan] [--json] [--min 60]
//   cat prompt.txt | node scripts/sauki-cli.mjs --stdin --kind prompt
// Exit code 1 if score is below --min (default: no threshold).
import { readFileSync, statSync } from 'node:fs';
import { analyze, MAX_INPUT_CHARS } from '../lib/analyzer.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const file = args.find((a) => !a.startsWith('--') && a !== opt('--kind') && a !== opt('--min'));
const kind = opt('--kind', 'auto');
const min = Number(opt('--min', '0'));
const asJson = args.includes('--json');

if (!['auto', 'code', 'prompt', 'plan'].includes(kind)) {
  console.error('--kind must be auto, code, prompt or plan');
  process.exit(2);
}

let text;
try {
  if (args.includes('--stdin')) {
    text = readFileSync(0, 'utf8');
  } else if (file) {
    if (statSync(file).size > 512_000) { console.error('File too large (max 512 KB). Check one part at a time.'); process.exit(2); }
    text = readFileSync(file, 'utf8');
  } else {
    console.error('Usage: node scripts/sauki-cli.mjs <file> [--kind code|prompt|plan] [--json] [--min 60]\n       cat file | node scripts/sauki-cli.mjs --stdin');
    process.exit(2);
  }
} catch (e) {
  console.error(`Could not read input: ${e.message}`);
  process.exit(2);
}
if (text.length > MAX_INPUT_CHARS) { console.error(`Input too large (max ${MAX_INPUT_CHARS} characters).`); process.exit(2); }

let result;
try { result = analyze(text, kind); } catch (e) { console.error(e.message); process.exit(2); }

if (asJson) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const m = result.metrics;
  console.log(`\nSauki Code check — ${result.kind}`);
  console.log(`Score: ${result.score}/100  (${result.grade})`);
  console.log(`${m.lines} lines · ${m.words} words · ~${m.tokens.mid} tokens (est. ${m.tokens.low}–${m.tokens.high}) · ${(m.bytes / 1024).toFixed(1)} KB`);
  console.log(`Possible saving if you apply the cuts: ~${result.savings.pctLow}–${result.savings.pctHigh}% (~${result.savings.tokensLow}–${result.savings.tokensHigh} tokens). Estimate only.\n`);
  for (const f of result.findings) {
    const mark = { high: '✗', medium: '!', low: '·', good: '✓', keep: '⛨' }[f.severity] || '·';
    console.log(`${mark} [${f.severity}] ${f.title}`);
    console.log(`    ${f.suggestion}`);
  }
  console.log('\nSimpler shape:');
  result.simplerPlan.forEach((s, i) => console.log(`  ${i + 1}. ${s}`));
  console.log('');
}
process.exit(result.score < min ? 1 : 0);
