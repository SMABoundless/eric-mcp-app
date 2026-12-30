import { API_URL, REQUEST_TIMEOUT_MS } from "../constants.js";

/** A record as ERIC's JSON gives it. Some fields are lists, some single values. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EricDoc = Record<string, any>;

/** ERIC refused the query itself: bad syntax, an unknown field, a value of the wrong kind. */
export class EricQueryError extends Error {}

/** A response from ERIC with a status outside 200-299. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string
  ) {
    super(`HTTP ${status}`);
  }
}

/** The connection failed before a whole reply arrived; the message is ready to show. */
export class ConnectionError extends Error {}

/**
 * Explains a failed connection. Node's own message is only "fetch failed" or,
 * once a reply has begun, "terminated"; the cause may hold a code such as
 * ENOTFOUND. A timeout is passed on as it is, since errorMessage explains it.
 */
function explain(e: unknown, replyBegun: boolean): unknown {
  if (e instanceof Error && e.name === "TimeoutError") return e;
  if (replyBegun) return new ConnectionError(`The connection to ERIC closed before the whole reply arrived. Try again shortly.`, { cause: e });
  const code = e instanceof Error ? (e.cause as { code?: unknown } | undefined)?.code : undefined;
  return new ConnectionError(`Could not reach ERIC${typeof code === "string" ? ` (${code})` : ""}. Check the network connection and try again.`, { cause: e });
}

/** Retries when ERIC is briefly unavailable. The tests set backoffMs to 0. */
export const throttle = { retries: 2, backoffMs: 1000 };

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

const RETRY_STATUS = new Set([429, 502, 503, 504]);

export interface EricResponse {
  total: number;
  start: number;
  docs: EricDoc[];
}

/**
 * Ask ERIC for records.
 *
 * ERIC reports a refused query in the body of a reply whose HTTP status is
 * 200, so the body is checked as well as the status.
 */
export async function ericGet(params: Record<string, string | number>): Promise<EricResponse> {
  const url = new URL(API_URL);
  url.searchParams.set("format", "json");
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));

  for (let attempt = 0; ; attempt++) {
    const resp = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
      .catch((e: unknown) => { throw explain(e, false); });
    if (RETRY_STATUS.has(resp.status) && attempt < throttle.retries) {
      await resp.body?.cancel();
      await sleep(throttle.backoffMs * 2 ** attempt);
      continue;
    }
    const body = await resp.text().catch((e: unknown) => { throw explain(e, true); });
    let data: EricDoc | null = null;
    try {
      data = JSON.parse(body) as EricDoc;
    } catch {
      // Not JSON: an HTML error page, handled below
    }
    if (data && typeof data === "object" && data.error) {
      const message = typeof data.error === "object" ? data.error.msg : data.error;
      throw new EricQueryError(String(message || "ERIC refused the request"));
    }
    if (!resp.ok) throw new HttpError(resp.status, body);
    if (!data) throw new HttpError(resp.status, body);
    const response: EricDoc = data.response ?? {};
    return {
      total: Number(response.numFound ?? 0) || 0,
      start: Number(response.start ?? 0) || 0,
      docs: Array.isArray(response.docs) ? response.docs : [],
    };
  }
}

/** What to tell the user when a request failed. */
export function errorMessage(e: unknown): string {
  if (e instanceof EricQueryError) {
    return (
      `ERIC could not read this query: ${e.message}\n` +
      'Check that quotes and brackets are closed and that field names are ERIC\'s (title, author, subject, source, ' +
      "publicationdateyear, peerreviewed, educationlevel, publicationtype)."
    );
  }
  if (e instanceof HttpError) {
    // A page in place of the JSON, with a status that says all is well
    if (e.status < 300) return "ERIC sent a reply that could not be read. It may be down for maintenance; try again shortly.";
    if (RETRY_STATUS.has(e.status)) return `ERIC is not answering at the moment (HTTP ${e.status}). Try again shortly.`;
    const body = e.body.length > 300 ? `${e.body.slice(0, 300)}…` : e.body;
    return `ERIC API error: ${e.status} — ${body}`;
  }
  if (e instanceof ConnectionError) return `Error: ${e.message}`;
  if (e instanceof Error && e.name === "TimeoutError") {
    return `Error: ERIC did not answer within ${REQUEST_TIMEOUT_MS / 1000} seconds. Try again shortly.`;
  }
  return `Error: ${e instanceof Error ? e.message : String(e)}`;
}
