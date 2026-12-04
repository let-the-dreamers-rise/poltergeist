import { expect, it } from "vitest";
import { checkout } from "../src/checkout.js";

it("captures payment before sending the receipt", async () => {
  const { events } = await checkout();
  expect(events).toEqual(["payment-captured", "receipt-sent"]);
});