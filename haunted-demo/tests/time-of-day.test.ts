import { expect, it } from "vitest";
import { nextSlot } from "../src/slots.js";

it("offers a valid next slot", () => {
  const hour = Number(nextSlot().split(":")[0]);
  expect(hour).toBeLessThan(24); // breaks at 23:xx, when the label is "24:00"
});