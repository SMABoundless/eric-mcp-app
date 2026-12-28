// Turning ERIC records into RIS and BibTeX.
import type { EricDoc } from "./client.js";
import { bibtexName, contributors, surnameFirst } from "./names.js";
import { doiOf, ericUrl, items, parseCitation, pdfUrl, serialNumbers, text } from "./records.js";

/** The RIS type and BibTeX entry type for a record, from ERIC's publication types. */
export function docTypes(doc: EricDoc): [string, string] {
  const types = text(doc.publicationtype);
  if (types.includes("Journal Articles")) return ["JOUR", "article"];
  if (types.includes("Dissertations") || types.includes("Theses")) return ["THES", types.includes("Masters") ? "mastersthesis" : "phdthesis"];
  if (types.includes("Books")) return ["BOOK", "book"];
  if (types.includes("Speeches") || types.includes("Proceedings")) return ["CONF", "inproceedings"];
  if (types.includes("Reports")) return ["RPRT", "techreport"];
  return ["GEN", "misc"];
}

/** One line of text: RIS is read a line at a time, so line breaks inside a value are removed. */
const oneLine = (value: string): string => value.replace(/\s*[\r\n]+\s*/g, " ");

/**
 * The RIS type and the tag for a record's editors. Reference managers read
 * the tag by type: a book with editors and no authors is an edited book, whose
 * AU is its editor; in another book A2 is the series editor, so A3 is used.
 */
function risEditors(type: string, hasAuthors: boolean): [string, string] {
  if (type !== "BOOK") return [type, "A2"];
  return hasAuthors ? ["BOOK", "A3"] : ["EDBOOK", "AU"];
}

/** Convert ERIC records to RIS format (Zotero, EndNote, Mendeley). */
export function docsToRis(docs: EricDoc[], includeAbstracts = true): string {
  return docs
    .map(doc => {
      const id = text(doc.id);
      const { authors, editors } = contributors(items(doc.author));
      const [type] = docTypes(doc);
      const [risType, editorTag] = editors.length > 0 ? risEditors(type, authors.length > 0) : [type, ""];
      const lines = [`TY  - ${risType}`];
      const add = (tag: string, value: string | undefined | null): void => {
        if (value) lines.push(`${tag}  - ${oneLine(value)}`);
      };
      add("TI", text(doc.title));
      // "And Others" is left out: RIS has no word for it, and it would be read as a person
      for (const author of authors) add("AU", surnameFirst(author));
      for (const editor of editors) add(editorTag, surnameFirst(editor));
      const year = text(doc.publicationdateyear);
      add("PY", year);
      if (year) add("DA", `${year}///`);
      const source = text(doc.source);
      if (risType === "JOUR") {
        add("JO", source);
        add("T2", source);
        const citation = parseCitation(text(doc.sourceid));
        add("VL", citation.volume);
        add("IS", citation.issue);
        add("SP", citation.startPage);
        add("EP", citation.endPage);
      } else {
        add("PB", source);
      }
      if (includeAbstracts) add("AB", text(doc.description));
      for (const subject of items(doc.subject)) add("KW", subject);
      for (const number of [...serialNumbers(doc.issn), ...serialNumbers(doc.isbn)]) add("SN", number);
      for (const language of items(doc.language)) add("LA", language);
      add("DO", doiOf(doc));
      add("UR", text(doc.url));
      add("UR", ericUrl(id));
      add("L1", pdfUrl(doc));
      add("AN", id);
      add("DB", "ERIC");
      lines.push("ER  - ");
      return lines.join("\n");
    })
    .join("\n\n");
}

const BIBTEX_ESCAPES: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  "&": "\\&",
  "%": "\\%",
  $: "\\$",
  "#": "\\#",
  _: "\\_",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
};

/**
 * Text made safe for a BibTeX field. BibTeX counts braces even after a
 * backslash, so a brace without its partner ("evidence {Ministry, 2004)")
 * would end the field early or leave it open and spoil the rest of the file.
 * Such a brace is written as a command; paired braces stay as \{ and \}.
 */
export function bibtexEscape(value: string): string {
  const chars = [...value];
  const lone = loneBraces(chars);
  return chars
    .map((c, i) => (lone.has(i) ? (c === "{" ? "\\textbraceleft{}" : "\\textbraceright{}") : (BIBTEX_ESCAPES[c] ?? c)))
    .join("");
}

/** The positions of the braces in `chars` that have no partner. */
function loneBraces(chars: string[]): Set<number> {
  const lone = new Set<number>();
  const open: number[] = [];
  chars.forEach((c, i) => {
    if (c === "{") open.push(i);
    else if (c === "}" && open.pop() === undefined) lone.add(i);
  });
  for (const i of open) lone.add(i);
  return lone;
}

/**
 * A DOI or an address for a BibTeX field. LaTeX packages read these fields as
 * they stand, so nothing in them is escaped. BibTeX still counts their braces,
 * though, and one with no partner would leave the field open or close it early.
 * Such a brace is written as %7B or %7D, the way a web address writes a brace,
 * so a link made from the field still leads to the same place.
 */
export function bibtexVerbatim(value: string): string {
  const chars = [...value];
  const lone = loneBraces(chars);
  return chars.map((c, i) => (lone.has(i) ? (c === "{" ? "%7B" : "%7D") : c)).join("");
}

// Where the source goes for each entry type
const VENUE_FIELD: Record<string, string> = {
  article: "journal",
  inproceedings: "booktitle",
  book: "publisher",
  phdthesis: "school",
  mastersthesis: "school",
  techreport: "institution",
  misc: "howpublished",
};

/** a, b, … z, aa, ab, … */
function keySuffix(n: number): string {
  let s = "";
  let i = n;
  do {
    s = String.fromCharCode(97 + (i % 26)) + s;
    i = Math.floor(i / 26) - 1;
  } while (i >= 0);
  return s;
}

/**
 * A citation key for each record: its ERIC number, which is unique. Only the
 * number's letters and digits go in, because a comma, a brace or a space in a
 * key breaks the entry it heads; a record with nothing usable gets "eric".
 * No two keys are the same whatever their case (BibTeX does not tell "EJ1"
 * from "ej1", and drops the second of a pair): one that is taken gets a, b, c… after it.
 */
export function bibtexKeys(docs: EricDoc[]): string[] {
  const used = new Set<string>();
  return docs.map(doc => {
    const base = text(doc.id).replace(/[^A-Za-z0-9]/g, "") || "eric";
    let key = base;
    for (let n = 0; used.has(key.toLowerCase()); n++) key = `${base}${keySuffix(n)}`;
    used.add(key.toLowerCase());
    return key;
  });
}

/** Convert ERIC records to BibTeX. Each entry's key is its ERIC number: see bibtexKeys. */
export function docsToBibtex(docs: EricDoc[], includeAbstracts = true): string {
  const keys = bibtexKeys(docs);
  return docs
    .map((doc, i) => {
      const id = text(doc.id).replace(/\s/g, "");
      const [, bibType] = docTypes(doc);
      const fields: [string, string][] = [];
      const { authors, editors, others } = contributors(items(doc.author));
      // "and others" is BibTeX's own way to say the list was cut short
      const people = (names: string[], cut: boolean): string => [...names.map(n => bibtexName(n, bibtexEscape)), ...(cut ? ["others"] : [])].join(" and ");
      if (authors.length > 0) fields.push(["author", people(authors, others)]);
      if (editors.length > 0) fields.push(["editor", people(editors, others && authors.length === 0)]);
      fields.push(["title", text(doc.title) || "Untitled"]);
      const year = text(doc.publicationdateyear);
      if (year) fields.push(["year", year]);
      const source = text(doc.source);
      if (source) fields.push([VENUE_FIELD[bibType], source]);
      if (bibType === "article") {
        const citation = parseCitation(text(doc.sourceid));
        if (citation.volume) fields.push(["volume", citation.volume]);
        if (citation.issue) fields.push(["number", citation.issue]);
        if (citation.startPage) fields.push(["pages", citation.endPage ? `${citation.startPage}--${citation.endPage}` : citation.startPage]);
      }
      const abstract = text(doc.description);
      if (includeAbstracts && abstract) fields.push(["abstract", abstract]);
      const keywords = text(doc.subject, ", ");
      if (keywords) fields.push(["keywords", keywords]);
      const issn = serialNumbers(doc.issn).join(", ");
      if (issn) fields.push(["issn", issn]);
      const isbn = serialNumbers(doc.isbn).join(", ");
      if (isbn) fields.push(["isbn", isbn]);
      const doi = doiOf(doc);
      if (doi) fields.push(["doi", doi]);
      fields.push(["url", text(doc.url) || ericUrl(id)]);
      fields.push(["note", `ERIC Number: ${id}`]);

      const lines = [`@${bibType}{${keys[i]},`];
      // DOIs and links are not escaped: LaTeX packages read them as they stand. They are only kept from unbalancing the braces.
      // Names are escaped one at a time, so the braces that keep an organisation's name whole stay as braces
      const body = (name: string, value: string): string =>
        name === "author" || name === "editor" ? value : name === "doi" || name === "url" ? bibtexVerbatim(value) : bibtexEscape(value);
      for (const [name, value] of fields) lines.push(`  ${name} = {${body(name, value)}},`);
      lines.push("}");
      return lines.join("\n");
    })
    .join("\n\n");
}
