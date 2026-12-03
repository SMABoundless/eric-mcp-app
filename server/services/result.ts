import { errorMessage } from "./client.js";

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

/** Every tool only reads from ERIC. */
export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;
