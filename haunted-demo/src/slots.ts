// Label for the next bookable hour, e.g. "14:00".
export function nextSlot(now: Date = new Date()): string {
  const hour = now.getHours() + 1;
  return `${String(hour).padStart(2, "0")}:00`;
}