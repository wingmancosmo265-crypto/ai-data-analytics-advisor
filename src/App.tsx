import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { UploadCloud } from 'lucide-react';
import { AdvisoryReport } from './components/AdvisoryReport';
import { Header } from './components/Header';
import { PrintableReport } from './components/PrintableReport';
import { ProfilingDashboard } from './components/ProfilingDashboard';
import { UploadDropzone } from './components/UploadDropzone';
import type {
  DatasetProfile,
  GeminiAdvisoryReport,
  ParsedWorkbook,
} from './types/analytics';
import { buildGeminiPayload, profileSheet } from './utils/dataProfiler';
import { getDefaultSheetName, parseDatasetFile } from './utils/fileParser';
import { downloadMarkdownReport } from './utils/reportExport';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeRequestIdRef = useRef<number>(0);
  const dragDepthRef = useRef<number>(0);

  const [isDraggingOverlay, setIsDraggingOverlay] = useState(false);

  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [profile, setProfile] = useState<DatasetProfile | null>(null);

  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [advisoryReport, setAdvisoryReport] = useState<GeminiAdvisoryReport | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const runGeminiAnalysis = useCallback(
    async (wb: ParsedWorkbook, sheetName: string, computedProfile: DatasetProfile) => {
      const requestId = ++activeRequestIdRef.current;
      setIsAnalyzing(true);
      setAnalysisError(null);
      setAdvisoryReport(null);

      try {
        const payload = buildGeminiPayload(wb, sheetName, computedProfile);
        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile: payload }),
        });

        const data = await response.json().catch(() => ({}));

        // Discard stale response if a newer dataset or sheet was selected
        if (requestId !== activeRequestIdRef.current) return;

        if (!response.ok) {
          throw new Error(
            typeof data?.error === 'string'
              ? data.error
              : `Analysis request failed (HTTP ${response.status}).`
          );
        }

        if (!data?.report) {
          throw new Error('The server returned an empty advisory report.');
        }

        setAdvisoryReport(data.report as GeminiAdvisoryReport);
      } catch (err) {
        if (requestId !== activeRequestIdRef.current) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Unexpected network error while contacting Gemini API.';
        setAnalysisError(message);
      } finally {
        if (requestId === activeRequestIdRef.current) {
          setIsAnalyzing(false);
        }
      }
    },
    []
  );

  const loadSheetAndAnalyze = useCallback(
    (wb: ParsedWorkbook, sheetName: string) => {
      try {
        setParseError(null);
        const computedProfile = profileSheet(wb, sheetName);
        setActiveSheet(sheetName);
        setProfile(computedProfile);
        void runGeminiAnalysis(wb, sheetName, computedProfile);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to profile the selected worksheet.';
        setParseError(message);
        setProfile(null);
        setAdvisoryReport(null);
      }
    },
    [runGeminiAnalysis]
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      setIsParsing(true);
      setParseError(null);
      setAnalysisError(null);

      try {
        const parsedWorkbook = await parseDatasetFile(file);
        const defaultSheet = getDefaultSheetName(parsedWorkbook);
        setWorkbook(parsedWorkbook);
        loadSheetAndAnalyze(parsedWorkbook, defaultSheet);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to parse the uploaded file.';
        setParseError(message);
        if (!profile) {
          setWorkbook(null);
          setActiveSheet('');
        }
      } finally {
        setIsParsing(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [loadSheetAndAnalyze, profile]
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  };

  const handleTriggerUpload = () => {
    fileInputRef.current?.click();
  };

  const handleSheetChange = (nextSheet: string) => {
    if (!workbook || nextSheet === activeSheet) return;
    loadSheetAndAnalyze(workbook, nextSheet);
  };

  const handleReanalyze = () => {
    if (!workbook || !profile || !activeSheet) return;
    void runGeminiAnalysis(workbook, activeSheet, profile);
  };

  const handleResetToHome = () => {
    activeRequestIdRef.current++;
    setWorkbook(null);
    setActiveSheet('');
    setProfile(null);
    setAdvisoryReport(null);
    setParseError(null);
    setAnalysisError(null);
    setIsAnalyzing(false);
    setIsParsing(false);
  };

  const handleDownloadMarkdown = () => {
    if (!profile) return;
    downloadMarkdownReport(profile, advisoryReport);
  };

  const handlePrintReport = () => {
    window.print();
  };

  const handleContainerDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!profile) return;
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current++;
    setIsDraggingOverlay(true);
  };

  const handleContainerDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!profile) return;
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
  };

  const handleContainerDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!profile) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingOverlay(false);
    }
  };

  const handleContainerDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!profile) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingOverlay(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
  };

  return (
    <div
      onDragEnter={handleContainerDragEnter}
      onDragOver={handleContainerDragOver}
      onDragLeave={handleContainerDragLeave}
      onDrop={handleContainerDrop}
      className="min-h-screen bg-slate-50 text-slate-900 flex flex-col relative"
    >
      {isDraggingOverlay && profile && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-white border-2 border-dashed border-indigo-600 rounded-xl px-10 py-8 text-center max-w-md shadow-lg">
            <UploadCloud className="w-8 h-8 text-indigo-600 mx-auto mb-3" aria-hidden="true" />
            <p className="text-base font-semibold text-slate-900">
              Drop file to analyze a new dataset
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supports .csv, .xlsx, and .xls files
            </p>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        onChange={handleFileInputChange}
        className="hidden"
        aria-hidden="true"
      />

      <Header
        hasDataset={Boolean(profile)}
        onTriggerUpload={handleTriggerUpload}
        onResetToHome={handleResetToHome}
      />

      {!profile ? (
        <div className="flex-1">
          <UploadDropzone
            onFileSelected={handleFileSelected}
            onTriggerFilePicker={handleTriggerUpload}
            isParsing={isParsing}
            parseError={parseError}
          />
        </div>
      ) : (
        <>
          <main className="no-print flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
            {parseError && (
              <div
                role="alert"
                className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {parseError}
              </div>
            )}

            <ProfilingDashboard
              profile={profile}
              activeSheet={activeSheet}
              onSheetChange={handleSheetChange}
              onDownloadMarkdown={handleDownloadMarkdown}
              onPrintReport={handlePrintReport}
            />

            <AdvisoryReport
              report={advisoryReport}
              isLoading={isAnalyzing}
              error={analysisError}
              onReanalyze={handleReanalyze}
            />
          </main>

          <PrintableReport profile={profile} report={advisoryReport} />
        </>
      )}

      <footer className="no-print border-t border-slate-200 bg-white mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>AI-Powered Data Analytics Advisor</span>
          <span>
            Client-side profiling with PapaParse &amp; SheetJS · Dynamic structured recommendations
            via Gemini
          </span>
        </div>
      </footer>
    </div>
  );
}
