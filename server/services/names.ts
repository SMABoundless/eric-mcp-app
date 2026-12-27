// Authors' names, turned into the forms reference managers read.
//
// ERIC gives one string per author. Records up to about 2015 have "Garcia,
// Antero"; later ones mostly "Antero Garcia". An editor or compiler is marked
// at the end ("Banta, Trudy W., Ed.", "Mafalda Carmo Ed.", "Rebekah Hutton,
// Editor"), a long list is cut short with "And Others", and a few names are
// organisations. RIS and BibTeX
// want the family name first, editors apart from authors, and a group kept
// whole. Splitting a name is a judgement, and it is wrong for some names: a
// family name of two words with no comma ("María García González"), and a
// group whose name has none of the words below.

export interface NameParts {
  /** Family name; or the whole name of a group, or of someone with one name. */
  family: string;
  given: string;
  suffix?: string;
}

// Words that mark a group. Whole words only: "Studyvin" is a person.
const GROUP_WORDS = /(?<![\p{L}\p{N}])(?:groups?|grp|consorti(?:um|a)|collaborat(?:ions?|ives?|ors)|investigators|network|committee|council|teams?|task ?force|working party|initiative|alliance|societ(?:y|ies)|association|foundation|federation|organi[sz]ations?|commission|agency|ministry|department|division|institut(?:e|es|ion)?|universit(?:y|ies)|hospitals?|cent(?:er|re|ers|res)|program(?:me)?|project|registry|library|libraries|research|declaration|inc|ltd|llc|gmbh)(?![\p{L}\p{N}])|[&@]|\d{2}|\)$/iu;
// "Declaration on Open Science": no person's name has these words in lower
// case. "in" is left to the Dutch: "Jan in 't Veld" is a person.
const GROUP_LINK = /\s(?:of|on|for|the|and)\s|\sin\s(?!['’]t\s|de[nr]?\s|het\s)|^(?:[Oo]n [Bb]ehalf [Oo]f|[Ff]or [Tt]he)\s/;

// ERIC's oldest records are in capitals: "BREWIN, CHARLES E., JR."
const SUFFIX = "Jr\\.?|JR\\.?|Sr\\.?|SR\\.?|2nd|3rd|4th|II\\.?|III\\.?|IV\\.?";
const SUFFIX_LAST = new RegExp(`^(.+ .+?),? (${SUFFIX})$`, "u");
const SUFFIX_ONLY = new RegExp(`^(?:${SUFFIX})$`, "u");

/** Words that belong with the family name that follows them: "van Gogh", "De La Cruz", "Al Rawahi" */
const PARTICLES = new Set(["van", "von", "der", "den", "de", "del", "della", "di", "da", "dos", "du", "la", "las", "le", "los", "ter", "ten", "ibn", "al", "el", "st", "st."]);
// Particles only in lower case. With a capital they are as often a name: "Wen Bin Wei", "Jong Do Seo".
const LOWER_PARTICLES = new Set(["bin", "do", "das"]);
// "Ortega y Gasset", "Costa e Silva", "Puig i Cadafalch": two family names joined
const JOINS = new Set(["y", "e", "i"]);
// In a Vietnamese name "Van" and "Le" are names, not particles: "Hung Van Nguyen"
const VIETNAMESE = new Set(["nguyen", "tran", "le", "pham", "hoang", "huynh", "phan", "vu", "vo", "dang", "bui", "do", "ho", "ngo", "duong", "ly", "dinh", "truong", "trinh", "doan", "luong", "dao", "cao", "lai", "lam", "mai", "thai", "chu", "luu", "phung", "quach", "kieu", "trieu", "giang", "vuong", "chau", "thi"]);
// Family names of two letters that are often written in capitals: "Xiaopeng LI"
const SHORT_FAMILY = /^(?:AI|AN|AO|BA|BI|BO|BU|DO|DU|FU|GE|GO|GU|HA|HE|HO|HU|IM|JI|JO|JU|KE|KI|KO|KU|LA|LE|LI|LO|LU|LV|LY|MA|MI|MO|MU|NA|NG|NI|NO|OH|OU|PI|PU|QI|QU|RA|RI|RO|RU|SO|SU|TA|TO|TU|UM|VO|VU|WI|WU|XI|XU|YE|YI|YO|YU|ZU)$/;

const fold = (word: string): string => word.normalize("NFKD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

/** "P", "P.T." or "P.-T." as the first word of a name. */
const isInitials = (word: string): boolean => /^\p{Lu}{1,3}$/u.test(word.replace(/[.-]/g, ""));

/** "K" or "K." */
const isOneInitial = (word: string): boolean => /^\p{Lu}\.?$/u.test(word);

/**
 * Initials as the last word: "P" in "Groth P", "JA" in "Smith JA", "E.A.".
 * Three capitals with no dots are read as a family name ("Eun Young LEE"),
 * and so are two that make a common one ("Xiaopeng LI").
 */
function isLastInitials(word: string): boolean {
  if (word.includes(".")) return isInitials(word);
  return /^\p{Lu}$/u.test(word) || (/^\p{Lu}{2}$/u.test(word) && !SHORT_FAMILY.test(word));
}

/** Whether the word at `index` is a particle of the family name after it. */
function isParticle(words: string[], index: number): boolean {
  const word = words[index];
  if (LOWER_PARTICLES.has(word)) return true;
  if (!PARTICLES.has(word.toLowerCase())) return false;
  return word === word.toLowerCase() || !words.some((other, i) => i !== index && VIETNAMESE.has(fold(other)));
}

/** ERIC's "And Others", which stands for the authors it left out, and "et al." */
export const isEtAl = (name: string): boolean => /^(?:et\.? al\.?|and others\.?)$/i.test(name.trim());

export interface Contributor {
  /** The name without its role mark */
  name: string;
  role: "author" | "editor";
}

// The marks ERIC puts after a name. An editor or compiler is an editor here:
// RIS and BibTeX have no compiler. A contributor or rapporteur is listed with
// the authors, which is the nearest place either format has.
const EDITOR_MARK = "eds?\\.?|editors?|comps?\\.?|compilers?";
const AUTHOR_MARK = "contributors?|rapporteurs?";
const IS_EDITOR_MARK = new RegExp(`^(?:${EDITOR_MARK})$`, "i");
// After a comma: "Banta, Trudy W., Ed.", "Rebekah Hutton, Editor"
const MARK_AFTER_COMMA = new RegExp(`^(.+),\\s*(${EDITOR_MARK}|${AUTHOR_MARK})$`, "i");
// After a space, only with its full stop: "Mafalda Carmo Ed.", "Kibbee, Douglas A. Ed."
const MARK_AFTER_SPACE = /^(.+ .+) (?:eds?|comps?)\.$/i;
// "Harris, Ed" is someone called Ed: a short mark with no full stop needs a whole name before it
const SHORT_MARK = /^(?:eds?|comps?)$/i;

/** An author as ERIC lists it: the name without its mark, and whether it is an editor's. */
export function readContributor(listed: string): Contributor {
  const name = listed.trim().replace(/\s+/g, " ").replace(/[,;]+$/, "");
  const afterComma = name.match(MARK_AFTER_COMMA);
  if (afterComma) {
    const [, person, mark] = afterComma;
    const whole = person.includes(",") || (person.includes(" ") && !SHORT_MARK.test(mark));
    if (whole) return { name: person.trim(), role: IS_EDITOR_MARK.test(mark) ? "editor" : "author" };
  }
  const afterSpace = name.match(MARK_AFTER_SPACE);
  if (afterSpace) return { name: afterSpace[1].trim(), role: "editor" };
  return { name, role: "author" };
}

/** A record's authors and editors, without "And Others". `others` says whether ERIC left some out. */
export function contributors(listed: string[]): { authors: string[]; editors: string[]; others: boolean } {
  const people = listed.filter(name => !isEtAl(name)).map(readContributor);
  return {
    authors: people.filter(p => p.role === "author").map(p => p.name),
    editors: people.filter(p => p.role === "editor").map(p => p.name),
    others: people.length < listed.length,
  };
}

/** A name as written, in parts. "Ludwig van Beethoven" is van Beethoven, Ludwig. */
export function splitName(name: string): NameParts {
  let rest = name.trim().replace(/\s+/g, " ");
  if (GROUP_WORDS.test(rest) || GROUP_LINK.test(rest)) return { family: rest, given: "" };
  const parts = (family: string, given: string, suffix = ""): NameParts => ({ family, given, ...(suffix ? { suffix } : {}) });

  let suffix = "";
  const jr = rest.match(SUFFIX_LAST);
  if (jr) [, rest, suffix] = jr;
  if (rest.includes(",")) {
    const [family, ...others] = rest.split(",").map(s => s.trim()).filter(Boolean);
    // BibTeX's order: "Jack, Jr., Clifford"
    if (others.length > 1 && SUFFIX_ONLY.test(others[0])) suffix = others.shift()!;
    return parts(family ?? "", others.join(" "), suffix);
  }
  const words = rest.split(" ");
  if (words.length === 1) return parts(rest, "");
  // "Groth P" is family name first; in "J. K. LEE" the initials already came first
  if (isLastInitials(words[words.length - 1]) && !isInitials(words[0])) {
    // "Lakshmi K R": every initial at the end goes with the given names
    let first = words.length - 1;
    while (first > 1 && isOneInitial(words[first - 1])) first--;
    return parts(words.slice(0, first).join(" "), words.slice(first).join(" "), suffix);
  }
  let start = words.length - 1;
  while (start > 1) {
    if (isParticle(words, start - 1)) start--;
    else if (start > 2 && JOINS.has(words[start - 1])) start -= 2;
    else break;
  }
  return parts(words.slice(start).join(" "), words.slice(0, start).join(" "), suffix);
}

/** "Piwowar, Heather" or "Jack, Clifford, Jr.": the order RIS asks for. A group stays as it is. */
export function surnameFirst(name: string): string {
  const { family, given, suffix } = splitName(name);
  return [family, given, suffix].filter(Boolean).join(", ");
}

/**
 * "Jack, Jr., Clifford": the order BibTeX asks for. A group is braced: BibTeX
 * would otherwise split its name into first and last names, and into two
 * authors at any "and". `escape` makes the text safe for LaTeX.
 */
export function bibtexName(name: string, escape: (text: string) => string): string {
  if (isEtAl(name)) return "others"; // BibTeX's own word for "et al."
  const { family, given, suffix } = splitName(name);
  if (!given) return /[\s,]/.test(family) ? `{${escape(family)}}` : escape(family);
  return [family, suffix, given].filter((p): p is string => Boolean(p)).map(escape).join(", ");
}
