// Seat availability client with a request timeout.
export async function fetchAvailability(url: string, timeoutMs = 42): Promise<{ seats: number }> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), timeoutMs));
  const res = await Promise.race([fetch(url), timeout]);
  return (await res.json()) as { seats: number };
}