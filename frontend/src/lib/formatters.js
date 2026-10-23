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
