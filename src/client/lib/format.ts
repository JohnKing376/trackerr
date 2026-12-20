const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2027-01-10" → "Jan 10" */
export function shortDate(day: string | null | undefined): string {
  if (!day) return "";
  const [, m, d] = day.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}
/** "2027-01-10" → "Sun, Jan 10" */
export function longDate(day: string): string {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  return `${DOW[dow]}, ${shortDate(day)}`;
}
export function weekdayName(day: string): string {
  return DOW[new Date(`${day}T00:00:00Z`).getUTCDay()];
}
export function relativeTime(iso: string | number | Date): string {
  const t = new Date(iso).getTime();
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  const d = new Date(t);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}
export function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
export function firstName(name: string): string {
  return name.split(" ")[0];
}
export function plural(n: number, one: string, many = one + "s"): string {
  return `${n} ${n === 1 ? one : many}`;
}
export function daysLeftLabel(n: number): string {
  if (n < 0) return "Overdue";
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  return `${n} days left`;
}
