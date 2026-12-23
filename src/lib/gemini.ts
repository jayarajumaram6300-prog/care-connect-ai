import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env['GEMINI_API_KEY'],
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export interface SymptomTriageInput {
  chiefComplaint: string;
  symptoms: string[];
  duration: string;
  severityScore: number;
  age?: number;
  gender?: string;
  knownConditions?: string;
  temperatureC?: string | null;
  heartRateBpm?: number | null;
  spo2Percent?: number | null;
  additionalNotes?: string;
}

export interface SymptomTriageOutput {
  urgencyCategory: 'routine' | 'priority' | 'urgent' | 'critical';
  riskScore: number;
  aiSummary: string;
  possibleNextSteps: string[];
  warningFlags: string[];
  requiresClinicalReview: boolean;
  disclaimer: string;
  modelUsed: string;
}

const TRIAGE_SCHEMA = {
  type: 'object',
  properties: {
    urgencyCategory: {
      type: 'string',
      enum: ['routine', 'priority', 'urgent', 'critical'],
      description: 'Predefined triage urgency category based on reported symptoms and severity.',
    },
    riskScore: {
      type: 'integer',
      description: 'Relative informational acuity indicator between 0 and 100 (NOT a probability of disease).',
    },
    aiSummary: {
      type: 'string',
      description: 'Clear, empathetic, non-diagnostic informational summary explaining how the reported symptoms relate to the urgency tier.',
    },
    possibleNextSteps: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 concrete, safe care-navigation next steps.',
    },
    warningFlags: {
      type: 'array',
      items: { type: 'string' },
      description: 'Red-flag symptoms to watch for that warrant immediate emergency medical care.',
    },
    requiresClinicalReview: {
      type: 'boolean',
      description: 'True if the case should be flagged for prompt clinician review.',
    },
  },
  required: [
    'urgencyCategory',
    'riskScore',
    'aiSummary',
    'possibleNextSteps',
    'warningFlags',
    'requiresClinicalReview',
  ],
};

export async function generateSymptomTriage(
  input: SymptomTriageInput,
): Promise<SymptomTriageOutput> {
  const model = 'gemini-helium';
  const prompt = [
    'Analyze the following patient-submitted symptom report for informational triage navigation only.',
    `Chief complaint: ${input.chiefComplaint}`,
    `Selected symptoms: ${input.symptoms.join(', ') || 'None selected'}`,
    `Duration: ${input.duration}`,
    `Self-reported severity (1-10): ${input.severityScore}`,
    input.age ? `Age: ${input.age}` : '',
    input.gender ? `Gender: ${input.gender}` : '',
    input.knownConditions ? `Known conditions: ${input.knownConditions}` : '',
    input.temperatureC ? `Reported temperature (C): ${input.temperatureC}` : '',
    input.heartRateBpm ? `Reported heart rate (bpm): ${input.heartRateBpm}` : '',
    input.spo2Percent ? `Reported SpO2 (%): ${input.spo2Percent}` : '',
    input.additionalNotes ? `Additional patient notes: ${input.additionalNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model,
    input: prompt,
    system_instruction:
      'You are CareNexus AI, an informational healthcare triage assistant. You must NEVER provide a medical diagnosis, prescribe medications, or claim certainty about a condition. Categorize the submission conservatively into routine, priority, urgent, or critical based on clinical red flags (e.g., chest pain, severe shortness of breath, sudden confusion, uncontrolled bleeding, SpO2 < 92%, severity >= 8). Recommend human clinical review whenever severity >= 6, duration is prolonged, or red flags appear. Always speak calmly, clearly, and empathetically.',
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: TRIAGE_SCHEMA,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('AI triage assistant returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(rawText) as {
    urgencyCategory: 'routine' | 'priority' | 'urgent' | 'critical';
    riskScore: number;
    aiSummary: string;
    possibleNextSteps: string[];
    warningFlags: string[];
    requiresClinicalReview: boolean;
  };

  const validUrgency = ['routine', 'priority', 'urgent', 'critical'].includes(parsed.urgencyCategory)
    ? parsed.urgencyCategory
    : 'priority';

  return {
    urgencyCategory: validUrgency,
    riskScore: Math.max(0, Math.min(100, Math.round(Number(parsed.riskScore) || 35))),
    aiSummary: parsed.aiSummary,
    possibleNextSteps: Array.isArray(parsed.possibleNextSteps) ? parsed.possibleNextSteps : [],
    warningFlags: Array.isArray(parsed.warningFlags) ? parsed.warningFlags : [],
    requiresClinicalReview: Boolean(parsed.requiresClinicalReview),
    disclaimer:
      'Informational AI assessment only — this is NOT a medical diagnosis. Final clinical decisions rest strictly with qualified healthcare professionals. If experiencing a life-threatening emergency, contact local emergency services immediately.',
    modelUsed: model,
  };
}
