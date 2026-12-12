import type {
  ColumnProfile,
  ColumnType,
  CompactColumnSummary,
  DatasetProfile,
  GeminiAnalysisPayload,
  NumericStats,
  ParsedWorkbook,
  TypeBreakdown,
} from '../types/analytics';

const BOOLEAN_TRUE = new Set(['true', 'yes', 'y', 't']);
const BOOLEAN_FALSE = new Set(['false', 'no', 'n', 'f']);

const ISO_OR_DATE_REGEX =
  /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}([T\s]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}(\s+\d{1,2}:\d{2}(:\d{2})?(\s?[AP]M)?)?|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})$/i;

const ID_HEADER_HINT =
  /(^id$|_id$|\bid\b|uuid|guid|ssn|email|phone|mobile|zip|postal|account_?no|order_?no|invoice_?no|sku|barcode|url|uri|link)/i;

const TEXT_HEADER_HINT =
  /(description|comment|review|notes?|feedback|summary|message|bio|address|title|headline|transcript|body|content)/i;

function tryParseNumeric(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val !== 'string') return null;

  const trimmed = val.trim();
  if (!trimmed) return null;

  // Reject date-like strings quickly
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed) || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(trimmed)) {
    return null;
  }

  // Handle accounting negatives like ($1,234.50)
  let cleaned = trimmed;
  let isAccountingNegative = false;
  if (/^\(.*\)$/.test(cleaned)) {
    isAccountingNegative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  // Strip leading/trailing currency symbols, percent sign, and thousands commas
  cleaned = cleaned.replace(/^[$€£¥₹]\s*/, '').replace(/\s*%$/, '').replace(/,/g, '');

  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) {
    return null;
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return isAccountingNegative ? -Math.abs(parsed) : parsed;
}

function tryParseBoolean(val: unknown): boolean | null {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (BOOLEAN_TRUE.has(lower)) return true;
    if (BOOLEAN_FALSE.has(lower)) return false;
  }
  return null;
}

function tryParseDatetime(val: unknown): Date | null {
  if (val instanceof Date) {
    const year = val.getUTCFullYear();
    return !Number.isNaN(val.getTime()) && year >= 1900 && year <= 2150 ? val : null;
  }
  if (typeof val !== 'string') return null;

  const trimmed = val.trim();
  if (trimmed.length < 6 || trimmed.length > 40) return null;
  if (!ISO_OR_DATE_REGEX.test(trimmed)) return null;

  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  const dt = new Date(ms);
  const year = dt.getUTCFullYear();
  if (year < 1900 || year > 2150) return null;
  return dt;
}

function formatDateIso(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

function roundStat(value: number, decimals = 4): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function computePercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = p * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower);
}

function computeNumericStats(numbers: number[]): NumericStats {
  const n = numbers.length;
  const sorted = [...numbers].sort((a, b) => a - b);

  let sum = 0;
  let zeroCount = 0;
  let negativeCount = 0;
  for (let i = 0; i < n; i++) {
    const v = sorted[i];
    sum += v;
    if (v === 0) zeroCount++;
    if (v < 0) negativeCount++;
  }

  const mean = sum / n;
  let sqDiffSum = 0;
  let cubeDiffSum = 0;

  for (let i = 0; i < n; i++) {
    const diff = sorted[i] - mean;
    const sq = diff * diff;
    sqDiffSum += sq;
    cubeDiffSum += sq * diff;
  }

  const variance = n > 1 ? sqDiffSum / (n - 1) : 0;
  const stdDev = Math.sqrt(variance);

  let skewness: number | null = null;
  if (n >= 3 && stdDev > 0) {
    const popStd = Math.sqrt(sqDiffSum / n);
    skewness = roundStat(cubeDiffSum / n / Math.pow(popStd, 3), 3);
  }

  const q1 = computePercentile(sorted, 0.25);
  const median = computePercentile(sorted, 0.5);
  const q3 = computePercentile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  let outlierCount = 0;
  if (iqr > 0) {
    for (let i = 0; i < n; i++) {
      if (sorted[i] < lowerFence || sorted[i] > upperFence) {
        outlierCount++;
      }
    }
  }

  return {
    min: roundStat(sorted[0], 4),
    max: roundStat(sorted[n - 1], 4),
    mean: roundStat(mean, 4),
    median: roundStat(median, 4),
    stdDev: roundStat(stdDev, 4),
    q1: roundStat(q1, 4),
    q3: roundStat(q3, 4),
    outlierCount,
    skewness,
    zeroCount,
    negativeCount,
  };
}

function serializePreviewValue(val: unknown): string | number | boolean | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) {
    return val.toISOString().replace('T', ' ').slice(0, 19);
  }
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  return String(val);
}

function redactPotentialPii(val: string): string {
  let out = val;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out)) {
    const parts = out.split('@');
    out = `${parts[0].slice(0, 2)}***@${parts[1]}`;
  } else if (/^\+?[\d\s\-()]{10,18}$/.test(out) && (out.match(/\d/g)?.length ?? 0) >= 10) {
    out = `***-***-${out.replace(/\D/g, '').slice(-4)}`;
  }
  if (out.length > 100) {
    out = `${out.slice(0, 97)}...`;
  }
  return out;
}

function profileSingleColumn(colName: string, values: unknown[], totalRows: number): ColumnProfile {
  let nonNullCount = 0;
  const uniqueStrings = new Set<string>();
  const freqMap = new Map<string, number>();

  const parsedNumbers: number[] = [];
  const parsedDates: Date[] = [];
  let trueCount = 0;
  let falseCount = 0;
  let totalCharLength = 0;
  let maxCharLength = 0;

  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || v === undefined) continue;

    nonNullCount++;

    const boolVal = tryParseBoolean(v);
    if (boolVal !== null) {
      if (boolVal) trueCount++;
      else falseCount++;
    }

    const numVal = tryParseNumeric(v);
    if (numVal !== null) {
      parsedNumbers.push(numVal);
    }

    const dateVal = tryParseDatetime(v);
    if (dateVal !== null) {
      parsedDates.push(dateVal);
    }

    const strVal = v instanceof Date ? formatDateIso(v) : String(v);
    uniqueStrings.add(strVal);
    totalCharLength += strVal.length;
    if (strVal.length > maxCharLength) maxCharLength = strVal.length;

    // Track frequencies safely (cap memory for massive high-cardinality text columns)
    if (freqMap.size < 5000 || freqMap.has(strVal)) {
      freqMap.set(strVal, (freqMap.get(strVal) ?? 0) + 1);
    }
  }

  const missingCount = totalRows - nonNullCount;
  const missingPercentage = totalRows > 0 ? roundStat((missingCount / totalRows) * 100, 2) : 0;
  const uniqueCount = uniqueStrings.size;
  const uniquePercentage = nonNullCount > 0 ? roundStat((uniqueCount / nonNullCount) * 100, 2) : 0;

  if (nonNullCount === 0) {
    return {
      name: colName,
      inferredType: 'Text/ID',
      nonNullCount: 0,
      missingCount,
      missingPercentage,
      uniqueCount: 0,
      uniquePercentage: 0,
      mixedTypeDetected: false,
      textIdStats: {
        avgLength: 0,
        maxLength: 0,
        uniquenessRatio: 0,
        likelyIdentifier: false,
        sampleValues: [],
      },
    };
  }

  const boolRatio = (trueCount + falseCount) / nonNullCount;
  const numRatio = parsedNumbers.length / nonNullCount;
  const dateRatio = parsedDates.length / nonNullCount;
  const avgLength = roundStat(totalCharLength / nonNullCount, 1);
  const uniquenessRatio = uniqueCount / nonNullCount;

  let inferredType: ColumnType;
  let mixedTypeDetected = false;
  let mixedTypeNote: string | undefined;

  if (boolRatio >= 0.95) {
    inferredType = 'Boolean';
    if (boolRatio < 1) {
      const stray = nonNullCount - (trueCount + falseCount);
      mixedTypeDetected = true;
      mixedTypeNote = `${stray} non-boolean value${stray === 1 ? '' : 's'} detected`;
    }
  } else if (dateRatio >= 0.85) {
    inferredType = 'Datetime';
    if (dateRatio < 1) {
      const stray = nonNullCount - parsedDates.length;
      mixedTypeDetected = true;
      mixedTypeNote = `${stray} non-date value${stray === 1 ? '' : 's'} detected`;
    }
  } else if (numRatio >= 0.85) {
    // Check if an all-integer numeric column is purely a unique ID column with explicit ID name
    const isLikelyNumericId =
      ID_HEADER_HINT.test(colName) &&
      uniquenessRatio >= 0.98 &&
      nonNullCount >= 20 &&
      parsedNumbers.every((n) => Number.isInteger(n));

    if (isLikelyNumericId) {
      inferredType = 'Text/ID';
    } else {
      inferredType = 'Numeric';
      if (numRatio < 1) {
        const stray = nonNullCount - parsedNumbers.length;
        mixedTypeDetected = true;
        mixedTypeNote = `${stray} non-numeric string${stray === 1 ? '' : 's'} in numeric column`;
      }
    }
  } else {
    // Decide between Categorical and Text/ID
    const isLongFreeText = avgLength > 38 || (TEXT_HEADER_HINT.test(colName) && avgLength > 18);
    const isIdentifier =
      (uniquenessRatio >= 0.9 && uniqueCount >= 15) ||
      (ID_HEADER_HINT.test(colName) && uniquenessRatio >= 0.7 && uniqueCount >= 10);
    const isVeryHighCardinality = uniqueCount > 50 && uniquenessRatio > 0.5;

    if (isLongFreeText || isIdentifier || isVeryHighCardinality) {
      inferredType = 'Text/ID';
    } else {
      inferredType = 'Categorical';
    }

    if (numRatio > 0.15 && numRatio < 0.85) {
      mixedTypeDetected = true;
      mixedTypeNote = `Mixed numeric (${Math.round(numRatio * 100)}%) and text values`;
    }
  }

  const baseProfile: ColumnProfile = {
    name: colName,
    inferredType,
    nonNullCount,
    missingCount,
    missingPercentage,
    uniqueCount,
    uniquePercentage,
    mixedTypeDetected,
    mixedTypeNote,
  };

  if (inferredType === 'Numeric' && parsedNumbers.length > 0) {
    baseProfile.numericStats = computeNumericStats(parsedNumbers);
  } else if (inferredType === 'Datetime' && parsedDates.length > 0) {
    let minMs = parsedDates[0].getTime();
    let maxMs = minMs;
    for (let i = 1; i < parsedDates.length; i++) {
      const t = parsedDates[i].getTime();
      if (t < minMs) minMs = t;
      if (t > maxMs) maxMs = t;
    }
    baseProfile.datetimeStats = {
      minDate: formatDateIso(new Date(minMs)),
      maxDate: formatDateIso(new Date(maxMs)),
      spanDays: Math.round((maxMs - minMs) / (1000 * 60 * 60 * 24)),
    };
  } else if (inferredType === 'Boolean') {
    const validBools = trueCount + falseCount;
    baseProfile.booleanStats = {
      trueCount,
      falseCount,
      truePercentage: validBools > 0 ? roundStat((trueCount / validBools) * 100, 1) : 0,
    };
  } else if (inferredType === 'Categorical') {
    const sortedFreqs = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([value, count]) => ({
        value,
        count,
        percentage: roundStat((count / nonNullCount) * 100, 1),
      }));
    baseProfile.categoricalStats = { topValues: sortedFreqs };
  } else {
    const sampleValues = Array.from(uniqueStrings)
      .slice(0, 3)
      .map((s) => (s.length > 48 ? `${s.slice(0, 45)}...` : s));
    baseProfile.textIdStats = {
      avgLength,
      maxLength: maxCharLength,
      uniquenessRatio: roundStat(uniquenessRatio, 3),
      likelyIdentifier: uniquenessRatio >= 0.9 && nonNullCount >= 10 && avgLength < 60,
      sampleValues,
    };
  }

  return baseProfile;
}

export function profileSheet(workbook: ParsedWorkbook, sheetName: string): DatasetProfile {
  const sheet = workbook.sheets[sheetName];
  if (!sheet || sheet.headers.length === 0) {
    throw new Error(`Sheet "${sheetName}" is empty and contains no columns to profile.`);
  }

  const { headers, rows } = sheet;
  const totalRows = rows.length;
  const totalColumns = headers.length;
  const totalCells = totalRows * totalColumns;

  // Duplicate row detection
  const seenRowHashes = new Set<string>();
  let duplicateRowCount = 0;

  for (let r = 0; r < totalRows; r++) {
    const row = rows[r];
    let key = '';
    for (let c = 0; c < totalColumns; c++) {
      const cell = row[c];
      const str =
        cell === null || cell === undefined
          ? '\u0000'
          : cell instanceof Date
            ? cell.toISOString()
            : String(cell);
      key += str + '\u001F';
    }
    if (seenRowHashes.has(key)) {
      duplicateRowCount++;
    } else {
      seenRowHashes.add(key);
    }
  }

  // Profile each column
  const columns: ColumnProfile[] = [];
  const typeBreakdown: TypeBreakdown = {
    Numeric: 0,
    Categorical: 0,
    Datetime: 0,
    Boolean: 0,
    'Text/ID': 0,
  };
  let missingCells = 0;

  for (let c = 0; c < totalColumns; c++) {
    const colValues = new Array<unknown>(totalRows);
    for (let r = 0; r < totalRows; r++) {
      colValues[r] = rows[r][c];
    }
    const colProfile = profileSingleColumn(headers[c], colValues, totalRows);
    columns.push(colProfile);
    typeBreakdown[colProfile.inferredType]++;
    missingCells += colProfile.missingCount;
  }

  const completenessPercentage =
    totalCells > 0 ? roundStat(((totalCells - missingCells) / totalCells) * 100, 2) : 100;
  const duplicateRowPercentage =
    totalRows > 0 ? roundStat((duplicateRowCount / totalRows) * 100, 2) : 0;

  // Preview first 10 rows
  const previewRows = rows.slice(0, 10).map((row) => {
    const obj: Record<string, string | number | boolean | null> = {};
    for (let c = 0; c < totalColumns; c++) {
      obj[headers[c]] = serializePreviewValue(row[c]);
    }
    return obj;
  });

  return {
    fileName: workbook.fileName,
    fileSizeBytes: workbook.fileSizeBytes,
    fileType: workbook.fileType,
    sheetName: workbook.fileType === 'excel' ? sheetName : undefined,
    availableSheets: workbook.sheetNames,
    totalRows,
    totalColumns,
    totalCells,
    missingCells,
    completenessPercentage,
    duplicateRowCount,
    duplicateRowPercentage,
    typeBreakdown,
    columns,
    previewRows,
    profiledAt: new Date().toISOString(),
  };
}

function summarizeColumnStatsForPrompt(col: ColumnProfile): string {
  if (col.inferredType === 'Numeric' && col.numericStats) {
    const s = col.numericStats;
    const parts = [
      `min=${s.min}`,
      `max=${s.max}`,
      `mean=${s.mean}`,
      `median=${s.median}`,
      `std=${s.stdDev}`,
      `IQR=[${s.q1}, ${s.q3}]`,
    ];
    if (s.skewness !== null) parts.push(`skew=${s.skewness}`);
    if (s.outlierCount > 0) parts.push(`outliers=${s.outlierCount}`);
    if (s.negativeCount > 0) parts.push(`negatives=${s.negativeCount}`);
    return parts.join(', ');
  }
  if (col.inferredType === 'Categorical' && col.categoricalStats) {
    const top = col.categoricalStats.topValues
      .slice(0, 4)
      .map((t) => `"${t.value.slice(0, 30)}" (${t.percentage}%)`)
      .join(', ');
    return `top values: ${top}`;
  }
  if (col.inferredType === 'Datetime' && col.datetimeStats) {
    const d = col.datetimeStats;
    return `range=${d.minDate} to ${d.maxDate} (${d.spanDays} days)`;
  }
  if (col.inferredType === 'Boolean' && col.booleanStats) {
    const b = col.booleanStats;
    return `true=${b.trueCount} (${b.truePercentage}%), false=${b.falseCount}`;
  }
  if (col.textIdStats) {
    const t = col.textIdStats;
    return `avgLen=${t.avgLength}, maxLen=${t.maxLength}, uniqueness=${Math.round(t.uniquenessRatio * 100)}%${t.likelyIdentifier ? ' (likely ID)' : ''}`;
  }
  return 'no non-null values';
}

export function buildGeminiPayload(
  workbook: ParsedWorkbook,
  sheetName: string,
  profile: DatasetProfile
): GeminiAnalysisPayload {
  const MAX_COLUMNS_FOR_PROMPT = 80;
  const includedColumns = profile.columns.slice(0, MAX_COLUMNS_FOR_PROMPT);

  const compactColumns: CompactColumnSummary[] = includedColumns.map((col) => ({
    name: col.name,
    type: col.inferredType,
    missingCount: col.missingCount,
    missingPct: col.missingPercentage,
    uniqueCount: col.uniqueCount,
    ...(col.mixedTypeNote ? { mixedTypeNote: col.mixedTypeNote } : {}),
    stats: summarizeColumnStatsForPrompt(col),
  }));

  // Evenly sample up to 8 representative rows across the full dataset
  const sheet = workbook.sheets[sheetName];
  const rawRows = sheet?.rows ?? [];
  const sampleCount = Math.min(8, rawRows.length);
  const sampleRows: Record<string, string | number | boolean | null>[] = [];

  if (sampleCount > 0) {
    const step = rawRows.length <= sampleCount ? 1 : (rawRows.length - 1) / (sampleCount - 1);
    const chosenIndices = new Set<number>();
    for (let i = 0; i < sampleCount; i++) {
      chosenIndices.add(Math.min(rawRows.length - 1, Math.round(i * step)));
    }

    for (const idx of chosenIndices) {
      const rawRow = rawRows[idx];
      const obj: Record<string, string | number | boolean | null> = {};
      for (let c = 0; c < includedColumns.length; c++) {
        const val = serializePreviewValue(rawRow[c]);
        obj[includedColumns[c].name] = typeof val === 'string' ? redactPotentialPii(val) : val;
      }
      sampleRows.push(obj);
    }
  }

  return {
    fileName: profile.fileName,
    sheetName: profile.sheetName,
    totalRows: profile.totalRows,
    totalColumns: profile.totalColumns,
    completenessPercentage: profile.completenessPercentage,
    duplicateRowCount: profile.duplicateRowCount,
    duplicateRowPercentage: profile.duplicateRowPercentage,
    typeBreakdown: profile.typeBreakdown,
    columns: compactColumns,
    sampleRows,
    ...(profile.columns.length > MAX_COLUMNS_FOR_PROMPT
      ? {
          truncatedColumnNote: `Showing statistical summaries for the first ${MAX_COLUMNS_FOR_PROMPT} of ${profile.columns.length} total columns to stay within context limits.`,
        }
      : {}),
  };
}
