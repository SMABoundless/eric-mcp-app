// The one-line labels folded views show.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shownRange, summarize } from "../ui/shared/utils/summary.js";
import type { DescriptorsOutput, ExportOutput, PageInfo, RecordDetailOutput, SearchOutput } from "../server/output-types.js";

const page = (over: Partial<PageInfo> = {}): PageInfo => ({ total: 1234, start: 25, count: 25, perPage: 25, nextStart: 50, ...over });
const search = (over: Partial<SearchOutput> = {}): SearchOutput => ({
  label: "ERIC Search",
  query: '"flipped classroom" AND peerreviewed:T',
  filters: { peer_reviewed: true, full_text_only: false, year_from: null, year_to: null, education_level: null },
  page: page(),
  records: [],
  ...over,
});

const detail = (over: Partial<RecordDetailOutput> = {}): RecordDetailOutput => ({
  id: "EJ1234567", title: "Students' Civic Writing", authors: ["Garcia, Antero", "Levinson, Amber", "Gargroetzi, Emma"],
  source: "American Educational Research Journal", citation: "v57 n5 p2209-2246 Oct 2020", year: "2020",
  volume: "57", issue: "5", pages: "2209-2246", doi: "10.1234/example", url: "https://doi.org/10.1234/example",
  eric_url: "https://eric.ed.gov/?id=EJ1234567", pdf_url: null, full_text: null, peer_reviewed: true,
  types: ["Journal Articles"], education_levels: [], descriptors: ["Civics"], abstract: "An abstract.", languages: ["English"],
  issn: [], isbn: [], institutions: [], sponsors: [], locations: [],
  publisher: null, audience: [], abstractor: null, laws: [], tests: [], author_links: [], ies_funded: false, grants: [],
  wwc_reviewed: false, wwc_url: null, year_added: "2020",
  ...over,
});

const exported = (over: Partial<ExportOutput> = {}): ExportOutput => ({
  format: "ris", filename: "eric-export.ris", mime_type: "application/x-research-info-systems", content: "TY  - JOUR\nER  - ",
  records: 25, abstracts: true, not_found: [], exported_at: "2026-12-16T12:00:00.000Z", ...over,
});

test("the range shown is left out when the whole set is on the page", () => {
  assert.equal(shownRange(page()), "showing 26–50");
  assert.equal(shownRange(page({ total: 3, start: 0, count: 3, nextStart: null })), null);
  assert.equal(shownRange(page({ total: 0, start: 0, count: 0, nextStart: null })), null);
});

test("a search is labelled by the query ERIC received and its size", () => {
  assert.deepEqual(summarize("eric_search", search()), {
    title: 'Search: "flipped classroom" AND peerreviewed:T', facts: ["1,234 records", "showing 26–50"], alerts: [],
  });
  assert.deepEqual(summarize("eric_search", search({ page: page({ total: 1, start: 0, count: 1, nextStart: null }) })).facts, ["1 record"]);
  const long = summarize("eric_search", search({ query: `title:"${"x".repeat(100)}"` })).title;
  assert.ok(long.length <= "Search: ".length + 70 && long.endsWith("…"), long);
});

test("a search with nothing in it is flagged while folded; a page past the end is not", () => {
  const none = summarize("eric_search", search({ page: page({ total: 0, start: 0, count: 0, nextStart: null }) }));
  assert.deepEqual(none, { title: 'Search: "flipped classroom" AND peerreviewed:T', facts: [], alerts: [{ tone: "warn", text: "Nothing found" }] });
  const past = summarize("eric_search", search({ page: page({ total: 30, start: 50, count: 0, nextStart: null }) }));
  assert.deepEqual(past, { title: 'Search: "flipped classroom" AND peerreviewed:T', facts: ["30 records"], alerts: [] });
});

test("an author's works are labelled by the heading the list carries", () => {
  const s = summarize("eric_author_search", search({ label: "Works by Garcia, Antero", query: 'author:"Garcia, Antero"', page: page({ total: 3, start: 0, count: 3, nextStart: null }) }));
  assert.deepEqual(s, { title: "Works by Garcia, Antero", facts: ["3 records"], alerts: [] });
  const none = summarize("eric_author_search", search({ label: "Works by Nobody, A.", page: page({ total: 0, start: 0, count: 0, nextStart: null }) }));
  assert.deepEqual(none.alerts, [{ tone: "warn", text: "Nothing found" }]);
});

test("a record is labelled by its title, first author, year and source, and what marks it out", () => {
  assert.deepEqual(summarize("eric_get_record", detail()), {
    title: "Students' Civic Writing",
    facts: ["Garcia et al.", "2020", "American Educational Research Journal", "peer reviewed"],
    alerts: [],
  });
  const report = summarize("eric_get_record", detail({
    id: "ED654321", authors: ["Sample, Ben"], year: null, peer_reviewed: false,
    source: "National Center for Research on a Subject With a Very Long Name Indeed",
    pdf_url: "https://files.eric.ed.gov/fulltext/ED654321.pdf",
  }));
  assert.deepEqual(report.facts, ["Sample", "National Center for Research on a Subje…", "PDF on ERIC"]);
  assert.deepEqual(summarize("eric_get_record", detail({ authors: [], source: null, peer_reviewed: false })).facts, ["2020"]);
});

test("descriptors are labelled by the term, the one used most and the size of the sample", () => {
  const d: DescriptorsOutput = { term: "curiosity", sampled: 200, total: 4103, descriptors: [{ descriptor: "Curiosity", count: 104 }, { descriptor: "Teaching Methods", count: 41 }] };
  assert.deepEqual(summarize("eric_thesaurus_search", d), {
    title: "Descriptors for “curiosity”", facts: ["most used: Curiosity", "sampled 200 of 4,103 records"], alerts: [],
  });
  assert.deepEqual(summarize("eric_thesaurus_search", { ...d, sampled: 0, total: 0, descriptors: [] }), {
    title: "Descriptors for “curiosity”", facts: [], alerts: [{ tone: "warn", text: "Nothing found" }],
  });
});

test("an export is labelled by its format and size, and says what it could not find", () => {
  assert.deepEqual(summarize("eric_export_ris", exported()), { title: "RIS export", facts: ["25 records", "with abstracts"], alerts: [] });
  assert.deepEqual(summarize("eric_export_bibtex", exported({ format: "bibtex", records: 1, abstracts: false, not_found: ["ED000001"] })), {
    title: "BibTeX export", facts: ["1 record"], alerts: [{ tone: "warn", text: "1 not found" }],
  });
  assert.deepEqual(summarize("eric_export_ris", exported({ records: 0, not_found: ["ED000001", "ED000002"] })), {
    title: "RIS export", facts: [], alerts: [{ tone: "warn", text: "Nothing to export" }, { tone: "warn", text: "2 not found" }],
  });
});

test("an unknown tool or data in an unexpected shape still gets a label", () => {
  assert.deepEqual(summarize("eric_something_new", {}), { title: "Result", facts: [], alerts: [] });
  assert.deepEqual(summarize("eric_search", null), { title: "Result", facts: [], alerts: [] });
});
