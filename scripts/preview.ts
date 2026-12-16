// Makes a page per view that shows the built view with made-up data, for
// looking at the views in a browser without a host or a network connection.
//
//   npm run build && npm run preview
//   open dist/preview/search.html     (add #dark for the dark theme,
//                                      #open for views that start open,
//                                      or #dark-open for both)
//   open dist/preview/all.html        (every view stacked, as in a chat)
//
// The "search-open" page is the search page already open, with the first two
// cards' details opened and one card ticked, to show those states.
//
// Each page embeds the built view in a frame and plays the host's part of the
// MCP Apps handshake: it answers the view's hello, then hands it a tool result.
// Buttons that call the server (paging, filters, export) get a refusal, since
// there is no server. This checks layout and colour only; the sandbox, links,
// clipboard and downloads have to be tested in a real host.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DescriptorsOutput, ExportOutput, RecordDetailOutput, RecordOutput, SearchOutput } from "../server/output-types.js";

const UI = "dist/ui";
const OUT = "dist/preview";

const record = (n: number, over: Partial<RecordOutput> = {}): RecordOutput => {
  const journal = n % 3 !== 1;
  const id = `${journal ? "EJ" : "ED"}900000${n}`;
  return {
    id,
    title: [
      "An invented study of sample titles in preview data",
      "Placeholder findings on the layout of result cards: a made-up report",
      "Example record with a longer title that wraps onto a second line to show how the card copes with it",
    ][n % 3],
    authors: [["Example, Ada", "Sample, Ben", "Placeholder, Cy", "Invented, Di"], ["Sample, Ben"], ["Example, Ada", "Placeholder, Cy"]][n % 3],
    source: ["Journal of Preview Data", "Institute for Made-up Reports", "Annals of Examples"][n % 3],
    citation: journal ? `v${12 + n} n3 p100-110 ${2025 - n}` : null,
    year: String(2025 - n),
    volume: journal ? String(12 + n) : null,
    issue: journal ? "3" : null,
    pages: journal ? "100-110" : null,
    doi: n % 3 === 0 ? `10.1234/preview.${n}` : null,
    url: n % 3 === 0 ? `https://doi.org/10.1234/preview.${n}` : null,
    eric_url: `https://eric.ed.gov/?id=${id}`,
    pdf_url: n % 3 === 1 ? `https://files.eric.ed.gov/fulltext/${id}.pdf` : null,
    full_text: n % 3 === 0 ? { url: `https://libkey.io/10.1234/preview.${n}`, via: "LibKey" } : null,
    peer_reviewed: journal,
    types: journal ? ["Journal Articles", "Reports - Research"] : ["Reports - Evaluative"],
    education_levels: [["Higher Education", "Postsecondary Education"], ["Elementary Education"], []][n % 3],
    descriptors: ["Preview Data", "Layout", "Sample Records", "Card Design", "Teaching Methods", "College Students", "Made-up Findings", "Educational Technology", "Evaluation Methods", "Student Attitudes"].slice(0, 10 - (n % 3) * 3),
    abstract: n % 3 === 2 ? null : "This abstract is invented for the preview. It runs to a few sentences so the expanded card shows how body text sits under the title and badges. Nothing here describes a real paper.",
    languages: ["English"],
    issn: journal ? ["1234-5678"] : [],
    isbn: [],
    institutions: journal ? [] : ["Institute for Made-up Reports"],
    sponsors: [],
    locations: n % 3 === 0 ? ["Illinois"] : [],
    ...over,
  };
};

const search: SearchOutput = {
  label: "ERIC Search",
  query: '("preview data" AND layout) AND peerreviewed:T AND publicationdateyear:[2020 TO *]',
  filters: { peer_reviewed: true, full_text_only: false, year_from: "2020", year_to: null, education_level: null },
  page: { total: 1234, start: 25, count: 4, perPage: 25, nextStart: 50 },
  records: [0, 1, 2, 3].map(n => record(n)),
};

const author: SearchOutput = {
  label: "Works by Example, Ada",
  query: 'author:"Example, Ada"',
  filters: { peer_reviewed: false, full_text_only: false, year_from: null, year_to: null, education_level: null },
  page: { total: 3, start: 0, count: 3, perPage: 25, nextStart: null },
  records: [0, 2, 3].map(n => record(n)),
};

const detail: RecordDetailOutput = {
  ...record(0),
  pdf_url: "https://files.eric.ed.gov/fulltext/EJ9000000.pdf",
  full_text: null,
  publisher: "Preview Press. 1 Example Road, Sampleton, IL 60000. Web site: https://example.org",
  audience: ["Teachers", "Policymakers"],
  abstractor: "As Provided",
  laws: [],
  tests: ["Made-up Reading Inventory"],
  author_links: ["https://orcid.org/0000-0000-0000-0000"],
  ies_funded: true,
  grants: [{ number: "R305A000000", url: "https://ies.ed.gov/funding/grantsearch/details.asp?ID=0" }],
  wwc_reviewed: true,
  wwc_url: "https://ies.ed.gov/ncee/WWC/Study/0",
  year_added: "2025",
  sponsors: ["National Center for Example Research"],
};

const descriptors: DescriptorsOutput = {
  term: "preview data",
  sampled: 200,
  total: 4103,
  descriptors: [
    ["Preview Data", 104], ["Layout", 80], ["Teaching Methods", 41], ["College Students", 33], ["Sample Records", 30],
    ["Educational Technology", 22], ["Student Attitudes", 19], ["Evaluation Methods", 12], ["Card Design", 9],
    ["A Descriptor With a Much Longer Name Than the Others (Made Up)", 4], ["Made-up Findings", 2],
  ].map(([descriptor, count]) => ({ descriptor: String(descriptor), count: Number(count) })),
};

const exported: ExportOutput = {
  format: "ris", filename: "eric-export-2026-12-02.ris", mime_type: "application/x-research-info-systems",
  content: "TY  - JOUR\nTI  - An invented study of sample titles in preview data\nAU  - Example, Ada\nAU  - Sample, Ben\nPY  - 2025\nDA  - 2025///\nJO  - Journal of Preview Data\nT2  - Journal of Preview Data\nVL  - 12\nIS  - 3\nSP  - 100\nEP  - 110\nAB  - This abstract is invented for the preview.\nKW  - Preview Data\nKW  - Layout\nSN  - 1234-5678\nLA  - English\nDO  - 10.1234/preview.0\nUR  - https://doi.org/10.1234/preview.0\nUR  - https://eric.ed.gov/?id=EJ9000000\nAN  - EJ9000000\nDB  - ERIC\nER  - ",
  records: 1, abstracts: true, not_found: ["ED000001"], exported_at: "2026-12-02T12:00:00.000Z",
};

// Preview page name -> the built view it shows and the data handed to it.
// expand: the view starts open, with two cards' details opened and one card ticked.
const PAGES: Record<string, { view: string; data: object; args?: object; expand?: boolean }> = {
  search: { view: "search", data: search, args: { query: '"preview data" AND layout', peer_reviewed: true, year_from: "2020", start: 25 } },
  "search-open": { view: "search", data: search, expand: true },
  "search-empty": { view: "search", data: { ...search, query: '"nothing matches this"', page: { total: 0, start: 0, count: 0, perPage: 25, nextStart: null }, records: [] } satisfies SearchOutput },
  "author-search": { view: "author-search", data: author },
  record: { view: "record", data: detail },
  descriptors: { view: "descriptors", data: descriptors },
  export: { view: "export", data: exported },
};

const json = (value: unknown): string => JSON.stringify(value).replace(/</g, "\\u003c");

// Plays the host for every frame on the page. The page's address can end in
// #dark, #open or #dark-open: dark theme, and views that start open.
const HOST_SCRIPT = `
  const flags = location.hash.slice(1).split("-");
  const stacked = document.body.classList.contains("stacked");
  for (const page of PAGES) {
    const frame = document.createElement("iframe");
    frame.title = page.name;
    // A frame takes its light or dark preference from the colour scheme of the element that embeds it
    frame.style.colorScheme = flags.includes("dark") ? "dark" : "light";
    frame.srcdoc = flags.includes("open") || page.expand ? page.html.replace("<html", '<html data-views-start="open"') : page.html;
    document.body.appendChild(frame);
    const send = (message) => frame.contentWindow.postMessage({ jsonrpc: "2.0", ...message }, "*");
    window.addEventListener("message", (event) => {
      const m = event.data;
      if (event.source !== frame.contentWindow || !m || m.jsonrpc !== "2.0") return;
      if (m.method === "ui/initialize") {
        send({ id: m.id, result: {
          protocolVersion: m.params.protocolVersion,
          hostInfo: { name: "preview", version: "1.0.0" },
          hostCapabilities: { serverTools: {}, openLinks: {} },
          hostContext: {},
        } });
      } else if (m.method === "ui/notifications/initialized") {
        send({ method: "ui/notifications/tool-input", params: { arguments: page.args } });
        send({ method: "ui/notifications/tool-result", params: { content: [{ type: "text", text: "preview" }], structuredContent: page.data } });
        if (page.expand) setTimeout(() => {
          const doc = frame.contentDocument;
          doc.querySelectorAll("details").forEach((d, i) => { if (i < 2) d.open = true; });
          doc.querySelector(".card-check")?.click();
        }, 300);
      } else if (m.method === "ui/notifications/size-changed") {
        // As a host does: the frame is as tall as the view says it is
        if (m.params && m.params.height) frame.dataset.height = String(Math.ceil(m.params.height));
        if (stacked && m.params && m.params.height) frame.style.height = m.params.height + "px";
      } else if (m.id !== undefined && m.method) {
        send({ id: m.id, result: { isError: true, content: [{ type: "text", text: "This is a preview: there is no server to ask." }] } });
      }
    });
  }
`;

function writePage(file: string, title: string, names: string[], stacked: boolean): void {
  const pages = names.map((name) => {
    const { view, data, args, expand } = PAGES[name];
    return { name, html: readFileSync(join(UI, `${view}.html`), "utf8"), data, args: args ?? {}, expand: Boolean(expand) };
  });
  const pageHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Preview: ${title}</title>
<style>
  html, body { margin: 0; height: 100%; background: #888; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  body.stacked { height: auto; max-width: 760px; margin: 0 auto; padding: 12px; background: #e9e6df; }
  body.stacked iframe { height: 60px; margin-bottom: 10px; border-radius: 8px; }
</style>
</head>
<body${stacked ? ' class="stacked"' : ""}>
<script>
  const PAGES = ${json(pages)};
${HOST_SCRIPT}
</script>
</body>
</html>
`;
  writeFileSync(join(OUT, file), pageHtml);
}

mkdirSync(OUT, { recursive: true });
for (const name of Object.keys(PAGES)) writePage(`${name}.html`, name, [name], false);
// Every view in one column, each frame as tall as its view asks, the way a
// conversation stacks them. This is the page for checking the folded labels.
writePage("all.html", "all views", Object.keys(PAGES).filter((name) => !PAGES[name].expand), true);
console.log(`${Object.keys(PAGES).length} preview pages and all.html in ${OUT}/`);
