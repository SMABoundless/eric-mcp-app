import { test } from "node:test";
import assert from "node:assert/strict";
import { copyText } from "../ui/shared/utils/copy.js";

test("copying by selection is tried first and is enough on its own", async () => {
  let modern = 0;
  const ok = await copyText("EJ1000001", { bySelection: () => true, byClipboard: async () => { modern++; } });
  assert.equal(ok, true);
  assert.equal(modern, 0);
});

test("the modern clipboard is used when copying by selection is refused or throws", async () => {
  const seen: string[] = [];
  const byClipboard = async (t: string) => { seen.push(t); };
  assert.equal(await copyText("EJ1000002", { bySelection: () => false, byClipboard }), true);
  assert.equal(await copyText("EJ1000003", { bySelection: () => { throw new Error("blocked"); }, byClipboard }), true);
  assert.deepEqual(seen, ["EJ1000002", "EJ1000003"]);
});

test("the copy reports failure when both routes fail", async () => {
  const blocked = async () => { throw new Error("NotAllowedError"); };
  assert.equal(await copyText("EJ1000004", { bySelection: () => false, byClipboard: blocked }), false);
  assert.equal(await copyText("EJ1000005", { bySelection: () => false }), false);
});
