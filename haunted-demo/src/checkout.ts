export interface Result { events: string[] }

// Payment capture takes a variable time (simulated gateway). The receipt
// is sent after a fixed 10ms, on the assumption that payment is done by then.
export function checkout(): Promise<Result> {
  const events: string[] = [];
  const capture = new Promise<void>((resolve) =>
    setTimeout(() => { events.push("payment-captured"); resolve(); }, 5 + Math.random() * 6));
  const receipt = new Promise<void>((resolve) =>
    setTimeout(() => { events.push("receipt-sent"); resolve(); }, 10));
  return Promise.all([capture, receipt]).then(() => ({ events }));
}