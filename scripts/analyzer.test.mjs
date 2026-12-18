import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyze, detectKind, estimateTokens, trimPrompt, duplicateLines,
  checklistVerdict, makeExport, parseImport, YAGNI_CHECKLIST, MAX_INPUT_CHARS,
} from '../lib/analyzer.mjs';

const BLOATED = `
import moment from 'moment';
import axios from 'axios';
import _ from 'lodash';
import { v4 } from 'uuid';
import clsx from 'classnames';
import a from './a'; import b from './b'; import c from './c'; import d from './d';

abstract class BaseReceiptManagerServiceFactory {
  protected config: ReceiptOptions;
  protected settings: ReceiptSettings;
  protected featureFlags: FeatureFlags;
  constructor(options: ReceiptOptions, config: ReceiptConfig) {}
}
class ReceiptService extends BaseReceiptManagerServiceFactory {}
class ReceiptRepositoryAdapter {}
class ReceiptControllerHandler {}
interface IReceiptProviderStrategy {}
// Built to be scalable and enterprise-ready, extensible plugin system,
// multi-tenant eventually, just in case we might need it later.
// controllers services repositories models dtos mappers entities use-cases
// src/features/receipts/controllers/receiptController.ts
// src/features/receipts/services/receiptService.ts
// src/features/receipts/repositories/receiptRepository.ts
// src/features/receipts/models/receiptModel.ts
// src/features/receipts/dtos/receiptDto.ts
// src/features/receipts/mappers/receiptMapper.ts
// src/features/receipts/entities/receiptEntity.ts
// src/features/receipts/use-cases/createReceipt.ts
export function makeReceipt() {
  const x = moment().format('LL');
  const y = moment().format('LL');
  const z = moment().format('LL');
  return x + y + z;
}
`;

const SIMPLE = `
export function formatNaira(amount) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(amount);
}
export async function loadReceipts() {
  const res = await fetch('/api/receipts');
  if (!res.ok) throw new Error('Could not load receipts. Check your connection and retry.');
  return res.json();
}
`;

test('bloated code scores low and flags deps, abstraction, config, layers, YAGNI', () => {
  const r = analyze(BLOATED, 'code');
  assert.ok(r.score < 55, `score ${r.score}`);
  const ids = r.findings.map((f) => f.id);
  assert.ok(ids.some((i) => i.startsWith('dep-')), ids.join(','));
  assert.ok(ids.includes('abstraction'));
  assert.ok(ids.includes('config'));
  assert.ok(ids.includes('yagni'));
  assert.ok(r.savings.pctHigh > 10 && r.savings.pctHigh <= 55);
  assert.ok(r.simplerPlan.length >= 3);
});

test('simple stdlib code scores high with good findings', () => {
  const r = analyze(SIMPLE, 'code');
  assert.ok(r.score >= 90, `score ${r.score}`);
  assert.ok(r.findings.some((f) => f.severity === 'good'));
});

test('guardrails are flagged as keep, never as waste', () => {
  const r = analyze('Check the password hash and permission before payment. Add aria-label for screen reader users. Validate input, keep backups.', 'plan');
  const keep = r.findings.find((f) => f.id === 'keep-guardrails');
  assert.ok(keep && keep.severity === 'keep' && keep.savingPct === 0);
});

test('kind detection: code vs prompt vs plan', () => {
  assert.equal(detectKind(SIMPLE), 'code');
  assert.equal(detectKind('Write a haiku about rain in Kano. Keep it short.'), 'prompt');
  assert.equal(detectKind('Phase 1 roadmap: we will build the architecture, milestone one is auth.'), 'plan');
});

test('long bloated prompt is flagged; trim removes filler and repeats', () => {
  const line = 'Please kindly make sure the answer is short and clear for the reader.';
  const prompt = `I would like you to write a summary in order to help students.\n${line}\n${line}\n${'Background detail that adds nothing. '.repeat(60)}`;
  const r = analyze(prompt, 'prompt');
  assert.ok(r.findings.some((f) => f.id === 'long-prompt' || f.id === 'filler' || f.id === 'dupes'));
  const trimmed = trimPrompt(prompt);
  assert.ok(!/kindly/i.test(trimmed));
  assert.ok(trimmed.length < prompt.length);
  assert.equal((trimmed.match(/answer is short/g) || []).length, 1);
});

test('token estimate is a sane range', () => {
  const t = estimateTokens('hello world this is a simple test of tokens');
  assert.ok(t.low <= t.mid && t.mid <= t.high && t.mid > 0);
});

test('duplicate detection ignores short lines', () => {
  const d = duplicateLines('}\n}\nconst total = price * quantity + deliveryFee;\nconst total = price * quantity + deliveryFee;');
  assert.equal(d.groups, 1);
});

test('empty and oversized input are rejected', () => {
  assert.throws(() => analyze('   '), /Paste something/);
  assert.throws(() => analyze('x'.repeat(MAX_INPUT_CHARS + 1)), /too large/);
});

test('checklist verdicts', () => {
  assert.equal(checklistVerdict(YAGNI_CHECKLIST.length).level, 'ship');
  assert.equal(checklistVerdict(0).level, 'stop');
});

test('export/import round-trip keeps only known fields', () => {
  const history = [{ id: '1', title: 'Receipts', input: SIMPLE, score: 95, kind: 'code', at: '2026-12-18T00:00:00.000Z', evil: '<script>alert(1)</script>' }];
  const out = parseImport(JSON.stringify(makeExport(history, ['one-user', 'bogus-id'])));
  assert.equal(out.history.length, 1);
  assert.equal(out.history[0].score, 95);
  assert.ok(!('evil' in out.history[0]));
  assert.deepEqual(out.checklist, ['one-user']);
});

test('import validation rejects wrong app, bad JSON, bad score, oversize', () => {
  assert.throws(() => parseImport('not json'), /not valid JSON/);
  assert.throws(() => parseImport(JSON.stringify({ app: 'other', version: 1, history: [] })), /not a Sauki Code export/);
  assert.throws(() => parseImport(JSON.stringify({ app: 'sauki-code', version: 1, history: [{ input: 'x', score: 999 }] })), /invalid score/);
  assert.throws(() => parseImport('x'.repeat(1_000_001)), /too large/);
  assert.throws(() => parseImport(JSON.stringify({ app: 'sauki-code', version: 1, history: Array(101).fill({ input: 'x', score: 50 }) })), /too long/);
});
