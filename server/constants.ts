export const SERVER_NAME = "eric-mcp-app";
export const SERVER_VERSION = "0.1.0";

/** ERIC's public API. No key is needed. */
export const API_URL = "https://api.ies.ed.gov/eric/";

/** Most records one search page holds */
export const MAX_RESULTS = 200;

/** Most records sampled when counting the descriptors used for a topic */
export const MAX_SAMPLE = 2000;

/** The first year ERIC covers */
export const FIRST_YEAR = 1966;

/** How long one request to ERIC may take */
export const REQUEST_TIMEOUT_MS = 30_000;

/** Fields asked for in a list of results */
export const LIST_FIELDS = [
  "id", "title", "author", "source", "sourceid", "publicationdateyear", "description",
  "subject", "peerreviewed", "publicationtype", "educationlevel",
  "e_fulltextauth", "issn", "isbn", "url", "language", "institution",
  "sponsor", "identifiersgeo",
];

/** Fields asked for when one record is retrieved */
export const ALL_FIELDS = [
  ...LIST_FIELDS,
  "abstractor", "audience", "authorxlink", "e_datemodified", "e_yearadded",
  "identifierslaw", "identifierstest", "iescited", "iesfunded",
  "iesgrantcontractnum", "iesgrantcontractnumxlink", "ieslinkpublication",
  "ieslinkwwcreviewguide", "ieswwcreviewed", "publisher",
];

export const SEARCH_TYPES = ["keyword", "title", "author", "subject", "source", "advanced"] as const;

/** Most records one export holds when the records are named by ID. The views' selection limit is the same number. */
export const EXPORT_MAX_RECORDS = 200;

/** Records are kept in memory so they can be exported without asking ERIC again: this many at most. */
export const SEEN_MAX_RECORDS = 1000;

/** An ERIC accession number: EJ for journal articles, ED for everything else */
export const ERIC_ID_PATTERN = /^E[DJ]\d+$/;
