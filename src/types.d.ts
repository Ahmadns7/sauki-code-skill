declare module '*/lib/analyzer.mjs' {
  export type Kind = 'code' | 'prompt' | 'plan';
  export interface Finding {
    id: string;
    severity: 'high' | 'medium' | 'low' | 'good' | 'keep';
    title: string;
    detail: string;
    suggestion: string;
    savingPct: number;
  }
  export interface Analysis {
    kind: Kind;
    score: number;
    grade: string;
    metrics: {
      chars: number; lines: number; words: number; bytes: number;
      tokens: { low: number; mid: number; high: number };
      imports: number; classes: number; functions: number;
      abstractions: number; nesting: number; branches: number; dupes: number;
    };
    findings: Finding[];
    simplerPlan: string[];
    savings: { pctLow: number; pctHigh: number; tokensLow: number; tokensHigh: number; note: string };
  }
  export interface HistoryEntry {
    id: string; title: string; input: string; score: number; kind: Kind; at: string;
  }
  export const MAX_INPUT_CHARS: number;
  export const MAX_IMPORT_BYTES: number;
  export const MAX_HISTORY: number;
  export function analyze(input: string, kindHint?: Kind | 'auto'): Analysis;
  export function trimPrompt(input: string): string;
  export const YAGNI_CHECKLIST: { id: string; en: string; ha: string }[];
  export function checklistVerdict(checked: number, total?: number): { level: string; en: string; ha: string };
  export function makeExport(history: HistoryEntry[], checklist: string[]): unknown;
  export function parseImport(jsonText: string): { history: HistoryEntry[]; checklist: string[] };
}
