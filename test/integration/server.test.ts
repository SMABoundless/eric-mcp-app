// End-to-end tests: a real MCP client calls the real server, and ERIC is
// replaced by canned replies. They check what a host would see.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withServer, textOf, article, report, payload, pagePayload, type Call } from "../helpers/harness.js";
import { UI_FILES } from "../../server/resources/ui-resources.js";
import { SUMMARIZED_TOOLS } from "../../ui/shared/utils/summary.js";
import type { DescriptorsOutput, ExportOutput, RecordDetailOutput, SearchOutput } from "../../server/output-types.js";

const one = { body: payload([article()]) };

test("the server lists every tool, each read-only and each with a view that is registered", async () => {
  await withServer(one, async ({ client }) => {
    const { tools } = await client.listTools();
    const { resources } = await client.listResources();
    const views = new Set(resources.map(r => r.uri));
    assert.deepEqual(tools.map(t => t.name).sort(), [
      "eric_author_search", "eric_export_bibtex", "eric_export_ris", "eric_get_record", "eric_search", "eric_thesaurus_search",
    ]);
    for (const tool of tools) {
      assert.equal(tool.annotations?.readOnlyHint, true, `${tool.name} is marked read-only`);
      assert.ok((tool.description ?? "").length > 80, `${tool.name} has a description`);
      const view = (tool._meta as { ui?: { resourceUri?: string } } | undefined)?.ui?.resourceUri;
      assert.ok(view && views.has(view), `${tool.name} points at a registered view (${view})`);
      assert.ok(SUMMARIZED_TOOLS.includes(tool.name), `${tool.name} has a label for its folded view`);
    }
    assert.equal(views.size, UI_FILES.length);
  });
});

test("the server introduces itself: every tool is named in its instructions", async () => {
  await withServer(one, async ({ client }) => {
    const instructions = client.getInstructions() ?? "";
    const { tools } = await client.listTools();
    for (const tool of tools) assert.ok(instructions.includes(tool.name), `${tool.name} is in the instructions`);
    assert.match(instructions, /from 1966 on/);
    assert.match(instructions, /Up to 200 results a call/);
    assert.match(instructions, /up to 200 records/);
    // Short, because every conversation carries it
    assert.ok(instructions.length < 2000, `${instructions.length} characters`);
  });
});

test("each view's page says whether views start folded or open", async () => {
  const real = process.env.VIEWS_START;
  try {
    for (const [setting, expected] of [[undefined, "folded"], ["open", "open"], ["sideways", "folded"]] as const) {
      if (setting === undefined) delete process.env.VIEWS_START;
      else process.env.VIEWS_START = setting;
      await withServer(one, async ({ client }) => {
        for (const name of UI_FILES) {
          const page = await client.readResource({ uri: `ui://eric/${name}.html` });
          const html = (page.contents[0] as { text: string }).text;
          assert.match(html.slice(0, 200), new RegExp(`<html data-views-start="${expected}"`), `${name} with VIEWS_START=${setting}`);
        }
      });
    }
  } finally {
    if (real === undefined) delete process.env.VIEWS_START;
    else process.env.VIEWS_START = real;
  }
});

test("search sends the query, the fields and the page size, capped at 200", async () => {
  await withServer(one, async ({ client, calls }) => {
    const result = await client.callTool({ name: "eric_search", arguments: { query: "cats", count: 500 } });
    assert.ok(!result.isError);
    const { url, search } = calls[0];
    assert.equal(url.origin + url.pathname, "https://api.ies.ed.gov/eric/");
    assert.equal(search, "cats");
    assert.equal(url.searchParams.get("format"), "json");
    assert.equal(url.searchParams.get("rows"), "200");
    assert.equal(url.searchParams.get("start"), "0");
    assert.match(url.searchParams.get("fields") ?? "", /sourceid/);
    assert.match(textOf(result), /\*\*ERIC Search\*\* — 1 total \(showing 1–1\)/);
    assert.match(textOf(result), /### 1\. \*\*Students' Civic Writing\*\*/);

    const data = result.structuredContent as unknown as SearchOutput;
    assert.equal(data.query, "cats");
    assert.equal(data.records[0].id, "EJ1234567");
    assert.equal(data.records[0].pdf_url, "https://files.eric.ed.gov/fulltext/EJ1234567.pdf");
    assert.deepEqual(data.page, { total: 1, start: 0, count: 1, perPage: 200, nextStart: null });
    assert.deepEqual(data.filters, { peer_reviewed: false, full_text_only: false, year_from: null, year_to: null, education_level: null });
  });
});

test("search filters are sent in the form ERIC accepts", async () => {
  await withServer(one, async ({ client, calls }) => {
    // A year given as a number is accepted
    const result = await client.callTool({
      name: "eric_search",
      arguments: { query: "cats OR dogs", peer_reviewed: true, full_text_only: true, year_from: 2020, year_to: "2022", education_level: "Higher Education" },
    });
    assert.equal(
      calls[0].search,
      '(cats OR dogs) AND peerreviewed:T AND e_fulltextauth:1 AND publicationdateyear:[2020 TO 2022] AND educationlevel:"Higher Education"'
    );
    const data = result.structuredContent as unknown as SearchOutput;
    assert.deepEqual(data.filters, { peer_reviewed: true, full_text_only: true, year_from: "2020", year_to: "2022", education_level: "Higher Education" });
    await client.callTool({ name: "eric_search", arguments: { query: "Blended Learning", search_type: "subject", year_from: "2021" } });
    assert.equal(calls[1].search, 'subject:"Blended Learning" AND publicationdateyear:[2021 TO *]');
  });
});

test("a query ERIC refuses is reported as an error, not as no results", async () => {
  // ERIC sends the refusal with HTTP status 200
  const refused = { body: { error: { msg: "undefined field nosuchfield", code: 400 } } };
  await withServer(refused, async ({ client }) => {
    const result = await client.callTool({ name: "eric_search", arguments: { query: "nosuchfield:x", search_type: "advanced" } });
    assert.equal(result.isError, true);
    assert.match(textOf(result), /ERIC could not read this query: undefined field nosuchfield/);
  });
});

test("invalid arguments are refused before anything is sent", async () => {
  await withServer(one, async ({ client, calls }) => {
    for (const args of [{ query: "x", year_from: "soon" }, { query: "   " }, { query: "x", search_type: "doi" }]) {
      const result = await client.callTool({ name: "eric_search", arguments: args });
      assert.equal(result.isError, true, JSON.stringify(args));
    }
    const backwards = await client.callTool({ name: "eric_search", arguments: { query: "x", year_from: "2022", year_to: "2020" } });
    assert.equal(backwards.isError, true);
    assert.match(textOf(backwards), /later than/);
    assert.equal(calls.length, 0);
  });
});

test("paging sends start, numbers the results from there and says how to continue", async () => {
  await withServer({ body: pagePayload(60, 25, 25) }, async ({ client, calls }) => {
    const result = await client.callTool({ name: "eric_search", arguments: { query: "cats", start: 25 } });
    assert.equal(calls[0].url.searchParams.get("start"), "25");
    const text = textOf(result);
    assert.match(text, /60 total \(showing 26–50\)/);
    assert.match(text, /### 26\. \*\*Paper 26\*\*/);
    assert.match(text, /Use start=50 to see the next page/);
    assert.deepEqual((result.structuredContent as unknown as SearchOutput).page, { total: 60, start: 25, count: 25, perPage: 25, nextStart: 50 });
  });
});

test("an empty result says so, and a page past the end is told apart from no matches", async () => {
  await withServer((call) => ({ body: payload([], call.search === "many" ? 40 : 0, Number(call.url.searchParams.get("start"))) }), async ({ client }) => {
    const none = await client.callTool({ name: "eric_search", arguments: { query: "zzz" } });
    assert.ok(!none.isError);
    assert.match(textOf(none), /No results found for: zzz/);
    const past = await client.callTool({ name: "eric_search", arguments: { query: "many", start: 100 } });
    assert.match(textOf(past), /40 records match, and start=100 is past the last one/);
  });
});

test("a brief outage is retried, and a lasting one is explained", async () => {
  let n = 0;
  await withServer(() => (n++ === 0 ? { status: 503, body: "busy" } : one), async ({ client, calls }) => {
    const result = await client.callTool({ name: "eric_search", arguments: { query: "cats" } });
    assert.ok(!result.isError);
    assert.equal(calls.length, 2);
  });
  await withServer({ status: 503, body: "<html>busy</html>" }, async ({ client, calls }) => {
    const result = await client.callTool({ name: "eric_search", arguments: { query: "cats" } });
    assert.equal(result.isError, true);
    assert.match(textOf(result), /not answering at the moment \(HTTP 503\)/);
    assert.equal(calls.length, 3);
  });
});

test("author search asks for the name in either order, brackets the topic and passes the filters on", async () => {
  await withServer(one, async ({ client, calls }) => {
    const result = await client.callTool({
      name: "eric_author_search",
      arguments: { author: "Garcia, Antero", query: "civic OR writing", peer_reviewed: true, year_from: "2015", start: 25 },
    });
    assert.equal(calls[0].search, '(author:"Antero Garcia"~2 AND (civic OR writing)) AND peerreviewed:T AND publicationdateyear:[2015 TO *]');
    assert.equal(calls[0].url.searchParams.get("start"), "25");
    const data = result.structuredContent as unknown as SearchOutput;
    assert.equal(data.label, "Works by Garcia, Antero");
    await client.callTool({ name: "eric_author_search", arguments: { author: "Loewenstein" } });
    assert.equal(calls[1].search, 'author:"Loewenstein"');
    // The same person, typed the way newer records list them, gets the same query
    await client.callTool({ name: "eric_author_search", arguments: { author: "Antero Garcia" } });
    assert.equal(calls[2].search, 'author:"Antero Garcia"~2');
    await client.callTool({ name: "eric_search", arguments: { query: "Garcia, Antero", search_type: "author" } });
    assert.equal(calls[3].search, 'author:"Antero Garcia"~2');
  });
});

test("a record is fetched by its number with every field, and a wrong number is refused unsent", async () => {
  const full = article({ audience: ["Teachers"], ieswwcreviewed: "Y", ieslinkwwcreviewguide: "https://ies.ed.gov/ncee/WWC/Study/1" });
  await withServer({ body: payload([full]) }, async ({ client, calls }) => {
    const result = await client.callTool({ name: "eric_get_record", arguments: { eric_id: " ej1234567 " } });
    assert.equal(calls[0].search, "id:EJ1234567");
    assert.match(calls[0].url.searchParams.get("fields") ?? "", /ieswwcreviewed/);
    const text = textOf(result);
    assert.match(text, /Abstract: An abstract with 50% & more\./);
    assert.match(text, /What Works Clearinghouse: reviewed \(https:\/\/ies\.ed\.gov\/ncee\/WWC\/Study\/1\)/);
    const data = result.structuredContent as unknown as RecordDetailOutput;
    assert.deepEqual([data.id, data.wwc_reviewed, data.audience[0]], ["EJ1234567", true, "Teachers"]);

    const bad = await client.callTool({ name: "eric_get_record", arguments: { eric_id: "id:* OR x" } });
    assert.equal(bad.isError, true);
    assert.equal(calls.length, 1);
  });
  await withServer({ body: payload([]) }, async ({ client }) => {
    const missing = await client.callTool({ name: "eric_get_record", arguments: { eric_id: "ED000001" } });
    assert.equal(missing.isError, true);
    assert.match(textOf(missing), /No record found for ERIC ID: ED000001/);
  });
});

test("descriptors are counted once per record across the sample, most frequent first", async () => {
  const docs = [{ subject: ["Civics", "Writing", "Civics"] }, { subject: ["Civics", "Students&apos; Rights"] }, {}];
  await withServer({ body: payload(docs, 900) }, async ({ client, calls }) => {
    const result = await client.callTool({ name: "eric_thesaurus_search", arguments: { term: "civic writing", count: 5000 } });
    assert.equal(calls[0].search, "civic writing");
    assert.equal(calls[0].url.searchParams.get("rows"), "2000");
    assert.equal(calls[0].url.searchParams.get("fields"), "subject");
    const data = result.structuredContent as unknown as DescriptorsOutput;
    assert.deepEqual(data.descriptors, [
      { descriptor: "Civics", count: 2 }, { descriptor: "Students' Rights", count: 1 }, { descriptor: "Writing", count: 1 },
    ]);
    assert.deepEqual([data.term, data.sampled, data.total], ["civic writing", 3, 900]);
    assert.match(textOf(result), /Sampled from 3 of 900 matching records/);
    assert.match(textOf(result), /\| Civics \| 2 \|/);
  });
  await withServer({ body: payload([]) }, async ({ client }) => {
    const result = await client.callTool({ name: "eric_thesaurus_search", arguments: { term: "zzz" } });
    assert.match(textOf(result), /No records found for: zzz/);
    assert.deepEqual((result.structuredContent as unknown as DescriptorsOutput).descriptors, []);
  });
});

test("export with nothing searched says so; after a search it exports that page", async () => {
  await withServer(one, async ({ client, calls }) => {
    const empty = await client.callTool({ name: "eric_export_ris", arguments: {} });
    assert.match(textOf(empty), /No results to export\. Run a search first\./);
    assert.equal((empty.structuredContent as unknown as ExportOutput).records, 0);

    await client.callTool({ name: "eric_search", arguments: { query: "cats" } });
    const ris = await client.callTool({ name: "eric_export_ris", arguments: {} });
    assert.match(textOf(ris), /RIS Export \(1 records\)/);
    const data = ris.structuredContent as unknown as ExportOutput;
    assert.equal(data.format, "ris");
    assert.match(data.filename, /^eric-export-\d{4}-\d{2}-\d{2}\.ris$/);
    assert.match(data.content, /^TY  - JOUR\n/);
    assert.match(data.content, /AB  - /);
    assert.equal(data.abstracts, true);

    const bib = await client.callTool({ name: "eric_export_bibtex", arguments: { include_abstracts: false } });
    const bibData = bib.structuredContent as unknown as ExportOutput;
    assert.match(bibData.filename, /\.bib$/);
    assert.match(bibData.content, /^@article\{EJ1234567,/);
    assert.ok(!bibData.content.includes("abstract ="));
    assert.equal(calls.length, 1, "exporting the last results asks ERIC for nothing");
  });
});

test("an empty search leaves the earlier results in place for export", async () => {
  await withServer((call: Call) => ({ body: payload(call.search === "cats" ? [article()] : []) }), async ({ client }) => {
    await client.callTool({ name: "eric_search", arguments: { query: "cats" } });
    await client.callTool({ name: "eric_search", arguments: { query: "zzz" } });
    const ris = await client.callTool({ name: "eric_export_ris", arguments: {} });
    assert.equal((ris.structuredContent as unknown as ExportOutput).records, 1);
  });
});

test("after a search that fails there is nothing to export, so an earlier search is not passed off as this one", async () => {
  const refused = { body: { error: { msg: "undefined field nosuchfield", code: 400 } } };
  const responder = (call: Call) => (call.search.includes("nosuchfield") ? refused : call.search === "down" ? { status: 500, body: "oops" } : { body: payload([article()]) });
  await withServer(responder, async ({ client }) => {
    const exported = async (): Promise<number> =>
      ((await client.callTool({ name: "eric_export_ris", arguments: {} })).structuredContent as unknown as ExportOutput).records;
    for (const failing of [
      { name: "eric_search", arguments: { query: "nosuchfield:x", search_type: "advanced" } },
      { name: "eric_search", arguments: { query: "down" } },
      { name: "eric_author_search", arguments: { author: "Smith", query: "nosuchfield:x" } },
    ]) {
      await client.callTool({ name: "eric_search", arguments: { query: "cats" } });
      assert.equal(await exported(), 1, "the search before the failure can be exported");
      const failed = await client.callTool(failing);
      assert.equal(failed.isError, true, JSON.stringify(failing));
      assert.equal(await exported(), 0, JSON.stringify(failing));
      assert.match(textOf(await client.callTool({ name: "eric_export_bibtex", arguments: {} })), /No results to export/);
    }
    // The records are still known by number
    const byId = await client.callTool({ name: "eric_export_ris", arguments: { eric_ids: ["EJ1234567"] } });
    assert.equal((byId.structuredContent as unknown as ExportOutput).records, 1);
  });
});

test("a record that is not found or cannot be fetched clears the results; a request refused unsent does not", async () => {
  const responder = (call: Call) => (call.search === "id:ED000001" ? { body: payload([]) } : call.search === "id:ED000002" ? { status: 500, body: "oops" } : { body: payload([article()]) });
  await withServer(responder, async ({ client, calls }) => {
    const exported = async (): Promise<number> =>
      ((await client.callTool({ name: "eric_export_ris", arguments: {} })).structuredContent as unknown as ExportOutput).records;
    await client.callTool({ name: "eric_search", arguments: { query: "cats" } });

    // Refused before anything is asked of ERIC: the results stay
    const sent = calls.length;
    for (const refused of [
      { name: "eric_search", arguments: { query: "x", year_from: "2022", year_to: "2020" } },
      { name: "eric_search", arguments: { query: "   " } },
      { name: "eric_get_record", arguments: { eric_id: "not-a-number" } },
    ]) {
      assert.equal((await client.callTool(refused)).isError, true, JSON.stringify(refused));
    }
    assert.equal(calls.length, sent);
    assert.equal(await exported(), 1);

    for (const eric_id of ["ED000001", "ED000002"]) {
      await client.callTool({ name: "eric_search", arguments: { query: "cats" } });
      assert.equal((await client.callTool({ name: "eric_get_record", arguments: { eric_id } })).isError, true, eric_id);
      assert.equal(await exported(), 0, eric_id);
    }
  });
});

test("export by ERIC number uses records already shown and fetches only the rest, in the order asked", async () => {
  const responder = (call: Call) => ({ body: payload(call.search.startsWith("id:(") ? [report()] : [article()]) });
  await withServer(responder, async ({ client, calls }) => {
    await client.callTool({ name: "eric_search", arguments: { query: "cats" } });
    const result = await client.callTool({ name: "eric_export_bibtex", arguments: { eric_ids: ["ed659173", "EJ1234567", "ED000001", "EJ1234567"] } });
    assert.equal(calls.length, 2);
    assert.equal(calls[1].search, "id:(ED659173 OR ED000001)");
    const data = result.structuredContent as unknown as ExportOutput;
    assert.equal(data.records, 2);
    assert.deepEqual(data.not_found, ["ED000001"]);
    assert.ok(data.content.indexOf("@techreport{ED659173") < data.content.indexOf("@article{EJ1234567"));
    assert.match(textOf(result), /Not found in ERIC, so not in the file: ED000001/);

    const bad = await client.callTool({ name: "eric_export_ris", arguments: { eric_ids: ["2-s2.0-1"] } });
    assert.equal(bad.isError, true);
    const tooMany = await client.callTool({ name: "eric_export_ris", arguments: { eric_ids: Array.from({ length: 201 }, (_, i) => `EJ${i}`) } });
    assert.equal(tooMany.isError, true);
    assert.equal(calls.length, 2);
  });
});
