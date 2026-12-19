// Small Devanagari -> Latin transliteration, good enough to match menu words
// ("पनीर टिक्का" -> "paneer tikka" via the skeleton matcher).
const VOWELS: Record<string, string> = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri",
};
const MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri", "ं": "n", "ँ": "n", "ः": "h",
};
const CONS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "क़": "q", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "d", "ढ़": "rh", "फ़": "f",
};
const VIRAMA = "्";
const NUKTA = "़";

export function hasDevanagari(s: string): boolean {
  return /[\u0900-\u097F]/.test(s);
}

export function transliterate(input: string): string {
  if (!hasDevanagari(input)) return input;
  const chars = [...input.normalize("NFC")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    if (chars[i + 1] === NUKTA) {
      c = c + NUKTA;
      i++;
    }
    if (VOWELS[c]) {
      out += VOWELS[c];
    } else if (CONS[c] !== undefined) {
      out += CONS[c];
      const next = chars[i + 1];
      if (next === VIRAMA) {
        i++;
      } else if (next && MATRAS[next] !== undefined) {
        // matra handled on next iteration
      } else {
        // inherent 'a', dropped at word end (schwa deletion)
        const isEnd = !next || /[\s,.!?]/.test(next);
        if (!isEnd) out += "a";
      }
    } else if (MATRAS[c] !== undefined) {
      out += MATRAS[c];
    } else if (c === "।") {
      out += ".";
    } else if (/[\u0966-\u096F]/.test(c)) {
      out += String(c.charCodeAt(0) - 0x0966);
    } else {
      out += c;
    }
  }
  return out;
}
