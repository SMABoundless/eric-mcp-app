// The one-line label a folded view shows: what was asked for, the headline
// result, and anything the reader should not miss while the view is shut.
//
// Every function here is pure, so the labels can be tested without a browser.

import type {
  DescriptorsOutput, ExportOutput, PageInfo, RecordDetailOutput, SearchOutput,
} from "../../../server/output-types";

export interface SummaryAlert {
  /** bad: something is wrong. warn: worth a look. */
  tone: "bad" | "warn";
  text: string;
}

export interface ViewSummary {
  /** What was asked for, e.g. Search: "flipped classroom" AND engagement */
  title: string;
  /** Headline results, most important first */
  facts: string[];
  /** Shown as badges, so they stand out in a folded view */
  alerts: SummaryAlert[];
}

type Args = Record<string, unknown>;

const num = (n: number): string => Math.round(n).toLocaleString("en-US");
const count = (n: number, one: string, many: string = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
const shorten = (value: string, max = 70): string => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);
const present = (items: (string | null | undefined | false)[]): string[] => items.filter((s): s is string => Boolean(s));

const NOTHING: SummaryAlert = { tone: "warn", text: "Nothing found" };

/** "showing 26–50", or nothing when the whole set is on the page. */
export function shownRange(p: PageInfo): string | null {
  if (p.count === 0 || (p.start === 0 && p.nextStart === null)) return null;
  return `showing ${num(p.start + 1)}–${num(p.start + p.count)}`;
}

function records(title: string, d: SearchOutput): ViewSummary {
  if (d.page.count === 0 && d.page.start === 0) return { title, facts: [], alerts: [NOTHING] };
  return { title, facts: present([count(d.page.total, "record"), shownRange(d.page)]), alerts: [] };
}

function record(d: RecordDetailOutput): ViewSummary {
  // "Surname, Given name": the surname is enough on one line
  const first = d.authors[0]?.split(",")[0]?.trim();
  return {
    title: shorten(d.title),
    facts: present([
      first ? (d.authors.length > 1 ? `${first} et al.` : first) : null,
      d.year,
      d.source ? shorten(d.source, 40) : null,
      d.peer_reviewed && "peer reviewed",
      d.pdf_url && "PDF on ERIC",
    ]),
    alerts: [],
  };
}

function descriptors(d: DescriptorsOutput): ViewSummary {
  const title = `Descriptors for “${shorten(d.term, 50)}”`;
  if (d.descriptors.length === 0) return { title, facts: [], alerts: [NOTHING] };
  return {
    title,
    // The list is cut at a hundred, so its length says little; the sample says how far to trust the counts
    facts: [`most used: ${shorten(d.descriptors[0].descriptor, 40)}`, `sampled ${num(d.sampled)} of ${count(d.total, "record")}`],
    alerts: [],
  };
}

function exported(d: ExportOutput): ViewSummary {
  return {
    title: `${d.format === "ris" ? "RIS" : "BibTeX"} export`,
    facts: d.records > 0 ? present([count(d.records, "record"), d.abstracts ? "with abstracts" : null]) : [],
    alerts: [
      ...(d.records === 0 ? [{ tone: "warn", text: "Nothing to export" } as SummaryAlert] : []),
      ...(d.not_found.length > 0 ? [{ tone: "warn", text: `${num(d.not_found.length)} not found` } as SummaryAlert] : []),
    ],
  };
}

const on = <T>(fn: (data: T, args: Args) => ViewSummary) => fn as (data: unknown, args: Args) => ViewSummary;

const SUMMARIES: Record<string, (data: unknown, args: Args) => ViewSummary> = {
  // The query as ERIC received it, filters included: it is what tells two searches apart
  eric_search: on<SearchOutput>((d) => records(`Search: ${shorten(d.query)}`, d)),
  // The heading the list itself carries, e.g. "Works by Garcia, Antero"
  eric_author_search: on<SearchOutput>((d) => records(shorten(d.label), d)),
  eric_get_record: on<RecordDetailOutput>(record),
  eric_thesaurus_search: on<DescriptorsOutput>(descriptors),
  // One view serves both export tools, so the format comes from the data
  eric_export_ris: on<ExportOutput>(exported),
  eric_export_bibtex: on<ExportOutput>(exported),
};

/** The label for a tool's result. A tool with no entry gets a plain one, so a new view is never left blank. */
export function summarize(toolName: string, data: unknown, args: Args = {}): ViewSummary {
  const fn = SUMMARIES[toolName];
  if (!fn) return { title: "Result", facts: [], alerts: [] };
  try {
    return fn(data, args);
  } catch {
    // Data in a shape the summary does not expect must not take the view down
    return { title: "Result", facts: [], alerts: [] };
  }
}

/** Every tool with a label of its own; the tests check that none is missing. */
export const SUMMARIZED_TOOLS = Object.keys(SUMMARIES);
