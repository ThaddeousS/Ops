// Bad word check for names players choose (published level names): cursing and slurs.
// Uses the obscenity package's English list, which also catches leetspeak and repeated letters (sh1t, fuuuck).
// Keep in step with server/src/badwords.js, which checks the same way.
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';

let matcher = null;
const EXTRA = /\b(god)?damn(it)?\b/gi;                                   // mild cursing the list leaves out
const STARS = /[a-z]\*{2,}|\b[a-z]{1,2}\*[a-z]{1,3}\b/gi;                // bleeped writing: f***, s**t, sh*t

// "f u c k", "f.u.c.k": runs of single letters joined into one word
const joinSingles = (s) => s.split(/[\s._*\-]+/).reduce((out, t, i, a) => out + (i && !(t.length === 1 && a[i - 1].length === 1) ? ' ' : '') + t, '');

function hits(v) {
  if (!matcher) matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
  const at = new Set(matcher.getAllMatches(v).map((m) => m.startIndex));        // one per place (some words match two patterns)
  return [...at].length + (v.match(EXTRA) || []).length + (v.match(STARS) || []).length;
}

// how many bad words the text has (0 = clean); heard words in a transcript count one each
export function badWordCount(text) {
  const s = String(text || '');
  return Math.max(hits(s), hits(joinSingles(s)));
}
export const hasBadWords = (text) => badWordCount(text) > 0;
