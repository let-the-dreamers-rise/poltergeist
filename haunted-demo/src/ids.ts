// Short, human-friendly booking reference.
export function newBookingId(): string {
  return "BK-" + Math.floor(Math.random() * 1000).toString().padStart(3, "0");
}