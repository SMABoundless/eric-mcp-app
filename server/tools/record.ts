import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { ALL_FIELDS, ERIC_ID_PATTERN } from "../constants.js";
import { recordText, search, toDetail } from "../services/records.js";
import { remember } from "../services/store.js";
import { READ_ONLY_ANNOTATIONS, listError, listFailure, toolResult } from "../services/result.js";

/** An ERIC number as typed: surrounding space removed, letters in capitals. */
export const EricIdSchema = z.string().trim().toUpperCase().regex(ERIC_ID_PATTERN, 'An ERIC number, e.g. "EJ1234567" or "ED654321"');

export function registerRecordTools(server: McpServer): void {
  registerAppTool(server, "eric_get_record", {
    title: "Get an ERIC Record",
    description: `Retrieve everything ERIC holds about one record.

Args:
  - eric_id (string): The ERIC accession number, e.g. "EJ1234567" (journal article) or "ED654321" (report or other document)

Returns: title, authors, source, publication types, education level, links, the abstract and the ERIC descriptors, plus audience, sponsor, IES grant numbers and any What Works Clearinghouse review.`,
    inputSchema: z.object({
      eric_id: EricIdSchema.describe('ERIC accession number, e.g. "EJ1234567" or "ED654321"'),
    }),
    annotations: READ_ONLY_ANNOTATIONS,
    _meta: { ui: { resourceUri: "ui://eric/record.html" } },
  }, async ({ eric_id }) => {
    try {
      const { response } = await search(`id:${eric_id}`, 1, 0, ALL_FIELDS);
      const doc = response.docs[0];
      // Without a record, "export it" must not hand over the search before this request
      if (!doc) return listFailure(`No record found for ERIC ID: ${eric_id}`);
      remember([doc]);
      return toolResult(recordText(doc, true), toDetail(doc));
    } catch (error) {
      return listError(error);
    }
  });
}
