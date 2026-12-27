import { errorMessage } from "./client.js";
import { forgetList } from "./store.js";

interface TextContent {
  type: "text";
  text: string;
  [key: string]: unknown;
}

/** A tool result: text for the model, and the same data in structured form for the view. */
export function toolResult<T extends object>(
  text: string,
  data: T
): { content: TextContent[]; structuredContent: Record<string, unknown> } {
  return {
    content: [{ type: "text", text }],
    structuredContent: data as unknown as Record<string, unknown>,
  };
}

export function toolError(error: unknown): { isError: true; content: TextContent[] } {
  return { isError: true, content: [{ type: "text", text: errorMessage(error) }] };
}

/**
 * As toolError, for a tool whose records become the most recent results.
 * Those results are forgotten, so an export after the failure cannot pass off
 * an earlier search's records as this one's. A request refused before
 * anything is asked of ERIC leaves them as they were.
 */
export function listError(error: unknown): { isError: true; content: TextContent[] } {
  forgetList();
  return toolError(error);
}

/** The same, for a failure in the tool's own words. */
export function listFailure(text: string): { isError: true; content: TextContent[] } {
  forgetList();
  return { isError: true, content: [{ type: "text", text }] };
}

/** Every tool only reads from ERIC. */
export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;
