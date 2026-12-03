import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { MAX_SAMPLE } from "../constants.js";
import { ericGet } from "../services/client.js";
import { items } from "../services/records.js";
import { READ_ONLY_ANNOTATIONS, toolError, toolResult } from "../services/result.js";
import type { DescriptorCount, DescriptorsOutput } from "../output-types.js";

/** Descriptors listed in the text the model reads */
const TEXT_ROWS = 40;
/** Descriptors handed to the view */
const VIEW_ROWS = 100;

export function registerDescriptorTools(server: McpServer): void {
  registerAppTool(server, "eric_thesaurus_search", {
    title: "Find ERIC Descriptors",
    description: `Find the ERIC Thesaurus descriptors used for a topic.

ERIC's API has no thesaurus lookup, so this searches for records matching the term and counts the descriptors (controlled vocabulary) assigned to the most relevant of them. Use the descriptors it finds in eric_search with search_type "subject" for precise results.

Args:
  - term (string): A topic or keyword to explore, e.g. "curiosity" or "flipped classroom". Query syntax works as in eric_search.
  - count (number): Number of records to sample (max ${MAX_SAMPLE}, default 200). A larger sample gives steadier counts.

Returns: a table of descriptors with the number of sampled records carrying each, most frequent first.`,
    inputSchema: {
      term: z.string().trim().min(1).describe('A topic or keyword, e.g. "curiosity"'),
      count: z.number().int().min(1).default(200).describe(`Number of records to sample (max ${MAX_SAMPLE}, default 200)`),
    },
    annotations: READ_ONLY_ANNOTATIONS,
    _meta: { ui: { resourceUri: "ui://eric/descriptors.html" } },
  }, async ({ term, count }) => {
    try {
      const response = await ericGet({ search: term, rows: Math.min(count, MAX_SAMPLE), fields: "subject" });
      const counts = new Map<string, number>();
      for (const doc of response.docs) {
        for (const subject of new Set(items(doc.subject))) counts.set(subject, (counts.get(subject) ?? 0) + 1);
      }
      const descriptors: DescriptorCount[] = [...counts.entries()]
        .map(([descriptor, n]) => ({ descriptor, count: n }))
        .sort((a, b) => b.count - a.count || a.descriptor.localeCompare(b.descriptor));

      const output: DescriptorsOutput = { term, sampled: response.docs.length, total: response.total, descriptors: descriptors.slice(0, VIEW_ROWS) };
      if (response.docs.length === 0) return toolResult(`No records found for: ${term}`, output);

      const lines = [
        `**ERIC Descriptors for "${term}"**`,
        `Sampled from ${response.docs.length.toLocaleString("en-US")} of ${response.total.toLocaleString("en-US")} matching records.\n`,
        "| Descriptor | Frequency |",
        "|---|---|",
        ...descriptors.slice(0, TEXT_ROWS).map(d => `| ${d.descriptor} | ${d.count} |`),
        `\n*Use these descriptors with eric_search(query='...', search_type='subject') for precise, controlled-vocabulary searches.*`,
      ];
      return toolResult(lines.join("\n"), output);
    } catch (error) {
      return toolError(error);
    }
  });
}
