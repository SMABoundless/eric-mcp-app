import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { EXPORT_MAX_RECORDS } from "../constants.js";
import type { EricDoc } from "../services/client.js";
import { docsToBibtex, docsToRis } from "../services/export.js";
import { lastSearchResults, recordsById } from "../services/store.js";
import { READ_ONLY_ANNOTATIONS, toolError, toolResult } from "../services/result.js";
import type { ExportOutput } from "../output-types.js";
import { EricIdSchema } from "./record.js";

const IdsSchema = z.array(EricIdSchema)
  .min(1)
  .max(EXPORT_MAX_RECORDS)
  .optional()
  .describe(`Optional ERIC numbers of the records to export (up to ${EXPORT_MAX_RECORDS}). Leave out to export the most recent search results.`);

const AbstractsSchema = z.boolean().default(true).describe("Include abstracts (default true)");

/** The records to export: the ones named, or the most recent results. */
async function gather(ids: string[] | undefined): Promise<{ docs: EricDoc[]; notFound: string[] }> {
  if (ids && ids.length > 0) return recordsById(ids);
  return { docs: lastSearchResults(), notFound: [] };
}

function exportOutput(format: ExportOutput["format"], content: string, records: number, abstracts: boolean, notFound: string[]): ExportOutput {
  const exportedAt = new Date().toISOString();
  return {
    format,
    filename: `eric-export-${exportedAt.slice(0, 10)}.${format === "ris" ? "ris" : "bib"}`,
    mime_type: format === "ris" ? "application/x-research-info-systems" : "application/x-bibtex",
    content,
    records,
    abstracts,
    not_found: notFound,
    exported_at: exportedAt,
  };
}

const notFoundLine = (notFound: string[]): string =>
  notFound.length > 0 ? `Not found in ERIC, so not in the file: ${notFound.join(", ")}\n` : "";

const NOTHING = "No results to export. Run a search first.";

const ARGS = `Args:
  - eric_ids (string[], optional): ERIC numbers of the records to export (up to ${EXPORT_MAX_RECORDS}), e.g. ["EJ1234567", "ED654321"]. Leave out to export the most recent search results.
  - include_abstracts (boolean): Include abstracts (default true)`;

export function registerExportTools(server: McpServer): void {
  registerAppTool(server, "eric_export_ris", {
    title: "Export as RIS",
    description: `Export the most recent ERIC search results, or the records with the given ERIC numbers, as RIS. Import the output into Zotero (File → Import), EndNote or Mendeley. Each record carries its authors (family name first) and editors, source, volume, issue and pages, DOI, ISSN or ISBN, ERIC descriptors as keywords, and a link to the full-text PDF where ERIC holds one.

${ARGS}`,
    inputSchema: z.object({ eric_ids: IdsSchema, include_abstracts: AbstractsSchema }),
    annotations: READ_ONLY_ANNOTATIONS,
    _meta: { ui: { resourceUri: "ui://eric/export.html" } },
  }, async ({ eric_ids, include_abstracts }) => {
    try {
      const { docs, notFound } = await gather(eric_ids);
      const output = exportOutput("ris", docsToRis(docs, include_abstracts), docs.length, include_abstracts, notFound);
      if (docs.length === 0) return toolResult(notFound.length > 0 ? notFoundLine(notFound).trim() : NOTHING, output);
      return toolResult(
        `RIS Export (${docs.length} records) — Save as .ris and import into Zotero:\n${notFoundLine(notFound)}\n${output.content}`,
        output
      );
    } catch (error) {
      return toolError(error);
    }
  });

  registerAppTool(server, "eric_export_bibtex", {
    title: "Export as BibTeX",
    description: `Export the most recent ERIC search results, or the records with the given ERIC numbers, as BibTeX. Each entry's key is its ERIC number. Authors are written family name first, editors go in the editor field, and ERIC's "And Others" becomes "and others".

${ARGS}`,
    inputSchema: z.object({ eric_ids: IdsSchema, include_abstracts: AbstractsSchema }),
    annotations: READ_ONLY_ANNOTATIONS,
    _meta: { ui: { resourceUri: "ui://eric/export.html" } },
  }, async ({ eric_ids, include_abstracts }) => {
    try {
      const { docs, notFound } = await gather(eric_ids);
      const output = exportOutput("bibtex", docsToBibtex(docs, include_abstracts), docs.length, include_abstracts, notFound);
      if (docs.length === 0) return toolResult(notFound.length > 0 ? notFoundLine(notFound).trim() : NOTHING, output);
      return toolResult(`BibTeX Export (${docs.length} records):\n${notFoundLine(notFound)}\n${output.content}`, output);
    } catch (error) {
      return toolError(error);
    }
  });
}
