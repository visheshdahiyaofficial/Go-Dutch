import type { Claim } from "../split/types";
import { ALIASES, FRACTION_WORDS, NEGATION, NUMBER_WORDS, SHARED_WITH, STOPWORDS } from "./aliases";
import { transliterate } from "./translit";

export interface ClaimItem {
  id: string;
  name: string;
  qty: number;
}
export interface ClaimPerson {
  id: string;
  name: string;
}

export interface ParsedClaims {
  claims: Claim[];
  leftovers: string[];
  matched: { phrase: string; itemId: string; itemName: string; fraction: number | null; sharedWith: string[] }[];
}

export function skeleton(word: string): string {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return "";
  const first = w[0];
  const rest = w.slice(1).replace(/[aeiouy]/g, "");
  return (first + rest).replace(/(.)\1+/g, "$1").replace(/^[aeiou]/, (m) => m);
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

function canon(word: string): string {
  const w = word.toLowerCase();
  return ALIASES[w] ?? w;
}

export function tokens(s: string): string[] {
  return transliterate(s)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(canon);
}

function wordScore(spoken: string, billWord: string): number {
  if (spoken === billWord) return 1;
  if (spoken.length >= 3 && billWord.length >= 3) {
    const ss = skeleton(spoken);
    const sb = skeleton(billWord);
    if (ss.length >= 2 && ss === sb) return 0.9;
    if (spoken.length >= 4 && billWord.length >= 4 && editDistance(spoken, billWord) <= 1) return 0.85;
    if (spoken.length >= 4 && (billWord.startsWith(spoken) || spoken.startsWith(billWord))) return 0.7;
    if (ss.length >= 3 && sb.length >= 3 && editDistance(ss, sb) <= 1) return 0.6;
  }
  return 0;
}

/** Score how well a spoken phrase names a bill item (0..1). */
export function itemScore(phraseTokens: string[], itemName: string): number {
  const it = tokens(itemName).filter((t) => !/^\d+$/.test(t) && t.length > 1 && !["ml", "pc", "pcs", "nos", "full", "half", "plate", "glass"].includes(t));
  if (!it.length) return 0;
  let total = 0;
  let hits = 0;
  for (const w of it) {
    let best = 0;
    for (const p of phraseTokens) best = Math.max(best, wordScore(p, w));
    if (best > 0) hits++;
    total += best;
  }
  if (!hits) return 0;
  // Mostly item-coverage; a small bonus for covering most of the phrase.
  return total / it.length;
}

const CLAUSE_SPLIT = /\s*(?:,|;|\.|\band\b|\baur\b|\bplus\b|\balso\b|\bthen\b|&|और|तथा)\s*/i;

function findFraction(clause: string): number | null {
  for (const [re, f] of FRACTION_WORDS) if (re.test(clause)) return f;
  const pct = clause.match(/(\d{1,3})\s*(%|percent)/i);
  if (pct) return Math.min(1, parseInt(pct[1], 10) / 100);
  const frac = clause.match(/\b(\d)\s*\/\s*(\d)\b/);
  if (frac) return Math.min(1, parseInt(frac[1], 10) / parseInt(frac[2], 10));
  return null;
}

function findCount(rawTokens: string[]): number | null {
  for (const t of rawTokens) {
    if (/^\d{1,2}$/.test(t)) return parseInt(t, 10);
    if (NUMBER_WORDS[t] !== undefined) return NUMBER_WORDS[t];
  }
  return null;
}

function matchPeople(text: string, people: ClaimPerson[], speakerId: string): string[] {
  const t = ` ${tokens(text).join(" ")} `;
  return people
    .filter((p) => p.id !== speakerId)
    .filter((p) => {
      const first = tokens(p.name)[0];
      return first && first.length >= 2 && t.includes(` ${first} `);
    })
    .map((p) => p.id);
}

/**
 * Rules-only parse of one person's voice note ("I had the paneer tikka and half the garlic naan",
 * "maine aadha garlic naan aur aadhi biryani khayi"). Anything it can't place goes to `leftovers`
 * for one batched AI call.
 */
export function parseClaims(transcript: string, items: ClaimItem[], people: ClaimPerson[], speakerId: string): ParsedClaims {
  const claims: Claim[] = [];
  const leftovers: string[] = [];
  const matched: ParsedClaims["matched"] = [];
  const text = transliterate(transcript).trim();
  if (!text) return { claims, leftovers, matched };

  // "everything / sab kuch / I'll pay for everything" is too vague for rules
  const clauses = text.split(CLAUSE_SPLIT).map((c) => c.trim()).filter(Boolean);

  for (const clause of clauses) {
    if (NEGATION.test(clause)) continue;
    const raw = clause.toLowerCase().replace(/[^a-z0-9\s/%]/g, " ").split(/\s+/).filter(Boolean);
    const content = raw.map(canon).filter((t) => !STOPWORDS.has(t) && !(t in NUMBER_WORDS) && !/^\d+$/.test(t));
    const fracWords = /^(half|aadha|aadhi|aadhe|adha|adhi|aadhaa|third|quarter|whole|full|entire|poora|poori|pura|puri|chauthai|paav|tihai|paune|shared|share|split|sharing|splitting|between|saath|sath|saat|percent)$/;
    const sharedPeople = SHARED_WITH.test(clause) ? matchPeople(clause, people, speakerId) : [];
    const peopleTokens = new Set(people.map((p) => tokens(p.name)[0]));
    const phraseTokens = content.filter((t) => !fracWords.test(t) && !peopleTokens.has(t));
    if (!phraseTokens.length) continue;

    const scored = items
      .map((it) => ({ it, s: itemScore(phraseTokens, it.name) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    const best = scored[0];
    const second = scored[1];
    const confident = best && best.s >= 0.5 && (!second || best.s - second.s >= 0.15);
    if (!confident) {
      leftovers.push(clause);
      continue;
    }

    let fraction = findFraction(clause);
    if (fraction == null) {
      const count = findCount(raw);
      if (count != null && best.it.qty > 1) fraction = Math.min(1, count / best.it.qty);
    }
    if (sharedPeople.length) {
      // shared equally between the speaker and the named people
      claims.push({ participantId: speakerId, itemId: best.it.id, fraction: null });
      for (const pid of sharedPeople) claims.push({ participantId: pid, itemId: best.it.id, fraction: null });
      fraction = null;
    } else {
      claims.push({ participantId: speakerId, itemId: best.it.id, fraction });
    }
    matched.push({ phrase: clause, itemId: best.it.id, itemName: best.it.name, fraction, sharedWith: sharedPeople });
  }
  return { claims, leftovers, matched };
}
