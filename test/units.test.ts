import { test } from "node:test";
import assert from "node:assert/strict";
import { authorClause, buildQuery, decodeEntities, doiOf, items, parseCitation, pdfUrl, quote, recordText, serialNumbers, toDetail, toRecord, yearFilter } from "../server/services/records.js";
import { bibtexEscape, bibtexKeys, bibtexVerbatim, docTypes, docsToBibtex, docsToRis } from "../server/services/export.js";
import { shortType, formatAuthors, formatSource } from "../ui/shared/utils/format.js";
import { article, report } from "./helpers/harness.js";

test("HTML entities in ERIC's text are decoded", () => {
  assert.equal(decodeEntities("Students&apos; &quot;views&quot; &amp; more &#233; &#xe9; &unknown;"), "Students' \"views\" & more é é &unknown;");
});

test("a field is read as a clean list whether ERIC sends a list or one value", () => {
  assert.deepEqual(items(["a ", "", null, "b"]), ["a", "b"]);
  assert.deepEqual(items("one"), ["one"]);
  assert.deepEqual(items(2019), ["2019"]);
  assert.deepEqual(items(undefined), []);
});

test("a keyword query alone is sent as typed, and field searches are quoted phrases", () => {
  assert.equal(buildQuery(" flipped classroom ", "keyword"), "flipped classroom");
  assert.equal(buildQuery("Blended Learning", "subject"), 'subject:"Blended Learning"');
  assert.equal(buildQuery('say "hi"', "title"), 'title:"say \\"hi\\""');
  assert.equal(quote("a\\b"), '"a\\\\b"');
});

test("an author's name is asked for in a form that matches both ways ERIC writes it", () => {
  // Given name first, with as many words of slack as the name has words
  assert.equal(authorClause("Garcia, Antero"), 'author:"Antero Garcia"~2');
  assert.equal(authorClause("Antero Garcia"), 'author:"Antero Garcia"~2');
  assert.equal(authorClause("Justice, Laura M."), 'author:"Laura M. Justice"~3');
  assert.equal(authorClause("von der Embse, Nathaniel"), 'author:"Nathaniel von der Embse"~4');
  // ERIC's index reads a hyphenated name as two words
  assert.equal(authorClause("Emrey-Arras, Melissa"), 'author:"Melissa Emrey-Arras"~3');
  // A role mark or suffix copied from a record is not part of the search
  assert.equal(authorClause("Banta, Trudy W., Ed."), 'author:"Trudy W. Banta"~3');
  assert.equal(authorClause("Cookson, Peter W., Jr."), 'author:"Peter W. Cookson"~3');
  // One word, or an organisation: as typed
  assert.equal(authorClause("Loewenstein"), 'author:"Loewenstein"');
  assert.equal(authorClause("National Center for Education Statistics"), 'author:"National Center for Education Statistics"');
  assert.equal(authorClause('Kate O"Brien'), 'author:"Kate O\\"Brien"~3');
  // eric_search with search_type author asks the same way
  assert.equal(buildQuery(" Garcia, Antero ", "author"), 'author:"Antero Garcia"~2');
  assert.equal(buildQuery("Antero Garcia", "author", { peer_reviewed: true }), 'author:"Antero Garcia"~2 AND peerreviewed:T');
});

test("filters are joined outside brackets, so an OR in the query cannot swallow them", () => {
  assert.equal(
    buildQuery("cats OR dogs", "keyword", { peer_reviewed: true, full_text_only: true, education_level: "Higher Education" }),
    '(cats OR dogs) AND peerreviewed:T AND e_fulltextauth:1 AND educationlevel:"Higher Education"'
  );
  assert.equal(buildQuery("Smith", "author", { peer_reviewed: true }), 'author:"Smith" AND peerreviewed:T');
});

test("the full-text filter is the number ERIC expects, not T", () => {
  assert.match(buildQuery("x", "keyword", { full_text_only: true }), /e_fulltextauth:1$/);
});

test("years become a range, open at either end", () => {
  assert.equal(yearFilter("2020", "2022"), "publicationdateyear:[2020 TO 2022]");
  assert.equal(yearFilter("2020", null), "publicationdateyear:[2020 TO *]");
  assert.equal(yearFilter(null, "1999"), "publicationdateyear:[1966 TO 1999]");
  assert.equal(yearFilter("2021", "2021"), "publicationdateyear:2021");
  assert.equal(yearFilter(null, null), null);
  assert.throws(() => yearFilter("2022", "2020"), /later than/);
});

test("volume, issue and pages are read from ERIC's citation text", () => {
  assert.deepEqual(parseCitation("v51 n4 p420-443 Dec 2019"), { volume: "51", issue: "4", startPage: "420", endPage: "443" });
  assert.deepEqual(parseCitation("v20 n1 Article 15 2025"), { volume: "20", issue: "1", startPage: "15" });
  assert.deepEqual(parseCitation("v59 n1 e1501 2025"), { volume: "59", issue: "1", startPage: "e1501" });
  assert.deepEqual(parseCitation("v10 Article 33 2025"), { volume: "10", startPage: "33" });
  assert.deepEqual(parseCitation("v11 n1 Jan 2014"), { volume: "11", issue: "1" });
  assert.deepEqual(parseCitation("v18 n3-4 p331-353 2023"), { volume: "18", issue: "3-4", startPage: "331", endPage: "353" });
  assert.deepEqual(parseCitation("Ph.D. Dissertation, East Tennessee State University"), {});
  assert.deepEqual(parseCitation(""), {});
});

test("DOIs, serial numbers and the PDF link are read from the record", () => {
  assert.equal(doiOf(article()), "10.1177/1086296X19877208");
  assert.equal(doiOf({ url: "https://example.org/report.pdf" }), null);
  assert.deepEqual(serialNumbers(["ISSN-1086-296X", "EISSN-2773-2339", "979-8-3421-4568-8"]), ["1086-296X", "2773-2339", "979-8-3421-4568-8"]);
  assert.equal(pdfUrl(article()), "https://files.eric.ed.gov/fulltext/EJ1234567.pdf");
  assert.equal(pdfUrl(article({ id: "ED1", e_fulltextauth: 1 })), "https://files.eric.ed.gov/fulltext/ED1.pdf");
  assert.equal(pdfUrl(report()), null);
});

test("a record for the views carries clean, typed fields", () => {
  const r = toRecord(article());
  assert.equal(r.title, "Students' Civic Writing");
  assert.equal(r.year, "2019");
  assert.deepEqual([r.volume, r.issue, r.pages], ["51", "4", "420-443"]);
  assert.equal(r.peer_reviewed, true);
  assert.deepEqual(r.issn, ["1086-296X"]);
  assert.equal(r.abstract, "An abstract with 50% & more.");
  assert.equal(r.eric_url, "https://eric.ed.gov/?id=EJ1234567");
  const plain = toRecord(report());
  assert.deepEqual([plain.peer_reviewed, plain.pdf_url, plain.doi, plain.volume, plain.abstract], [false, null, null, null, null]);
});

test("the full record drops ERIC's stray quote marks and pairs grants with their links", () => {
  const d = toDetail(article({
    authorxlink: ["https://orcid.org/0000-0003-2302-7989", '"'],
    iesfunded: "Y", ieswwcreviewed: "Y", ieslinkwwcreviewguide: "https://ies.ed.gov/ncee/WWC/Study/95227",
    iesgrantcontractnum: ["R305A180224", "R305B1"], iesgrantcontractnumxlink: ["https://ies.ed.gov/funding/grantsearch/details.asp?ID=2194"],
    audience: ["Policymakers"], e_yearadded: 2019,
  }));
  assert.deepEqual(d.author_links, ["https://orcid.org/0000-0003-2302-7989"]);
  assert.deepEqual([d.ies_funded, d.wwc_reviewed, d.wwc_url], [true, true, "https://ies.ed.gov/ncee/WWC/Study/95227"]);
  assert.deepEqual(d.grants, [{ number: "R305A180224", url: "https://ies.ed.gov/funding/grantsearch/details.asp?ID=2194" }, { number: "R305B1", url: null }]);
  assert.equal(d.year_added, "2019");
  const none = toDetail(report());
  assert.deepEqual([none.ies_funded, none.wwc_reviewed, none.wwc_url, none.grants.length], [false, false, null, 0]);
});

test("the text for the model shows lists as text, and languages only when not English", () => {
  const text = recordText(article(), true);
  assert.match(text, /^\*\*Students' Civic Writing\*\*/);
  assert.match(text, /Source: Journal of Literacy Research, v51 n4 p420-443 Dec 2019/);
  assert.match(text, /Type: Peer-Reviewed \| Full Text on ERIC \| Journal Articles; Reports - Research/);
  assert.match(text, /ISSN: 1086-296X/);
  assert.match(text, /Full Text: https:\/\/files\.eric\.ed\.gov\/fulltext\/EJ1234567\.pdf/);
  assert.match(text, /Abstract: An abstract with 50% & more\./);
  assert.match(text, /Descriptors: Critical Literacy; Civics/);
  assert.ok(!text.includes("Language:") && !text.includes("["));
  const other = recordText(report());
  assert.match(other, /Language: Spanish/);
  assert.match(other, /Source: Western Interstate Commission for Higher Education, 2022/);
  assert.ok(!other.includes("Full Text") && !other.includes("Abstract"));
});

test("publication types map to RIS and BibTeX types, journal articles first", () => {
  assert.deepEqual(docTypes(article()), ["JOUR", "article"]);
  assert.deepEqual(docTypes(report()), ["RPRT", "techreport"]);
  assert.deepEqual(docTypes({ publicationtype: ["Dissertations/Theses - Doctoral Dissertations"] }), ["THES", "phdthesis"]);
  assert.deepEqual(docTypes({ publicationtype: ["Dissertations/Theses - Masters Theses"] }), ["THES", "mastersthesis"]);
  assert.deepEqual(docTypes({ publicationtype: ["Books", "Reports - Research"] }), ["BOOK", "book"]);
  assert.deepEqual(docTypes({ publicationtype: ["Speeches/Meeting Papers"] }), ["CONF", "inproceedings"]);
  assert.deepEqual(docTypes({ publicationtype: ["Opinion Papers"] }), ["GEN", "misc"]);
  assert.deepEqual(docTypes({}), ["GEN", "misc"]);
});

test("RIS carries the citation, identifiers, descriptors and the PDF link", () => {
  const lines = docsToRis([article()]).split("\n");
  for (const line of [
    "TY  - JOUR", "TI  - Students' Civic Writing", "AU  - Kalir, Jeremiah H.", "AU  - Garcia, Antero", "PY  - 2019",
    "JO  - Journal of Literacy Research", "VL  - 51", "IS  - 4", "SP  - 420", "EP  - 443", "AB  - An abstract with 50% & more.",
    "KW  - Civics", "SN  - 1086-296X", "LA  - English", "DO  - 10.1177/1086296X19877208",
    "UR  - https://eric.ed.gov/?id=EJ1234567", "L1  - https://files.eric.ed.gov/fulltext/EJ1234567.pdf", "AN  - EJ1234567", "DB  - ERIC",
  ]) assert.ok(lines.includes(line), `has "${line}"`);
  assert.equal(lines[0], "TY  - JOUR");
  assert.equal(lines.at(-1), "ER  - ");

  const both = docsToRis([article({ description: "Line one.\nLine two." }), report()], false);
  assert.ok(!both.includes("AB  -"), "abstracts are left out when not wanted");
  assert.match(both, /ER  - \n\nTY  - RPRT/);
  assert.match(both, /PB  - Western Interstate Commission for Higher Education/);
  assert.match(both, /SN  - 979-8-3421-4568-8/);
  assert.match(both, /AU  - Bransberger, Peace\n/, "a name ERIC gives without a comma gets one");
  assert.ok(!docsToRis([report()]).includes("L1  -"));
  assert.match(docsToRis([article({ description: "Line one.\nLine two." })]), /AB  - Line one\. Line two\./);
  assert.equal(docsToRis([]), "");
});

test("BibTeX uses the ERIC number as the key and escapes special characters", () => {
  const bib = docsToBibtex([article(), report()]);
  assert.match(bib, /^@article\{EJ1234567,/);
  assert.match(bib, /  author = \{Kalir, Jeremiah H\. and Garcia, Antero\},/);
  assert.match(bib, /  journal = \{Journal of Literacy Research\},/);
  assert.match(bib, /  volume = \{51\},\n  number = \{4\},\n  pages = \{420--443\},/);
  assert.match(bib, /  abstract = \{An abstract with 50\\% \\& more\.\},/);
  assert.match(bib, /  issn = \{1086-296X\},/);
  assert.match(bib, /  doi = \{10\.1177\/1086296X19877208\},/);
  assert.match(bib, /@techreport\{ED659173,/);
  assert.match(bib, /  institution = \{Western Interstate Commission for Higher Education\},/);
  assert.match(bib, /  url = \{https:\/\/eric\.ed\.gov\/\?id=ED659173\},/);
  assert.ok(!docsToBibtex([article()], false).includes("abstract ="));
  assert.equal(bibtexEscape("50% of A_B & {C}"), "50\\% of A\\_B \\& \\{C\\}");
  assert.match(bib, /  author = \{Bransberger, Peace\},/);
});

const tagged = (ris: string, tag: string): string[] => ris.split("\n").filter(l => l.startsWith(`${tag}  - `)).map(l => l.slice(6));

test("names are exported family name first, whichever way ERIC wrote them", () => {
  const doc = article({ author: ["Jacqueline M. Nowicki", "Nathaniel von der Embse", "Cookson, Peter W., Jr.", "Joe Lee Lott Jr.", "Wasis", "And Others"] });
  assert.deepEqual(tagged(docsToRis([doc]), "AU"), [
    "Nowicki, Jacqueline M.", "von der Embse, Nathaniel", "Cookson, Peter W., Jr.", "Lott, Joe Lee, Jr.", "Wasis",
  ]);
  assert.match(
    docsToBibtex([doc]),
    /  author = \{Nowicki, Jacqueline M\. and von der Embse, Nathaniel and Cookson, Jr\., Peter W\. and Lott, Jr\., Joe Lee and Wasis and others\},/
  );
});

test("an organisation is kept whole, and braced in BibTeX so it is not split at its \"and\"", () => {
  const doc = report({ author: ["Board on Children Youth and Families, Contributor", "Smith & Jones Research Group"] });
  assert.deepEqual(tagged(docsToRis([doc]), "AU"), ["Board on Children Youth and Families", "Smith & Jones Research Group"]);
  assert.match(docsToBibtex([doc]), /  author = \{\{Board on Children Youth and Families\} and \{Smith \\& Jones Research Group\}\},/);
});

test("editors are exported as editors, in the place each kind of record has for them", () => {
  const books = { publicationtype: ["Books"] };
  // A book with editors only is an edited book, whose AU is its editor
  const edited = report({ ...books, author: ["Banta, Trudy W., Ed.", "Rebekah Hutton, Editor"] });
  assert.match(docsToRis([edited]), /^TY  - EDBOOK\n/);
  assert.deepEqual(tagged(docsToRis([edited]), "AU"), ["Banta, Trudy W.", "Hutton, Rebekah"]);
  assert.match(docsToBibtex([edited]), /^@book\{ED659173,\n  editor = \{Banta, Trudy W\. and Hutton, Rebekah\},\n  title/);
  // A book with authors too keeps them in AU; A3 is a book's editor, A2 its series editor
  const both = report({ ...books, author: ["Christine E. Sleeter", "Clara Pracana Ed."] });
  const ris = docsToRis([both]);
  assert.match(ris, /^TY  - BOOK\n/);
  assert.deepEqual([tagged(ris, "AU"), tagged(ris, "A3"), tagged(ris, "A2")], [["Sleeter, Christine E."], ["Pracana, Clara"], []]);
  assert.match(docsToBibtex([both]), /  author = \{Sleeter, Christine E\.\},\n  editor = \{Pracana, Clara\},/);
  // Anything else: A2
  const proceedings = report({ publicationtype: ["Collected Works - Proceedings"], author: ["Mack Shelley Ed.", "And Others"] });
  assert.match(docsToRis([proceedings]), /^TY  - CONF\n/);
  assert.deepEqual([tagged(docsToRis([proceedings]), "AU"), tagged(docsToRis([proceedings]), "A2")], [[], ["Shelley, Mack"]]);
  assert.match(docsToBibtex([proceedings]), /  editor = \{Shelley, Mack and others\},/);
  // No mark is left in any name
  assert.ok(!/Ed\.|Editor|Others/.test(docsToRis([edited, both, proceedings]).replace(/^(?!AU|A2|A3).*$/gm, "")));
});

test("a brace without its partner cannot break the BibTeX file", () => {
  assert.equal(bibtexEscape("evidence {Ministry, 2004) shows"), "evidence \\textbraceleft{}Ministry, 2004) shows");
  assert.equal(bibtexEscape("a } b { c"), "a \\textbraceright{} b \\textbraceleft{} c");
  assert.equal(bibtexEscape("{a {b} c"), "\\textbraceleft{}a \\{b\\} c");
  const bib = docsToBibtex([article({ description: "Best-evidence {Ministry of Education, 2004) suggests." }), report()]);
  const depth = [...bib].reduce((d, c) => d + (c === "{" ? 1 : c === "}" ? -1 : 0), 0);
  assert.equal(depth, 0, "every brace in the file has its partner");
});

test("a DOI or an address is written as it stands, except a brace without its partner", () => {
  // LaTeX packages read these fields as they are, so "_", "%", "#" and "&" must not gain a backslash
  assert.equal(bibtexVerbatim("10.1007/978-3-030-12345-6_7"), "10.1007/978-3-030-12345-6_7");
  assert.equal(bibtexVerbatim("https://example.org/a_b?x=1&y=50%25#top"), "https://example.org/a_b?x=1&y=50%25#top");
  assert.equal(bibtexVerbatim("10.1000/a{b}c"), "10.1000/a{b}c");
  // BibTeX counts the braces all the same; one with no partner is written the way a web address writes it
  assert.equal(bibtexVerbatim("10.1000/a{b"), "10.1000/a%7Bb");
  assert.equal(bibtexVerbatim("10.1000/a}b{c"), "10.1000/a%7Db%7Bc");
  const bib = docsToBibtex([article({ url: "http://dx.doi.org/10.1000/a{b_c" }), report({ url: "https://example.org/x}y_z" })]);
  let depth = 0;
  const paired = [...bib].every(c => (c === "{" ? ++depth : c === "}" ? --depth : depth) >= 0) && depth === 0;
  assert.ok(paired, "every brace in the file has its partner");
  assert.ok(bib.includes("  doi = {10.1000/a%7Bb_c},"));
  assert.ok(bib.includes("  url = {http://dx.doi.org/10.1000/a%7Bb_c},"));
  assert.ok(bib.includes("  url = {https://example.org/x%7Dy_z},"));
});

test("a BibTeX key holds only letters and digits, and no two are the same", () => {
  // Nothing from the ERIC number that could end the key early or unbalance the entry
  assert.deepEqual(bibtexKeys([article({ id: "EJ12,34}5 {67" }), report({ id: " ,{}%#\\ " }), report({ id: undefined })]), ["EJ1234567", "eric", "erica"]);
  // The same key twice would make BibTeX drop the second reference
  assert.deepEqual(bibtexKeys([article(), article({ id: "ej1234567" }), article({ id: "EJ1234567," }), report()]), ["EJ1234567", "ej1234567a", "EJ1234567b", "ED659173"]);
  const bib = docsToBibtex([article({ id: "EJ1234567,}" }), article(), report()]);
  assert.deepEqual([...bib.matchAll(/^@\w+\{(.*),$/gm)].map(m => m[1]), ["EJ1234567", "EJ1234567a", "ED659173"]);
  let depth = 0;
  const paired = [...bib].every(c => (c === "{" ? ++depth : c === "}" ? --depth : depth) >= 0) && depth === 0;
  assert.ok(paired, "every brace in the file has its partner");
});

test("the views' formatting helpers", () => {
  assert.equal(formatAuthors({ authors: [] }), "No author listed");
  assert.equal(formatAuthors({ authors: ["A, B", "C, D"] }), "A, B; C, D");
  assert.equal(formatAuthors({ authors: ["A", "B", "C", "D"] }), "A; B; C; et al.");
  assert.equal(formatSource({ source: "J", volume: "12", issue: "3", pages: "1-9" }), "J, 12(3), 1-9");
  assert.equal(formatSource({ source: "Some Institute", volume: null, issue: null, pages: null }), "Some Institute");
  assert.equal(shortType("Journal Articles"), "Journal article");
  assert.equal(shortType("Reports - Research"), "Research report");
  assert.equal(shortType("Dissertations/Theses - Doctoral Dissertations"), "Doctoral Dissertations");
  assert.equal(shortType("Books"), "Books");
});
