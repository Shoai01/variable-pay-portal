/**
 * Calendar-date helpers working on "YYYY-MM-DD" strings.
 * All arithmetic goes through UTC so daylight saving or the browser time zone
 * can never shift a calendar date.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseISODate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
}

export function toISODate(year, month, day) {
  return [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

function toUtcMs(iso) {
  const { year, month, day } = parseISODate(iso);
  return Date.UTC(year, month - 1, day);
}

export function addDays(iso, days) {
  const d = new Date(toUtcMs(iso) + days * MS_PER_DAY);
  return toISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Number of calendar days from start to end, counting both ends. */
export function inclusiveDayCount(startIso, endIso) {
  return Math.round((toUtcMs(endIso) - toUtcMs(startIso)) / MS_PER_DAY) + 1;
}

/** Weeks (Monday first) of a month; each cell is an ISO date or null for padding. */
export function buildMonthGrid(year, month) {
  const firstWeekday =
    (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(toISODate(year, month, day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function shiftMonth({ year, month }, delta) {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
