# ERIC MCP App

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25474351.svg)](https://doi.org/10.5281/zenodo.25474351)

An MCP server for [ERIC](https://eric.ed.gov/) (Education Resources Information Center), the U.S. Department of Education's index of education research, with interactive views for hosts that support [MCP Apps](https://modelcontextprotocol.io).

ERIC holds more than two million records from 1966 on: journal articles, and a large body of reports, conference papers, dissertations and other grey literature, much of it with free full text. Ask your assistant to search it, read a record, find the ERIC descriptors used for a topic, list an author's works, or export results to Zotero or LaTeX. In hosts that render MCP Apps, such as Claude Desktop and claude.ai, each answer also appears as a view with result cards, filters, paging and export buttons. In hosts that don't, such as Claude Code, the same tools work as ordinary text tools.

No API key is needed. This is a TypeScript port of [eric-mcp-server](https://github.com/SMABoundless/eric-mcp-server) (Python), with the same six tool names; this project adds the views. It is not affiliated with or endorsed by ERIC, the Institute of Education Sciences or the U.S. Department of Education.

## Tools

| Tool | What it does |
|---|---|
| `eric_search` | Search by keyword, title, author, subject descriptor, source, or advanced query; filter by peer review, free full text, publication years and education level; page through results |
| `eric_get_record` | Everything ERIC holds about one record, by ERIC number: abstract, descriptors, audience, sponsor, IES grants, What Works Clearinghouse review |
| `eric_thesaurus_search` | The ERIC descriptors (controlled vocabulary) most often assigned to records on a topic |
| `eric_author_search` | Works by an author, optionally narrowed by topic |
| `eric_export_ris` | Export records as RIS (Zotero, EndNote, Mendeley) |
| `eric_export_bibtex` | Export records as BibTeX |

All tools are read-only.

Things to know about searching ERIC:

- **A keyword search matches records containing any of the words**, and ranks those with more of them first. Put a phrase in quotes or join words with `AND` to require all of them: `"flipped classroom" AND engagement`.
- Results come in ERIC's relevance order. The API offers no other sort.
- Searches return up to 200 results per call; `start` pages further.
- ERIC's API has no thesaurus lookup, so `eric_thesaurus_search` counts the descriptors on a sample of matching records (200 by default, up to 2,000).
- ERIC has no author identifiers, so a common name matches several people.
- **An author's name can be given in either order.** ERIC writes `Kashdan, Todd` on older records and `Todd Kashdan` on records from about 2015 on, and its own search matches only the order typed. The app asks for the name's words close together in either order, so both are found, with or without a middle name or initial. A first name must be spelled out: `Kashdan, T.` does not match `Todd`.

The export tools take an optional `eric_ids` list (up to 200). Without it they export the most recent page of search results. Exports carry volume, issue and pages, the DOI, ISSN or ISBN, descriptors as keywords, the abstract (unless `include_abstracts` is false) and a link to the full-text PDF where ERIC holds one.

Names in exports:

- **Authors are written family name first, however ERIC wrote them.** Older records have `Garcia, Antero`; records from about 2015 on mostly have `Antero Garcia`, which is exported as `Garcia, Antero`.
- **Editors are exported as editors.** ERIC marks them after the name (`Banta, Trudy W., Ed.`, `Rebekah Hutton, Editor`), and compilers the same way; the mark is removed. A book with editors and no authors is exported as an edited book. People marked as contributors or rapporteurs are listed with the authors.
- **`And Others`**, which ERIC uses where it left authors out, becomes `and others` in BibTeX and is left out of RIS, which has no word for it.
- **An organisation's name is kept whole.**
- Finding the family name in a name with no comma is a judgement. A family name of two words with nothing joining them (`Alba Arias Álvarez`) is exported with its last word as the family name, and an organisation with no telltale word in its name (such as "committee" or "board") is read as a person. Names in ERIC's oldest records stay in capitals, as ERIC has them.

After a search that fails, or a request for a record that ERIC does not have, there is nothing to export until the next search. An export then cannot hand over an earlier search's records as if they were this one's. A search that finds nothing leaves the earlier results in place.

## The views

| View | Shown for | What you can do in it |
|---|---|---|
| Records | `eric_search`, `eric_author_search` | Switch the peer-reviewed and full-text filters, page, open a record's abstract and descriptors, press a descriptor to search by it, tick records across pages and export them as RIS or BibTeX, follow links to the free PDF, the publisher, full text through your library ([LibKey](https://libkey.io)) and the record on eric.ed.gov |
| Record | `eric_get_record` | Read the abstract and descriptors, see What Works Clearinghouse and IES funding marks, copy the DOI or ERIC number, export the record |
| Descriptors | `eric_thesaurus_search` | Compare how often each descriptor is used, press one to list its records in place, copy the list |
| Export | `eric_export_ris`, `eric_export_bibtex` | Download the file or copy its text |

**Views start folded.** A conversation with several searches fills with views, so each first appears as one line: the kind of record, what was asked, the headline result, and a warning when nothing was found. Click the line to open the view and again to fold it; ticked records and the page you reached are kept. The Export view always starts open, since its purpose is the download button. To have every view start open, set `VIEWS_START=open`.

Nothing is fetched in the background: a view asks ERIC for more only when you press something. The views carry no ERIC or Department of Education logo, and say "Unofficial app" in their header.

## Requirements

- Node.js 22 or later

## Install

```bash
git clone https://github.com/SMABoundless/eric-mcp-app.git
cd eric-mcp-app
npm install
npm run build
```

## Use with Claude Desktop

Add this to `claude_desktop_config.json` (on macOS: `~/Library/Application Support/Claude/`), then restart Claude Desktop:

```json
{
  "mcpServers": {
    "eric": {
      "command": "node",
      "args": ["/absolute/path/to/eric-mcp-app/dist/server/index.js"]
    }
  }
}
```

If the Python `eric-mcp-server` is also configured, remove it or give this one a different name: both define the same six tool names.

## Use with Claude Code

```bash
claude mcp add eric -- node /absolute/path/to/eric-mcp-app/dist/server/index.js
```

## Configuration

| Variable | Purpose | Default |
|---|---|---|
| `TRANSPORT` | `stdio`, or `http` | `stdio` |
| `PORT` | Port for the HTTP transport | `3000` |
| `HOST` | Address the HTTP transport listens on | `127.0.0.1` |
| `MCP_AUTH_TOKEN` | Optional secret for the HTTP transport, presented as `Authorization: Bearer <secret>` or `/mcp?key=<secret>` | none |
| `FULL_TEXT_LINKS` | Where "Find full text" links go: `libkey`, `resolver` or `off` | `libkey`, or `resolver` when `LINK_RESOLVER_URL` is set |
| `LIBKEY_LIBRARY_ID` | Your library's LibKey number, to skip LibKey's "choose your library" step | none |
| `LINK_RESOLVER_URL` | Your library's link resolver or proxy; see [Full-text links](#full-text-links) | none |
| `FULL_TEXT_LINK_NAME` | What the link's destination is called, e.g. `Example University Library` | `LibKey`, or `library link resolver` |
| `VIEWS_START` | How views first appear: `folded` to one labelled line, or `open` | `folded` |

The HTTP transport (`POST /mcp`, `GET /health`) listens on `127.0.0.1` unless `HOST` says otherwise, and sends no CORS headers. One thing changes when several people share an HTTP server: "export the most recent results" means the most recent search by anyone. Exports that name their records with `eric_ids`, which is what the views do, are unaffected.

### Full-text links

Where ERIC holds a free PDF, a record links to it. Where it does not, the record has a "Find full text" link that sends the reader to a copy through a library. It appears on result cards, and in a single record's view and text. Four settings, all optional, decide where it goes. Set them in the `env` block of your MCP client's configuration, or in the environment of the HTTP service.

| You want | Set | A record's link becomes |
|---|---|---|
| LibKey, each reader choosing their own library (the default) | nothing | `https://libkey.io/10.1177/1086296X19877208` |
| LibKey for one library | `LIBKEY_LIBRARY_ID=603` | `https://libkey.io/libraries/603/10.1177/1086296X19877208` |
| Your library's link resolver | `LINK_RESOLVER_URL=https://resolver.example.edu/openurl` | that address with an OpenURL request for the record added |
| Your library's proxy, or any other address | `LINK_RESOLVER_URL=https://ezproxy.example.edu/login?url=https://doi.org/{doi}` | the address with the record's details filled in |
| No library link | `FULL_TEXT_LINKS=off` | none; ERIC's PDF, the DOI and the publisher's link remain |

- **LibKey** is a service libraries subscribe to. With no library number, a reader picks their library the first time and LibKey remembers it in their browser. Your library's number is the one after `/libraries/` in the LibKey or BrowZine addresses your library uses; ask your library if you cannot find it. LibKey links need a DOI, and most of ERIC's reports and other grey literature have none, so those records have no LibKey link.
- **A link resolver** (Alma or Primo, SFX, 360 Link, EBSCO Full Text Finder and others) takes an [OpenURL](https://en.wikipedia.org/wiki/OpenURL). Give its base address with no placeholders, and the app adds what it knows of the record: for an article the DOI, title, journal, ISSN, year, volume, issue, first page and first author's family name; for a report, book or dissertation the title, publishing body, ISBN, year and author. A base address that already has a query, such as `...?vid=01EX:VIEW`, keeps it. A resolver can find a record by its title, so records without a DOI get a link too.
- **A template** is an address with placeholders in braces: `{doi}`, `{doi_url}` (the whole `https://doi.org/...` address, encoded for use as a query value), `{title}`, `{journal}`, `{year}`, `{author}`, `{volume}`, `{issue}`, `{page}`, `{issn}`, `{isbn}` and `{eric_id}`. A record that lacks something the template asks for gets no link.
- **The name** in `FULL_TEXT_LINK_NAME` is what readers see, as in "Full text through your library (Example University Library)".
- **`FULL_TEXT_LINKS`** is only needed to turn links off, or to use LibKey while `LINK_RESOLVER_URL` is set.

In Claude Desktop, for example:

```json
"eric": {
  "command": "node",
  "args": ["/absolute/path/to/eric-mcp-app/dist/server/index.js"],
  "env": {
    "LINK_RESOLVER_URL": "https://resolver.example.edu/openurl",
    "FULL_TEXT_LINK_NAME": "Example University Library"
  }
}
```

A setting the app cannot use (a library number that is not a number, an address that is not `http` or `https`, an unknown placeholder) is ignored, and the server says so in its log when it starts. RIS and BibTeX exports are unchanged: they carry the DOI and ERIC's PDF link, not the library link.

The setting belongs to the installation, not to each reader: everyone who uses one server gets the same kind of link. A shared HTTP server for people at different institutions is best left on the default.

### What the server keeps

Nothing is written to disk. While it runs, the server holds in memory the last page of results (for "export those", and dropped when a search fails) and up to 1,000 records it has shown (so records ticked on several pages can be exported without asking ERIC again). All are gone when the server stops.

## Development

```bash
npm test                # offline: unit tests, and end-to-end tests with ERIC replaced by canned replies
npm run typecheck:test  # type-checks the tests and scripts, which neither npm test nor the build does
npm run build           # type-checks the views against the server's output types, then builds everything
npm run test:live       # the built server against the real API; needs the network, makes about 10 requests
npm run preview         # writes dist/preview/*.html: each view with made-up data, to open in a browser
```

Preview pages take a suffix on their address: `#dark` for the dark theme, `#open` for views that start open, `#dark-open` for both. `dist/preview/all.html` stacks every view in one column, as a conversation does, which is the page for checking the folded labels.

`test/contrast.test.ts` checks every text and background colour pairing in both themes against WCAG AA.

The preview pages check layout and colour only. Links, the clipboard, downloads and tool calls from a view go through the host, so test those in Claude Desktop. Copy buttons copy by selecting the text first and use the clipboard API only as a backup, because Claude Desktop refuses the clipboard API inside a view.

### Layout

- `server/instructions.ts` is the short guide every client reads on connecting. `server/tools/` holds the tools; `server/services/` the ERIC client, the record cleaning and query building, and the RIS and BibTeX writers; `server/output-types.ts` the structured data each tool returns.
- `ui/` holds one page per view and `ui/shared/` the components and styles. `ui/shared/utils/summary.ts` writes each view's folded label; a new tool needs an entry there and in `ui/shared/components/BrandBar.tsx`. Each view is built into a single self-contained HTML file with fonts inlined, because views run in a sandboxed frame with no network.
- The look is a house style shared with sibling apps. An app sets only `--app-accent` and `--app-accent-soft` at the top of `ui/shared/styles/base.css`; this one uses plum.

### Quirks of ERIC's API that the server handles

- A refused query (bad syntax, unknown field) comes back with HTTP status 200 and an error in the body.
- `e_fulltextauth` is `1` or `0`, not `T` or `F`; `peerreviewed` is `T` or `F`.
- Text carries HTML entities (`&apos;`), and `issn`, `isbn` and `language` are lists with labels such as `ISSN-`.
- Volume, issue and pages exist only inside the `sourceid` text (`v51 n4 p420-443 Dec 2019`).
- Records with full text have a PDF whether their number starts `ED` or `EJ`.

## Citing

To cite the app, use the DOI [10.5281/zenodo.25474351](https://doi.org/10.5281/zenodo.25474351), which always resolves to the latest release; each release on [Zenodo](https://doi.org/10.5281/zenodo.25474351) also has a DOI of its own. GitHub's "Cite this repository" button gives the same record from [CITATION.cff](CITATION.cff).

## License

MIT. The bundled fonts (Fraunces, Inter, JetBrains Mono) are under the SIL Open Font License; see `ui/shared/fonts/`.
