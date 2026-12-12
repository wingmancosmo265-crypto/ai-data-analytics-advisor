import { Upload } from 'lucide-react';

interface HeaderProps {
  hasDataset: boolean;
  onTriggerUpload: () => void;
  onResetToHome: () => void;
}

export function Header({ hasDataset, onTriggerUpload, onResetToHome }: HeaderProps) {
  return (
    <header className="no-print sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={onResetToHome}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-indigo-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 rounded"
        >
          Data Analytics Advisor
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Workspace sections"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {hasDataset ? (
            <>
              <a
                href="#overview"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Overview
              </a>
              <a
                href="#charts"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Visual Profile
              </a>
              <a
                href="#columns"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Columns
              </a>
              <a
                href="#preview"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Data Preview
              </a>
              <a
                href="#advisory"
                className="text-indigo-700 hover:text-indigo-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                AI Advisory
              </a>
            </>
          ) : (
            <span className="text-xs text-slate-500 whitespace-nowrap">
              CSV &amp; Multi-Sheet Excel Profiling · Dynamic ML Recommendations
            </span>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{hasDataset ? 'Upload New Dataset' : 'Upload Dataset'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
