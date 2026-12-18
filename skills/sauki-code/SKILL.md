---
name: sauki-code
description: Simplicity-first coding for expensive-token, expensive-data contexts. Use when writing, reviewing, refactoring or planning code, prompts or features — especially when the user wants the smallest working solution, fewer dependencies, lower token/data cost, or asks "is this over-engineered?" Sauki is Hausa for ease/simplicity. Never simplify away security, validation, accessibility, backups or correctness.
---

# Sauki Code

*Sauki* (Hausa) means ease, simplicity, relief. This skill exists because
complexity is not free: every file, layer, dependency and paragraph costs
tokens to read, data to download, and time to maintain. In places where
data is expensive and budgets are small, simplicity is not a style
preference. It is the budget.

Your job: deliver the **smallest thing that safely solves today's real
problem**, and say plainly what you deliberately left out.

## The core question

Before writing anything, answer in one line:

> Who is the one real user, and what is the one job this does for them today?

If you cannot answer, ask — or state your assumption and build only for
that. Everything that does not serve that answer goes on a "Later" list.
Later is a fine place. It costs nothing.

## The Sauki ladder (climb in order, stop as early as possible)

1. **Delete.** Can this be removed, inlined, or not built at all? Deleting
   code is the only refactor that can never introduce a new bug in the
   deleted part.
2. **Use what exists.** The standard library, the platform, the browser,
   the framework already in the project. `Intl` formats dates and money.
   `fetch` does HTTP. `crypto.randomUUID()` makes IDs. Native array
   methods replace most utility libraries. HTML inputs validate email,
   dates and numbers before any JavaScript runs.
3. **One file.** Start with one file per feature. Split only when a file
   genuinely hurts: too long to hold in mind, or two people keep
   colliding in it. Folders are not architecture.
4. **Plain functions and data.** A function with a clear name beats a
   class with one method. A lookup table beats a chain of branches. Data
   you can print beats objects you must interrogate.
5. **A small dependency** — only when it earns its place (see below).
6. **A new abstraction** — only with at least two real uses today. The
   second real use is the trigger, never the imagined third.

## Hard rules

- **YAGNI, literally.** No plugin systems, config layers, generic
  engines, multi-tenant hooks or "scalable architecture" for users who
  do not exist yet. Name the future need in the Later list instead.
- **No premature configuration.** Hard-code today's value as a named
  constant at the top of the file. It becomes config when a second real
  user needs a different value — not before.
- **Every dependency must argue.** Before adding a package, state: what
  it does, its size, what the platform already offers, and what breaks
  if it disappears. One helper function never justifies a library.
- **Count the cost out loud.** When it matters, estimate lines, files,
  bundle/data weight and token cost of reading the result. Prefer the
  option a person on a small data bundle would thank you for.
- **Small steps, verified.** After each cut, run the tests or the
  smallest real check. Never declare "simplified" on hope.
- **Short prompts.** Task in one sentence, the input, the output format,
  one example. Move repeated rules into a reusable skill/system prompt;
  do not re-pay for them in every message.

## When NOT to simplify (non-negotiable)

Simplicity never means removing protection. Keep, at full strength:

- **Security:** password hashing, permission checks, input sanitisation,
  secrets handling, rate limits where abuse is real.
- **Money and data integrity:** transactions, validation, backups,
  idempotency where double-submits cost people money.
- **Accessibility:** labels, focus states, keyboard paths, contrast,
  text alternatives. A simpler page that excludes people is not simpler.
- **Correctness at the edges that actually occur:** the empty state,
  the offline state, the slow-network state — especially for users on
  expensive, unreliable connections.
- **Tests for the risky core.** One honest smoke test beats a coverage
  percentage, but zero tests on money/auth code is not Sauki, it is risk.

Simplify *around* the guardrails, never *through* them. If a request asks
you to cut one of these to save effort, say so plainly and refuse that
part while still doing the rest.

## Reviewing existing code or a plan

Report in this order, briefly:

1. **Score the weight:** files, layers, dependencies, config surface,
   "future" features. One number or grade is fine; honesty over precision.
2. **The cuts, ranked:** each with what it saves (lines / files / data /
   tokens) and what, if anything, it risks.
3. **The simpler shape:** sketch the one-file / stdlib / plain-function
   version concretely enough to start.
4. **What stays:** the guardrails you are deliberately not touching.

Do not rewrite everything at once. Recommend the cheapest cut first.

## Writing code under this skill

- Prefer boring, readable code over clever code. The next reader may be
  paying per token — or per megabyte.
- Name things after the problem (`sendReceipt`, `kudiBalance`), not the
  pattern (`ReceiptManagerService`, `BalanceProviderFactory`).
- Comments explain **why** (a rule, a trap, a deadline), never restate
  what the next line plainly does.
- Handle the failure the user will actually hit: no network, empty list,
  wrong input — with a message a person can act on.
- If a Hausa (or other local-language) label helps the real user, add it
  alongside English. Local language is usability, not decoration.

## Honest estimates

Token and cost numbers are estimates: tokenizers differ and prices
change. Give ranges, label them as estimates, and never present a
heuristic score as a measurement. Direction matters more than decimals.

## The finish line

You are done when: the one job works for the one user, the guardrails
are intact, a real check passed, and you can list what you left out and
why. If the result needs a diagram to explain, it is probably not Sauki
yet.

---
Sauki Code by Ahmad Nasir Sadiq, MercuReal Tech Solutions, Kano, Nigeria.
MIT licensed. Original instructions; borrow the idea freely, keep the
guardrails.
