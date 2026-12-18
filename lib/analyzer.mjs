// Sauki Code analyzer — original heuristics by MercuReal Tech Solutions.
// Pure functions, no dependencies. Shared by the web app, the CLI and tests.
// "Sauki" is Hausa for ease / simplicity. The goal is not clever code:
// it is the smallest thing that safely solves today's real problem,
// because tokens, data and maintenance all cost money.

export const MAX_INPUT_CHARS = 100_000;
export const MAX_IMPORT_BYTES = 1_000_000;
export const MAX_HISTORY = 100;

const REPLACEABLE_LIBS = [
  { match: /\bfrom\s+['"]moment['"]|require\(['"]moment['"]\)|\bmoment\(/, lib: 'moment', alt: 'the built-in Intl.DateTimeFormat and Date — no download, no bundle weight' },
  { match: /\bfrom\s+['"]dayjs['"]|require\(['"]dayjs['"]\)/, lib: 'dayjs', alt: 'Intl.DateTimeFormat for display dates; keep a library only for heavy date arithmetic' },
  { match: /\bfrom\s+['"]axios['"]|require\(['"]axios['"]\)/, lib: 'axios', alt: 'the built-in fetch() — it is already in every modern browser and Node' },
  { match: /\bfrom\s+['"]lodash(?:\/\w+)?['"]|require\(['"]lodash/, lib: 'lodash', alt: 'native Array/Object methods (map, filter, groupBy via reduce, structuredClone)' },
  { match: /\bfrom\s+['"]underscore['"]/, lib: 'underscore', alt: 'native Array/Object methods' },
  { match: /\bfrom\s+['"]uuid['"]|require\(['"]uuid['"]\)/, lib: 'uuid', alt: 'crypto.randomUUID(), built into browsers and Node' },
  { match: /\bfrom\s+['"](?:classnames|clsx)['"]/, lib: 'classnames/clsx', alt: 'a template string: `btn ${active ? "on" : ""}`' },
  { match: /\bfrom\s+['"]jquery['"]|\$\(['"]/, lib: 'jQuery', alt: 'document.querySelector and classList — the platform caught up years ago' },
  { match: /\bfrom\s+['"]validator['"]/, lib: 'validator', alt: 'the input type (type="email"), required, pattern, and one small regex where truly needed' },
  { match: /\bfrom\s+['"]qs['"]/, lib: 'qs', alt: 'the built-in URLSearchParams' },
  { match: /\bfrom\s+['"]numeral['"]/, lib: 'numeral', alt: 'Intl.NumberFormat, including currency like NGN' },
];

const ABSTRACTION_WORDS = /\b(Factory|Manager|Provider|Repository|Adapter|Wrapper|Handler|Abstract|Strategy|Plugin|Middleware|Orchestrator|Coordinator|Registry|Builder|Facade|Engine|Pipeline|Processor|Service|Controller|Helper|Util(?:s|ity)?)\b/g;
const FUTURE_WORDS = /\b(scalable|scalability|enterprise|future[- ]?proof|extensible|plugin system|microservices?|eventually|just in case|down the line|generic|reusable everywhere|multi[- ]?tenant|white[- ]?label|for now we (?:also|might)|might need|may need later)\b/gi;
const CONFIG_WORDS = /\b(config(?:uration)?|options?|settings?|feature ?flags?|defaultOptions|env(?:ironment)? variables?|customi[sz]able|themeable|pluggable)\b/gi;
const LAYER_WORDS = /\b(controllers?|services?|repositories|models?|dtos?|mappers?|entities|use[- ]?cases?|domain layer|infrastructure layer|presentation layer|data access layer)\b/gi;
const FILLER = /\b(please (?:kindly|note|make sure|ensure)|kindly|I would like you to|I want you to|as an AI|it is important to note that|in order to|due to the fact that|at this point in time|please be advised)\b/gi;
const GUARDRAIL_WORDS = /\b(auth|password|payment|escrow|permission|security|encrypt|sanitiz\w*|accessib\w*|aria-|screen reader|validation|backup|transaction)\b/gi;
const STDLIB_WORDS = /\b(Intl\.\w+|fetch\(|crypto\.randomUUID|structuredClone|URLSearchParams|Array\.from|\.map\(|\.filter\(|\.reduce\(|localStorage|FormData|AbortController)\b/g;

function count(re, text) {
  const m = text.match(re);
  return m ? m.length : 0;
}

/** Remove string/regex literals so words inside messages or rule lists don't count as code smells. Comments stay: they state intent. */
function stripStrings(text) {
  return text
    .replace(/`(?:\\.|[^`\\])*`/g, '``')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/(^|[=(:,!&|?]\s*)\/(?:\\.|\[(?:\\.|[^\]])*\]|[^/\\\n])+\/[gimsuy]*/gm, '$1/ /');
}

/** Abstraction words count only inside compound identifiers (ReceiptManager), not prose or word lists. */
function abstractionCount(text) {
  const keywords = ['Factory', 'Manager', 'Provider', 'Repository', 'Adapter', 'Wrapper', 'Handler', 'Abstract', 'Strategy', 'Orchestrator', 'Coordinator', 'Registry', 'Facade', 'Pipeline', 'Processor', 'Service', 'Controller'];
  let n = 0;
  for (const ident of text.match(/\b[A-Za-z_$][\w$]*\b/g) || []) {
    for (const k of keywords) {
      if (ident.length > k.length && ident.includes(k)) n++;
    }
  }
  return n;
}

export function detectKind(text) {
  const codeSignals =
    count(/^\s*(import|export|const|let|var|function|class|def|return|if\s*\(|for\s*\(|=>|{|\})/gm, text) +
    count(/[;{}]\s*$/gm, text);
  const lines = text.split('\n').filter((l) => l.trim()).length || 1;
  if (codeSignals / lines > 0.35) return 'code';
  if (/\b(phase|roadmap|milestone|step \d|architecture|we will build|the system will)\b/i.test(text)) return 'plan';
  return 'prompt';
}

/** Honest token estimate: a range, never a fake exact number. */
export function estimateTokens(text) {
  const chars = text.length;
  // English prose averages ~4 chars/token; dense code/punctuation is fewer.
  const punct = count(/[^\w\s]/g, text);
  const density = chars ? punct / chars : 0;
  const charsPerToken = density > 0.18 ? 3.2 : density > 0.1 ? 3.7 : 4.2;
  const mid = Math.max(1, Math.round(chars / charsPerToken));
  return { low: Math.round(mid * 0.85), mid, high: Math.round(mid * 1.2) };
}

export function duplicateLines(text) {
  const seen = new Map();
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/\s+/g, ' ').toLowerCase();
    if (line.length < 18) continue;
    if (/^[}\])>,;]+$/.test(line)) continue;
    seen.set(line, (seen.get(line) || 0) + 1);
  }
  const dupes = [...seen.entries()].filter(([, n]) => n > 1);
  return { groups: dupes.length, extraLines: dupes.reduce((a, [, n]) => a + n - 1, 0), examples: dupes.slice(0, 3).map(([l]) => l.slice(0, 80)) };
}

function maxNesting(text) {
  let depth = 0, max = 0;
  for (const ch of text) {
    if (ch === '{') { depth++; max = Math.max(max, depth); }
    else if (ch === '}') depth = Math.max(0, depth - 1);
  }
  // Indentation-based languages (Python etc.)
  for (const line of text.split('\n')) {
    const indent = line.match(/^( +|\t+)/)?.[0].replace(/\t/g, '    ').length || 0;
    if (line.trim()) max = Math.max(max, Math.floor(indent / 4) + 1);
  }
  return max;
}

/**
 * Analyze code / a prompt / a plan.
 * Returns { kind, score, grade, metrics, findings, simplerPlan, savings }
 * Findings: { id, severity: 'high'|'medium'|'low'|'good'|'keep', title, detail, suggestion, savingPct }
 */
export function analyze(input, kindHint = 'auto') {
  const text = String(input ?? '');
  if (!text.trim()) throw new Error('Paste something first — code, a prompt, or a plan.');
  if (text.length > MAX_INPUT_CHARS) throw new Error(`Input is too large (max ${MAX_INPUT_CHARS.toLocaleString()} characters). Split it and check one part at a time — that is the Sauki way anyway.`);

  const kind = kindHint === 'auto' ? detectKind(text) : kindHint;
  const lines = text.split('\n');
  const nonEmpty = lines.filter((l) => l.trim()).length;
  const words = text.trim().split(/\s+/).length;
  const tokens = estimateTokens(text);
  const codeText = kind === 'code' ? stripStrings(text) : text;
  const imports = count(/^\s*(import\s|from\s+\S+\s+import|require\(|#include|using\s)/gm, text);
  const classes = count(/\b(class|interface|abstract class|enum)\s+\w+/g, codeText);
  const functions = count(/\b(function\s+\w+|def\s+\w+|const\s+\w+\s*=\s*(?:async\s*)?\(|=>)/g, codeText);
  const abstractions = kind === 'code' ? abstractionCount(codeText) : count(ABSTRACTION_WORDS, text);
  const future = count(FUTURE_WORDS, codeText);
  const config = count(CONFIG_WORDS, codeText);
  const layers = count(LAYER_WORDS, codeText);
  const filler = count(FILLER, codeText);
  const guardrails = count(GUARDRAIL_WORDS, text);
  const stdlib = count(STDLIB_WORDS, text);
  const dupes = duplicateLines(text);
  const nesting = maxNesting(codeText);
  const branches = count(/\b(if|else if|switch|case|catch)\b/g, codeText);
  const commentLines = lines.filter((l) => /^\s*(\/\/|#|\/\*|\*)/.test(l)).length;
  const absolutes = count(/\b(must|always|never|every single|under no circumstances)\b/gi, text);
  const fileMentions = count(/[\w-]+\/(?:[\w-]+\/)*[\w-]+\.(?:ts|tsx|js|jsx|py|go|rs|java|php|css|html)\b/g, text);

  const findings = [];
  const add = (id, severity, title, detail, suggestion, savingPct = 0) =>
    findings.push({ id, severity, title, detail, suggestion, savingPct });

  // --- Dependencies -------------------------------------------------------
  // Ignore imports quoted inside template literals (sample/teaching code).
  const depText = kind === 'code' ? text.replace(/`(?:\\.|[^`\\])*`/g, '``') : text;
  const replaceable = REPLACEABLE_LIBS.filter((r) => r.match.test(depText));
  for (const r of replaceable) {
    add(`dep-${r.lib}`, 'medium', `Dependency you may not need: ${r.lib}`,
      `Every package is download data for your users, a supply-chain risk, and tokens every time an agent reads your imports.`,
      `Try ${r.alt}. Delete the import and see if anything actually breaks.`, 4);
  }
  if (kind === 'code' && imports >= 8) {
    add('many-imports', imports >= 15 ? 'high' : 'medium', `${imports} imports in one place`,
      'A file that needs that many imports is usually doing several jobs — or pulling libraries for one small helper each.',
      'List what each import is used for. Anything used once for a tiny job: write the 3 lines yourself or use the standard library.', 8);
  }

  // --- Over-abstraction ---------------------------------------------------
  if (abstractions >= 4 || (classes >= 3 && functions <= classes)) {
    add('abstraction', abstractions >= 9 ? 'high' : 'medium',
      `Abstraction smell: ${abstractions} Manager/Service/Factory-style names, ${classes} class/interface definitions`,
      'Layers named after patterns instead of the problem usually exist for a future that may never come. Each one is code to read, test and pay tokens for.',
      'Ask of each: "If I delete this and inline it, what breaks today?" If the answer is "nothing yet", inline it. A plain function with a clear name beats a class with one method.', 15);
  }
  if (/\babstract\b|\bextends\b.*\bextends\b|implements\s+\w+,\s*\w+/.test(text) && classes >= 2) {
    add('inheritance', 'medium', 'Inheritance / interface hierarchy detected',
      'Deep hierarchies lock in guesses about how things will vary. Most variation never arrives.',
      'Prefer one concrete implementation. Add the interface on the day a second real implementation exists — not before.', 8);
  }

  // --- Premature configuration -------------------------------------------
  if (config >= 4) {
    add('config', config >= 9 ? 'high' : 'medium', `Configuration before need: ${config} config/options/settings mentions`,
      'Every option is a decision you maintain, document and test — and a branch your users can break. Options added "for flexibility" are rarely changed by anyone.',
      'Hard-code the value that works today as a named constant at the top of the file. Promote it to real config only when a second user genuinely needs a different value.', 10);
  }

  // --- Layers / file sprawl ----------------------------------------------
  if (layers >= 5 || fileMentions >= 8) {
    add('layers', layers >= 10 || fileMentions >= 14 ? 'high' : 'medium',
      `Layer/file sprawl: ${layers} layer mentions, ${fileMentions} file paths`,
      'Controller → service → repository → model for one form submission means four files to open (and four files of tokens) to change one field.',
      'Start with one file per feature. Split only when a file hurts to scroll or two people keep colliding in it. Folders are not architecture.', 12);
  }

  // --- Future-proofing / YAGNI -------------------------------------------
  if (future >= 2) {
    add('yagni', future >= 5 ? 'high' : 'medium', `Building for a hypothetical future: ${future} "scalable / eventually / just in case" signals`,
      'This is the most expensive habit in software. You pay now — in code, tokens and data — for users and cases that may never exist.',
      'Write down the one user and the one job for this version. Move everything else to a "later" list. Later is a fine place; it costs nothing.', 14);
  }

  // --- Duplication ---------------------------------------------------------
  if (dupes.groups >= 2) {
    add('dupes', dupes.extraLines >= 8 ? 'high' : 'medium',
      `Duplicated lines: ${dupes.groups} repeated blocks (${dupes.extraLines} extra lines)`,
      `Examples: ${dupes.examples.map((e) => `"${e}…"`).join(' · ')}`,
      kind === 'prompt'
        ? 'Say each instruction once. Repeated instructions cost tokens and can contradict each other after edits.'
        : 'Extract the repeated block into one small function — or check whether a loop over data removes it entirely.', Math.min(18, 4 + dupes.extraLines));
  }

  // --- Complexity ----------------------------------------------------------
  if (kind === 'code' && nesting >= 5) {
    add('nesting', nesting >= 7 ? 'high' : 'medium', `Deep nesting: about ${nesting} levels`,
      'Deeply nested code is where bugs hide and where agents burn tokens re-reading context.',
      'Use early returns (guard clauses): handle the bad case first and return. Flatten one level at a time.', 6);
  }
  if (kind === 'code' && nonEmpty > 60 && functions <= 1) {
    add('long-function', 'medium', `One long block: ${nonEmpty} lines with almost no functions`,
      'A single giant function cannot be tested in pieces and forces every reader (human or agent) to load all of it.',
      'Split at the natural seams: validate → compute → save → respond. Three small named functions beat one 200-line one.', 5);
  }
  if (branches >= 14) {
    add('branches', 'low', `${branches} branches (if/switch/catch)`,
      'Many branches often means data is being handled case-by-case instead of with a lookup.',
      'Try a small lookup table/object keyed by the case, with one default. Delete branches for cases that cannot happen.', 5);
  }
  if (commentLines > 0 && nonEmpty > 20 && commentLines / nonEmpty > 0.35) {
    add('comments', 'low', `Comments are ${Math.round((commentLines / nonEmpty) * 100)}% of the lines`,
      'Comments that restate the code go stale and cost tokens on every read.',
      'Keep comments that explain WHY (a rule, a trap, a deadline). Delete comments that explain WHAT the next line plainly does; rename variables instead.', 6);
  }

  // --- Prompt-specific -----------------------------------------------------
  if (kind === 'prompt' && words > 250) {
    add('long-prompt', words > 600 ? 'high' : 'medium', `Long prompt: ${words} words (~${tokens.mid} tokens)`,
      'Long prompts cost money on every run and bury the actual instruction. Models follow short, concrete instructions better than essays.',
      'Keep: the task, the input, the output format, and 1 example. Cut background, repetition and politeness. Move stable rules into a skill/system prompt you reuse, not into every message.', Math.min(35, Math.round(words / 25)));
  }
  if (filler >= 2) {
    add('filler', 'low', `Filler phrases: ${filler} ("please kindly", "in order to", …)`,
      'Filler adds tokens without adding instruction.',
      'Use the Trim button below for a safe automatic cleanup, then read it once before sending.', 4);
  }
  if (kind === 'prompt' && absolutes >= 6) {
    add('absolutes', 'low', `${absolutes} absolute words (must / always / never)`,
      'When everything is "must", nothing is priority — and absolutes often fight each other.',
      'Keep absolutes only for safety and format. Turn the rest into plain instructions or one good example.', 3);
  }

  // --- Plan-specific -------------------------------------------------------
  if (kind === 'plan' && nonEmpty > 40) {
    add('big-plan', 'medium', `Big plan: ${nonEmpty} lines before anything ships`,
      'A plan that describes the finished cathedral delays the first useful room. Plans also go stale the moment real users touch the thing.',
      'Cut the plan to the smallest version one real person can use this week. Put the rest under "Later, if people ask".', 15);
  }

  // --- Good / keep ---------------------------------------------------------
  if (stdlib >= 2) {
    add('stdlib-good', 'good', `Good: ${stdlib} standard-library/platform uses`,
      'Intl, fetch, crypto and native array methods cost your users zero extra data.',
      'Keep going this way. Before adding any package, check whether the platform already does it.', 0);
  }
  if (kind === 'code' && imports === 0 && nonEmpty >= 5) {
    add('no-deps', 'good', 'Good: no imports at all',
      'Zero dependencies means zero download weight and nothing to break on update day.',
      'Protect this. Make every future dependency argue for its place.', 0);
  }
  if (guardrails >= 1) {
    add('keep-guardrails', 'keep', 'Do NOT simplify these away',
      `Detected ${guardrails} security/accessibility/validation signals (auth, payments, permissions, aria, backups…). Simplicity never means removing protection.`,
      'Simplify around the guardrails, never through them: keep password hashing, permission checks, input validation, labels/focus states and backups exactly as strong as they are.', 0);
  }
  if (findings.filter((f) => !['good', 'keep'].includes(f.severity)).length === 0) {
    add('clean', 'good', 'Nothing wasteful found by these checks',
      'No heavy dependencies, layers, config sprawl or future-proofing signals. That is the Sauki standard.',
      'Ship it. Re-check when it grows — simplicity is maintained, not achieved once.', 0);
  }

  // --- Score ---------------------------------------------------------------
  const penalty = { high: 15, medium: 9, low: 4, good: 0, keep: 0 };
  const rawPenalty = findings.reduce((a, f) => a + (penalty[f.severity] || 0), 0);
  const score = Math.max(5, Math.min(100, 100 - Math.min(92, rawPenalty)));
  const grade = score >= 90 ? 'A — Sauki sosai (very simple)'
    : score >= 75 ? 'B — Mostly simple'
    : score >= 55 ? 'C — Carrying extra weight'
    : score >= 35 ? 'D — Heavy. Simplify before building more'
    : 'E — Stop. Cut first, code second';

  // --- Honest savings estimate --------------------------------------------
  const savingPctRaw = findings.reduce((a, f) => a + (f.savingPct || 0), 0);
  const savingPctHigh = Math.min(55, savingPctRaw);
  const savingPctLow = Math.round(savingPctHigh / 2);
  const bytes = new TextEncoder().encode(text).length;

  const simplerPlan = buildSimplerPlan(kind, findings);

  return {
    kind, score, grade,
    metrics: { chars: text.length, lines: nonEmpty, words, bytes, tokens, imports, classes, functions, abstractions, nesting, branches, dupes: dupes.groups },
    findings,
    simplerPlan,
    savings: {
      pctLow: savingPctLow, pctHigh: savingPctHigh,
      tokensLow: Math.round(tokens.mid * savingPctLow / 100),
      tokensHigh: Math.round(tokens.mid * savingPctHigh / 100),
      note: 'Estimate only. Real tokenizers differ, and savings happen only if you actually apply the suggestions. The point is direction, not a bill.',
    },
  };
}

function buildSimplerPlan(kind, findings) {
  const ids = new Set(findings.map((f) => f.id));
  const steps = [];
  if (kind === 'prompt') {
    steps.push('Write the task in one sentence: verb + object + output format.');
    steps.push('Paste the input. Add ONE example of a good answer instead of ten rules.');
    if (ids.has('dupes') || ids.has('filler')) steps.push('Delete repeated instructions and filler (Trim button does the safe part).');
    steps.push('Move rules you repeat every time into a reusable skill/system prompt — pay for them once.');
  } else if (kind === 'plan') {
    steps.push('Name the one user and the one job for version 1.');
    steps.push('List only what that job needs. Everything else goes to a "Later" list.');
    if (ids.has('layers')) steps.push('One file per feature to start; split when it hurts, not before.');
    if (ids.has('config')) steps.push('Hard-code settings as constants until a real second user needs different values.');
    steps.push('Ship to one real person, watch, then decide what is next.');
  } else {
    steps.push('Delete first: unused imports, dead branches, options nobody sets.');
    if ([...ids].some((i) => i.startsWith('dep-'))) steps.push('Replace replaceable libraries with the platform (Intl, fetch, crypto, native methods).');
    if (ids.has('abstraction') || ids.has('inheritance')) steps.push('Inline single-use classes/wrappers into plain functions with clear names.');
    if (ids.has('config')) steps.push('Turn premature config into named constants at the top of the file.');
    if (ids.has('dupes')) steps.push('Extract duplicated blocks into one small function or a data loop.');
    if (ids.has('nesting')) steps.push('Flatten nesting with early returns.');
    steps.push('Run your tests (or add one smoke test) after each cut — small steps, verified.');
  }
  if (ids.has('keep-guardrails')) steps.push('Keep security, validation and accessibility exactly as strong as they are.');
  return steps;
}

/** Safe, deterministic prompt cleanup. Never rewrites code. */
export function trimPrompt(input) {
  const seen = new Set();
  const out = [];
  for (const raw of String(input).split('\n')) {
    let line = raw.replace(/\s+$/g, '');
    line = line
      .replace(/\bplease kindly\b/gi, '')
      .replace(/\bkindly\b/gi, '')
      .replace(/\bI would like you to\b/gi, '')
      .replace(/\bI want you to\b/gi, '')
      .replace(/\bit is important to note that\b/gi, '')
      .replace(/\bin order to\b/gi, 'to')
      .replace(/\bdue to the fact that\b/gi, 'because')
      .replace(/\bat this point in time\b/gi, 'now')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/^\s+/, (m) => (m.length > 2 ? '  ' : m));
    const key = line.trim().toLowerCase();
    if (key.length >= 18 && seen.has(key)) continue; // drop exact repeats
    if (key) seen.add(key);
    if (!line.trim() && out.length && !out[out.length - 1].trim()) continue;
    out.push(line);
  }
  return out.join('\n').trim();
}

export const YAGNI_CHECKLIST = [
  { id: 'one-user', en: 'I can name the one real user and the one job this serves today.', ha: 'Na san mutumin da zai yi amfani da shi da aikin da zai yi masa yau.' },
  { id: 'delete-first', en: 'I tried deleting it / inlining it first, and something real broke.', ha: 'Na gwada gogewa ko sauƙaƙewa da farko, kuma wani abu na gaske ya karye.' },
  { id: 'stdlib', en: 'I checked the standard library / platform before adding a dependency.', ha: 'Na duba abin da harshe/browser ya riga ya bayar kafin in ƙara library.' },
  { id: 'one-file', en: 'It fits in one file, or I can explain why it truly cannot.', ha: 'Yana shiga file guda, ko zan iya bayyana dalilin da ba zai iya ba.' },
  { id: 'no-config', en: 'No option/config exists that nobody has asked to change.', ha: 'Babu config/option da babu wanda ya nemi a canza.' },
  { id: 'no-future', en: 'Nothing here is built for "later", "scale" or a hypothetical user.', ha: 'Babu abin da aka gina don "nan gaba" ko mai amfani na zato.' },
  { id: 'second-use', en: 'Every abstraction has at least two real uses today.', ha: 'Kowane abstraction yana da amfani na gaske aƙalla biyu a yau.' },
  { id: 'data-cost', en: 'I know what this costs my users in data and me in tokens.', ha: 'Na san abin da wannan zai ci wa masu amfani da ni data da tokens.' },
  { id: 'guardrails', en: 'Security, validation and accessibility stayed fully intact.', ha: 'Tsaro, tantancewa da accessibility sun kasance cikakku.' },
  { id: 'test', en: 'There is at least one test or a 2-minute manual check I actually ran.', ha: 'Akwai aƙalla test guda ko dubawa ta minti 2 da na yi da gaske.' },
];

export function checklistVerdict(checkedCount, total = YAGNI_CHECKLIST.length) {
  const pct = total ? checkedCount / total : 0;
  if (pct >= 0.9) return { level: 'ship', en: 'Ship it. This is Sauki.', ha: 'Fitar da shi. Wannan Sauki ne.' };
  if (pct >= 0.6) return { level: 'close', en: 'Close. Fix the unchecked boxes that are cheap to fix, then ship.', ha: 'Ka kusa. Gyara abubuwan da ba a duba ba masu sauƙi, sannan ka fitar.' };
  if (pct >= 0.3) return { level: 'cut', en: 'Cut before you build. Half of this is probably for a future that may not come.', ha: 'Yanke kafin ka gina. Rabin wannan watakila na nan gaba ne da ba zai zo ba.' };
  return { level: 'stop', en: 'Stop. Write the one user and one job on paper first.', ha: 'Tsaya. Rubuta mai amfani guda da aiki guda a takarda da farko.' };
}

// --- History export / import (validated, size-capped) ---------------------

export function makeExport(history, checklist) {
  return {
    app: 'sauki-code', version: 1, exportedAt: new Date().toISOString(),
    history: (history || []).slice(0, MAX_HISTORY),
    checklist: (checklist || []).filter((id) => YAGNI_CHECKLIST.some((c) => c.id === id)),
  };
}

export function parseImport(jsonText) {
  if (typeof jsonText !== 'string') throw new Error('Import file is not text.');
  if (new TextEncoder().encode(jsonText).length > MAX_IMPORT_BYTES) throw new Error('Import file is too large (max 1 MB).');
  let data;
  try { data = JSON.parse(jsonText); } catch { throw new Error('That file is not valid JSON.'); }
  if (!data || typeof data !== 'object' || data.app !== 'sauki-code' || data.version !== 1) {
    throw new Error('That file is not a Sauki Code export (app/version mismatch).');
  }
  if (!Array.isArray(data.history)) throw new Error('Export has no history list.');
  if (data.history.length > MAX_HISTORY) throw new Error(`History is too long (max ${MAX_HISTORY} entries).`);
  const history = data.history.map((h, i) => {
    if (!h || typeof h !== 'object') throw new Error(`History entry ${i + 1} is not an object.`);
    const title = String(h.title ?? '').slice(0, 120);
    const input = String(h.input ?? '');
    if (input.length > MAX_INPUT_CHARS) throw new Error(`History entry ${i + 1} input is too large.`);
    const score = Number(h.score);
    if (!Number.isFinite(score) || score < 0 || score > 100) throw new Error(`History entry ${i + 1} has an invalid score.`);
    const kind = ['code', 'prompt', 'plan'].includes(h.kind) ? h.kind : 'prompt';
    const at = typeof h.at === 'string' && !Number.isNaN(Date.parse(h.at)) ? h.at : new Date().toISOString();
    // Only known fields survive; anything else in the file is dropped.
    return { id: String(h.id ?? `imported-${i}`).slice(0, 64), title: title || 'Untitled check', input, score: Math.round(score), kind, at };
  });
  const checklist = Array.isArray(data.checklist)
    ? data.checklist.filter((id) => YAGNI_CHECKLIST.some((c) => c.id === id))
    : [];
  return { history, checklist };
}
