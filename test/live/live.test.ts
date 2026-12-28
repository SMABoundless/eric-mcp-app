// Live tests: the built server, started as a host starts it, against the real ERIC API.
//
// The offline suite proves the server handles the replies it expects. Only
// these can show that ERIC still sends those replies, and that the built
// server starts and serves its views.
//
// Run with `npm run build && npm run test:live` before a release. They need
// the network and make about 12 requests to ERIC, so they are not part of
// `npm test` or the automated checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { textOf } from "../helpers/harness.js";
import { UI_FILES } from "../../server/resources/ui-resources.js";
import type { DescriptorsOutput, ExportOutput, RecordDetailOutput, SearchOutput } from "../../server/output-types.js";

test("the built server searches, retrieves, counts descriptors and exports against ERIC", { timeout: 180_000 }, async () => {
  const transport = new StdioClientTransport({ command: process.execPath, args: ["dist/server/index.js"], stderr: "ignore" });
  const client = new Client({ name: "live-test", version: "1.0.0" });
  await client.connect(transport);
  const call = async <T>(name: string, args: Record<string, unknown>): Promise<{ text: string; data: T }> => {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, `${name} failed: ${textOf(result)}`);
    return { text: textOf(result), data: result.structuredContent as unknown as T };
  };
  try {
    const phrase = await call<SearchOutput>("eric_search", { query: '"flipped classroom"', count: 3 });
    assert.ok(phrase.data.page.total > 1000, "a broad search has many results");
    assert.equal(phrase.data.records.length, 3);
    assert.match(phrase.data.records[0].id, /^E[DJ]\d+$/);
    assert.ok(phrase.data.records[0].title.length > 0);

    // Each filter must narrow the set: this is what the old T/F full-text filter failed to do
    const filtered = await call<SearchOutput>("eric_search", {
      query: '"flipped classroom"', peer_reviewed: true, full_text_only: true, year_from: "2020", year_to: "2022", education_level: "Higher Education", count: 5,
    });
    assert.ok(filtered.data.page.total > 0 && filtered.data.page.total < phrase.data.page.total, "the filters narrow the results");
    for (const r of filtered.data.records) {
      assert.ok(r.peer_reviewed && r.pdf_url, `${r.id} is peer reviewed with full text`);
      assert.ok(Number(r.year) >= 2020 && Number(r.year) <= 2022, `${r.id} is in the year range`);
      assert.ok(r.education_levels.includes("Higher Education"));
      assert.ok(!/&[a-z]+;/.test(r.title), "entities are decoded");
    }
    const chain = await call<SearchOutput>("eric_search", {
      query: '("flipped classroom") AND peerreviewed:T AND e_fulltextauth:1 AND (publicationdateyear:2020 OR publicationdateyear:2021 OR publicationdateyear:2022) AND educationlevel:"Higher Education"',
      search_type: "advanced", count: 1,
    });
    assert.equal(filtered.data.page.total, chain.data.page.total, "the year range matches the years listed one by one");

    const refused = await client.callTool({ name: "eric_search", arguments: { query: 'title:"unclosed', search_type: "advanced" } });
    assert.equal(refused.isError, true, "ERIC's refusal of a malformed query is reported as an error");

    const subject = await call<SearchOutput>("eric_search", { query: "Flipped Classroom", search_type: "subject", count: 2, start: 2 });
    assert.equal(subject.data.page.start, 2);
    assert.ok(subject.data.records.every(r => r.descriptors.includes("Flipped Classroom")));

    const record = await call<RecordDetailOutput>("eric_get_record", { eric_id: "EJ1234567" });
    assert.equal(record.data.title, "Civic Writing on Digital Walls");
    assert.deepEqual([record.data.volume, record.data.issue, record.data.pages], ["51", "4", "420-443"]);
    assert.equal(record.data.doi, "10.1177/1086296X19877208");
    assert.deepEqual(record.data.issn, ["1086-296X"]);
    assert.ok(record.data.abstract && record.data.descriptors.length > 3);
    assert.ok(record.data.author_links.every(l => l.startsWith("http")));

    // ERIC lists a person as "Aleven, Vincent" on older records and "Vincent Aleven" on newer ones
    const familyFirst = await call<SearchOutput>("eric_author_search", { author: "Aleven, Vincent", count: 1 });
    const givenFirst = await call<SearchOutput>("eric_author_search", { author: "Vincent Aleven", count: 1 });
    const listedAs = async (name: string): Promise<number> =>
      (await call<SearchOutput>("eric_search", { query: `author:"${name}"`, search_type: "advanced", count: 1 })).data.page.total;
    const [older, newer] = [await listedAs("Aleven, Vincent"), await listedAs("Vincent Aleven")];
    assert.ok(older > 0 && newer > 0, "ERIC still lists the name both ways");
    assert.equal(familyFirst.data.page.total, givenFirst.data.page.total, "a name finds the same records in either order");
    assert.ok(familyFirst.data.page.total >= older + newer, "and those are the records of both ways of writing it");

    const author = await call<SearchOutput>("eric_author_search", { author: "Garcia, Antero", query: "civic", count: 3 });
    assert.ok(author.data.page.total > 0);
    assert.ok(author.data.records.every(r => r.authors.some(a => a.includes("Garcia"))));

    const descriptors = await call<DescriptorsOutput>("eric_thesaurus_search", { term: "curiosity", count: 100 });
    assert.equal(descriptors.data.sampled, 100);
    assert.ok(descriptors.data.descriptors.some(d => d.descriptor === "Curiosity"));
    assert.ok(descriptors.data.descriptors[0].count >= descriptors.data.descriptors[5].count);

    const ris = await call<ExportOutput>("eric_export_ris", { eric_ids: ["EJ1234567", "EJ1020033", "ED000000001"] });
    assert.equal(ris.data.records, 2);
    assert.deepEqual(ris.data.not_found, ["ED000000001"]);
    assert.match(ris.data.content, /VL  - 51\nIS  - 4\nSP  - 420\nEP  - 443/);
    assert.match(ris.data.content, /L1  - https:\/\/files\.eric\.ed\.gov\/fulltext\/EJ1020033\.pdf/);
    const bib = await call<ExportOutput>("eric_export_bibtex", {});
    // With no IDs the last page of results is exported: here, the author search
    assert.equal(bib.data.records, author.data.records.length);
    assert.ok(bib.data.content.startsWith(`@article{${author.data.records[0].id},`));

    const pdf = await fetch("https://files.eric.ed.gov/fulltext/EJ1020033.pdf", { method: "HEAD" });
    assert.equal(pdf.status, 200, "the full-text link for a journal article resolves");

    for (const name of UI_FILES) {
      const { contents } = await client.readResource({ uri: `ui://eric/${name}.html` });
      const html = String((contents[0] as { text?: string }).text ?? "");
      assert.ok(html.length > 50_000, `${name} is a built bundle`);
      assert.ok(!/<script[^>]+src=/.test(html) && !/<link[^>]+href=/.test(html), `${name} loads nothing from outside`);
    }
  } finally {
    await client.close();
  }
});
