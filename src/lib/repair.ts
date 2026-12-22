// Repair strategy: when the agent is not getting through, stop trying and hand off.
//
// Why this lives in code and not in the system prompt: the model has no memory of
// having already failed. Every turn it sees a confused caller and helpfully rephrases
// the same question, forever. The decision to give up has to be counted somewhere the
// model cannot overrule, so it is counted here.

/** Consecutive failures of one kind before the agent hands off to a human. */
export const MAX_ATTEMPTS = 2;

/**
 * Overlap above this means the agent is re-asking, not progressing.
 *
 * Measured against the real transcript: genuine rephrasings of the same question
 * scored 0.44 and up, while two different questions scored below 0.2.
 */
export const REPEAT_THRESHOLD = 0.35;

/**
 * Words carried by almost every sentence. Left in, they make any two questions
 * look alike, because "the", "you" and "or" match everything.
 */
const FILLER = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "for",
  "from",
  "had",
  "has",
  "have",
  "i",
  "if",
  "in",
  "is",
  "it",
  "me",
  "my",
  "need",
  "of",
  "on",
  "or",
  "our",
  "please",
  "so",
  "that",
  "the",
  "then",
  "there",
  "they",
  "this",
  "to",
  "up",
  "was",
  "we",
  "were",
  "what",
  "which",
  "will",
  "with",
  "would",
  "you",
  "your",
]);

/**
 * A transcript too short or too fragmentary to act on.
 *
 * Mishears of a short utterance come back as single stray words ("with.", "I'm").
 * Sending one of those to the model is what starts a clarification loop, so it never
 * gets that far.
 */
export function isUnclear(text: string): boolean {
  const cleaned = text.trim().replace(/[.,!?]+$/u, "");
  if (cleaned.length < 3) return true;
  const words = cleaned.split(/\s+/u).filter(Boolean);
  return words.length < 2 && cleaned.length < 6;
}

/**
 * Overlap coefficient of the two strings' content words, 0 to 1.
 *
 * Deliberately not Jaccard: a rephrased question is often longer than the original
 * ("Could you clarify: do you want ..." vs "Which figure would you like?"), and
 * dividing by the smaller set keeps that from diluting the score.
 */
export function similarity(a: string, b: string): number {
  const words = (s: string) =>
    new Set((s.toLowerCase().match(/[a-z0-9]+/gu) ?? []).filter((w) => !FILLER.has(w)));
  const left = words(a);
  const right = words(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / Math.min(left.size, right.size);
}

/** True when this reply is substantially the previous reply again. */
export function isRepeat(previous: string | undefined, next: string): boolean {
  if (previous === undefined) return false;
  return similarity(previous, next) >= REPEAT_THRESHOLD;
}

export type RepairCounts = { unclear: number; repeats: number };

export const NO_REPAIRS: RepairCounts = { unclear: 0, repeats: 0 };

export const DIDNT_CATCH = "Sorry, I didn't catch that. Could you say it once more?";

export const HANDOFF =
  "I'm not getting this right, so let me pass you to a colleague who can help.";
