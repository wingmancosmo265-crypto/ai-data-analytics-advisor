import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ParsedWorkbook } from '../types/analytics';

const MISSING_MARKERS = new Set([
  '',
  'null',
  'n/a',
  'nan',
  '#n/a',
  '#value!',
  '#ref!',
  '#div/0!',
  '#name?',
  '#num!',
  'undefined',
]);

export function isCellMissing(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number' && Number.isNaN(val)) return true;
  if (val instanceof Date) return Number.isNaN(val.getTime());
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') return true;
    return MISSING_MARKERS.has(trimmed.toLowerCase());
  }
  return false;
}

export function normalizeCellValue(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'boolean') {
    return val;
  }
  const str = String(val).replace(/^\uFEFF/, '').trim();
  if (str === '' || MISSING_MARKERS.has(str.toLowerCase())) {
    return null;
  }
  return str;
}

function sanitizeHeaders(rawHeaderRow: unknown[], maxCols: number): string[] {
  const seen = new Map<string, number>();
  const headers: string[] = [];

  for (let i = 0; i < maxCols; i++) {
    const raw = rawHeaderRow[i];
    let base =
      raw === null || raw === undefined
        ? ''
        : String(raw)
            .replace(/^\uFEFF/, '')
            .replace(/\s+/g, ' ')
            .trim();

    if (!base) {
      base = `Column_${i + 1}`;
    }

    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    headers.push(count === 0 ? base : `${base} (${count + 1})`);
  }

  return headers;
}

function normalizeGrid(rawRows: unknown[][]): { headers: string[]; rows: unknown[][] } {
  // Filter out completely empty rows
  const nonEmptyRows = rawRows.filter((row) => {
    if (!Array.isArray(row) || row.length === 0) return false;
    return row.some((cell) => !isCellMissing(cell));
  });

  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const headerRow = nonEmptyRows[0];
  let maxCols = headerRow.length;

  // Inspect up to first 200 data rows to avoid truncating columns if header row had trailing blanks
  const inspectLimit = Math.min(nonEmptyRows.length, 200);
  for (let r = 1; r < inspectLimit; r++) {
    const row = nonEmptyRows[r];
    if (row.length > maxCols) {
      // Check if trailing cells beyond maxCols actually contain data
      for (let c = row.length - 1; c >= maxCols; c--) {
        if (!isCellMissing(row[c])) {
          maxCols = c + 1;
          break;
        }
      }
    }
  }

  // Trim completely empty trailing columns from headerRow if beyond any data
  while (
    maxCols > 1 &&
    isCellMissing(headerRow[maxCols - 1]) &&
    nonEmptyRows.slice(1, inspectLimit).every((r) => isCellMissing(r[maxCols - 1]))
  ) {
    maxCols--;
  }

  const headers = sanitizeHeaders(headerRow, maxCols);
  const dataRows: unknown[][] = [];

  for (let r = 1; r < nonEmptyRows.length; r++) {
    const rawRow = nonEmptyRows[r];
    const normalizedRow: unknown[] = new Array(maxCols);
    let hasAnyValue = false;

    for (let c = 0; c < maxCols; c++) {
      const norm = normalizeCellValue(rawRow[c]);
      normalizedRow[c] = norm;
      if (norm !== null) hasAnyValue = true;
    }

    if (hasAnyValue) {
      dataRows.push(normalizedRow);
    }
  }

  return { headers, rows: dataRows };
}

function parseCsvFile(file: File): Promise<ParsedWorkbook> {
  return new Promise((resolve, reject) => {
    Papa.parse<string[]>(file, {
      header: false,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
      complete: (results) => {
        if (results.errors.length > 0 && (!results.data || results.data.length === 0)) {
          reject(new Error(`CSV parsing failed: ${results.errors[0].message}`));
          return;
        }

        const grid = normalizeGrid(results.data as unknown[][]);
        if (grid.headers.length === 0) {
          reject(new Error('The uploaded CSV file appears to be empty or contains no valid headers.'));
          return;
        }

        resolve({
          fileName: file.name,
          fileSizeBytes: file.size,
          fileType: 'csv',
          sheetNames: ['Dataset'],
          sheets: {
            Dataset: grid,
          },
        });
      },
      error: (err) => {
        reject(new Error(`Unable to read CSV file: ${err.message}`));
      },
    });
  });
}

async function parseExcelFile(file: File): Promise<ParsedWorkbook> {
  const arrayBuffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;

  try {
    workbook = XLSX.read(arrayBuffer, {
      type: 'array',
      cellDates: true,
      cellNF: false,
      cellText: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Corrupted or unsupported Excel file.';
    throw new Error(`Unable to parse Excel workbook: ${msg}`);
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('The uploaded Excel workbook contains no sheets.');
  }

  const sheets: Record<string, { headers: string[]; rows: unknown[][] }> = {};
  const validSheetNames: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;

    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: false,
    });

    const grid = normalizeGrid(rawMatrix);
    sheets[sheetName] = grid;
    validSheetNames.push(sheetName);
  }

  if (validSheetNames.length === 0) {
    throw new Error('No readable worksheets were found in this Excel workbook.');
  }

  const hasNonEmptySheet = validSheetNames.some((name) => sheets[name].headers.length > 0);
  if (!hasNonEmptySheet) {
    throw new Error('All worksheets in this Excel workbook appear to be empty.');
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    fileType: 'excel',
    sheetNames: validSheetNames,
    sheets,
  };
}

export async function parseDatasetFile(file: File): Promise<ParsedWorkbook> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'csv' || file.type === 'text/csv') {
    return parseCsvFile(file);
  }
  if (ext === 'xlsx' || ext === 'xls') {
    return parseExcelFile(file);
  }

  throw new Error(
    `Unsupported file format ".${ext || 'unknown'}". Please upload a .csv, .xlsx, or .xls file.`
  );
}

export function getDefaultSheetName(workbook: ParsedWorkbook): string {
  const firstPopulated = workbook.sheetNames.find(
    (name) => workbook.sheets[name]?.headers.length > 0 && workbook.sheets[name]?.rows.length > 0
  );
  if (firstPopulated) return firstPopulated;

  const firstWithHeaders = workbook.sheetNames.find(
    (name) => workbook.sheets[name]?.headers.length > 0
  );
  return firstWithHeaders ?? workbook.sheetNames[0];
}
