import { describe, expect, it } from "vitest";
import { Cart } from "../src/cart.js";

describe("stable controls", () => {
  it("totals a fresh cart", () => {
    const cart = new Cart();
    cart.add({ sku: "standard", qty: 2, unitPrice: 40 });
    cart.add({ sku: "vip", qty: 1, unitPrice: 120 });
    expect(cart.total()).toBe(200);
  });

  it("counts seats in a fresh cart", () => {
    const cart = new Cart();
    cart.add({ sku: "vip", qty: 3, unitPrice: 120 });
    expect(cart.count()).toBe(3);
  });

  it("formats booking ids", async () => {
    const { newBookingId } = await import("../src/ids.js");
    expect(newBookingId()).toMatch(/^BK-\d{3}$/);
  });

  it("formats slot labels", async () => {
    const { nextSlot } = await import("../src/slots.js");
    expect(nextSlot(new Date(2025, 0, 15, 9, 30))).toBe("10:00");
  });

  it("rejects unknown skus with a loaded catalog", async () => {
    const { loadCatalog, priceOf } = await import("../src/catalog.js");
    loadCatalog();
    expect(() => priceOf("balcony")).toThrow("unknown sku");
  });
});