export type ColumnType = 'Numeric' | 'Categorical' | 'Datetime' | 'Boolean' | 'Text/ID';

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  q1: number;
  q3: number;
  outlierCount: number;
  skewness: number | null;
  zeroCount: number;
  negativeCount: number;
}

export interface FrequencyItem {
  value: string;
  count: number;
  percentage: number;
}

export interface CategoricalStats {
  topValues: FrequencyItem[];
}

export interface DatetimeStats {
  minDate: string;
  maxDate: string;
  spanDays: number;
}

export interface BooleanStats {
  trueCount: number;
  falseCount: number;
  truePercentage: number;
}

export interface TextIdStats {
  avgLength: number;
  maxLength: number;
  uniquenessRatio: number;
  likelyIdentifier: boolean;
  sampleValues: string[];
}

export interface ColumnProfile {
  name: string;
  inferredType: ColumnType;
  nonNullCount: number;
  missingCount: number;
  missingPercentage: number;
  uniqueCount: number;
  uniquePercentage: number;
  mixedTypeDetected: boolean;
  mixedTypeNote?: string;
  numericStats?: NumericStats;
  categoricalStats?: CategoricalStats;
  datetimeStats?: DatetimeStats;
  booleanStats?: BooleanStats;
  textIdStats?: TextIdStats;
}

export interface TypeBreakdown {
  Numeric: number;
  Categorical: number;
  Datetime: number;
  Boolean: number;
  'Text/ID': number;
}

export interface DatasetProfile {
  fileName: string;
  fileSizeBytes: number;
  fileType: 'csv' | 'excel';
  sheetName?: string;
  availableSheets: string[];
  totalRows: number;
  totalColumns: number;
  totalCells: number;
  missingCells: number;
  completenessPercentage: number;
  duplicateRowCount: number;
  duplicateRowPercentage: number;
  typeBreakdown: TypeBreakdown;
  columns: ColumnProfile[];
  previewRows: Record<string, string | number | boolean | null>[];
  profiledAt: string;
}

export interface CompactColumnSummary {
  name: string;
  type: ColumnType;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  mixedTypeNote?: string;
  stats: string;
}

export interface GeminiAnalysisPayload {
  fileName: string;
  sheetName?: string;
  totalRows: number;
  totalColumns: number;
  completenessPercentage: number;
  duplicateRowCount: number;
  duplicateRowPercentage: number;
  typeBreakdown: TypeBreakdown;
  columns: CompactColumnSummary[];
  sampleRows: Record<string, string | number | boolean | null>[];
  truncatedColumnNote?: string;
}

export type SeverityLevel = 'High' | 'Medium' | 'Low';

export interface DataQualityIssue {
  issueTitle: string;
  category: string;
  severity: SeverityLevel;
  affectedColumns: string[];
  description: string;
  modelingImpact: string;
}

export interface PreprocessingStep {
  stepOrder: number;
  title: string;
  category: string;
  affectedColumns: string[];
  recommendedMethod: string;
  rationale: string;
}

export interface AnalyticalObjective {
  id: string;
  title: string;
  objectiveType: string;
  targetVariables: string[];
  isUnsupervised: boolean;
  inputVariables: string[];
  feasibilityNote: string;
  evaluationMetrics: string[];
}

export interface AlgorithmRecommendation {
  rank: number;
  algorithmName: string;
  family: string;
  isBestSuited: boolean;
  suitabilityRationale: string;
  pros: string[];
  cons: string[];
  datasetFitDetails: string;
}

export interface ObjectiveAlgorithmGroup {
  objectiveId: string;
  objectiveTitle: string;
  objectiveType: string;
  bestAlgorithmSummary: string;
  recommendations: AlgorithmRecommendation[];
}

export interface StatisticalTechnique {
  techniqueName: string;
  category: string;
  targetColumns: string[];
  purpose: string;
  expectedInsights: string;
}

export interface BusinessApplication {
  applicationTitle: string;
  domainContext: string;
  targetStakeholders: string;
  operationalWorkflow: string;
}

export interface ExpectedOutcome {
  kpiName: string;
  expectedImpact: string;
  measurementApproach: string;
}

export interface AnalyticalLimitation {
  limitationTitle: string;
  riskCategory: string;
  severity: SeverityLevel;
  explanation: string;
  mitigationStrategy: string;
}

export interface GeminiAdvisoryReport {
  datasetDomainSummary: string;
  datasetReadinessSummary: string;
  dataQualityIssues: DataQualityIssue[];
  preprocessingPlan: PreprocessingStep[];
  analyticalObjectives: AnalyticalObjective[];
  algorithmRecommendationsByObjective: ObjectiveAlgorithmGroup[];
  statisticalTechniques: StatisticalTechnique[];
  businessApplications: BusinessApplication[];
  expectedOutcomes: ExpectedOutcome[];
  analyticalLimitations: AnalyticalLimitation[];
}

export interface ParsedWorkbook {
  fileName: string;
  fileSizeBytes: number;
  fileType: 'csv' | 'excel';
  sheetNames: string[];
  sheets: Record<string, { headers: string[]; rows: unknown[][] }>;
}
