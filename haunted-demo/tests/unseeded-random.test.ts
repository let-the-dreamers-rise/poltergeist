import { expect, it } from "vitest";
import { newBookingId } from "../src/ids.js";

it("gives 20 bookings unique ids", () => {
  const ids = new Set(Array.from({ length: 20 }, newBookingId));
  expect(ids.size).toBe(20); // birthday collision in a 1000-id space
});