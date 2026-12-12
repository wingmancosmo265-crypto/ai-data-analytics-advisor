import type { ColumnProfile, DatasetProfile, GeminiAdvisoryReport } from '../types/analytics';

function formatColKeyStat(col: ColumnProfile): string {
  if (col.numericStats) {
    const s = col.numericStats;
    return `Min ${s.min}, Max ${s.max}, Mean ${s.mean}, Median ${s.median}, Std ${s.stdDev}`;
  }
  if (col.categoricalStats) {
    return col.categoricalStats.topValues
      .slice(0, 3)
      .map((v) => `${v.value} (${v.percentage}%)`)
      .join('; ');
  }
  if (col.datetimeStats) {
    return `${col.datetimeStats.minDate} to ${col.datetimeStats.maxDate} (${col.datetimeStats.spanDays}d)`;
  }
  if (col.booleanStats) {
    return `True: ${col.booleanStats.truePercentage}% (${col.booleanStats.trueCount}) / False: ${col.booleanStats.falseCount}`;
  }
  if (col.textIdStats) {
    return `Avg len ${col.textIdStats.avgLength} chars${col.textIdStats.likelyIdentifier ? ' · Likely ID' : ''}`;
  }
  return 'All missing';
}

export function generateMarkdownReport(
  profile: DatasetProfile,
  report: GeminiAdvisoryReport | null
): string {
  const lines: string[] = [];

  lines.push(`# Data Analytics Advisory Report`);
  lines.push('');
  lines.push(`- **Dataset:** ${profile.fileName}${profile.sheetName ? ` (Sheet: ${profile.sheetName})` : ''}`);
  lines.push(`- **Generated:** ${new Date().toLocaleString()}`);
  lines.push(
    `- **Dimensions:** ${profile.totalRows.toLocaleString()} rows × ${profile.totalColumns.toLocaleString()} columns`
  );
  lines.push(`- **Completeness:** ${profile.completenessPercentage}% (${profile.missingCells.toLocaleString()} missing cells)`);
  lines.push(
    `- **Duplicate Rows:** ${profile.duplicateRowCount.toLocaleString()} (${profile.duplicateRowPercentage}%)`
  );
  lines.push(
    `- **Type Breakdown:** Numeric: ${profile.typeBreakdown.Numeric}, Categorical: ${profile.typeBreakdown.Categorical}, Datetime: ${profile.typeBreakdown.Datetime}, Boolean: ${profile.typeBreakdown.Boolean}, Text/ID: ${profile.typeBreakdown['Text/ID']}`
  );
  lines.push('');

  lines.push(`## 1. Automated Column Profile`);
  lines.push('');
  lines.push(`| Column | Type | Missing | Unique | Key Statistics |`);
  lines.push(`| --- | --- | --- | --- | --- |`);
  for (const col of profile.columns) {
    const safeName = col.name.replace(/\|/g, '\\|');
    const safeStat = formatColKeyStat(col).replace(/\|/g, '\\|');
    lines.push(
      `| \`${safeName}\` | ${col.inferredType} | ${col.missingCount} (${col.missingPercentage}%) | ${col.uniqueCount.toLocaleString()} | ${safeStat} |`
    );
  }
  lines.push('');

  if (!report) {
    lines.push(`*AI advisory analysis was not yet available when this report was exported.*`);
    return lines.join('\n');
  }

  lines.push(`## 2. Executive Domain & Readiness Summary`);
  lines.push('');
  lines.push(report.datasetDomainSummary);
  lines.push('');
  lines.push(report.datasetReadinessSummary);
  lines.push('');

  lines.push(`## 3. Data Quality & Preprocessing Plan`);
  lines.push('');
  lines.push(`### Detected Data Quality Issues`);
  for (const issue of report.dataQualityIssues) {
    lines.push(
      `- **[${issue.severity} Severity] ${issue.issueTitle}** (${issue.category}) — Columns: ${
        issue.affectedColumns.length > 0 ? issue.affectedColumns.map((c) => `\`${c}\``).join(', ') : 'Dataset-wide'
      }`
    );
    lines.push(`  - ${issue.description}`);
    lines.push(`  - *Modeling impact:* ${issue.modelingImpact}`);
  }
  lines.push('');
  lines.push(`### Recommended Preprocessing Pipeline`);
  for (const step of report.preprocessingPlan) {
    lines.push(`${step.stepOrder}. **${step.title}** (${step.category})`);
    lines.push(
      `   - **Columns:** ${step.affectedColumns.length > 0 ? step.affectedColumns.map((c) => `\`${c}\``).join(', ') : 'Dataset-wide'}`
    );
    lines.push(`   - **Method:** ${step.recommendedMethod}`);
    lines.push(`   - **Rationale:** ${step.rationale}`);
  }
  lines.push('');

  lines.push(`## 4. Analytical Objectives & Variables`);
  lines.push('');
  for (const obj of report.analyticalObjectives) {
    lines.push(`### ${obj.title}`);
    lines.push(`- **Objective Type:** ${obj.objectiveType}`);
    lines.push(
      `- **Target Variable(s):** ${
        obj.isUnsupervised || obj.targetVariables.length === 0
          ? 'Unsupervised / No Target'
          : obj.targetVariables.map((v) => `\`${v}\``).join(', ')
      }`
    );
    lines.push(`- **Input Features:** ${obj.inputVariables.map((v) => `\`${v}\``).join(', ')}`);
    lines.push(`- **Evaluation Metrics:** ${obj.evaluationMetrics.join(', ')}`);
    lines.push(`- **Feasibility Note:** ${obj.feasibilityNote}`);
    lines.push('');
  }

  lines.push(`## 5. Ranked ML Algorithm Recommendations`);
  lines.push('');
  for (const group of report.algorithmRecommendationsByObjective) {
    lines.push(`### ${group.objectiveTitle} (${group.objectiveType})`);
    lines.push(`> ${group.bestAlgorithmSummary}`);
    lines.push('');
    for (const alg of group.recommendations) {
      const badge = alg.isBestSuited || alg.rank === 1 ? ' [BEST SUITED]' : '';
      lines.push(`#### #${alg.rank}. ${alg.algorithmName}${badge} — ${alg.family}`);
      lines.push(`- **Why it fits this dataset:** ${alg.suitabilityRationale}`);
      lines.push(`- **Dataset Fit Details:** ${alg.datasetFitDetails}`);
      lines.push(`- **Strengths:** ${alg.pros.join('; ')}`);
      lines.push(`- **Trade-offs:** ${alg.cons.join('; ')}`);
      lines.push('');
    }
  }

  lines.push(`## 6. Statistical & Exploratory Techniques`);
  lines.push('');
  for (const tech of report.statisticalTechniques) {
    lines.push(`- **${tech.techniqueName}** (${tech.category})`);
    lines.push(`  - **Columns:** ${tech.targetColumns.map((c) => `\`${c}\``).join(', ')}`);
    lines.push(`  - **Purpose:** ${tech.purpose}`);
    lines.push(`  - **Expected Insights:** ${tech.expectedInsights}`);
  }
  lines.push('');

  lines.push(`## 7. Business Applications, Expected Outcomes & Limitations`);
  lines.push('');
  lines.push(`### Business Applications`);
  for (const app of report.businessApplications) {
    lines.push(`- **${app.applicationTitle}** (*Stakeholders: ${app.targetStakeholders}*)`);
    lines.push(`  - ${app.domainContext}`);
    lines.push(`  - *Operational Workflow:* ${app.operationalWorkflow}`);
  }
  lines.push('');
  lines.push(`### Expected Measurable Outcomes & KPIs`);
  for (const out of report.expectedOutcomes) {
    lines.push(`- **${out.kpiName}:** ${out.expectedImpact} *(Measurement: ${out.measurementApproach})*`);
  }
  lines.push('');
  lines.push(`### Analytical Limitations, Risks & Caveats`);
  for (const lim of report.analyticalLimitations) {
    lines.push(`- **[${lim.severity} Risk] ${lim.limitationTitle}** (${lim.riskCategory})`);
    lines.push(`  - ${lim.explanation}`);
    lines.push(`  - *Mitigation:* ${lim.mitigationStrategy}`);
  }

  return lines.join('\n');
}

export function downloadMarkdownReport(
  profile: DatasetProfile,
  report: GeminiAdvisoryReport | null
): void {
  const markdown = generateMarkdownReport(profile, report);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const baseName = profile.fileName.replace(/\.[^.]+$/, '');
  const sheetSuffix = profile.sheetName ? `_${profile.sheetName.replace(/\s+/g, '_')}` : '';
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName}${sheetSuffix}_analytics_advisory_report.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
