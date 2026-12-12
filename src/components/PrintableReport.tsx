import type { ColumnProfile, DatasetProfile, GeminiAdvisoryReport } from '../types/analytics';

interface PrintableReportProps {
  profile: DatasetProfile;
  report: GeminiAdvisoryReport | null;
}

function summarizeCol(col: ColumnProfile): string {
  if (col.numericStats) {
    const s = col.numericStats;
    return `Min ${s.min}, Med ${s.median}, Mean ${s.mean}, Max ${s.max}, Std ${s.stdDev}`;
  }
  if (col.categoricalStats) {
    return col.categoricalStats.topValues
      .slice(0, 3)
      .map((v) => `${v.value} (${v.percentage}%)`)
      .join(', ');
  }
  if (col.datetimeStats) {
    return `${col.datetimeStats.minDate} to ${col.datetimeStats.maxDate}`;
  }
  if (col.booleanStats) {
    return `True ${col.booleanStats.truePercentage}% (${col.booleanStats.trueCount}T / ${col.booleanStats.falseCount}F)`;
  }
  if (col.textIdStats) {
    return `Avg ${col.textIdStats.avgLength} chars${col.textIdStats.likelyIdentifier ? ' · Likely ID' : ''}`;
  }
  return 'All missing';
}

export function PrintableReport({ profile, report }: PrintableReportProps) {
  return (
    <div className="hidden print-only text-slate-900 space-y-6 text-xs leading-relaxed">
      <div className="border-b-2 border-slate-900 pb-4">
        <p className="text-[11px] font-semibold text-indigo-700 mb-1">
          AI-Powered Data Analytics Advisor
        </p>
        <h1 className="text-2xl font-bold text-slate-900">
          Dataset Profile &amp; Analytics Advisory Report
        </h1>
        <p className="text-slate-600 mt-1">
          Dataset: <strong className="text-slate-900">{profile.fileName}</strong>
          {profile.sheetName ? ` · Sheet: ${profile.sheetName}` : ''} · Generated{' '}
          {new Date().toLocaleString()}
        </p>
      </div>

      {/* Overview */}
      <div className="grid grid-cols-5 gap-3 border border-slate-300 rounded-md p-3">
        <div>
          <p className="text-slate-500">Rows</p>
          <p className="font-mono font-bold text-sm">{profile.totalRows.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-slate-500">Columns</p>
          <p className="font-mono font-bold text-sm">{profile.totalColumns.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-slate-500">Completeness</p>
          <p className="font-mono font-bold text-sm">{profile.completenessPercentage}%</p>
        </div>
        <div>
          <p className="text-slate-500">Duplicates</p>
          <p className="font-mono font-bold text-sm">
            {profile.duplicateRowCount.toLocaleString()} ({profile.duplicateRowPercentage}%)
          </p>
        </div>
        <div>
          <p className="text-slate-500">Types</p>
          <p className="font-mono text-[11px]">
            Num {profile.typeBreakdown.Numeric} · Cat {profile.typeBreakdown.Categorical} · Date{' '}
            {profile.typeBreakdown.Datetime}
          </p>
        </div>
      </div>

      {/* Column Profile Summary */}
      <div>
        <h2 className="text-sm font-bold border-b border-slate-300 pb-1 mb-2">
          1. Column Profile Summary
        </h2>
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="border-b border-slate-300 text-slate-600">
              <th className="py-1 pr-2">Column</th>
              <th className="py-1 px-2">Type</th>
              <th className="py-1 px-2 text-right">Missing</th>
              <th className="py-1 px-2 text-right">Unique</th>
              <th className="py-1 pl-2">Key Statistics</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {profile.columns.map((col) => (
              <tr key={col.name}>
                <td className="py-1 pr-2 font-mono font-medium">{col.name}</td>
                <td className="py-1 px-2">{col.inferredType}</td>
                <td className="py-1 px-2 text-right font-mono">
                  {col.missingCount} ({col.missingPercentage}%)
                </td>
                <td className="py-1 px-2 text-right font-mono">{col.uniqueCount}</td>
                <td className="py-1 pl-2">{summarizeCol(col)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {report && (
        <>
          <div className="print-break-inside-avoid">
            <h2 className="text-sm font-bold border-b border-slate-300 pb-1 mb-2">
              2. Executive Summary
            </h2>
            <p className="mb-1.5">{report.datasetDomainSummary}</p>
            <p className="text-slate-700">{report.datasetReadinessSummary}</p>
          </div>

          <div>
            <h2 className="text-sm font-bold border-b border-slate-300 pb-1 mb-2">
              3. Data Quality Issues &amp; Preprocessing Plan
            </h2>
            <div className="space-y-2 mb-3">
              {report.dataQualityIssues.map((issue, idx) => (
                <div key={idx} className="print-break-inside-avoid border border-slate-200 p-2.5 rounded">
                  <p className="font-semibold">
                    [{issue.severity}] {issue.issueTitle} ({issue.category})
                  </p>
                  <p className="text-slate-700 mt-0.5">{issue.description}</p>
                  <p className="text-slate-600 mt-0.5">
                    Columns: {issue.affectedColumns.join(', ') || 'Dataset-wide'}
                  </p>
                </div>
              ))}
            </div>
            <ol className="space-y-1.5 list-decimal pl-4">
              {report.preprocessingPlan.map((step, idx) => (
                <li key={idx} className="print-break-inside-avoid">
                  <strong>{step.title}</strong> ({step.category}): {step.recommendedMethod} —{' '}
                  <span className="text-slate-600">{step.rationale}</span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h2 className="text-sm font-bold border-b border-slate-300 pb-1 mb-2">
              4. Analytical Objectives &amp; Ranked ML Algorithms
            </h2>
            {report.algorithmRecommendationsByObjective.map((group, gIdx) => {
              const obj = report.analyticalObjectives.find((o) => o.id === group.objectiveId);
              return (
                <div key={gIdx} className="mb-4 print-break-inside-avoid">
                  <h3 className="font-bold text-slate-900">
                    {group.objectiveTitle} ({group.objectiveType})
                  </h3>
                  {obj && (
                    <p className="text-slate-600 mb-1">
                      Target:{' '}
                      {obj.isUnsupervised || obj.targetVariables.length === 0
                        ? 'Unsupervised / No Target'
                        : obj.targetVariables.join(', ')}{' '}
                      · Features: {obj.inputVariables.join(', ')}
                    </p>
                  )}
                  <p className="italic text-slate-700 mb-2">{group.bestAlgorithmSummary}</p>
                  <div className="space-y-1.5 pl-2">
                    {group.recommendations.map((alg) => (
                      <div key={alg.rank} className="border-l border-slate-300 pl-2">
                        <p className="font-semibold">
                          #{alg.rank} {alg.algorithmName}{' '}
                          {alg.isBestSuited || alg.rank === 1 ? '(Best-Suited)' : ''} — {alg.family}
                        </p>
                        <p className="text-slate-700">{alg.suitabilityRationale}</p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <h2 className="text-sm font-bold border-b border-slate-300 pb-1 mb-2">
              5. Statistical Techniques
            </h2>
            <ul className="space-y-1.5">
              {report.statisticalTechniques.map((tech, idx) => (
                <li key={idx} className="print-break-inside-avoid">
                  <strong>{tech.techniqueName}</strong> ({tech.targetColumns.join(', ')}):{' '}
                  {tech.purpose} <em>Reveals: {tech.expectedInsights}</em>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-bold border-b border-slate-300 pb-1 mb-2">
              6. Business Applications, Expected Outcomes &amp; Limitations
            </h2>
            <div className="space-y-2">
              {report.businessApplications.map((app, idx) => (
                <p key={idx}>
                  <strong>{app.applicationTitle}</strong> ({app.targetStakeholders}):{' '}
                  {app.domainContext}
                </p>
              ))}
              <p className="font-semibold pt-1">Expected KPIs:</p>
              <ul className="list-disc pl-4 space-y-1">
                {report.expectedOutcomes.map((o, idx) => (
                  <li key={idx}>
                    <strong>{o.kpiName}:</strong> {o.expectedImpact}
                  </li>
                ))}
              </ul>
              <p className="font-semibold pt-1">Limitations &amp; Caveats:</p>
              <ul className="list-disc pl-4 space-y-1">
                {report.analyticalLimitations.map((l, idx) => (
                  <li key={idx}>
                    <strong>
                      [{l.severity}] {l.limitationTitle}:
                    </strong>{' '}
                    {l.explanation} <em>Mitigation: {l.mitigationStrategy}</em>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
