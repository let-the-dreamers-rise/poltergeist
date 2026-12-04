import { afterEach, expect, it, vi } from "vitest";
import { fetchAvailability } from "../src/api.js";
import { fakeFetch } from "./helpers/fake-server.js";

afterEach(() => vi.unstubAllGlobals());

it("reads seat availability", async () => {
  vi.stubGlobal("fetch", fakeFetch());
  // Assumes the service always answers within the 42ms client timeout.
  await expect(fetchAvailability("http://fake/seats")).resolves.toEqual({ seats: 12 });
});