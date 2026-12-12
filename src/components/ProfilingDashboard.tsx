import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
} from 'lucide-react';
import type { ColumnProfile, ColumnType, DatasetProfile } from '../types/analytics';

interface ProfilingDashboardProps {
  profile: DatasetProfile;
  activeSheet: string;
  onSheetChange: (sheetName: string) => void;
  onDownloadMarkdown: () => void;
  onPrintReport: () => void;
}

const TYPE_COLORS: Record<ColumnType, string> = {
  Numeric: '#4f46e5',
  Categorical: '#0f766e',
  Datetime: '#d97706',
  Boolean: '#2563eb',
  'Text/ID': '#64748b',
};

const TYPE_TEXT_STYLES: Record<ColumnType, string> = {
  Numeric: 'text-indigo-700',
  Categorical: 'text-teal-700',
  Datetime: 'text-amber-700',
  Boolean: 'text-blue-700',
  'Text/ID': 'text-slate-600',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatNum(val: number): string {
  if (Math.abs(val) >= 1_000_000) {
    return val.toLocaleString(undefined, { maximumFractionDigits: 1 });
  }
  if (Number.isInteger(val)) {
    return val.toLocaleString();
  }
  return val.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

type SortKey = 'default' | 'name' | 'type' | 'missing' | 'unique';

export function ProfilingDashboard({
  profile,
  activeSheet,
  onSheetChange,
  onDownloadMarkdown,
  onPrintReport,
}: ProfilingDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | ColumnType>('All');
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [sortAsc, setSortAsc] = useState(true);
  const [chartView, setChartView] = useState<'missing' | 'cardinality'>('missing');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'name' || key === 'type');
    }
  };

  const filteredColumns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = profile.columns.filter((col) => {
      if (typeFilter !== 'All' && col.inferredType !== typeFilter) return false;
      if (q && !col.name.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortKey === 'default') return list;

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortKey === 'type') cmp = a.inferredType.localeCompare(b.inferredType);
      else if (sortKey === 'missing') cmp = a.missingPercentage - b.missingPercentage;
      else if (sortKey === 'unique') cmp = a.uniqueCount - b.uniqueCount;
      return sortAsc ? cmp : -cmp;
    });
  }, [profile.columns, searchQuery, typeFilter, sortKey, sortAsc]);

  const missingChartData = useMemo(() => {
    return [...profile.columns]
      .filter((c) => c.missingCount > 0)
      .sort((a, b) => b.missingPercentage - a.missingPercentage)
      .slice(0, 12)
      .map((c) => ({
        name: c.name.length > 18 ? `${c.name.slice(0, 16)}…` : c.name,
        fullName: c.name,
        missingPct: c.missingPercentage,
        missingCount: c.missingCount,
      }));
  }, [profile.columns]);

  const cardinalityChartData = useMemo(() => {
    return [...profile.columns]
      .sort((a, b) => b.uniqueCount - a.uniqueCount)
      .slice(0, 12)
      .map((c) => ({
        name: c.name.length > 18 ? `${c.name.slice(0, 16)}…` : c.name,
        fullName: c.name,
        uniqueCount: c.uniqueCount,
        uniquePct: c.uniquePercentage,
      }));
  }, [profile.columns]);

  const typeDistributionData = useMemo(() => {
    const order: ColumnType[] = ['Numeric', 'Categorical', 'Datetime', 'Boolean', 'Text/ID'];
    return order
      .map((type) => ({
        type,
        count: profile.typeBreakdown[type],
        percentage:
          profile.totalColumns > 0
            ? Math.round((profile.typeBreakdown[type] / profile.totalColumns) * 1000) / 10
            : 0,
        color: TYPE_COLORS[type],
      }))
      .filter((item) => item.count > 0);
  }, [profile.typeBreakdown, profile.totalColumns]);

  const renderKeyStats = (col: ColumnProfile) => {
    if (col.inferredType === 'Numeric' && col.numericStats) {
      const s = col.numericStats;
      return (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono tabular-nums text-slate-700">
            <span>
              <span className="text-slate-400">min</span> {formatNum(s.min)}
            </span>
            <span>
              <span className="text-slate-400">med</span> {formatNum(s.median)}
            </span>
            <span>
              <span className="text-slate-400">mean</span> {formatNum(s.mean)}
            </span>
            <span>
              <span className="text-slate-400">max</span> {formatNum(s.max)}
            </span>
            <span>
              <span className="text-slate-400">std</span> {formatNum(s.stdDev)}
            </span>
          </div>
          {(s.outlierCount > 0 || (s.skewness !== null && Math.abs(s.skewness) >= 1)) && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              {s.outlierCount > 0 && (
                <span className="text-amber-700 font-medium tabular-nums">
                  {s.outlierCount.toLocaleString()} IQR outlier{s.outlierCount === 1 ? '' : 's'}
                </span>
              )}
              {s.outlierCount > 0 && s.skewness !== null && Math.abs(s.skewness) >= 1 && (
                <span aria-hidden="true">·</span>
              )}
              {s.skewness !== null && Math.abs(s.skewness) >= 1 && (
                <span className="tabular-nums">
                  Skew {s.skewness > 0 ? `+${s.skewness}` : s.skewness}
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    if (col.inferredType === 'Categorical' && col.categoricalStats) {
      return (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-700">
          {col.categoricalStats.topValues.slice(0, 3).map((item, i) => (
            <span key={item.value} className="inline-flex items-center gap-1">
              {i > 0 && (
                <span className="text-slate-300 mr-1" aria-hidden="true">
                  ·
                </span>
              )}
              <span className="font-medium text-slate-800 max-w-[140px] truncate" title={item.value}>
                {item.value}
              </span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                ({item.percentage}%)
              </span>
            </span>
          ))}
        </div>
      );
    }

    if (col.inferredType === 'Datetime' && col.datetimeStats) {
      const d = col.datetimeStats;
      return (
        <div className="text-xs font-mono tabular-nums text-slate-700">
          <span>{d.minDate}</span>
          <span className="text-slate-400 mx-1.5">→</span>
          <span>{d.maxDate}</span>
          <span className="text-slate-500 font-sans ml-2">
            ({d.spanDays.toLocaleString()} day{d.spanDays === 1 ? '' : 's'})
          </span>
        </div>
      );
    }

    if (col.inferredType === 'Boolean' && col.booleanStats) {
      const b = col.booleanStats;
      return (
        <div className="text-xs font-mono tabular-nums text-slate-700">
          <span>True: {b.truePercentage}%</span>
          <span className="text-slate-400 mx-2">·</span>
          <span>
            {b.trueCount.toLocaleString()}T / {b.falseCount.toLocaleString()}F
          </span>
        </div>
      );
    }

    if (col.textIdStats) {
      const t = col.textIdStats;
      return (
        <div className="text-xs text-slate-600 space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-mono tabular-nums">Avg {t.avgLength} chars</span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">Max {t.maxLength}</span>
            {t.likelyIdentifier && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-amber-700 font-medium">Likely ID column</span>
              </>
            )}
          </div>
          {t.sampleValues.length > 0 && (
            <p className="text-[11px] text-slate-400 truncate max-w-md" title={t.sampleValues.join(', ')}>
              e.g. {t.sampleValues.slice(0, 2).join(' · ')}
            </p>
          )}
        </div>
      );
    }

    return <span className="text-xs text-slate-400">All values missing</span>;
  };

  return (
    <div className="space-y-8">
      {/* Workspace Toolbar: File Context, Multi-Sheet Selector, Export Controls */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mb-1.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
              {profile.fileType === 'excel' ? 'Excel Workbook' : 'CSV Dataset'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatFileSize(profile.fileSizeBytes)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {profile.totalRows.toLocaleString()} rows × {profile.totalColumns.toLocaleString()} cols
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
            {profile.fileName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {profile.fileType === 'excel' && profile.availableSheets.length > 1 && (
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
              <label htmlFor="sheet-selector" className="text-xs font-medium text-slate-500 whitespace-nowrap">
                Sheet ({profile.availableSheets.length})
              </label>
              <select
                id="sheet-selector"
                value={activeSheet}
                onChange={(e) => onSheetChange(e.target.value)}
                className="text-sm font-medium text-slate-900 bg-transparent focus:outline-none cursor-pointer pr-1 max-w-[200px]"
              >
                {profile.availableSheets.map((sheet) => (
                  <option key={sheet} value={sheet}>
                    {sheet}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={onDownloadMarkdown}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <Download className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span>Export Report (.md)</span>
          </button>

          <button
            type="button"
            onClick={onPrintReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <Printer className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Section 1: Dataset Overview Strip */}
      <section id="overview" className="scroll-mt-20">
        <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Dataset Source</p>
            <p className="text-sm font-semibold text-slate-900 truncate" title={profile.fileName}>
              {profile.fileName}
            </p>
            <p className="text-xs text-slate-500 mt-1 truncate">
              {profile.sheetName ? `Sheet: ${profile.sheetName}` : 'Single table'}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Total Rows</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {profile.totalRows.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {profile.totalCells.toLocaleString()} total cells
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Total Columns</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {profile.totalColumns.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">Auto-typed schema</p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Completeness</p>
            <p
              className={`text-2xl font-bold font-mono tabular-nums ${
                profile.completenessPercentage >= 98
                  ? 'text-emerald-700'
                  : profile.completenessPercentage >= 85
                    ? 'text-amber-700'
                    : 'text-red-700'
              }`}
            >
              {profile.completenessPercentage}%
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {profile.missingCells === 0
                ? 'Zero missing cells'
                : `${profile.missingCells.toLocaleString()} missing cells`}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Duplicate Rows</p>
            <p
              className={`text-2xl font-bold font-mono tabular-nums ${
                profile.duplicateRowCount > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {profile.duplicateRowCount.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {profile.duplicateRowPercentage}% of rows
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 mb-1.5">Type Breakdown</p>
            <div className="space-y-0.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Numeric</span>
                <span className="font-mono font-medium text-slate-900">
                  {profile.typeBreakdown.Numeric}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Categorical</span>
                <span className="font-mono font-medium text-slate-900">
                  {profile.typeBreakdown.Categorical}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Date / Bool / Text</span>
                <span className="font-mono">
                  {profile.typeBreakdown.Datetime}/{profile.typeBreakdown.Boolean}/
                  {profile.typeBreakdown['Text/ID']}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Visual Profiling Charts */}
      <section id="charts" className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Missing Values / Cardinality Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {chartView === 'missing' ? 'Missing Values by Column' : 'Top Columns by Unique Cardinality'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {chartView === 'missing'
                  ? missingChartData.length > 0
                    ? `Showing ${missingChartData.length} column${missingChartData.length === 1 ? '' : 's'} with missing values (%)`
                    : 'Every column has 100% populated values'
                  : `Unique distinct value count across top ${cardinalityChartData.length} columns`}
              </p>
            </div>

            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setChartView('missing')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  chartView === 'missing'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Missing %
              </button>
              <button
                type="button"
                onClick={() => setChartView('cardinality')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  chartView === 'cardinality'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cardinality
              </button>
            </div>
          </div>

          {chartView === 'missing' && missingChartData.length === 0 ? (
            <div className="h-[240px] flex flex-col items-center justify-center text-center border border-slate-100 rounded-lg bg-slate-50/70 px-6">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mb-3" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900">
                100% Complete — Zero Missing Values
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                All {profile.totalColumns} columns and {profile.totalCells.toLocaleString()} cells
                are populated with no null or empty entries.
              </p>
              <button
                type="button"
                onClick={() => setChartView('cardinality')}
                className="mt-4 text-xs font-medium text-indigo-700 hover:text-indigo-900 underline underline-offset-4 cursor-pointer"
              >
                Inspect Column Cardinality Chart
              </button>
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartView === 'missing' ? (
                  <BarChart
                    data={missingChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={130}
                      tick={{ fontSize: 11, fill: '#334155', fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(value: unknown, _name: unknown, props: { payload?: { missingCount?: number } }) => [
                        `${value}% (${(props.payload?.missingCount ?? 0).toLocaleString()} rows)`,
                        'Missing',
                      ]}
                      labelFormatter={(_label, payload) =>
                        String(payload?.[0]?.payload?.fullName ?? '')
                      }
                    />
                    <Bar dataKey="missingPct" radius={[0, 4, 4, 0]} maxBarSize={22}>
                      {missingChartData.map((entry) => (
                        <Cell
                          key={entry.fullName}
                          fill={entry.missingPct > 20 ? '#dc2626' : '#d97706'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                ) : (
                  <BarChart
                    data={cardinalityChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={130}
                      tick={{ fontSize: 11, fill: '#334155', fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#f1f5f9' }}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                      formatter={(value: unknown, _name: unknown, props: { payload?: { uniquePct?: number } }) => [
                        `${Number(value).toLocaleString()} unique (${props.payload?.uniquePct ?? 0}%)`,
                        'Cardinality',
                      ]}
                      labelFormatter={(_label, payload) =>
                        String(payload?.[0]?.payload?.fullName ?? '')
                      }
                    />
                    <Bar dataKey="uniqueCount" fill="#4f46e5" radius={[0, 4, 4, 0]} maxBarSize={22} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Data Type Distribution Chart */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Data Type Distribution</h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-5">
              Inferred schema across {profile.totalColumns} column
              {profile.totalColumns === 1 ? '' : 's'}
            </p>

            <div className="h-[155px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={typeDistributionData}
                  margin={{ top: 4, right: 12, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="type"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown, _name: unknown, props: { payload?: { percentage?: number } }) => [
                      `${value} columns (${props.payload?.percentage ?? 0}%)`,
                      'Count',
                    ]}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={42}>
                    {typeDistributionData.map((entry) => (
                      <Cell key={entry.type} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-x-4 gap-y-2">
            {typeDistributionData.map((item) => (
              <div key={item.type} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span>{item.type}</span>
                </span>
                <span className="font-mono tabular-nums text-slate-900 font-medium">
                  {item.count}{' '}
                  <span className="text-slate-400 font-normal">({item.percentage}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Column-by-Column Profile Table */}
      <section id="columns" className="scroll-mt-20 bg-white border border-slate-200 rounded-xl">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Column-by-Column Profile</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredColumns.length} of {profile.columns.length} columns · Full client-side
              statistical inspection
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter columns..."
                aria-label="Filter columns by name"
                className="w-full sm:w-52 pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg overflow-x-auto">
              {(['All', 'Numeric', 'Categorical', 'Datetime', 'Boolean', 'Text/ID'] as const).map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      typeFilter === t
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t}
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 sm:px-6 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Column</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('type')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    <span>Type</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('missing')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                  >
                    <span>Missing</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('unique')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                  >
                    <span>Unique</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4 sm:px-6 whitespace-nowrap">Key Statistics</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredColumns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    No columns match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredColumns.map((col) => {
                  const hasMissing = col.missingCount > 0;
                  const severeMissing = col.missingPercentage >= 15;
                  return (
                    <tr key={col.name} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 sm:px-6 align-top">
                        <div className="font-mono text-[13px] font-medium text-slate-900 break-words max-w-[220px]">
                          {col.name}
                        </div>
                        {col.mixedTypeDetected && col.mixedTypeNote && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-700">
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{col.mixedTypeNote}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span className={`text-xs font-medium ${TYPE_TEXT_STYLES[col.inferredType]}`}>
                          {col.inferredType}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div
                          className={`font-mono text-xs tabular-nums ${
                            severeMissing
                              ? 'text-red-700 font-semibold'
                              : hasMissing
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-500'
                          }`}
                        >
                          {col.missingCount.toLocaleString()}{' '}
                          <span className="opacity-80">({col.missingPercentage}%)</span>
                        </div>
                        {hasMissing && (
                          <div className="mt-1.5 w-20 ml-auto h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                severeMissing ? 'bg-red-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(4, col.missingPercentage))}%` }}
                            />
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="font-mono text-xs tabular-nums text-slate-900">
                          {col.uniqueCount.toLocaleString()}
                        </div>
                        <div className="font-mono text-[11px] tabular-nums text-slate-400">
                          {col.uniquePercentage}%
                        </div>
                      </td>
                      <td className="py-3 px-4 sm:px-6 align-top min-w-[280px]">
                        {renderKeyStats(col)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 4: Data Preview (First 10 Rows) */}
      <section id="preview" className="scroll-mt-20 bg-white border border-slate-200 rounded-xl">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Data Preview</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              First {profile.previewRows.length} of {profile.totalRows.toLocaleString()} rows
              {profile.sheetName ? ` from sheet "${profile.sheetName}"` : ''}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap">
            {profile.totalColumns} columns
          </span>
        </div>

        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 text-[11px] font-mono font-medium text-slate-400 border-r border-slate-200 w-10 text-right">
                  #
                </th>
                {profile.columns.map((col) => (
                  <th
                    key={col.name}
                    className="py-2.5 px-3.5 text-xs font-medium text-slate-700 whitespace-nowrap border-r border-slate-100 last:border-r-0"
                  >
                    <div className="font-mono text-slate-900">{col.name}</div>
                    <div className="text-[10px] font-normal text-slate-400">{col.inferredType}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {profile.previewRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={profile.columns.length + 1}
                    className="py-8 text-center text-slate-500"
                  >
                    This sheet contains headers but zero data rows.
                  </td>
                </tr>
              ) : (
                profile.previewRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-400 border-r border-slate-200 text-right bg-slate-50/40">
                      {idx + 1}
                    </td>
                    {profile.columns.map((col) => {
                      const val = row[col.name];
                      const isNull = val === null || val === undefined || val === '';
                      const isNumeric = col.inferredType === 'Numeric';
                      return (
                        <td
                          key={col.name}
                          className={`py-2 px-3.5 max-w-[240px] truncate border-r border-slate-100 last:border-r-0 ${
                            isNumeric ? 'font-mono tabular-nums text-right' : ''
                          } ${isNull ? 'text-slate-300 font-mono italic' : 'text-slate-700'}`}
                          title={isNull ? 'Missing value' : String(val)}
                        >
                          {isNull ? 'null' : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
