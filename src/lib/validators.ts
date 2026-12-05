/**
 * Reusable client-side validation helpers aligned with Indian GST/banking formats
 * and VMC metrology rules.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// 15-character Indian GSTIN: 2 digits state + 5 alpha + 4 digits + 1 alpha + 1 alphanumeric + Z + 1 alphanumeric
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
// 10-character Indian PAN
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
// 11-character Indian IFSC: 4 alpha + '0' + 6 alphanumeric
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/** Validates GSTIN when non-empty and not a placeholder ("-"). */
export function isValidGstin(gstin: string): boolean {
  const clean = gstin.trim().toUpperCase();
  if (!clean || clean === "-") return true;
  return GSTIN_RE.test(clean);
}

/** Validates PAN when non-empty and not "-". */
export function isValidPan(pan: string): boolean {
  const clean = pan.trim().toUpperCase();
  if (!clean || clean === "-") return true;
  return PAN_RE.test(clean);
}

/** Validates IFSC when non-empty and not "-". */
export function isValidIfsc(ifsc: string): boolean {
  const clean = ifsc.trim().toUpperCase();
  if (!clean || clean === "-") return true;
  return IFSC_RE.test(clean);
}

/** Validates contact phone (10-15 digits ignoring spaces/+/hyphens) when provided and not "-". */
export function isValidPhone(phone: string): boolean {
  const raw = phone.trim();
  if (!raw || raw === "-") return true;
  const digits = raw.replace(/[\s+\-()/]/g, "");
  return /^\d{10,15}$/.test(digits);
}

/** Validates a positive finite number (> 0, or >= 0 when allowZero is true). */
export function isValidNumber(val: string | number, opts: { allowZero?: boolean; max?: number } = {}): boolean {
  const n = typeof val === "number" ? val : parseFloat(String(val).trim());
  if (isNaN(n) || !isFinite(n)) return false;
  if (opts.allowZero ? n < 0 : n <= 0) return false;
  if (opts.max !== undefined && n > opts.max) return false;
  return true;
}

/** Validates percentage between 0 and 100 inclusive. */
export function isValidPercent(val: string | number): boolean {
  return isValidNumber(val, { allowZero: true, max: 100 });
}

/** Returns true if `endDate` is empty OR >= `startDate` (YYYY-MM-DD comparison). */
export function isDateRangeValid(startDate: string, endDate: string): boolean {
  if (!startDate || !endDate) return true;
  return endDate >= startDate;
}
