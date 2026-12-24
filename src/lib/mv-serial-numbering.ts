/**
 * يجب أن يبقى متوافقاً مع SparkVision-Backend/src/organization/serial-numbering.ts
 */

export const REFERENCE_VALUE_TYPES = ["numbers", "letters", "mixed"] as const;
export const REFERENCE_PREFIX_KINDS = ["letters", "year", "month", "day"] as const;

export type ReferenceValueType = (typeof REFERENCE_VALUE_TYPES)[number];
export type ReferencePrefixKind = (typeof REFERENCE_PREFIX_KINDS)[number];

export type ReferenceNumberPattern = {
  valueType: ReferenceValueType;
  length: number;
  hasPrefix: boolean;
  prefixKinds: ReferencePrefixKind[];
  prefixLetters: string;
  /** عند true تُدرج شرطة (-) بين أجزاء البادئة والرقم المتسلسل. */
  separatePrefix: boolean;
};

export type CompanySerialNumberingSettings = {
  referenceNumber: ReferenceNumberPattern;
};

export const DEFAULT_REFERENCE_NUMBER_PATTERN: ReferenceNumberPattern = {
  valueType: "numbers",
  length: 6,
  hasPrefix: false,
  prefixKinds: ["letters"],
  prefixLetters: "",
  separatePrefix: false,
};

const MAX_LENGTH = 12;
const MAX_PREFIX_LETTERS = 8;

function isValueType(value: unknown): value is ReferenceValueType {
  return typeof value === "string" && (REFERENCE_VALUE_TYPES as readonly string[]).includes(value);
}

function isPrefixKind(value: unknown): value is ReferencePrefixKind {
  return typeof value === "string" && (REFERENCE_PREFIX_KINDS as readonly string[]).includes(value);
}

export function sanitizePrefixLetters(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase()
    .slice(0, MAX_PREFIX_LETTERS);
}

export type PrefixLettersIssue = "arabic" | "digits" | "invalid" | "tooLong";

const ARABIC_LETTER_RE =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function inspectPrefixLettersInput(raw: string): PrefixLettersIssue | null {
  if (!raw) return null;
  if (ARABIC_LETTER_RE.test(raw)) return "arabic";
  if (/\d/.test(raw)) return "digits";
  if (/[^A-Za-z]/.test(raw)) return "invalid";
  if (raw.length > MAX_PREFIX_LETTERS) return "tooLong";
  return null;
}

function uniquePrefixKinds(values: unknown[]): ReferencePrefixKind[] {
  const seen = new Set<ReferencePrefixKind>();
  const ordered: ReferencePrefixKind[] = [];
  for (const kind of REFERENCE_PREFIX_KINDS) {
    if (values.includes(kind) && !seen.has(kind)) {
      seen.add(kind);
      ordered.push(kind);
    }
  }
  return ordered;
}

export function sanitizeReferenceNumberPattern(raw: unknown): ReferenceNumberPattern {
  const source =
    raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const lengthRaw = Number(source.length);
  const length = Number.isFinite(lengthRaw)
    ? Math.min(MAX_LENGTH, Math.max(1, Math.trunc(lengthRaw)))
    : DEFAULT_REFERENCE_NUMBER_PATTERN.length;
  const prefixKindsRaw = source.prefixKinds;
  const prefixKinds = Array.isArray(prefixKindsRaw)
    ? uniquePrefixKinds(prefixKindsRaw)
    : isPrefixKind(source.prefixKind)
      ? [source.prefixKind]
      : [...DEFAULT_REFERENCE_NUMBER_PATTERN.prefixKinds];
  return {
    valueType: isValueType(source.valueType) ? source.valueType : DEFAULT_REFERENCE_NUMBER_PATTERN.valueType,
    length,
    hasPrefix: source.hasPrefix === true,
    prefixKinds,
    prefixLetters: sanitizePrefixLetters(source.prefixLetters),
    separatePrefix: source.separatePrefix === true,
  };
}

function encodeDigits(sequence: number, length: number): string {
  const body = String(Math.max(1, Math.trunc(sequence)));
  return body.length >= length ? body : body.padStart(length, "0");
}

function encodeLetters(sequence: number, length: number): string {
  let x = Math.max(1, Math.trunc(sequence)) - 1;
  const chars: string[] = [];
  const width = Math.max(1, length);
  for (let i = 0; i < width; i += 1) {
    chars.push(String.fromCharCode(65 + (x % 26)));
    x = Math.floor(x / 26);
  }
  while (x > 0) {
    chars.push(String.fromCharCode(65 + (x % 26)));
    x = Math.floor(x / 26);
  }
  return chars.reverse().join("");
}

function encodeMixed(sequence: number, length: number): string {
  const body = Math.max(1, Math.trunc(sequence)).toString(36).toUpperCase();
  return body.length >= length ? body : body.padStart(length, "0");
}

function encodeSerialBody(pattern: ReferenceNumberPattern, sequence: number): string {
  const length = Math.max(1, Math.min(MAX_LENGTH, Math.trunc(pattern.length) || 1));
  if (pattern.valueType === "letters") return encodeLetters(sequence, length);
  if (pattern.valueType === "mixed") return encodeMixed(sequence, length);
  return encodeDigits(sequence, length);
}

function twoDigit(value: number): string {
  return String(value).padStart(2, "0");
}

function prefixGlue(pattern: ReferenceNumberPattern) {
  return pattern.separatePrefix ? "-" : "";
}

const RIYADH_DATE_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Riyadh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** تاريخ بادئة الرقم بتوقيت الرياض دائمًا مثل الخادم، أيًّا كانت منطقة جهاز المستخدم. */
function riyadhDateParts(at: Date): { year: string; month: string; day: string } {
  if (Number.isNaN(at.getTime())) {
    return { year: String(at.getFullYear()), month: twoDigit(at.getMonth() + 1), day: twoDigit(at.getDate()) };
  }
  const parts = RIYADH_DATE_FORMAT.formatToParts(at);
  const pick = (type: "year" | "month" | "day") => parts.find((part) => part.type === type)?.value ?? "";
  return { year: pick("year"), month: pick("month"), day: pick("day") };
}

export function resolveReferencePrefix(pattern: ReferenceNumberPattern, at: Date = new Date()): string {
  if (!pattern.hasPrefix) return "";
  const kinds =
    Array.isArray(pattern.prefixKinds) && pattern.prefixKinds.length > 0
      ? uniquePrefixKinds(pattern.prefixKinds)
      : [];
  const date = riyadhDateParts(at);
  const parts: string[] = [];
  for (const kind of kinds) {
    if (kind === "year") parts.push(date.year.slice(-2));
    else if (kind === "month") parts.push(date.month);
    else if (kind === "day") parts.push(date.day);
    else {
      const letters = sanitizePrefixLetters(pattern.prefixLetters);
      if (letters) parts.push(letters);
    }
  }
  return parts.join(prefixGlue(pattern));
}

export function formatReferenceNumber(
  pattern: ReferenceNumberPattern,
  sequence: number,
  at: Date = new Date(),
): string {
  const body = encodeSerialBody(pattern, sequence);
  const prefix = resolveReferencePrefix(pattern, at);
  if (!prefix) return body;
  const glue = prefixGlue(pattern);
  return glue ? `${prefix}${glue}${body}` : `${prefix}${body}`;
}

export function projectSerialLabel(project: {
  displayNumber?: number | null;
  referenceNumber?: string | null;
}): string | null {
  const reference = typeof project.referenceNumber === "string" ? project.referenceNumber.trim() : "";
  if (reference) return reference;
  if (typeof project.displayNumber === "number" && Number.isFinite(project.displayNumber)) {
    return String(project.displayNumber);
  }
  return null;
}
