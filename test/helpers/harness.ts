// A real MCP client connected to the real server in memory, with the network replaced.
//
// Every request the server makes goes through `globalThis.fetch`, so swapping
// that for canned replies exercises the whole path a host uses: tool lookup,
// input validation, the handler, formatting and the result shape. Nothing
// here touches the network.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../../server/create-server.js";
import { throttle } from "../../server/services/client.js";
import { clearStore } from "../../server/services/store.js";

export interface Call {
  url: URL;
  /** The `search` parameter: the query sent to ERIC */
  search: string;
}

export interface Reply {
  status?: number;
  /** JSON to send, or text sent as it is */
  body?: unknown;
}

/** The reply to every request, or a function of the request; called once per request */
export type Responder = Reply | ((call: Call) => Reply);

export interface Harness {
  client: Client;
  /** Every request the server made, in order */
  calls: Call[];
  close: () => Promise<void>;
}

/** Starts a server and client, with `fetch` answering from `responder`. */
export async function startHarness(responder: Responder): Promise<Harness> {
  const calls: Call[] = [];
  const realFetch = globalThis.fetch;
  const realBackoff = throttle.backoffMs;
  throttle.backoffMs = 0;
  clearStore();

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input.toString() : input.url);
    const call: Call = { url, search: url.searchParams.get("search") ?? "" };
    calls.push(call);
    if (url.hostname !== "api.ies.ed.gov") return new Response("not ERIC", { status: 599 });
    const reply = typeof responder === "function" ? responder(call) : responder;
    const body = reply.body === undefined ? "" : typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body);
    return new Response(body, { status: reply.status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;

  const server = createServer();
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  return {
    client,
    calls,
    close: async () => {
      await client.close();
      await server.close();
      globalThis.fetch = realFetch;
      throttle.backoffMs = realBackoff;
    },
  };
}

/** Runs a test against a server whose every request to ERIC gets `responder`'s reply. */
export async function withServer(responder: Responder, run: (h: Harness) => Promise<void>): Promise<void> {
  const harness = await startHarness(responder);
  try {
    await run(harness);
  } finally {
    await harness.close();
  }
}

/** The text of a tool result. */
export function textOf(result: { content?: unknown }): string {
  const content = (result.content ?? []) as { type: string; text?: string }[];
  return content.filter(c => c.type === "text").map(c => c.text ?? "").join("\n");
}

/** A journal article as ERIC's API gives it, quirks included. */
export function article(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "EJ1234567",
    title: "Students&apos; Civic Writing",
    author: ["Kalir, Jeremiah H.", "Garcia, Antero"],
    source: "Journal of Literacy Research",
    sourceid: "v51 n4 p420-443 Dec 2019",
    publicationdateyear: 2019,
    publicationtype: ["Journal Articles", "Reports - Research"],
    subject: ["Critical Literacy", "Civics"],
    description: "An abstract with 50% &amp; more.",
    peerreviewed: "T",
    e_fulltextauth: 1,
    issn: ["ISSN-1086-296X"],
    language: ["English"],
    educationlevel: ["Higher Education"],
    url: "http://dx.doi.org/10.1177/1086296X19877208",
    ...overrides,
  };
}

/** A report: no full text, no DOI, an ISBN, two languages. */
export function report(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "ED659173",
    title: "Knocking at the College Door",
    author: ["Peace Bransberger"],
    source: "Western Interstate Commission for Higher Education",
    publicationdateyear: 2022,
    publicationtype: ["Reports - Research"],
    peerreviewed: "F",
    e_fulltextauth: 0,
    isbn: ["979-8-3421-4568-8"],
    language: ["English", "Spanish"],
    ...overrides,
  };
}

/** An ERIC reply holding these records. */
export function payload(docs: Record<string, unknown>[], total: number = docs.length, start = 0): Record<string, unknown> {
  return { response: { numFound: total, start, numFoundExact: true, docs } };
}

/** A page of `n` articles starting at offset `start`, out of `total`. */
export function pagePayload(total: number, start: number, n: number): Record<string, unknown> {
  return payload(Array.from({ length: n }, (_, i) => article({ id: `EJ${start + i + 1}`, title: `Paper ${start + i + 1}` })), total, start);
}
