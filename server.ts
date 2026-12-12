import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

const advisoryResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    datasetDomainSummary: {
      type: Type.STRING,
      description:
        'A concise 2-3 sentence overview identifying the apparent domain, subject matter, and structural nature of the uploaded dataset based strictly on its actual columns and sample rows.',
    },
    datasetReadinessSummary: {
      type: Type.STRING,
      description:
        'A concise 1-2 sentence assessment of overall analytical readiness considering sample size, completeness, duplicates, and feature mix.',
    },
    dataQualityIssues: {
      type: Type.ARRAY,
      description:
        'Concrete data quality issues detected directly from the dataset profile (missingness, duplicates, outliers, skewness, mixed types, high cardinality, potential leakage or identifier columns, class imbalance).',
      items: {
        type: Type.OBJECT,
        properties: {
          issueTitle: { type: Type.STRING },
          category: {
            type: Type.STRING,
            description:
              'e.g., Missing Data, Outliers, Skewness, Duplicates, Potential Leakage, Identifier Column, Class Imbalance, Mixed Types, High Cardinality, Small Sample Size',
          },
          severity: {
            type: Type.STRING,
            enum: ['High', 'Medium', 'Low'],
          },
          affectedColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact column names from the dataset profile, or empty array if dataset-wide.',
          },
          description: { type: Type.STRING },
          modelingImpact: { type: Type.STRING },
        },
        required: [
          'issueTitle',
          'category',
          'severity',
          'affectedColumns',
          'description',
          'modelingImpact',
        ],
      },
    },
    preprocessingPlan: {
      type: Type.ARRAY,
      description:
        'Ordered, actionable preprocessing steps tailored specifically to the uploaded columns before modeling.',
      items: {
        type: Type.OBJECT,
        properties: {
          stepOrder: { type: Type.INTEGER },
          title: { type: Type.STRING },
          category: {
            type: Type.STRING,
            description:
              'e.g., Deduplication, Imputation, Outlier Treatment, Encoding, Scaling & Transformation, Feature Engineering, Column Exclusion, Temporal Splitting',
          },
          affectedColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recommendedMethod: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: [
          'stepOrder',
          'title',
          'category',
          'affectedColumns',
          'recommendedMethod',
          'rationale',
        ],
      },
    },
    analyticalObjectives: {
      type: Type.ARRAY,
      description:
        'All realistic analytical objectives achievable with this specific dataset (typically 2 to 5 objectives across supervised, unsupervised, time-series, anomaly detection, NLP, or survival paradigms as warranted by the columns).',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short unique identifier like obj_1, obj_2.' },
          title: { type: Type.STRING },
          objectiveType: {
            type: Type.STRING,
            description:
              'Exact ML/analytical paradigm, e.g., Binary Classification, Multi-Class Classification, Regression, Clustering / Segmentation, Time-Series Forecasting, Anomaly Detection, Survival Analysis, NLP / Text Mining, Association / Market Basket.',
          },
          targetVariables: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact column name(s) serving as target, or empty array if unsupervised.',
          },
          isUnsupervised: { type: Type.BOOLEAN },
          inputVariables: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact column names from the dataset to use as input features.',
          },
          feasibilityNote: { type: Type.STRING },
          evaluationMetrics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Recommended evaluation metrics (e.g., PR-AUC, RMSE, Silhouette Score, MAPE, C-index).',
          },
        },
        required: [
          'id',
          'title',
          'objectiveType',
          'targetVariables',
          'isUnsupervised',
          'inputVariables',
          'feasibilityNote',
          'evaluationMetrics',
        ],
      },
    },
    algorithmRecommendationsByObjective: {
      type: Type.ARRAY,
      description:
        'One group per analytical objective, ranking 3 to 4 dynamically selected algorithms from the full ML/statistical landscape strictly suited to this dataset.',
      items: {
        type: Type.OBJECT,
        properties: {
          objectiveId: { type: Type.STRING },
          objectiveTitle: { type: Type.STRING },
          objectiveType: { type: Type.STRING },
          bestAlgorithmSummary: {
            type: Type.STRING,
            description:
              'A crisp 2-sentence executive justification explaining why the #1 ranked algorithm outperforms alternatives on this exact dataset.',
          },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                rank: { type: Type.INTEGER },
                algorithmName: { type: Type.STRING },
                family: {
                  type: Type.STRING,
                  description:
                    'Algorithm family, e.g., Gradient Boosted Trees, Generalized Linear Models, Kernel Methods, Probabilistic Graphical, State-Space Time Series, Density-Based Clustering, Transformer / NLP, Deep Tabular, Survival Model.',
                },
                isBestSuited: { type: Type.BOOLEAN },
                suitabilityRationale: {
                  type: Type.STRING,
                  description:
                    'Specific explanation referencing this dataset sample size, feature types, missingness, skew/outliers, or interpretability needs.',
                },
                datasetFitDetails: {
                  type: Type.STRING,
                  description:
                    'Concrete note on how this algorithm handles the dataset characteristics (e.g., native missing-value handling, high-cardinality categoricals, small-N regularization, seasonal lag structure).',
                },
                pros: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                cons: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'rank',
                'algorithmName',
                'family',
                'isBestSuited',
                'suitabilityRationale',
                'datasetFitDetails',
                'pros',
                'cons',
              ],
            },
          },
        },
        required: [
          'objectiveId',
          'objectiveTitle',
          'objectiveType',
          'bestAlgorithmSummary',
          'recommendations',
        ],
      },
    },
    statisticalTechniques: {
      type: Type.ARRAY,
      description:
        '4 to 6 tailored statistical tests and exploratory analytical techniques specifying the exact columns to apply them to.',
      items: {
        type: Type.OBJECT,
        properties: {
          techniqueName: { type: Type.STRING },
          category: {
            type: Type.STRING,
            description:
              'e.g., Correlation & Multicollinearity, Hypothesis Testing, Dimensionality Reduction, Distribution & Variance Analysis, Time-Series Diagnostics, Cohort / Survival Analysis.',
          },
          targetColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          purpose: { type: Type.STRING },
          expectedInsights: { type: Type.STRING },
        },
        required: ['techniqueName', 'category', 'targetColumns', 'purpose', 'expectedInsights'],
      },
    },
    businessApplications: {
      type: Type.ARRAY,
      description: '3 to 4 concrete, domain-authentic real-world business applications.',
      items: {
        type: Type.OBJECT,
        properties: {
          applicationTitle: { type: Type.STRING },
          domainContext: { type: Type.STRING },
          targetStakeholders: { type: Type.STRING },
          operationalWorkflow: { type: Type.STRING },
        },
        required: [
          'applicationTitle',
          'domainContext',
          'targetStakeholders',
          'operationalWorkflow',
        ],
      },
    },
    expectedOutcomes: {
      type: Type.ARRAY,
      description: '3 to 5 measurable business KPIs and expected outcomes.',
      items: {
        type: Type.OBJECT,
        properties: {
          kpiName: { type: Type.STRING },
          expectedImpact: { type: Type.STRING },
          measurementApproach: { type: Type.STRING },
        },
        required: ['kpiName', 'expectedImpact', 'measurementApproach'],
      },
    },
    analyticalLimitations: {
      type: Type.ARRAY,
      description: '3 to 5 honest analytical limitations, risks, and methodological caveats.',
      items: {
        type: Type.OBJECT,
        properties: {
          limitationTitle: { type: Type.STRING },
          riskCategory: {
            type: Type.STRING,
            description:
              'e.g., Sample Size, Selection / Missingness Bias, Causality vs Correlation, Data Leakage, Concept / Data Drift, Measurement Noise.',
          },
          severity: {
            type: Type.STRING,
            enum: ['High', 'Medium', 'Low'],
          },
          explanation: { type: Type.STRING },
          mitigationStrategy: { type: Type.STRING },
        },
        required: [
          'limitationTitle',
          'riskCategory',
          'severity',
          'explanation',
          'mitigationStrategy',
        ],
      },
    },
  },
  required: [
    'datasetDomainSummary',
    'datasetReadinessSummary',
    'dataQualityIssues',
    'preprocessingPlan',
    'analyticalObjectives',
    'algorithmRecommendationsByObjective',
    'statisticalTechniques',
    'businessApplications',
    'expectedOutcomes',
    'analyticalLimitations',
  ],
};

const SYSTEM_INSTRUCTION = `You are a Principal Data Scientist, Machine Learning Architect, and Quantitative Analytics Advisor.
Your job is to inspect a computed statistical profile and representative sample rows of a user-uploaded dataset and produce a rigorous, deeply tailored analytics advisory report in structured JSON.

CRITICAL RULES:
1. NEVER restrict yourself to a small or hardcoded list of ML algorithms. Draw dynamically from the ENTIRE landscape of machine learning, statistical learning, econometrics, time-series forecasting, anomaly detection, clustering, survival analysis, causal inference, recommendation systems, and NLP (e.g., CatBoost, LightGBM, XGBoost, TabPFN, Elastic Net, Generalized Additive Models, Bayesian Hierarchical Regression, Cox Proportional Hazards, Random Survival Forests, Prophet, SARIMAX, Temporal Fusion Transformer, N-BEATS, Isolation Forest, Local Outlier Factor, HDBSCAN, Gaussian Mixture Models, K-Prototypes for mixed data, BERTopic, Fine-tuned DeBERTa/TF-IDF + Linear SVM, Apriori/FP-Growth, Matrix Factorization, etc.) strictly based on what genuinely fits this exact dataset's row count, feature types, missingness, skew, cardinality, and domain!
2. Match algorithms carefully to sample size and structure:
   - For very small datasets (e.g., < 500 rows), prefer well-regularized statistical/linear models, Bayesian models, TabPFN, or shallow ensembles over data-hungry deep neural nets, and explicitly justify why.
   - For mixed numeric + high-cardinality categorical tabular data, consider CatBoost, LightGBM, K-Prototypes, or Gower-distance clustering where appropriate.
   - For datasets with datetime indices and sequential measurements, include genuine time-series objectives and time-aware validation/forecasting models.
   - For datasets with rich free-text columns, consider NLP embeddings / text classification / topic modeling.
   - Never recommend an algorithm that mismatches the dataset's actual structure.
3. ALWAYS cite the EXACT column names from the uploaded dataset profile when naming affected columns, target variables, input features, and statistical test variables. Never invent column names that do not exist in the dataset.
4. For every objective in analyticalObjectives, include a matching entry in algorithmRecommendationsByObjective with the exact same objectiveId and objectiveTitle, ranking 3 to 4 algorithms where rank 1 has isBestSuited: true and ranks 2+ have isBestSuited: false.
5. Be honest, concrete, and non-generic. Avoid vague boilerplate—reference actual numbers from the profile (exact row counts, missing %, skewness, outlier counts, date spans, cardinality).
6. Keep prose crisp, authoritative, and scannable so an executive or senior data scientist can act on it immediately.`;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getErrorStatus(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null) {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === 'number') return rec.status;
    if (typeof rec.statusCode === 'number') return rec.statusCode;
  }
  return undefined;
}

async function generateWithRetry(ai: GoogleGenAI, promptText: string, maxRetries = 2): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: promptText,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: advisoryResponseSchema,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const text = response.text;
      if (!text || !text.trim()) {
        throw new Error('Gemini returned an empty response.');
      }
      return text.trim();
    } catch (err) {
      lastError = err;
      const status = getErrorStatus(err);
      const isRetryable = status === 503 || status === 500 || status === 502 || status === 504;
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 900 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.post('/api/analyze', async (req, res) => {
    const profilePayload = req.body?.profile;
    if (
      !profilePayload ||
      typeof profilePayload !== 'object' ||
      !Array.isArray(profilePayload.columns) ||
      profilePayload.columns.length === 0
    ) {
      res.status(400).json({
        error: 'Invalid dataset profile payload. Please upload a valid CSV or Excel file.',
      });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch {
      res.status(500).json({
        error:
          'Gemini API key is not configured on the server. Please verify GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const promptText = `Analyze the following uploaded dataset profile and sample rows, and produce a comprehensive, deeply tailored Data Analytics Advisory Report strictly following the required JSON schema.

Dataset Profile & Representative Anonymized Sample Rows:
${JSON.stringify(profilePayload, null, 2)}`;

    try {
      const rawJson = await generateWithRetry(ai, promptText, 2);
      const parsed = JSON.parse(rawJson);
      res.json({ report: parsed, model: MODEL_NAME });
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      const rawMessage = err instanceof Error ? err.message : String(err);
      console.error('[/api/analyze] Gemini API error:', rawMessage);

      if (status === 403 || status === 400 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
        res.status(status || 403).json({
          error:
            'Gemini API authentication failed. Please check that a valid API key is set in Settings > Secrets.',
        });
        return;
      }

      if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Gemini API rate limit or quota was reached. Please wait a moment and retry, or check your API key quota in Settings > Secrets.',
        });
        return;
      }

      res.status(502).json({
        error: `Unable to complete Gemini analysis: ${rawMessage}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI-Powered Data Analytics Advisor server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
