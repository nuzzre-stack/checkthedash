// Unit tests for the small pure helpers. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext, isPublicPath } from "../lib/paths.ts";
import { trialDaysLeft } from "../lib/trial.ts";

test("safeNext keeps paths inside the app", () => {
  assert.equal(safeNext("/home"), "/home");
  assert.equal(safeNext("/two-step?next=/home"), "/two-step?next=/home");
});

test("safeNext refuses other sites and odd input", () => {
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "home", "", null, undefined, 42, "/a\nb"]) {
    assert.equal(safeNext(bad), "/home", String(bad));
  }
});

test("isPublicPath", () => {
  assert.ok(isPublicPath("/sign-in"));
  assert.ok(isPublicPath("/auth/confirm"));
  assert.ok(!isPublicPath("/sign-in-elsewhere"));
  assert.ok(!isPublicPath("/home"));
  assert.ok(!isPublicPath("/"));
});

test("trialDaysLeft", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  assert.equal(trialDaysLeft("2027-01-05T12:00:00Z", now), 30);
  assert.equal(trialDaysLeft("2026-12-06T13:00:00Z", now), 1);
  assert.equal(trialDaysLeft("2026-12-01T00:00:00Z", now), 0);
});
