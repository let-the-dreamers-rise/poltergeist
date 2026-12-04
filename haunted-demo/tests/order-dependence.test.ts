import { describe, expect, it } from "vitest";
import { loadCatalog, priceOf } from "../src/catalog.js";

describe("catalog", () => {
  it("loads the catalog", () => {
    loadCatalog();
    expect(priceOf("standard")).toBe(40);
  });

  // Only passes if the test above ran first.
  it("prices a vip seat", () => {
    expect(priceOf("vip")).toBe(120);
  });
});