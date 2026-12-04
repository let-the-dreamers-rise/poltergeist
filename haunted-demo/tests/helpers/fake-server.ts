// In-process stand-in for the availability service. Latency varies per call.
export function fakeFetch(maxLatencyMs = 50): typeof fetch {
  return async () => {
    await new Promise((r) => setTimeout(r, Math.random() * maxLatencyMs));
    return new Response(JSON.stringify({ seats: 12 }));
  };
}