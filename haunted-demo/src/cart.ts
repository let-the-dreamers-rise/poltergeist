export interface Line { sku: string; qty: number; unitPrice: number }

export class Cart {
  private lines: Line[] = [];
  add(line: Line): void { this.lines.push(line); }
  count(): number { return this.lines.reduce((n, l) => n + l.qty, 0); }
  total(): number { return this.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0); }
}

// Process-wide cart used by the web handlers. Nothing ever resets it.
export const sharedCart = new Cart();