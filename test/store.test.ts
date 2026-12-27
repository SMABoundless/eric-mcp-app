import { test } from "node:test";
import assert from "node:assert/strict";
import { SEEN_MAX_RECORDS } from "../server/constants.js";
import { clearStore, forgetList, keptCount, lastSearchResults, remember } from "../server/services/store.js";

test("the most recent page replaces the one before, and both stay available by ID", () => {
  clearStore();
  remember([{ id: "EJ1" }, { id: "EJ2" }]);
  remember([{ id: "ED3" }]);
  assert.deepEqual(lastSearchResults().map(d => d.id), ["ED3"]);
  assert.equal(keptCount(), 3);
});

test("forgetting the most recent page leaves the records known by ID", () => {
  clearStore();
  remember([{ id: "EJ1" }, { id: "EJ2" }]);
  forgetList();
  assert.deepEqual(lastSearchResults(), []);
  assert.equal(keptCount(), 2);
});

test("only a bounded number of records is held, the oldest dropped first", () => {
  clearStore();
  remember(Array.from({ length: SEEN_MAX_RECORDS }, (_, i) => ({ id: `EJ${i}` })));
  remember([{ id: "EJ0" }]); // seen again, so now the newest
  remember([{ id: "ED-new" }]);
  assert.equal(keptCount(), SEEN_MAX_RECORDS);
  clearStore();
  assert.equal(keptCount(), 0);
  assert.deepEqual(lastSearchResults(), []);
});
