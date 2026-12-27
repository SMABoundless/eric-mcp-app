// Where "Find full text" links go: LibKey by default, LibKey for one library,
// a library's own link resolver or proxy, or nowhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bareDoi, describeFullTextConfig, fullTextLink, fullTextUrl, readFullTextConfig, type FullTextRef } from "../server/services/full-text.js";
import { toRecord, recordText } from "../server/services/records.js";
import { withServer, textOf, article, report, payload } from "./helpers/harness.js";
import type { RecordDetailOutput, SearchOutput } from "../server/output-types.js";

const REF: FullTextRef = {
  doi: "10.1177/1086296X19877208",
  title: "Students' Civic Writing",
  source: "Journal of Literacy Research",
  year: "2019",
  author: "Kalir, Jeremiah H.",
  volume: "51",
  issue: "4",
  firstPage: "420",
  issn: "1086-296X",
  types: ["Journal Articles", "Reports - Research"],
  id: "EJ1234567",
};

const REPORT: FullTextRef = {
  title: "Knocking at the College Door",
  source: "Western Interstate Commission for Higher Education",
  year: "2022",
  author: "Peace Bransberger",
  isbn: "979-8-3421-4568-8",
  types: ["Reports - Research"],
  id: "ED659173",
};

const SETTINGS = ["FULL_TEXT_LINKS", "LIBKEY_LIBRARY_ID", "LINK_RESOLVER_URL", "FULL_TEXT_LINK_NAME"];

/** Runs with the given settings in the environment, then puts back what was there. */
async function withSettings(settings: Record<string, string>, run: () => Promise<void> | void): Promise<void> {
  const before = SETTINGS.map(key => [key, process.env[key]] as const);
  for (const key of SETTINGS) delete process.env[key];
  Object.assign(process.env, settings);
  try {
    await run();
  } finally {
    for (const [key, value] of before) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("bareDoi accepts a DOI in any usual form and refuses anything else", () => {
  assert.equal(bareDoi("https://doi.org/10.1177/1086296X19877208"), "10.1177/1086296X19877208");
  assert.equal(bareDoi("10.1177/1086296X19877208"), "10.1177/1086296X19877208");
  assert.equal(bareDoi("doi:10.1177/1086296X19877208"), "10.1177/1086296X19877208");
  for (const not of [null, undefined, "", "EJ1234567", "https://example.org/not-a-doi"]) assert.equal(bareDoi(not), null);
});

test("with no settings, links go to LibKey with no library named", () => {
  const config = readFullTextConfig({});
  assert.equal(config.mode, "libkey");
  assert.deepEqual(config.warnings, []);
  assert.deepEqual(fullTextLink(REF, config), { url: "https://libkey.io/10.1177/1086296X19877208", via: "LibKey" });
  assert.equal(fullTextLink(REPORT, config), null, "LibKey needs a DOI");
  assert.match(describeFullTextConfig(config), /each reader chooses/);
});

test("a LibKey library number pins the links to that library", () => {
  const config = readFullTextConfig({ LIBKEY_LIBRARY_ID: " 603 " });
  assert.equal(fullTextUrl(REF, config), "https://libkey.io/libraries/603/10.1177/1086296X19877208");
  assert.match(describeFullTextConfig(config), /library 603/);

  const wrong = readFullTextConfig({ LIBKEY_LIBRARY_ID: "example-university" });
  assert.equal(fullTextUrl(REF, wrong), "https://libkey.io/10.1177/1086296X19877208", "an unusable number falls back to the general link");
  assert.match(wrong.warnings[0], /not a library number/);
});

test("off removes the link, whatever else is set", () => {
  const config = readFullTextConfig({ FULL_TEXT_LINKS: "OFF", LIBKEY_LIBRARY_ID: "603", LINK_RESOLVER_URL: "https://resolver.example.edu/openurl" });
  assert.equal(config.mode, "off");
  assert.equal(fullTextLink(REF, config), null);
  assert.equal(describeFullTextConfig(config), "Full-text links: off");
});

test("a resolver address with no placeholders gets an OpenURL request for an article", () => {
  const config = readFullTextConfig({ LINK_RESOLVER_URL: "https://resolver.example.edu/openurl", FULL_TEXT_LINK_NAME: "Example University Library" });
  assert.equal(config.mode, "resolver", "setting a resolver is enough to use it");
  const link = fullTextLink(REF, config);
  assert.equal(link?.via, "Example University Library");
  const url = new URL(link!.url);
  assert.equal(url.origin + url.pathname, "https://resolver.example.edu/openurl");
  assert.equal(url.searchParams.get("url_ver"), "Z39.88-2004");
  assert.equal(url.searchParams.get("rft_val_fmt"), "info:ofi/fmt:kev:mtx:journal");
  assert.equal(url.searchParams.get("rft.genre"), "article");
  assert.deepEqual(url.searchParams.getAll("rft_id"), ["info:doi/10.1177/1086296X19877208"]);
  assert.equal(url.searchParams.get("rft.atitle"), "Students' Civic Writing");
  assert.equal(url.searchParams.get("rft.jtitle"), "Journal of Literacy Research");
  assert.equal(url.searchParams.get("rft.issn"), "1086-296X");
  assert.equal(url.searchParams.get("rft.date"), "2019");
  assert.equal(url.searchParams.get("rft.volume"), "51");
  assert.equal(url.searchParams.get("rft.issue"), "4");
  assert.equal(url.searchParams.get("rft.spage"), "420");
  assert.equal(url.searchParams.get("rft.aulast"), "Kalir", "ERIC gives names family name first");
  assert.equal(fullTextUrl({ year: "2020" }, config), null, "nothing to identify the record by");
});

test("an OpenURL describes reports, books and dissertations as what they are", () => {
  const config = readFullTextConfig({ LINK_RESOLVER_URL: "https://resolver.example.edu/openurl" });

  // Unlike LibKey, a resolver can look a record up by its title, so a report with no DOI gets a link
  const rep = new URL(fullTextUrl(REPORT, config)!);
  assert.equal(rep.searchParams.get("rft_val_fmt"), "info:ofi/fmt:kev:mtx:book");
  assert.equal(rep.searchParams.get("rft.genre"), "report");
  assert.equal(rep.searchParams.get("rft.btitle"), "Knocking at the College Door");
  assert.equal(rep.searchParams.get("rft.pub"), "Western Interstate Commission for Higher Education");
  assert.equal(rep.searchParams.get("rft.isbn"), "979-8-3421-4568-8");
  assert.equal(rep.searchParams.get("rft.aulast"), "Bransberger");
  // The family name is found however ERIC wrote the name, and a role mark is not part of it
  for (const [author, last] of [["Nathaniel von der Embse", "von der Embse"], ["Mafalda Carmo Ed.", "Carmo"], ["Joe Lee Lott Jr.", "Lott"], ["Banta, Trudy W., Ed.", "Banta"]]) {
    assert.equal(new URL(fullTextUrl({ ...REPORT, author }, config)!).searchParams.get("rft.aulast"), last, author);
  }
  assert.equal(rep.searchParams.has("rft_id"), false);
  assert.equal(rep.searchParams.has("rft.atitle"), false);

  const book = new URL(fullTextUrl({ ...REPORT, types: ["Books"] }, config)!);
  assert.equal(book.searchParams.get("rft.genre"), "book");

  const thesis = new URL(fullTextUrl({ ...REPORT, types: ["Dissertations/Theses - Doctoral Dissertations"], source: "ProQuest LLC" }, config)!);
  assert.equal(thesis.searchParams.get("rft_val_fmt"), "info:ofi/fmt:kev:mtx:dissertation");
  assert.equal(thesis.searchParams.get("rft.title"), "Knocking at the College Door");
  assert.equal(thesis.searchParams.has("rft.genre"), false);

  const other = new URL(fullTextUrl({ ...REPORT, types: ["Speeches/Meeting Papers"] }, config)!);
  assert.equal(other.searchParams.get("rft.genre"), "document");
});

test("an OpenURL base that already has a query keeps it", () => {
  const withQuery = readFullTextConfig({ LINK_RESOLVER_URL: "https://example.primo.exlibrisgroup.com/openurl/01EX/01EX:VIEW?vid=01EX:VIEW" });
  assert.ok(fullTextUrl(REF, withQuery)!.startsWith("https://example.primo.exlibrisgroup.com/openurl/01EX/01EX:VIEW?vid=01EX:VIEW&url_ver=Z39.88-2004&"));
  const trailing = readFullTextConfig({ LINK_RESOLVER_URL: "https://resolver.example.edu/sfx?" });
  assert.ok(fullTextUrl(REF, trailing)!.startsWith("https://resolver.example.edu/sfx?url_ver="));
});

test("a template is filled in, and gives no link when the record lacks what it asks for", () => {
  const proxy = readFullTextConfig({ LINK_RESOLVER_URL: "https://ezproxy.example.edu/login?url=https://doi.org/{doi}" });
  assert.equal(proxy.template, true);
  assert.equal(fullTextUrl(REF, proxy), "https://ezproxy.example.edu/login?url=https://doi.org/10.1177/1086296X19877208");
  assert.equal(fullTextUrl(REPORT, proxy), null);
  assert.equal(fullTextLink(REF, proxy)?.via, "library link resolver");

  const encoded = readFullTextConfig({ LINK_RESOLVER_URL: "https://example.edu/go?u={doi_url}&id={eric_id}&issn={issn}&t={title}&j={journal}&y={year}&a={author}&v={volume}&i={issue}&p={page}" });
  assert.equal(
    fullTextUrl(REF, encoded),
    "https://example.edu/go?u=https%3A%2F%2Fdoi.org%2F10.1177%2F1086296X19877208&id=EJ1234567&issn=1086-296X&t=Students'%20Civic%20Writing&j=Journal%20of%20Literacy%20Research&y=2019&a=Kalir%2C%20Jeremiah%20H.&v=51&i=4&p=420"
  );
  const byIsbn = readFullTextConfig({ LINK_RESOLVER_URL: "https://catalog.example.edu/search?isbn={isbn}" });
  assert.equal(fullTextUrl(REPORT, byIsbn), "https://catalog.example.edu/search?isbn=979-8-3421-4568-8");

  // Characters that would break out of the address are encoded
  assert.equal(fullTextUrl({ doi: '10.1234/a"<c>&d=e#f' }, proxy), "https://ezproxy.example.edu/login?url=https://doi.org/10.1234/a%22%3Cc%3E%26d%3De%23f");
  assert.equal(fullTextUrl({ id: "EJ1", title: 'x"><y' }, readFullTextConfig({ LINK_RESOLVER_URL: "https://example.edu/?t={title}" })), "https://example.edu/?t=x%22%3E%3Cy");
});

test("a resolver setting that cannot be used is ignored with a warning, and LibKey is used", () => {
  for (const [value, reason] of [
    ["javascript:alert(1)//{doi}", /not an http or https address/],
    ["resolver.example.edu/openurl", /not an http or https address/],
    ["https://resolver.example.edu/openurl FULL_TEXT_LINK_NAME=Example", /space, quote or angle bracket/],
    ["https://example.edu/?id={pmid}", /\{pmid\}/],
  ] as const) {
    const config = readFullTextConfig({ LINK_RESOLVER_URL: value });
    assert.equal(config.mode, "libkey", value);
    assert.match(config.warnings[0], reason);
    assert.equal(fullTextUrl(REF, config), "https://libkey.io/10.1177/1086296X19877208");
  }

  const noAddress = readFullTextConfig({ FULL_TEXT_LINKS: "resolver" });
  assert.equal(noAddress.mode, "libkey");
  assert.match(noAddress.warnings[0], /LINK_RESOLVER_URL is not set/);

  const misspelt = readFullTextConfig({ FULL_TEXT_LINKS: "none" });
  assert.equal(misspelt.mode, "libkey");
  assert.match(misspelt.warnings[0], /should be libkey, resolver or off/);
});

test("libkey can be asked for by name while a resolver address is set", () => {
  const config = readFullTextConfig({ FULL_TEXT_LINKS: "libkey", LINK_RESOLVER_URL: "https://resolver.example.edu/openurl" });
  assert.equal(fullTextUrl(REF, config), "https://libkey.io/10.1177/1086296X19877208");
  assert.equal(config.name, "LibKey");
});

test("a record with a free PDF on ERIC has no library link; one without gets the default LibKey link", async () => {
  await withSettings({}, () => {
    assert.equal(toRecord(article()).full_text, null, "ERIC's own PDF comes first");
    assert.deepEqual(toRecord(article({ e_fulltextauth: 0 })).full_text, { url: "https://libkey.io/10.1177/1086296X19877208", via: "LibKey" });
    assert.equal(toRecord(report()).full_text, null, "no DOI, so no LibKey link");
    assert.match(recordText(article({ e_fulltextauth: 0 }), true), /Full Text via the reader's library \(LibKey\): https:\/\/libkey\.io\/10\.1177\/1086296X19877208/);
    assert.ok(!recordText(article({ e_fulltextauth: 0 })).includes("libkey"), "the list text stays as short as it was");
  });
});

test("through the server: a resolver's link reaches the record's text and the views' data", async () => {
  const settings = { LINK_RESOLVER_URL: "https://resolver.example.edu/openurl", FULL_TEXT_LINK_NAME: "Example University Library" };
  await withSettings(settings, async () => {
    await withServer({ body: payload([article({ e_fulltextauth: 0 }), report(), article({ id: "EJ2" })]) }, async ({ client }) => {
      const found = await client.callTool({ name: "eric_search", arguments: { query: "cats" } });
      const [paid, grey, free] = (found.structuredContent as unknown as SearchOutput).records;
      assert.equal(paid.full_text?.via, "Example University Library");
      assert.ok(paid.full_text?.url.startsWith("https://resolver.example.edu/openurl?url_ver=Z39.88-2004&"));
      assert.ok(paid.full_text?.url.includes("rft_id=info%3Adoi%2F10.1177%2F1086296X19877208"));
      assert.ok(grey.full_text?.url.includes("rft.btitle=Knocking%20at%20the%20College%20Door"), "a report with no DOI is found by title");
      assert.equal(free.full_text, null);
      assert.ok(!/libkey/i.test(JSON.stringify(found.structuredContent)));
    });
    await withServer({ body: payload([article({ e_fulltextauth: 0 })]) }, async ({ client }) => {
      const result = await client.callTool({ name: "eric_get_record", arguments: { eric_id: "EJ1234567" } });
      const data = result.structuredContent as unknown as RecordDetailOutput;
      assert.ok(textOf(result).includes(`Full Text via the reader's library (Example University Library): ${data.full_text?.url}`));
    });
  });
});

test("through the server: off leaves no library link anywhere", async () => {
  await withSettings({ FULL_TEXT_LINKS: "off" }, async () => {
    await withServer({ body: payload([article({ e_fulltextauth: 0 })]) }, async ({ client }) => {
      const result = await client.callTool({ name: "eric_get_record", arguments: { eric_id: "EJ1234567" } });
      assert.ok(!/reader's library/.test(textOf(result)));
      assert.equal((result.structuredContent as unknown as RecordDetailOutput).full_text, null);
    });
  });
});
