import { useEffect, useMemo, useRef, useState } from 'react';
import {
  analyze, trimPrompt, YAGNI_CHECKLIST, checklistVerdict,
  makeExport, parseImport, MAX_INPUT_CHARS, MAX_IMPORT_BYTES,
  type Analysis, type HistoryEntry, type Kind,
} from '../lib/analyzer.mjs';

type Lang = 'en' | 'ha';
type Tab = 'analyzer' | 'examples' | 'checklist' | 'skill' | 'history';

const T = {
  en: {
    tag: 'Simpler code. Cheaper tokens. Less data.',
    sub: 'Paste code, a prompt or a plan. Get a simplicity score, concrete cuts, and an honest estimate of what the weight costs you. Free, offline, nothing leaves your phone.',
    analyzer: 'Checker', examples: 'Examples', checklist: 'YAGNI list', skill: 'Agent skill', history: 'History',
    paste: 'Paste code, a prompt, or a plan', check: 'Check simplicity', trim: 'Trim prompt safely',
    sample: 'Load a sample (labelled sample data)', clear: 'Clear', score: 'Simplicity score',
    findings: 'What we found', plan: 'The simpler shape', savings: 'Honest saving estimate',
    runs: 'Times you run/send this per month', price: 'Your model price, $ per 1M input tokens',
    copy: 'Copy', copied: 'Copied ✓', export: 'Export history (JSON)', import: 'Import history (JSON)',
    auto: 'Auto-detect', code: 'Code', prompt: 'Prompt', planKind: 'Plan',
    findingsNote: 'Findings are written in English; the interface speaks Hausa too.',
  },
  ha: {
    tag: 'Code mai sauƙi. Tokens masu arha. Data kaɗan.',
    sub: 'Manna code, prompt ko tsari. Ka sami maki na sauƙi, yanke-yanke na gaske, da ƙiyasin gaskiya na abin da nauyin ke ci maka. Kyauta, ba tare da internet ba, babu abin da zai bar wayarka.',
    analyzer: 'Mai dubawa', examples: 'Misalai', checklist: 'Jerin YAGNI', skill: 'Skill na agent', history: 'Tarihi',
    paste: 'Manna code, prompt, ko tsari', check: 'Duba sauƙi', trim: 'Tsaftace prompt lafiya',
    sample: 'Ɗauki misali (bayanan misali ne)', clear: 'Share', score: 'Makin sauƙi',
    findings: 'Abin da muka samu', plan: 'Siffar mai sauƙi', savings: 'Ƙiyasin tanadi na gaskiya',
    runs: 'Sau nawa kake gudanarwa/aikawa a wata', price: 'Farashin model ɗinka, $ a kowace tokens miliyan 1',
    copy: 'Kwafi', copied: 'An kwafa ✓', export: 'Fitar da tarihi (JSON)', import: 'Shigo da tarihi (JSON)',
    auto: 'Gano da kai', code: 'Code', prompt: 'Prompt', planKind: 'Tsari',
    findingsNote: 'Ana rubuta sakamakon da Turanci; fuskar tana magana da Hausa ma.',
  },
} as const;

const SAMPLE_CODE = `// SAMPLE DATA — deliberately over-built, for demonstration
import moment from 'moment';
import axios from 'axios';
import _ from 'lodash';
import { v4 } from 'uuid';

abstract class BaseReceiptManagerServiceFactory {
  protected config; protected settings; protected featureFlags;
}
class ReceiptService extends BaseReceiptManagerServiceFactory {}
class ReceiptRepositoryAdapter {}
class ReceiptControllerHandler {}
// Scalable, enterprise, extensible plugin system, multi-tenant eventually,
// just in case we might need it later.
// controllers services repositories models dtos mappers entities
export function makeReceipt(total) {
  const when = moment().format('LL');
  const when2 = moment().format('LL');
  const when3 = moment().format('LL');
  return { id: v4(), when, when2, when3, total };
}`;

const SAMPLE_PROMPT = `Please kindly note that I would like you to write a product description in order to help my shop. Please kindly make sure it is short and clear for the reader. Please kindly make sure it is short and clear for the reader. It is important to note that you must always never use long words and must always keep it simple and must never add prices and must always mention quality and must never mention delivery. Due to the fact that my customers are busy people at this point in time, kindly keep it brief. The product is a solar lamp for homes without steady light.`;

const EXAMPLES: { title: string; lesson: string; before: string; after: string }[] = [
  {
    title: 'Formatting money and dates',
    lesson: 'The platform already does this — in Hausa locales and naira too. Two libraries and their download weight, gone.',
    before: `import moment from 'moment';\nimport numeral from 'numeral';\nconst label = numeral(total).format('₦0,0.00');\nconst when = moment(date).format('LL');`,
    after: `const label = new Intl.NumberFormat('en-NG',\n  { style: 'currency', currency: 'NGN' }).format(total);\nconst when = new Intl.DateTimeFormat('ha-NG',\n  { dateStyle: 'long' }).format(date);`,
  },
  {
    title: 'A class hierarchy for one job',
    lesson: 'One real use = one plain function. Add the abstraction the day a second real use arrives.',
    before: `abstract class BaseNotifier {}\nclass SmsNotifierService extends BaseNotifier {\n  constructor(private config: NotifierOptions) {}\n  async notify(msg) { /* send sms */ }\n}\nconst n = new SmsNotifierService(defaultOptions);\nn.notify('Receipt ready');`,
    after: `async function sendSms(phone, message) {\n  // one job, clear name, easy to test\n}\nawait sendSms(customer.phone, 'Receipt ready');`,
  },
  {
    title: 'Configuration nobody changes',
    lesson: 'An option nobody sets is just a branch you maintain. A named constant is honest and free.',
    before: `createShop({ theme: 'green', currency: 'NGN',\n  taxRate: 0.075, showBanner: true,\n  bannerPosition: 'top', locale: 'en-NG',\n  features: { receipts: true, sms: false } })`,
    after: `// Change these here when a real user needs it.\nconst CURRENCY = 'NGN';\nconst TAX_RATE = 0.075;\ncreateShop();`,
  },
  {
    title: 'A bloated prompt',
    lesson: 'Task + input + format + one example beats ten rules. Repeated rules cost tokens on every single run.',
    before: SAMPLE_PROMPT,
    after: `Write a 2-sentence product description.\nPlain words, no prices, mention quality.\nProduct: solar lamp for homes without steady light.\nExample tone: "Bright light all night, no fuel, no noise."`,
  },
];

const INSTALL_TEXT = `# Sauki Code — install the agent skill
# 1. Get the skill folder (skills/sauki-code) from the repo:
git clone https://github.com/Ahmadns7/sauki-code-skill.git

# 2. Copy it into your agent's skills directory, e.g.:
cp -r sauki-code-skill/skills/sauki-code ~/.muse/skills/
#    (or your agent's equivalent skills folder)

# 3. Or use it with no agent at all — the CLI:
node sauki-code-skill/scripts/sauki-cli.mjs path/to/file.ts --min 60

# Then ask your agent: "Use sauki-code: is this over-engineered?"`;

const SEV_STYLE: Record<string, string> = {
  high: 'bg-red-100 text-red-900 border-red-300',
  medium: 'bg-amber-100 text-amber-900 border-amber-300',
  low: 'bg-yellow-50 text-yellow-900 border-yellow-200',
  good: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  keep: 'bg-sky-100 text-sky-900 border-sky-300',
};
const SEV_MARK: Record<string, string> = { high: '✗', medium: '!', low: '·', good: '✓', keep: '⛨' };

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem('sauki-history');
    if (!raw) return [];
    return parseImport(JSON.stringify({ app: 'sauki-code', version: 1, history: JSON.parse(raw), checklist: [] })).history;
  } catch { return []; }
}
function loadChecklist(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem('sauki-checklist') || '[]');
    return Array.isArray(raw) ? raw.filter((id) => YAGNI_CHECKLIST.some((c) => c.id === id)) : [];
  } catch { return []; }
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('sauki-lang') === 'ha' ? 'ha' : 'en'));
  const [tab, setTab] = useState<Tab>('analyzer');
  const [input, setInput] = useState('');
  const [kind, setKind] = useState<Kind | 'auto'>('auto');
  const [result, setResult] = useState<Analysis | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [runs, setRuns] = useState(100);
  const [price, setPrice] = useState(1);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [checked, setChecked] = useState<string[]>(loadChecklist);
  const fileRef = useRef<HTMLInputElement>(null);
  const t = T[lang];

  useEffect(() => { localStorage.setItem('sauki-lang', lang); document.documentElement.lang = lang === 'ha' ? 'ha' : 'en'; }, [lang]);
  useEffect(() => { try { localStorage.setItem('sauki-history', JSON.stringify(history)); } catch { /* storage full: history is a convenience, not the product */ } }, [history]);
  useEffect(() => { localStorage.setItem('sauki-checklist', JSON.stringify(checked)); }, [checked]);

  const verdict = useMemo(() => checklistVerdict(checked.length), [checked]);

  async function copy(text: string, label = t.copied) {
    try { await navigator.clipboard.writeText(text); setStatus(label); }
    catch { setStatus('Copy failed — select the text and copy manually.'); }
  }

  function runCheck(text = input, k: Kind | 'auto' = kind) {
    setError(''); setStatus('');
    try {
      const r = analyze(text, k);
      setResult(r);
      const entry: HistoryEntry = {
        id: `${Date.now()}`, kind: r.kind, score: r.score, input: text,
        title: text.trim().split('\n')[0].slice(0, 80) || 'Untitled check',
        at: new Date().toISOString(),
      };
      setHistory((h) => [entry, ...h.filter((x) => x.input !== text)].slice(0, 100));
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }

  function loadSample(which: 'code' | 'prompt') {
    const text = which === 'code' ? SAMPLE_CODE : SAMPLE_PROMPT;
    setInput(text); setKind(which); runCheck(text, which);
  }

  function exportHistory() {
    const blob = new Blob([JSON.stringify(makeExport(history, checked), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'sauki-code-history.json'; a.click();
    URL.revokeObjectURL(url);
    setStatus('Exported ✓');
  }

  async function importHistory(file: File) {
    setError('');
    if (file.size > MAX_IMPORT_BYTES) { setError('Import file is too large (max 1 MB).'); return; }
    try {
      const parsed = parseImport(await file.text());
      setHistory(parsed.history);
      setChecked(parsed.checklist);
      setStatus(`Imported ${parsed.history.length} checks ✓`);
      setTab('history');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed.');
    }
  }

  const monthlyNow = result ? (result.metrics.tokens.mid * runs * price) / 1_000_000 : 0;
  const monthlySaveLow = result ? (result.savings.tokensLow * runs * price) / 1_000_000 : 0;
  const monthlySaveHigh = result ? (result.savings.tokensHigh * runs * price) / 1_000_000 : 0;
  const ring = 2 * Math.PI * 52;

  return (
    <div className="min-h-screen text-[#17352a]">
      <header className="bg-[#0b3d2e] text-[#fff7e8]">
        <div className="mx-auto max-w-5xl px-4 pt-8 pb-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src="/icon.svg" alt="" className="h-12 w-12 rounded-2xl" />
              <div>
                <p className="text-xs font-bold tracking-[0.2em] text-[#f2b33d]">MERCUREAL TECH SOLUTIONS · KANO</p>
                <h1 className="text-3xl font-black leading-tight sm:text-4xl">Sauki Code</h1>
              </div>
            </div>
            <div className="flex rounded-full bg-white/10 p-1" role="group" aria-label="Language / Harshe">
              {(['en', 'ha'] as Lang[]).map((l) => (
                <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l}
                  className={`rounded-full px-3 py-1.5 text-sm font-bold ${lang === l ? 'bg-[#f2b33d] text-[#0b3d2e]' : 'text-[#fff7e8]'}`}>
                  {l === 'en' ? 'EN' : 'Hausa'}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-5 text-xl font-extrabold text-[#f2b33d] sm:text-2xl">{t.tag}</p>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#e8dfc8] sm:text-base">{t.sub}</p>
          <p className="mt-3 text-xs text-[#cbbf9e]"><em>Sauki</em> = ease / simplicity in Hausa. Works offline after first load · MIT · no account · no tracking</p>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-3" aria-label="Sections">
          {(['analyzer', 'examples', 'checklist', 'skill', 'history'] as Tab[]).map((id) => (
            <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold ${tab === id ? 'bg-[#f2b33d] text-[#0b3d2e]' : 'bg-white/10 text-[#fff7e8]'}`}>
              {t[id]}{id === 'history' && history.length ? ` (${history.length})` : ''}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <p aria-live="polite" className="sr-only">{status}</p>
        {status && <p className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-semibold">{status}</p>}
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-900">{error}</p>}

        {tab === 'analyzer' && (
          <section className="animate-fade-up">
            <div className="rounded-3xl border border-[#e2d5b8] bg-white p-4 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                {(['auto', 'code', 'prompt', 'plan'] as const).map((k) => (
                  <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k}
                    className={`rounded-full px-3 py-1.5 text-sm font-bold ${kind === k ? 'bg-[#0b3d2e] text-[#fff7e8]' : 'bg-[#f1e8d2] text-[#17352a]'}`}>
                    {k === 'auto' ? t.auto : k === 'code' ? t.code : k === 'prompt' ? t.prompt : t.planKind}
                  </button>
                ))}
                <span className="ml-auto text-xs text-[#6b7a6e]">{input.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}</span>
              </div>
              <label htmlFor="sauki-input" className="mt-4 block text-sm font-bold">{t.paste}</label>
              <textarea id="sauki-input" value={input} rows={12} spellCheck={false}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_INPUT_CHARS))}
                placeholder={lang === 'ha' ? 'Manna a nan…' : 'Paste here…'}
                className="mt-2 w-full rounded-2xl border border-[#d8c9a3] bg-[#fffdf6] p-3 font-mono text-sm leading-relaxed" />
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => runCheck()} className="rounded-full bg-[#0b3d2e] px-5 py-2.5 font-bold text-[#fff7e8]">{t.check}</button>
                <button onClick={() => { const trimmed = trimPrompt(input); setInput(trimmed); setKind('prompt'); runCheck(trimmed, 'prompt'); }}
                  className="rounded-full bg-[#f2b33d] px-5 py-2.5 font-bold text-[#0b3d2e]">{t.trim}</button>
                <button onClick={() => { setInput(''); setResult(null); setError(''); }}
                  className="rounded-full bg-[#f1e8d2] px-5 py-2.5 font-bold">{t.clear}</button>
              </div>
              <p className="mt-4 text-xs font-semibold text-[#6b7a6e]">{t.sample}:</p>
              <div className="mt-1 flex flex-wrap gap-2">
                <button onClick={() => loadSample('code')} className="rounded-full border border-[#0b3d2e] px-4 py-1.5 text-sm font-bold">Sample: over-built code</button>
                <button onClick={() => loadSample('prompt')} className="rounded-full border border-[#0b3d2e] px-4 py-1.5 text-sm font-bold">Sample: bloated prompt</button>
              </div>
              <p className="mt-3 text-xs text-[#6b7a6e]">Your text never leaves this device. Analysis runs locally; history is stored only in your browser.</p>
            </div>

            {result && (
              <div className="animate-fade-up mt-6 grid gap-6 md:grid-cols-[240px_1fr]">
                <div className="rounded-3xl border border-[#e2d5b8] bg-white p-5 text-center shadow-sm">
                  <p className="text-xs font-bold tracking-widest text-[#6b7a6e]">{t.score.toUpperCase()}</p>
                  <div className="relative mx-auto mt-2 h-[128px] w-[128px]">
                    <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" role="img" aria-label={`${t.score}: ${result.score} of 100`}>
                      <circle cx="64" cy="64" r="52" fill="none" stroke="#eee3c8" strokeWidth="12" />
                      <circle cx="64" cy="64" r="52" fill="none" stroke={result.score >= 75 ? '#1a7f4b' : result.score >= 55 ? '#f2b33d' : '#c0392b'}
                        strokeWidth="12" strokeLinecap="round" className="score-ring"
                        strokeDasharray={ring} strokeDashoffset={ring * (1 - result.score / 100)} />
                    </svg>
                    <div className="absolute inset-0 grid place-items-center">
                      <span className="text-4xl font-black">{result.score}</span>
                    </div>
                  </div>
                  <p className="mt-1 font-bold">{result.grade}</p>
                  <dl className="mt-4 space-y-1 text-left text-sm">
                    <div className="flex justify-between"><dt>Type</dt><dd className="font-bold capitalize">{result.kind}</dd></div>
                    <div className="flex justify-between"><dt>Lines / words</dt><dd className="font-bold">{result.metrics.lines} / {result.metrics.words}</dd></div>
                    <div className="flex justify-between"><dt>Est. tokens</dt><dd className="font-bold">~{result.metrics.tokens.mid.toLocaleString()}</dd></div>
                    <div className="flex justify-between"><dt>Token range</dt><dd className="font-bold">{result.metrics.tokens.low.toLocaleString()}–{result.metrics.tokens.high.toLocaleString()}</dd></div>
                    <div className="flex justify-between"><dt>Size</dt><dd className="font-bold">{(result.metrics.bytes / 1024).toFixed(1)} KB</dd></div>
                    <div className="flex justify-between"><dt>Imports</dt><dd className="font-bold">{result.metrics.imports}</dd></div>
                  </dl>
                </div>

                <div className="space-y-6">
                  <div className="rounded-3xl border border-[#e2d5b8] bg-[#0b3d2e] p-5 text-[#fff7e8] shadow-sm">
                    <h2 className="text-lg font-extrabold text-[#f2b33d]">{t.savings}</h2>
                    <p className="mt-1 text-sm">
                      Applying the cuts below could trim roughly <strong>{result.savings.pctLow}–{result.savings.pctHigh}%</strong>
                      {' '}(~{result.savings.tokensLow.toLocaleString()}–{result.savings.tokensHigh.toLocaleString()} tokens each time this is read or sent).
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <label className="text-xs font-bold">{t.runs}
                        <input type="number" min={0} max={1000000} value={runs}
                          onChange={(e) => setRuns(Math.max(0, Math.min(1_000_000, Number(e.target.value) || 0)))}
                          className="mt-1 w-full rounded-xl bg-white px-3 py-2 text-base font-bold text-[#17352a]" />
                      </label>
                      <label className="text-xs font-bold">{t.price}
                        <input type="number" min={0} max={1000} step="0.01" value={price}
                          onChange={(e) => setPrice(Math.max(0, Math.min(1000, Number(e.target.value) || 0)))}
                          className="mt-1 w-full rounded-xl bg-white px-3 py-2 text-base font-bold text-[#17352a]" />
                      </label>
                    </div>
                    <p className="mt-3 text-sm">
                      At those numbers this costs about <strong>${monthlyNow.toFixed(2)}/month</strong> in input tokens;
                      the cuts could save about <strong>${monthlySaveLow.toFixed(2)}–${monthlySaveHigh.toFixed(2)}/month</strong>,
                      plus {(result.metrics.bytes * result.savings.pctHigh / 100 / 1024).toFixed(1)} KB less data every time it is downloaded or sent.
                    </p>
                    <p className="mt-2 text-xs text-[#cbbf9e]">{result.savings.note} Prices change — enter your own provider's current price.</p>
                  </div>

                  <div>
                    <h2 className="text-xl font-extrabold">{t.findings}</h2>
                    <p className="text-xs text-[#6b7a6e]">{t.findingsNote}</p>
                    <ul className="mt-3 space-y-3">
                      {result.findings.map((f) => (
                        <li key={f.id} className="rounded-2xl border border-[#e2d5b8] bg-white p-4 shadow-sm">
                          <p className="flex flex-wrap items-center gap-2 font-bold">
                            <span className={`rounded-full border px-2 py-0.5 text-xs font-black ${SEV_STYLE[f.severity]}`}>{SEV_MARK[f.severity]} {f.severity}</span>
                            {f.title}
                          </p>
                          <p className="mt-1 text-sm leading-relaxed">{f.detail}</p>
                          <p className="mt-2 rounded-xl bg-[#f7f1e3] px-3 py-2 text-sm"><strong>Sauki move:</strong> {f.suggestion}</p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-3xl border border-[#e2d5b8] bg-white p-5 shadow-sm">
                    <h2 className="text-xl font-extrabold">{t.plan}</h2>
                    <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                      {result.simplerPlan.map((s) => <li key={s}>{s}</li>)}
                    </ol>
                    <button onClick={() => copy(`Sauki Code check — score ${result.score}/100 (${result.grade})\n\n${result.findings.map((f) => `${SEV_MARK[f.severity]} ${f.title}\n  ${f.suggestion}`).join('\n')}\n\nSimpler shape:\n${result.simplerPlan.map((s, i) => `${i + 1}. ${s}`).join('\n')}`)}
                      className="mt-4 rounded-full bg-[#0b3d2e] px-5 py-2 font-bold text-[#fff7e8]">{t.copy} report</button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {tab === 'examples' && (
          <section className="animate-fade-up space-y-6">
            <p className="text-sm text-[#4a5d50]">Sample data, written for teaching. “Before” is the heavy way; “after” is the Sauki way. Tap <strong>Check the before</strong> to see the analyzer judge it.</p>
            {EXAMPLES.map((ex) => (
              <article key={ex.title} className="rounded-3xl border border-[#e2d5b8] bg-white p-5 shadow-sm">
                <h2 className="text-xl font-extrabold">{ex.title}</h2>
                <p className="mt-1 text-sm">{ex.lesson}</p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-black tracking-widest text-red-700">BEFORE — HEAVY</p>
                    <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-[#2b1a1a] p-3 font-mono text-xs leading-relaxed text-[#ffd9d0]">{ex.before}</pre>
                  </div>
                  <div>
                    <p className="text-xs font-black tracking-widest text-emerald-700">AFTER — SAUKI</p>
                    <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-[#0b3d2e] p-3 font-mono text-xs leading-relaxed text-[#d9f2e2]">{ex.after}</pre>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => { setInput(ex.before); setKind('auto'); setTab('analyzer'); runCheck(ex.before, 'auto'); }}
                    className="rounded-full bg-[#0b3d2e] px-4 py-2 text-sm font-bold text-[#fff7e8]">Check the before</button>
                  <button onClick={() => copy(ex.after)} className="rounded-full bg-[#f1e8d2] px-4 py-2 text-sm font-bold">{t.copy} the after</button>
                </div>
              </article>
            ))}
          </section>
        )}

        {tab === 'checklist' && (
          <section className="animate-fade-up rounded-3xl border border-[#e2d5b8] bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-2xl font-extrabold">YAGNI checklist {lang === 'ha' ? '— kafin ka gina' : '— before you build'}</h2>
            <p className="mt-1 text-sm">Tick only what is honestly true today. {checked.length}/{YAGNI_CHECKLIST.length}</p>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-[#eee3c8]" role="progressbar" aria-valuenow={checked.length} aria-valuemin={0} aria-valuemax={YAGNI_CHECKLIST.length}>
              <div className="h-full bg-[#1a7f4b] transition-all" style={{ width: `${(checked.length / YAGNI_CHECKLIST.length) * 100}%` }} />
            </div>
            <ul className="mt-5 space-y-3">
              {YAGNI_CHECKLIST.map((item) => (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#e2d5b8] bg-[#fffdf6] p-3">
                    <input type="checkbox" className="mt-1 h-5 w-5 accent-[#0b3d2e]"
                      checked={checked.includes(item.id)}
                      onChange={(e) => setChecked((c) => e.target.checked ? [...c, item.id] : c.filter((x) => x !== item.id))} />
                    <span className="text-sm leading-relaxed">{lang === 'ha' ? item.ha : item.en}</span>
                  </label>
                </li>
              ))}
            </ul>
            <p aria-live="polite" className="mt-5 rounded-2xl bg-[#0b3d2e] px-4 py-3 font-bold text-[#f2b33d]">
              {lang === 'ha' ? verdict.ha : verdict.en}
            </p>
            <button onClick={() => setChecked([])} className="mt-3 rounded-full bg-[#f1e8d2] px-4 py-2 text-sm font-bold">{t.clear}</button>
          </section>
        )}

        {tab === 'skill' && (
          <section className="animate-fade-up space-y-6">
            <div className="rounded-3xl border border-[#e2d5b8] bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-2xl font-extrabold">The Sauki Code agent skill</h2>
              <p className="mt-2 text-sm leading-relaxed">
                A drop-in instruction file (<code className="rounded bg-[#f1e8d2] px-1">skills/sauki-code/SKILL.md</code>) that teaches any
                coding agent to build the smallest safe thing: delete first, standard library before dependencies,
                one file before layers, no config or “scalable architecture” for users who do not exist yet —
                and never simplify away security, validation, accessibility or backups.
              </p>
              <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                <li><strong>Delete</strong> — can it be removed or inlined?</li>
                <li><strong>Use what exists</strong> — stdlib, platform, browser, framework already present.</li>
                <li><strong>One file</strong> per feature until it genuinely hurts.</li>
                <li><strong>Plain functions and data</strong> over classes and pattern-names.</li>
                <li><strong>A small dependency</strong> only when it argues its way in.</li>
                <li><strong>A new abstraction</strong> only with two real uses today.</li>
              </ol>
              <p className="mt-4 rounded-2xl bg-sky-50 px-4 py-3 text-sm">
                ⛨ <strong>When NOT to simplify:</strong> password hashing, permission checks, payment integrity,
                input validation, backups, labels/focus/keyboard access. Simplify <em>around</em> the guardrails,
                never <em>through</em> them.
              </p>
            </div>
            <div className="rounded-3xl bg-[#0b3d2e] p-5 text-[#fff7e8] shadow-sm sm:p-6">
              <h2 className="text-xl font-extrabold text-[#f2b33d]">Install / use it</h2>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-black/30 p-4 font-mono text-xs leading-relaxed">{INSTALL_TEXT}</pre>
              <button onClick={() => copy(INSTALL_TEXT)} className="mt-3 rounded-full bg-[#f2b33d] px-5 py-2 font-bold text-[#0b3d2e]">{t.copy} install steps</button>
              <p className="mt-3 text-xs text-[#cbbf9e]">Repo name above is the suggested home for this project; adjust the path if you fork or rename it. The skill file itself is self-contained — copying the folder is the whole install.</p>
            </div>
          </section>
        )}

        {tab === 'history' && (
          <section className="animate-fade-up rounded-3xl border border-[#e2d5b8] bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-2xl font-extrabold">{t.history}</h2>
            <p className="mt-1 text-sm">Stored only in this browser. Export to move it; import validates the file (max 1 MB, known fields only).</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={exportHistory} disabled={!history.length} className="rounded-full bg-[#0b3d2e] px-5 py-2 font-bold text-[#fff7e8] disabled:opacity-40">{t.export}</button>
              <button onClick={() => fileRef.current?.click()} className="rounded-full bg-[#f2b33d] px-5 py-2 font-bold text-[#0b3d2e]">{t.import}</button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label={t.import}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void importHistory(f); e.target.value = ''; }} />
              {!!history.length && (
                <button onClick={() => setHistory([])} className="rounded-full bg-[#f1e8d2] px-5 py-2 font-bold">{t.clear} all</button>
              )}
            </div>
            {!history.length && <p className="mt-6 text-sm text-[#6b7a6e]">No checks yet. Run one in the Checker tab — or load a sample.</p>}
            <ul className="mt-5 space-y-3">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#e2d5b8] bg-[#fffdf6] p-3">
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full font-black text-white ${h.score >= 75 ? 'bg-[#1a7f4b]' : h.score >= 55 ? 'bg-[#d99a1f]' : 'bg-[#c0392b]'}`}>{h.score}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{h.title}</p>
                    <p className="text-xs text-[#6b7a6e]">{h.kind} · {new Date(h.at).toLocaleString()}</p>
                  </div>
                  <button onClick={() => { setInput(h.input); setKind(h.kind); setTab('analyzer'); runCheck(h.input, h.kind); }}
                    className="rounded-full bg-[#0b3d2e] px-4 py-1.5 text-sm font-bold text-[#fff7e8]">Re-check</button>
                  <button onClick={() => setHistory((x) => x.filter((y) => y.id !== h.id))}
                    className="rounded-full bg-[#f1e8d2] px-4 py-1.5 text-sm font-bold" aria-label={`Delete ${h.title}`}>Delete</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <footer className="border-t border-[#e2d5b8]">
        <div className="mx-auto max-w-5xl px-4 py-6 text-sm text-[#4a5d50]">
          <p><strong>Sauki Code</strong> by Ahmad Nasir Sadiq · MercuReal Tech Solutions, Kano, Nigeria · MIT licensed</p>
          <p className="mt-1">Heuristic checker — it flags smells, it does not prove quality. Estimates are labelled estimates. Security and accessibility are never the thing to cut.</p>
        </div>
      </footer>
    </div>
  );
}
