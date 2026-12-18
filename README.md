# Sauki Code

**Simpler code. Cheaper tokens. Less data.**

*Sauki* is Hausa for ease / simplicity. Sauki Code is two things in one
small, original, MIT-licensed project by **Ahmad Nasir Sadiq,
MercuReal Tech Solutions (Kano, Nigeria)**:

1. **An agent skill** (`skills/sauki-code/SKILL.md`) that teaches any
   coding agent to build the smallest safe thing — delete first,
   standard library before dependencies, one file before layers, no
   premature config, no "scalable architecture" for users who don't
   exist yet — while never simplifying away security, validation,
   accessibility or backups.
2. **An offline web checker + CLI** that scores pasted code, prompts or
   plans for simplicity weight and suggests concrete simpler
   alternatives, with honest token/data/cost saving estimates.

It is built for developers where tokens and data cost real money —
including Hausa-speaking developers, with an English/Hausa interface.

## Why

Complexity is not free. Every file, layer, dependency and paragraph
costs tokens to read, megabytes for users to download, and time to
maintain. Most "best practice" architecture is insurance bought for a
future that may never arrive. Sauki Code asks one question first:
*who is the one real user, and what is the one job this does today?*

## The web checker

- Paste **code, a prompt, or a plan** (auto-detected, or pick the type)
- **Simplicity score** (0–100) with a plain-language grade
- Heuristic findings: replaceable dependencies (moment/axios/lodash/
  uuid… → `Intl`, `fetch`, native methods, `crypto.randomUUID`),
  over-abstraction, premature configuration, layer/file sprawl,
  future-proofing/YAGNI signals, duplicated lines, deep nesting,
  long/filler-heavy prompts, big plans
- **Guardrail detection:** auth, payments, permissions, validation,
  accessibility and backups are flagged "do NOT simplify these away"
- **Honest estimates:** token range (never a fake exact number),
  possible saving %, and a monthly cost calculator using *your*
  provider price and run count. Estimates are labelled estimates.
- **Safe prompt trimmer:** removes filler phrases and exact repeated
  lines; never rewrites code
- **Before/after examples** (sample data, labelled)
- **YAGNI checklist** in English and Hausa, with a ship/cut verdict
- **History** stored only in your browser, with validated JSON
  export/import (1 MB cap, known fields only, unknown fields dropped)
- **Offline PWA:** works with no connection after first load, costs
  zero data afterwards. No account, no tracking, nothing leaves the
  device.

## The agent skill

Copy the folder into your agent's skills directory — that is the whole
install:

```bash
git clone https://github.com/Ahmadns7/sauki-code-skill.git
cp -r sauki-code-skill/skills/sauki-code ~/.muse/skills/
# or your agent's equivalent skills folder
```

Then ask: *"Use sauki-code: is this over-engineered?"*

The skill's ladder: **delete → use what exists → one file → plain
functions and data → a small dependency that argues its way in → a new
abstraction only with two real uses today.** Plus explicit
when-NOT-to-simplify rules for security, money integrity,
accessibility, offline/empty states and core tests.

## The CLI

No agent, no browser — just Node:

```bash
node scripts/sauki-cli.mjs path/to/file.ts
node scripts/sauki-cli.mjs prompt.txt --kind prompt
cat plan.md | node scripts/sauki-cli.mjs --stdin --kind plan
node scripts/sauki-cli.mjs src/app.ts --json --min 60   # exit 1 below 60 (CI-friendly)
```

## Develop

```bash
npm install
npm run dev      # local dev server
npm test         # analyzer + import-validation tests (node --test)
npm run lint
npm run build    # type-check + production build to dist/
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4. The analyzer core
(`lib/analyzer.mjs`) is dependency-free plain JavaScript shared by the
web app, the CLI and the tests — one source of truth, in the Sauki
spirit.

## Security notes

- All analysis runs locally; pasted text is never sent anywhere.
- Input is capped (100,000 characters in the app, 512 KB files in the
  CLI); imports are capped at 1 MB / 100 entries and schema-validated,
  with unknown fields dropped.
- User text is rendered as text (React escaping), never as HTML.
- A restrictive Content-Security-Policy is set in `index.html`.

## Honest limits

This is a heuristic smell-checker, not a proof of quality. It can flag
a justified abstraction and miss a subtle one. Token counts are ranges;
prices change, so enter your own. Use it to start the conversation
"what can we delete?" — then verify with tests and real users.

## License

MIT © 2026 Ahmad Nasir Sadiq (MercuReal Tech Solutions). Original code,
instructions and branding.
