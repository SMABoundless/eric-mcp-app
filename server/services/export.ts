// Turning ERIC records into RIS and BibTeX.
import type { EricDoc } from "./client.js";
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

/** Convert ERIC records to RIS format (Zotero, EndNote, Mendeley). */
export function docsToRis(docs: EricDoc[], includeAbstracts = true): string {
  return docs
    .map(doc => {
      const id = text(doc.id);
      const [risType] = docTypes(doc);
      const lines = [`TY  - ${risType}`];
      const add = (tag: string, value: string | undefined | null): void => {
        if (value) lines.push(`${tag}  - ${oneLine(value)}`);
      };
      add("TI", text(doc.title));
      for (const author of items(doc.author)) add("AU", author);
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

export function bibtexEscape(value: string): string {
  return [...value].map(c => BIBTEX_ESCAPES[c] ?? c).join("");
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

/** Convert ERIC records to BibTeX. Each entry's key is its ERIC number, which is unique. */
export function docsToBibtex(docs: EricDoc[], includeAbstracts = true): string {
  return docs
    .map(doc => {
      const id = text(doc.id).replace(/\s/g, "");
      const [, bibType] = docTypes(doc);
      const fields: [string, string][] = [];
      const authors = items(doc.author).join(" and ");
      if (authors) fields.push(["author", authors]);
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

      const lines = [`@${bibType}{${id},`];
      // DOIs and links are left as they are: LaTeX packages read them verbatim
      for (const [name, value] of fields) lines.push(`  ${name} = {${name === "doi" || name === "url" ? value : bibtexEscape(value)}},`);
      lines.push("}");
      return lines.join("\n");
    })
    .join("\n\n");
}
