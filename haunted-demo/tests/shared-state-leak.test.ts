import { describe, expect, it } from "vitest";
import { sharedCart } from "../src/cart.js";

describe("shared cart", () => {
  it("adds a seat", () => {
    sharedCart.add({ sku: "standard", qty: 2, unitPrice: 40 });
    expect(sharedCart.count()).toBe(2);
  });

  // Fails if the test above ran first: the singleton is never reset.
  it("starts empty", () => {
    expect(sharedCart.count()).toBe(0);
  });
});