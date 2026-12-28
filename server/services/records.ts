// Reading ERIC records: cleaning fields, building queries, the text the model
// sees, and the structured record the views show.
import { FIRST_YEAR, LIST_FIELDS, MAX_RESULTS } from "../constants.js";
import type { PageInfo, RecordDetailOutput, RecordOutput, SearchFilters } from "../output-types.js";
import { ericGet, type EricDoc, type EricResponse } from "./client.js";
import { fullTextLink } from "./full-text.js";
import { readContributor, splitName } from "./names.js";

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** ERIC's text carries HTML entities such as &apos; and &quot;. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1].toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/** A field as a list of clean strings. ERIC gives some fields as a list and some as one value. */
export function items(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  const values = Array.isArray(value) ? value : [value];
  return values
    .map(v => (v === null || v === undefined ? "" : decodeEntities(String(v)).trim()))
    .filter(Boolean);
}

/** A field as one string, "" when it is empty. */
export function text(value: unknown, sep = "; "): string {
  return items(value).join(sep);
}

const orNull = (value: unknown): string | null => text(value) || null;

/** Whether ERIC holds the full text. The API gives 1 or 0. */
export function hasFullText(doc: EricDoc): boolean {
  return ["1", "T"].includes(String(doc.e_fulltextauth ?? "").trim());
}

export function ericUrl(id: string): string {
  return `https://eric.ed.gov/?id=${encodeURIComponent(id)}`;
}

export function pdfUrl(doc: EricDoc): string | null {
  const id = text(doc.id);
  return hasFullText(doc) && id ? `https://files.eric.ed.gov/fulltext/${encodeURIComponent(id)}.pdf` : null;
}

/** ISSNs or ISBNs without the "ISSN-" or "ISBN-" label ERIC puts in front. */
export function serialNumbers(value: unknown): string[] {
  return items(value).map(v => v.replace(/^E?IS[SB]N[-: ]*/i, ""));
}

/** The DOI, when the record's link is a doi.org address. */
export function doiOf(doc: EricDoc): string | null {
  return text(doc.url).match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\.\S+)$/i)?.[1] ?? null;
}

export interface Citation {
  volume?: string;
  issue?: string;
  startPage?: string;
  endPage?: string;
}

/** Volume, issue and pages from ERIC's citation text, e.g. "v51 n4 p420-443 Dec 2019". */
export function parseCitation(sourceid: string): Citation {
  const parts: Citation = {};
  if (!/^v\S+/.test(sourceid)) return parts;
  parts.volume = sourceid.match(/^v(\S+)/)?.[1];
  const issue = sourceid.match(/\sn(\S+)/)?.[1];
  if (issue) parts.issue = issue;
  const pages = sourceid.match(/\sp(\d\S*)/)?.[1];
  if (pages) {
    const [start, end] = pages.split("-");
    parts.startPage = start;
    if (end) parts.endPage = end;
  } else {
    // Journals without page numbers give an article number: "Article 15" or "e1501"
    const article = sourceid.match(/\s(?:Article\s+(\S+)|(e\d+))(?=\s|$)/);
    if (article) parts.startPage = article[1] ?? article[2];
  }
  return parts;
}

/** Whether the record is a journal article, which decides how its source is cited. */
export function isJournalArticle(doc: EricDoc): boolean {
  return items(doc.publicationtype).includes("Journal Articles");
}

/** The record a view shows for one ERIC document. */
export function toRecord(doc: EricDoc): RecordOutput {
  const id = text(doc.id);
  const citation = text(doc.sourceid);
  const parsed = parseCitation(citation);
  const pdf = pdfUrl(doc);
  const issn = serialNumbers(doc.issn);
  const isbn = serialNumbers(doc.isbn);
  return {
    id,
    title: text(doc.title) || "Untitled",
    authors: items(doc.author),
    source: orNull(doc.source),
    citation: citation || null,
    year: orNull(doc.publicationdateyear),
    volume: parsed.volume ?? null,
    issue: parsed.issue ?? null,
    pages: parsed.startPage ? (parsed.endPage ? `${parsed.startPage}-${parsed.endPage}` : parsed.startPage) : null,
    doi: doiOf(doc),
    url: orNull(doc.url),
    eric_url: ericUrl(id),
    pdf_url: pdf,
    // ERIC's own free PDF comes first; the library link is for records without one
    full_text: pdf ? null : fullTextLink({
      doi: doiOf(doc),
      title: text(doc.title),
      source: text(doc.source),
      year: text(doc.publicationdateyear),
      author: items(doc.author)[0],
      volume: parsed.volume,
      issue: parsed.issue,
      firstPage: parsed.startPage,
      issn: issn[0],
      isbn: isbn[0],
      types: items(doc.publicationtype),
      id,
    }),
    peer_reviewed: text(doc.peerreviewed) === "T",
    types: items(doc.publicationtype),
    education_levels: items(doc.educationlevel),
    descriptors: items(doc.subject),
    abstract: orNull(doc.description),
    languages: items(doc.language),
    issn,
    isbn,
    institutions: items(doc.institution),
    sponsors: items(doc.sponsor),
    locations: items(doc.identifiersgeo),
  };
}

const isLink = (value: string): boolean => /^https?:\/\//i.test(value);

/** One record with every field ERIC holds. */
export function toDetail(doc: EricDoc): RecordDetailOutput {
  const grantLinks = items(doc.iesgrantcontractnumxlink);
  return {
    ...toRecord(doc),
    publisher: orNull(doc.publisher),
    audience: items(doc.audience),
    abstractor: orNull(doc.abstractor),
    laws: items(doc.identifierslaw),
    tests: items(doc.identifierstest),
    // ERIC pads this list with stray quote marks where an author has no page
    author_links: items(doc.authorxlink).filter(isLink),
    ies_funded: text(doc.iesfunded).toUpperCase().startsWith("Y"),
    grants: items(doc.iesgrantcontractnum).map((number, i) => ({ number, url: grantLinks[i] && isLink(grantLinks[i]) ? grantLinks[i] : null })),
    wwc_reviewed: text(doc.ieswwcreviewed).toUpperCase().startsWith("Y"),
    wwc_url: items(doc.ieslinkwwcreviewguide).find(isLink) ?? null,
    year_added: orNull(doc.e_yearadded),
  };
}

/** The lines the model reads for one record, in the form the Python server used. */
export function recordText(doc: EricDoc, verbose = false): string {
  const r = toRecord(doc);
  const lines = [`**${r.title}**`];
  if (r.authors.length > 0) lines.push(`Authors: ${r.authors.join("; ")}`);
  if (r.source) {
    // The citation text already ends with the date
    if (r.citation && r.volume) lines.push(`Source: ${r.source}, ${r.citation}`);
    else lines.push(r.year ? `Source: ${r.source}, ${r.year}` : `Source: ${r.source}`);
  } else if (r.year) {
    lines.push(`Year: ${r.year}`);
  }
  lines.push(`ERIC Number: ${r.id || "Unknown"}`);

  const tags: string[] = [];
  if (r.peer_reviewed) tags.push("Peer-Reviewed");
  if (r.pdf_url) tags.push("Full Text on ERIC");
  if (r.types.length > 0) tags.push(r.types.join("; "));
  if (tags.length > 0) lines.push(`Type: ${tags.join(" | ")}`);

  if (r.education_levels.length > 0) lines.push(`Education Level: ${r.education_levels.join("; ")}`);
  const otherLanguages = r.languages.filter(l => l.toLowerCase() !== "english");
  if (otherLanguages.length > 0) lines.push(`Language: ${otherLanguages.join(", ")}`);
  if (r.institutions.length > 0) lines.push(`Institution: ${r.institutions.join("; ")}`);
  if (r.sponsors.length > 0) lines.push(`Sponsor: ${r.sponsors.join("; ")}`);
  if (r.locations.length > 0) lines.push(`Location: ${r.locations.join("; ")}`);
  if (r.issn.length > 0) lines.push(`ISSN: ${r.issn.join(", ")}`);
  if (r.isbn.length > 0) lines.push(`ISBN: ${r.isbn.join(", ")}`);
  if (r.url) lines.push(`URL: ${r.url}`);
  lines.push(`ERIC Link: ${r.eric_url}`);
  if (r.pdf_url) lines.push(`Full Text: ${r.pdf_url}`);

  if (verbose) {
    if (r.full_text) lines.push(`Full Text via the reader's library (${r.full_text.via}): ${r.full_text.url}`);
    const d = toDetail(doc);
    if (d.wwc_reviewed) lines.push(`What Works Clearinghouse: reviewed${d.wwc_url ? ` (${d.wwc_url})` : ""}`);
    if (d.grants.length > 0) lines.push(`IES Grant: ${d.grants.map(g => g.number).join(", ")}`);
    if (d.audience.length > 0) lines.push(`Audience: ${d.audience.join("; ")}`);
    if (r.abstract) lines.push(`\nAbstract: ${r.abstract}`);
    if (r.descriptors.length > 0) lines.push(`\nDescriptors: ${r.descriptors.join("; ")}`);
  }
  return lines.join("\n");
}

/** Text as a quoted phrase for an ERIC query. */
export function quote(phrase: string): string {
  return `"${phrase.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * The ERIC query for an author's name.
 *
 * ERIC lists the authors of older records as "Garcia, Antero" and of newer
 * ones as "Antero Garcia", and a phrase matches only the order it is typed
 * in, so either way of typing a name used to miss part of a person's work.
 * The name is sent given name first, with as many words of slack as it has
 * words. That matches both orders, and a middle name or initial the name
 * left out ("Laura M. Justice" for "Laura Justice"), and not someone whose
 * name holds the same words further apart ("Wang, Xiao Li" for "Li Wang").
 * A single word, or an organisation, is matched as typed.
 */
export function authorClause(name: string): string {
  // "Banta, Trudy W., Ed." as copied from a record: the mark is not part of the name
  const person = readContributor(name).name;
  const { family, given } = splitName(person);
  if (!given) return `author:${quote(person)}`;
  const givenFirst = `${given} ${family}`;
  // Counted as ERIC's index counts them: "Emrey-Arras" and "P.M." are two words each
  const words = givenFirst.split(/[^\p{L}\p{N}]+/u).filter(Boolean).length;
  return `author:${quote(givenFirst)}~${words}`;
}

const FIELD_SEARCHES = new Set(["title", "author", "subject", "source"]);

/** A publication-year range for an ERIC query, or null when no year was given. */
export function yearFilter(yearFrom?: string | null, yearTo?: string | null): string | null {
  if (!yearFrom && !yearTo) return null;
  if (yearFrom && yearTo && Number(yearFrom) > Number(yearTo)) {
    throw new Error(`year_from (${yearFrom}) is later than year_to (${yearTo}).`);
  }
  if (yearFrom && yearFrom === yearTo) return `publicationdateyear:${yearFrom}`;
  return `publicationdateyear:[${yearFrom || FIRST_YEAR} TO ${yearTo || "*"}]`;
}

/** The ERIC query for a search and its filters. */
export function buildQuery(query: string, searchType: string, filters: Partial<SearchFilters> = {}): string {
  const trimmed = query.trim();
  const fielded = FIELD_SEARCHES.has(searchType);
  let search = searchType === "author" ? authorClause(trimmed) : fielded ? `${searchType}:${quote(trimmed)}` : trimmed;

  const parts: string[] = [];
  if (filters.peer_reviewed) parts.push("peerreviewed:T");
  if (filters.full_text_only) parts.push("e_fulltextauth:1");
  const years = yearFilter(filters.year_from, filters.year_to);
  if (years) parts.push(years);
  const level = filters.education_level?.trim();
  if (level) parts.push(`educationlevel:${quote(level)}`);

  if (parts.length === 0) return search;
  // Brackets keep an OR inside the query from swallowing the filters
  if (!fielded) search = `(${search})`;
  return [search, ...parts].join(" AND ");
}

const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(n, high));

/** Run one page of an ERIC search. */
export async function search(query: string, count: number, start = 0, fields: string[] = LIST_FIELDS): Promise<{ response: EricResponse; perPage: number }> {
  const perPage = clamp(count, 1, MAX_RESULTS);
  const response = await ericGet({ search: query, rows: perPage, start: Math.max(0, start), fields: fields.join(",") });
  return { response, perPage };
}

/** Where this page sits in the result set. */
export function pageInfo(response: EricResponse, perPage: number): PageInfo {
  const shown = response.docs.length;
  const last = response.start + shown;
  return {
    total: response.total,
    start: response.start,
    count: shown,
    perPage,
    nextStart: shown > 0 && last < response.total ? last : null,
  };
}

const thousands = (n: number): string => n.toLocaleString("en-US");

/** The numbered list of results the model reads. */
export function resultsText(label: string, query: string, docs: EricDoc[], page: PageInfo): string {
  if (docs.length === 0) {
    if (page.total > 0) return `No results on this page: ${thousands(page.total)} records match, and start=${page.start} is past the last one.`;
    return `No results found for: ${query}`;
  }
  const lines = [`**${label}** — ${thousands(page.total)} total (showing ${page.start + 1}–${page.start + page.count})\n`, `Query: \`${query}\`\n`];
  docs.forEach((doc, i) => lines.push(`---\n### ${page.start + i + 1}. ${recordText(doc)}\n`));
  if (page.nextStart !== null) lines.push(`\n*Use start=${page.nextStart} to see the next page of results.*`);
  return lines.join("\n");
}
