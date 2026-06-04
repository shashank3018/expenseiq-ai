import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatINR(n, opts = {}) {
  const v = Number(n) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: opts.decimals ?? 0,
  }).format(v);
}

export function formatNum(n) {
  return new Intl.NumberFormat('en-IN').format(Number(n) || 0);
}

export const CATEGORIES = [
  "Food", "Shopping", "Rent", "Transport", "Utilities",
  "Entertainment", "Healthcare", "Education", "Investments", "Miscellaneous",
];
