// Finds records by parts of their descriptions and rates how well each one matches.
//
// Every word of the query has to be in the description, in any order. Names are often written in either
// alphabet ("Billa", "Била", "е баг"), so descriptions are also compared by sound: both alphabets as the
// same Latin letters, without double letters. The spelling as typed rates higher than the same sound.

export const MIN_QUERY = 2; // Letters needed before searching.

const SOUNDS = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'kh', ш: 'sh',
  щ: 'sht', ъ: 'a', ь: '', ю: 'iu', я: 'ia',
  c: 'k', q: 'k', w: 'v', x: 'ks', y: 'i', // ("ch" becomes "kh", the same as "ч".)
};

// How well a word matches: a whole word, the start of a word, or inside one.
const WHOLE = 4;
const START = 3;
const INSIDE = 2;
const SOUND_PENALTY = 0.5; // Same sound, other spelling.
const SHORT_SOUND = 3; // Sounds shorter than this match only at the start of a word.
const JOINED_MIN = 4; // Letters needed to match across a space or a hyphen ("ebag" in "е баг").

const isWordChar = (char) => char !== undefined && /[\p{L}\p{N}]/u.test(char);
const isLetter = (char) => /\p{L}/u.test(char);

// Text converted letter by letter: { text, at }, where at[i] is the original position of text[i].
function convert(original, convertChar) {
  let text = '';
  const at = [];
  for (let i = 0; i < original.length; i++) {
    for (const char of convertChar(original[i], text.at(-1))) {
      text += char;
      at.push(i);
    }
  }
  return { text, at };
}

const asTyped = (text) => convert(text, (char) => char.toLowerCase());

function bySound(text) {
  return convert(text, (char, before) => {
    const lower = char.toLowerCase();
    const plain = SOUNDS[lower] ?? lower.normalize('NFD')[0]; // (Without accents.)
    const sound = SOUNDS[plain] ?? plain;
    return sound === before && isLetter(sound) ? '' : sound;
  });
}

const withoutGaps = ({ text, at }) => ({
  text: text.replace(/[\s-]/g, ''),
  at: at.filter((_, i) => !/[\s-]/.test(text[i])),
});

// Everything a text is compared by.
function forms(text) {
  const sound = bySound(text);
  return { original: text, typed: asTyped(text), sound, joined: withoutGaps(sound) };
}

// The best place of `part` in a converted text: { quality, from, to } (original positions), or null.
function bestPlace({ text, at }, part) {
  let best = null;
  if (!part) return best;
  for (let i = text.indexOf(part); i >= 0; i = text.indexOf(part, i + 1)) {
    const end = i + part.length;
    const starts = !isWordChar(text[i - 1]);
    const quality = !starts ? INSIDE : isWordChar(text[end]) ? START : WHOLE;
    if (!best || quality > best.quality) best = { quality, from: at[i], to: at[end - 1] + 1 };
  }
  return best;
}

// The best match of a query part (forms) in a description (forms), or null.
function matchPart(description, part) {
  const typed = bestPlace(description.typed, part.typed.text);
  if (typed?.quality === WHOLE) return typed;

  // (Two letters with a one-letter sound, such as "kk", would match nearly everything.)
  const tooShort = part.sound.text.length < Math.min(2, part.typed.text.length);
  let sound = tooShort ? null : bestPlace(description.sound, part.sound.text);
  if (sound && part.sound.text.length < SHORT_SOUND && sound.quality === INSIDE) sound = null;
  if (sound) sound.quality -= SOUND_PENALTY;
  if (typed || sound) return (typed?.quality ?? 0) >= (sound?.quality ?? 0) ? typed : sound;

  if (part.joined.text.length < JOINED_MIN) return null;
  const { text, at } = description.joined;
  for (let i = text.indexOf(part.joined.text); i >= 0; i = text.indexOf(part.joined.text, i + 1)) {
    if (isWordChar(description.original[at[i] - 1])) continue; // Only from the start of a word.
    return { quality: START - SOUND_PENALTY, from: at[i], to: at[i + part.joined.text.length - 1] + 1 };
  }
  return null;
}

// Sorted ranges without overlaps: [[from, to]].
function mergeRanges(places) {
  const merged = [];
  for (const { from, to } of [...places].sort((a, b) => a.from - b.from)) {
    const last = merged.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}

// Newest first. Records without a date come after the dated ones of their year.
function byRecency(a, b) {
  const dateOf = ({ year, entry }) => entry.date ?? year.title;
  return dateOf(b).localeCompare(dateOf(a)) || b.entry.rowNumber - a.entry.rowNumber;
}

// The records that match, from groups of entries ([{ year, entries }], year: a parsed year tab):
// [{ year, entry, score, marks }], where marks are the matching parts of the description ([[from, to]]).
// Sorted by relevance (equally good ones by recency), or only by recency.
export function searchRecords(groups, query, { recentFirst = false } = {}) {
  const phrase = forms(query.trim().replace(/\s+/g, ' '));
  if (phrase.original.length < MIN_QUERY) return [];
  const words = phrase.original.split(' ').map(forms);

  const found = [];
  for (const { year, entries } of groups) {
    for (const entry of entries) {
      if (!entry.description) continue;
      const description = forms(entry.description);
      const places = words.map((word) => matchPart(description, word));
      if (places.includes(null)) continue;
      // The words together, as typed, count as much as the words on their own; then how much of the
      // description the query covers.
      const together = matchPart(description, phrase);
      const separate = places.reduce((sum, p) => sum + p.quality, 0) / places.length;
      const covered = Math.min(1, phrase.sound.text.length / description.sound.text.length);
      const score = separate + (together?.quality ?? 0) + covered;
      found.push({ year, entry, score, marks: mergeRanges(together ? [together] : places) });
    }
  }
  return found.sort((a, b) => (recentFirst ? 0 : b.score - a.score) || byRecency(a, b));
}
