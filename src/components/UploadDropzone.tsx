import { useState, type DragEvent } from 'react';
import { AlertCircle, FileSpreadsheet, Loader2, UploadCloud } from 'lucide-react';

interface UploadDropzoneProps {
  onFileSelected: (file: File) => void;
  onTriggerFilePicker: () => void;
  isParsing: boolean;
  parseError: string | null;
}

export function UploadDropzone({
  onFileSelected,
  onTriggerFilePicker,
  isParsing,
  parseError,
}: UploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-3xl mb-10">
        <p className="text-xs font-medium tracking-wide text-indigo-700 mb-3">
          Automated Dataset Profiling &amp; Analytical Strategy
        </p>
        <h1
          className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.15] mb-4"
          style={{ textWrap: 'balance' }}
        >
          Inspect any CSV or Excel dataset and uncover the right ML strategy
        </h1>
        <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
          Drop any unseen spreadsheet below for immediate client-side statistical profiling, followed
          by dynamic, dataset-specific preprocessing plans, ranked machine learning algorithms,
          statistical tests, and business impact guidance.
        </p>
      </div>

      {/* Dominant Focal Anchor: Drag & Drop Upload Zone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isParsing && onTriggerFilePicker()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isParsing) {
            e.preventDefault();
            onTriggerFilePicker();
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-label="Upload CSV or Excel dataset"
        className={`relative rounded-xl border-2 border-dashed transition-colors px-6 py-14 sm:py-16 text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
          isDragging
            ? 'border-indigo-600 bg-indigo-50/50'
            : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/60'
        }`}
      >
        <div className="max-w-md mx-auto flex flex-col items-center">
          <div
            className={`w-12 h-12 rounded-lg flex items-center justify-center mb-5 transition-colors ${
              isDragging
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-indigo-600 border border-slate-200'
            }`}
          >
            {isParsing ? (
              <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
            ) : (
              <UploadCloud className="w-6 h-6" aria-hidden="true" />
            )}
          </div>

          <h2 className="text-lg font-semibold text-slate-900 mb-2">
            {isParsing ? 'Parsing and profiling dataset...' : 'Drop your dataset file here'}
          </h2>
          <p className="text-sm text-slate-600 mb-6">
            {isParsing
              ? 'Computing column types, distributions, duplicates, and summary statistics in your browser.'
              : 'Supports .csv, .xlsx, and .xls files, including multi-sheet Excel workbooks.'}
          </p>

          {!isParsing && (
            <span className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap">
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Browse Files</span>
            </span>
          )}

          <p className="mt-5 text-xs text-slate-500">
            Full dataset profiling runs locally in your browser · Only compact summary statistics
            and anonymized sample rows are sent for AI advisory
          </p>
        </div>
      </div>

      {parseError && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-3 p-4 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm"
        >
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-red-900">Unable to load dataset</p>
            <p className="text-red-800 mt-0.5">{parseError}</p>
          </div>
        </div>
      )}

      {/* Clean 3-column workflow explanation separated by hairlines */}
      <section className="mt-14 pt-10 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div>
          <p className="font-mono text-xs font-medium text-indigo-700 mb-2">01</p>
          <h3 className="text-base font-semibold text-slate-900 mb-2">
            Automatic Statistical Profiling
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Instantly detects column data types, missingness, exact duplicates, cardinality,
            outliers, skewness, numeric moments, date spans, and top category frequencies across
            every row.
          </p>
        </div>

        <div>
          <p className="font-mono text-xs font-medium text-indigo-700 mb-2">02</p>
          <h3 className="text-base font-semibold text-slate-900 mb-2">
            Unrestricted ML Algorithm Ranking
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Dynamically maps realistic supervised, unsupervised, time-series, anomaly, or NLP
            objectives to your exact column names and ranks algorithms from the full ML landscape.
          </p>
        </div>

        <div>
          <p className="font-mono text-xs font-medium text-indigo-700 mb-2">03</p>
          <h3 className="text-base font-semibold text-slate-900 mb-2">
            Preprocessing, Tests &amp; Export
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Delivers severity-rated data quality diagnostics, ordered preprocessing steps, tailored
            statistical tests, business KPIs, and one-click Markdown or PDF report export.
          </p>
        </div>
      </section>
    </main>
  );
}
