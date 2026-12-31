/** `YYYY-MM-DD HH:MM` in local time; empty string when the value isn't a valid time. */
export function formatEdited(at: number): string {
  const date = new Date(at);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const pad = (n: number) => String(n).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
