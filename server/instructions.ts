// What every client reads on connecting. Kept short, as it costs context in
// every conversation; the detail is in each tool's description.

import { EXPORT_MAX_RECORDS, FIRST_YEAR, MAX_RESULTS } from "./constants.js";

export const INSTRUCTIONS = `ERIC is the US Department of Education's index of education research, from ${FIRST_YEAR} on: journal articles (ERIC numbers starting EJ) and reports, conference papers, dissertations and other grey literature (ED). It is free and needs no key.
Find records: eric_search. A keyword search matches records with ANY of the words, so quote a phrase and join terms with AND to require them. search_type title, author, subject or source says where the query is matched; advanced takes ERIC's own syntax, e.g. subject:"Blended Learning" AND author:"Smith". peer_reviewed, full_text_only, year_from, year_to and education_level filter. Up to ${MAX_RESULTS} results a call; start pages on. Results come in ERIC's relevance order; there is no other.
Controlled vocabulary: eric_thesaurus_search counts the descriptors on a sample of records about a topic. Search again with one of them and search_type subject for a precise result.
By author: eric_author_search, with the name in either order ("Kashdan, Todd" or "Todd Kashdan"). ERIC has no author identifiers, so a common name matches several people.
One record: eric_get_record, by ERIC number, for the abstract, descriptors, sponsors and any What Works Clearinghouse review.
Files: eric_export_ris and eric_export_bibtex export the latest results, or up to ${EXPORT_MAX_RECORDS} records by ERIC number.
Full text: a record links to the PDF where ERIC holds one. Otherwise it links to the publisher and, where the installation allows, to a copy through the user's library.`;
