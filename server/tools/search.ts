import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { MAX_RESULTS, SEARCH_TYPES } from "../constants.js";
import { authorClause, buildQuery, pageInfo, resultsText, search, toRecord } from "../services/records.js";
import { remember } from "../services/store.js";
import { READ_ONLY_ANNOTATIONS, listError, toolError, toolResult } from "../services/result.js";
import type { SearchFilters, SearchOutput } from "../output-types.js";

// A year may arrive as a number; it is read as text either way
const YearSchema = z.coerce.string().regex(/^\d{4}$/, "A four-digit year, e.g. 2020");

const StartSchema = z.number().int().min(0).default(0)
  .describe("Offset of the first result, for paging (e.g. 25 for the second page)");

const CountSchema = z.number().int().min(1).default(25).describe(`Number of results (max ${MAX_RESULTS}, default 25)`);

/** Runs a query and shapes the page for the model and the view. */
async function runSearch(label: string, query: string, filters: SearchFilters, count: number, start: number) {
  let found: Awaited<ReturnType<typeof search>>;
  try {
    found = await search(query, count, start);
  } catch (error) {
    // The search failed, so "export those" must not hand over the search before it
    return listError(error);
  }
  const { response, perPage } = found;
  // An empty page leaves the earlier results in place for "export those"
  if (response.docs.length > 0) remember(response.docs);
  const page = pageInfo(response, perPage);
  const output: SearchOutput = { label, query, filters, page, records: response.docs.map(toRecord) };
  return toolResult(resultsText(label, query, response.docs, page), output);
}

export function registerSearchTools(server: McpServer): void {
  registerAppTool(server, "eric_search", {
    title: "Search ERIC",
    description: `Search the ERIC education research database: journal articles, reports, conference papers, dissertations and other grey literature, from 1966 on.

Args:
  - query (string): Search terms or an ERIC advanced query. In a keyword search ERIC matches records containing ANY of the words and ranks those with more of them first; put a phrase in quotes or join words with AND to require all of them (e.g. "flipped classroom" AND engagement).
  - search_type (string): One of: keyword (all fields, default), title (the phrase in the title), author (a name in either order, as in eric_author_search), subject (ERIC descriptors, the controlled vocabulary), source (journal or publisher name), advanced (raw ERIC query, e.g. subject:"Blended Learning" AND author:"Smith")
  - peer_reviewed (boolean): Limit to peer-reviewed content
  - full_text_only (boolean): Limit to records whose full text is free on ERIC
  - year_from (string, optional): Start year (e.g. "2020")
  - year_to (string, optional): End year (e.g. "2025")
  - education_level (string, optional): e.g. "Higher Education", "Elementary Education", "Early Childhood Education"
  - count (number): Number of results (max ${MAX_RESULTS}, default 25)
  - start (number): Offset of the first result, for paging

Returns: a numbered list with title, authors, source, ERIC number, publication types, education level, links and, where ERIC holds it, the full-text PDF. Results are in ERIC's relevance order; the API offers no other. Use eric_get_record for one record's abstract and descriptors, eric_thesaurus_search to find descriptors for a topic, and eric_export_ris or eric_export_bibtex to export results.`,
    inputSchema: z.object({
      query: z.string().trim().min(1).describe("Search terms or an ERIC advanced query"),
      search_type: z.enum(SEARCH_TYPES).default("keyword").describe("What the query is matched against"),
      peer_reviewed: z.boolean().default(false).describe("Limit to peer-reviewed content"),
      full_text_only: z.boolean().default(false).describe("Limit to records whose full text is free on ERIC"),
      year_from: YearSchema.optional().describe('Optional start year (e.g. "2020")'),
      year_to: YearSchema.optional().describe('Optional end year (e.g. "2025")'),
      education_level: z.string().trim().optional().describe('Optional education level, e.g. "Higher Education"'),
      count: CountSchema,
      start: StartSchema,
    }),
    annotations: READ_ONLY_ANNOTATIONS,
    _meta: { ui: { resourceUri: "ui://eric/search.html" } },
  }, async ({ query, search_type, peer_reviewed, full_text_only, year_from, year_to, education_level, count, start }) => {
    try {
      const filters: SearchFilters = {
        peer_reviewed,
        full_text_only,
        year_from: year_from ?? null,
        year_to: year_to ?? null,
        education_level: education_level || null,
      };
      return await runSearch("ERIC Search", buildQuery(query, search_type, filters), filters, count, start);
    } catch (error) {
      return toolError(error);
    }
  });

  registerAppTool(server, "eric_author_search", {
    title: "Search ERIC by Author",
    description: `Search ERIC for works by a specific author, optionally narrowed by topic.

Args:
  - author (string): The author's name in either order, e.g. "Kashdan, Todd" or "Todd Kashdan", or a surname alone. A middle name or initial can be left out; a first name must be spelled out, because an initial does not match it.
  - query (string, optional): Additional keywords to narrow the results
  - peer_reviewed (boolean): Limit to peer-reviewed content
  - year_from (string, optional): Start year
  - count (number): Number of results (max ${MAX_RESULTS}, default 25)
  - start (number): Offset of the first result, for paging

Returns: a numbered list in the same form as eric_search. ERIC writes names in two ways ("Kashdan, Todd" on older records, "Todd Kashdan" on newer ones); both are found. ERIC has no author identifiers, so a common name matches several people.`,
    inputSchema: z.object({
      author: z.string().trim().min(1).describe('Author name in either order, e.g. "Kashdan, Todd", "Todd Kashdan" or "Loewenstein"'),
      query: z.string().trim().optional().describe("Optional additional keywords to narrow the results"),
      peer_reviewed: z.boolean().default(false).describe("Limit to peer-reviewed content"),
      year_from: YearSchema.optional().describe("Optional start year"),
      count: CountSchema,
      start: StartSchema,
    }),
    annotations: READ_ONLY_ANNOTATIONS,
    _meta: { ui: { resourceUri: "ui://eric/author-search.html" } },
  }, async ({ author, query, peer_reviewed, year_from, count, start }) => {
    try {
      const filters: SearchFilters = { peer_reviewed, full_text_only: false, year_from: year_from ?? null, year_to: null, education_level: null };
      const base = query ? `${authorClause(author)} AND (${query})` : authorClause(author);
      return await runSearch(`Works by ${author}`, buildQuery(base, "advanced", filters), filters, count, start);
    } catch (error) {
      return toolError(error);
    }
  });
}
