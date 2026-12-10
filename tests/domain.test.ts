import test from "node:test";
import assert from "node:assert/strict";
import { grade, credit, allowed, csvCell, safeLink } from "../src/rules.ts";
test("80% thresholds use exact ratios before display rounding", () => {
  assert.deepEqual(grade(1, 2, 80), { score: 50, passed: false });
  assert.equal(grade(2, 2, 80).passed, true);
  assert.equal(grade(15, 20, 80).passed, false);
  assert.equal(grade(16, 20, 80).passed, true);
  assert.throws(() => grade(0, 0, 80));
});
test("engagement extends a continuous prefix at a bounded rate", () => {
  assert.equal(credit(0, 60, 1, 60), 0);
  assert.equal(credit(4, 2, 4, 60), 4);
  assert.equal(credit(10, 14, 4, 60), 14);
  assert.equal(credit(0, 60, 3600, 60), 0);
});
test("permissions are explicit and non-hierarchical", () => {
  assert.equal(allowed([], "report"), false);
  assert.equal(allowed(["system"], "report"), false);
  assert.equal(allowed(["auditor"], "train"), false);
  assert.equal(allowed(["editor"], "publish"), false);
  assert.equal(allowed(["trainer"], "train"), true);
});
test("CSV fields preserve quoting and neutralize formula prefixes", () => {
  assert.equal(csvCell("  =SUM(1)"), '"\'  =SUM(1)"');
  assert.equal(csvCell('A"B'), '"A""B"');
});
test("external references require an exact approved HTTPS hostname", () => {
  assert.equal(
    safeLink("https://docs.example.org/guide", ["docs.example.org"]),
    "https://docs.example.org/guide",
  );
  assert.throws(() =>
    safeLink("http://docs.example.org", ["docs.example.org"]),
  );
  assert.throws(() =>
    safeLink("https://other.example.org", ["docs.example.org"]),
  );
});
