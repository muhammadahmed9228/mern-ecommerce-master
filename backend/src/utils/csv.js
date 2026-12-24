// Spreadsheets run cells that start with these as formulas, even after spaces
// and in their full-width forms. A leading ' makes them plain text.
const FORMULA_START = /^\s*[=+\-@\t\r\uFF1D\uFF0B\uFF0D\uFF20]/;

export const toCsvCell = (value) => {
    if (typeof value === "number") return String(value);
    let text = String(value ?? "");
    if (FORMULA_START.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsvRow = (row) => `${row.map(toCsvCell).join(",")}\r\n`;

// Makes Excel read the file as UTF-8. Goes before the first row.
export const BYTE_ORDER_MARK = "\uFEFF";

export const toCsv = (rows) => BYTE_ORDER_MARK + rows.map(toCsvRow).join("");
