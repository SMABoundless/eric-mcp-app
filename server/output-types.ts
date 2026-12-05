// The structured data each tool returns alongside its text. The views are
// type-checked against these, so a field renamed here is caught at build time.

/** Where a page of results sits in the whole result set. Offsets count from 0. */
export interface PageInfo {
  total: number;
  /** Offset of the first result on this page */
  start: number;
  /** Results on this page */
  count: number;
  /** Results asked for per page */
  perPage: number;
  /** The `start` for the next page, or null on the last page */
  nextStart: number | null;
}

/** A link to full text through a library: LibKey, or the link resolver the installation names. */
export interface FullTextLink {
  url: string;
  /** What the destination is called, e.g. "LibKey" or "Example University Library" */
  via: string;
}

/** One ERIC record in a list of results. */
export interface RecordOutput {
  /** ERIC accession number, e.g. "EJ1234567" (journal article) or "ED654321" (other document) */
  id: string;
  title: string;
  authors: string[];
  /** Journal name for articles; the publishing body for other documents */
  source: string | null;
  /** ERIC's citation text, e.g. "v51 n4 p420-443 Dec 2019" */
  citation: string | null;
  year: string | null;
  volume: string | null;
  issue: string | null;
  /** Page range, or an article number */
  pages: string | null;
  /** From the record's link, when that is a doi.org address */
  doi: string | null;
  /** The publisher's page for the record */
  url: string | null;
  eric_url: string;
  /** The PDF on eric.ed.gov, when ERIC holds the full text */
  pdf_url: string | null;
  /** Full text through a library, offered when ERIC holds no PDF. Null when there is a PDF, no link can be made, or links are off. */
  full_text: FullTextLink | null;
  peer_reviewed: boolean;
  types: string[];
  education_levels: string[];
  /** ERIC Thesaurus descriptors assigned to the record */
  descriptors: string[];
  abstract: string | null;
  languages: string[];
  issn: string[];
  isbn: string[];
  institutions: string[];
  sponsors: string[];
  locations: string[];
}

/** The filters a search was run with. */
export interface SearchFilters {
  peer_reviewed: boolean;
  full_text_only: boolean;
  year_from: string | null;
  year_to: string | null;
  education_level: string | null;
}

export interface SearchOutput {
  /** Heading for the list, e.g. "ERIC Search" or "Works by Garcia, Antero" */
  label: string;
  /** The query as sent to ERIC */
  query: string;
  filters: SearchFilters;
  page: PageInfo;
  records: RecordOutput[];
}

/** One record with everything ERIC holds about it. */
export interface RecordDetailOutput extends RecordOutput {
  /** Publisher's name and address, as ERIC gives it */
  publisher: string | null;
  audience: string[];
  /** Who wrote the abstract, e.g. "As Provided" or "ERIC" */
  abstractor: string | null;
  laws: string[];
  tests: string[];
  /** Author pages, usually ORCID records */
  author_links: string[];
  ies_funded: boolean;
  grants: { number: string; url: string | null }[];
  /** Whether the What Works Clearinghouse has reviewed the study */
  wwc_reviewed: boolean;
  wwc_url: string | null;
  /** The year ERIC added the record */
  year_added: string | null;
}

export interface DescriptorCount {
  descriptor: string;
  /** Sampled records carrying the descriptor */
  count: number;
}

export interface DescriptorsOutput {
  term: string;
  /** Records the counts were taken from */
  sampled: number;
  /** Records matching the term */
  total: number;
  /** Most frequent first */
  descriptors: DescriptorCount[];
}

export interface ExportOutput {
  format: "ris" | "bibtex";
  filename: string;
  mime_type: string;
  content: string;
  records: number;
  abstracts: boolean;
  /** IDs asked for that ERIC did not return */
  not_found: string[];
  /** ISO date and time of the export */
  exported_at: string;
}
