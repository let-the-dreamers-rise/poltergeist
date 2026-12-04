// Seat catalog, loaded lazily into module state.
let prices: Map<string, number> | null = null;

export function loadCatalog(): void {
  prices = new Map([["standard", 40], ["vip", 120]]);
}

export function priceOf(sku: string): number {
  if (!prices) throw new Error("catalog not loaded");
  const price = prices.get(sku);
  if (price === undefined) throw new Error(`unknown sku ${sku}`);
  return price;
}