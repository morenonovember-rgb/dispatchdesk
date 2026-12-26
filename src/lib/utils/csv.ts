const FORMULA_PREFIX_REGEX = /^(?:\s*[=+\-@]|[\t\r\n])/;
const NEEDS_QUOTING_REGEX = /[",\r\n]/;

/**
 * Neutralizes CSV formula injection (CWE-1236) and formats cells per RFC 4180.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  let text = String(value);

  if (FORMULA_PREFIX_REGEX.test(text)) {
    text = `'${text}`;
  }

  if (NEEDS_QUOTING_REGEX.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }

  return text;
}

/**
 * Serializes header and data rows into an RFC 4180 CSV string with CRLF endings.
 */
export function toCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map((cell) => sanitizeCsvCell(cell)).join(",");
  const dataLines = rows.map((row) =>
    row.map((cell) => sanitizeCsvCell(cell)).join(","),
  );
  return [headerLine, ...dataLines].join("\r\n");
}
