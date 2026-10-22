import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Combines conditional classnames and merges Tailwind utility conflicts.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
