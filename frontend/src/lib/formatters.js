/**
 * Centralized formatting utilities for the Variable Pay Portal.
 * Eliminates duplicate formatting logic across UI views.
 */

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Format ISO or YYYY-MM-DD date string into "DD Mon YYYY" (e.g., "15 Jun 2026").
 * @param {string | Date | null | undefined} dateInput
 * @param {string} [fallback="-"]
 * @returns {string}
 */
export function formatDate(dateInput, fallback = "-") {
  if (!dateInput) return fallback;

  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return fallback;
    const day = String(dateInput.getDate()).padStart(2, "0");
    const month = MONTH_NAMES[dateInput.getMonth()];
    const year = dateInput.getFullYear();
    return `${day} ${month} ${year}`;
  }

  if (typeof dateInput === "string") {
    // Standard ISO string or YYYY-MM-DD
    const cleanStr = dateInput.trim();
    if (cleanStr.includes("-")) {
      const parts = cleanStr.split("T")[0].split("-");
      if (parts.length === 3) {
        const year = parts[0];
        const monthIdx = parseInt(parts[1], 10) - 1;
        const day = parts[2].padStart(2, "0");
        if (monthIdx >= 0 && monthIdx < 12) {
          return `${day} ${MONTH_NAMES[monthIdx]} ${year}`;
        }
      }
    }
  }

  return String(dateInput);
}

/**
 * Format numeric value as Indian Rupee or standard currency.
 * @param {number | string | null | undefined} amount
 * @param {string} [currency="INR"]
 * @returns {string}
 */
export function formatCurrency(amount, currency = "INR") {
  if (amount === null || amount === undefined || amount === "") return "-";
  const num = typeof amount === "number" ? amount : parseFloat(amount);
  if (isNaN(num)) return "-";

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency,
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * Format a number as percentage string (e.g., "85%").
 * @param {number | string | null | undefined} value
 * @param {number} [decimals=0]
 * @returns {string}
 */
export function formatPercentage(value, decimals = 0) {
  if (value === null || value === undefined || value === "") return "0%";
  const num = typeof value === "number" ? value : parseFloat(value);
  if (isNaN(num)) return "0%";
  return `${num.toFixed(decimals)}%`;
}

/**
 * Format ISO datetime string into human-readable relative or calendar date-time.
 * E.g., "Today at 11:20 AM" or "26 Oct, 11:20 AM".
 * @param {string | Date | null | undefined} dateInput
 * @returns {string}
 */
export function formatDateTime(dateInput) {
  if (!dateInput) return "-";
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return String(dateInput);
    const now = new Date();
    const isToday =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    const timeStr = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (isToday) {
      return `Today at ${timeStr}`;
    }
    const day = String(d.getDate()).padStart(2, "0");
    const month = MONTH_NAMES[d.getMonth()];
    return `${day} ${month}, ${timeStr}`;
  } catch {
    return String(dateInput);
  }
}
