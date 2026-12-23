import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { AppView, PatientProfile, SubmissionRecord, UserInfo } from '../types.ts';

interface SymptomTriageViewProps {
  user: UserInfo | null;
  patientProfile: PatientProfile | null;
  onNavigate: (view: AppView) => void;
  onStatsChanged: () => void;
}

const SYMPTOM_OPTIONS = [
  'Fever',
  'Dry cough',
  'Chest tightness',
  'Shortness of breath',
  'Headache',
  'Dizziness',
  'Fatigue',
  'Nausea',
  'Abdominal pain',
  'Sore throat',
  'Body aches',
  'Palpitations',
  'Rash',
  'Joint swelling',
];

function urgencyStyle(category: string | null): { label: string; textClass: string } {
  switch (category) {
    case 'critical':
      return { label: 'Critical Urgency', textClass: 'text-[#DC2626] font-semibold' };
    case 'urgent':
      return { label: 'Urgent Attention', textClass: 'text-[#B45309] font-semibold' };
    case 'priority':
      return { label: 'Priority Review', textClass: 'text-[#2563EB] font-semibold' };
    default:
      return { label: 'Routine Care', textClass: 'text-[#16A34A] font-semibold' };
  }
}

export default function SymptomTriageView({
  user,
  patientProfile,
  onNavigate,
  onStatsChanged,
}: SymptomTriageViewProps) {
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [duration, setDuration] = useState('1–2 days');
  const [severityScore, setSeverityScore] = useState(4);
  const [temperatureC, setTemperatureC] = useState('');
  const [heartRateBpm, setHeartRateBpm] = useState('');
  const [spo2Percent, setSpo2Percent] = useState('');
  const [isSimulatedReading, setIsSimulatedReading] = useState(false);
  const [additionalNotes, setAdditionalNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [latestResult, setLatestResult] = useState<{
    referenceCode: string;
    urgencyCategory: string;
    riskScore: number;
    aiSummary: string;
    possibleNextSteps: string[];
    warningFlags: string[];
    requiresClinicalReview: boolean;
    disclaimer: string;
  } | null>(null);

  const [history, setHistory] = useState<SubmissionRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    setLoadingHistory(true);
    try {
      const data = await apiRequest<{ submissions: SubmissionRecord[] }>(
        '/api/patient/submissions',
        {},
        true,
      );
      setHistory(data.submissions);
    } catch {
      // ignore if user has no submissions yet
    } finally {
      setLoadingHistory(false);
    }
  }, [user]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const toggleSymptom = (symptom: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(symptom) ? prev.filter((s) => s !== symptom) : [...prev, symptom],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLatestResult(null);

    if (selectedSymptoms.length === 0) {
      setError('Please select at least one symptom before running the assessment.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<{
        submission: { referenceCode: string };
        assessment: {
          urgencyCategory: string;
          riskScore: number;
          aiSummary: string;
          possibleNextSteps: string[];
          warningFlags: string[];
          requiresClinicalReview: boolean;
          disclaimer: string;
        };
      }>(
        '/api/symptoms/analyze',
        {
          method: 'POST',
          body: JSON.stringify({
            chiefComplaint,
            symptoms: selectedSymptoms,
            duration,
            severityScore,
            temperatureC: temperatureC.trim() || null,
            heartRateBpm: heartRateBpm.trim() ? Number(heartRateBpm) : null,
            spo2Percent: spo2Percent.trim() ? Number(spo2Percent) : null,
            additionalNotes,
            isSimulatedReading,
          }),
        },
        true,
      );

      setLatestResult({
        referenceCode: data.submission.referenceCode,
        ...data.assessment,
      });
      setChiefComplaint('');
      setSelectedSymptoms([]);
      setAdditionalNotes('');
      setTemperatureC('');
      setHeartRateBpm('');
      setSpo2Percent('');
      setSeverityScore(4);
      setIsSimulatedReading(false);
      await loadHistory();
      onStatsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete AI triage assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-[780px] mx-auto px-6 py-20 text-center">
        <p className="text-sm font-medium text-[#0D9488] mb-2">Modules 4 & 5</p>
        <h1 className="text-3xl font-bold text-[#102A43] mb-4">
          AI Symptom Checker & Structured Triage
        </h1>
        <p className="text-base text-[#486581] mb-8 max-w-xl mx-auto">
          Sign in or register a patient account to submit symptoms, receive AI-assisted
          informational triage guidance, and save assessments to your health record.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="px-6 py-3 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer"
        >
          Sign In or Register
        </button>
      </div>
    );
  }

  if (user.role === 'patient' && !patientProfile) {
    return (
      <div className="max-w-[780px] mx-auto px-6 py-20 text-center">
        <h1 className="text-2xl font-bold text-[#102A43] mb-3">
          Complete Your Patient Profile First
        </h1>
        <p className="text-sm text-[#486581] mb-6">
          Please add your age, gender, and contact phone before running a symptom triage assessment.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] cursor-pointer"
        >
          Go to Profile Settings
        </button>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-care-header border-b border-[#D6E3F0]">
        <div className="max-w-[1200px] mx-auto px-6 py-9 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#0D9488] mb-1">
              Symptom Intake & Triage Assessment
            </p>
            <h1 className="text-3xl font-bold text-[#102A43] tracking-tight">
              AI-Assisted Symptom Checker
            </h1>
            <p className="text-sm text-[#486581] mt-2 max-w-2xl">
              Submit current symptoms for structured urgency categorization and suggested next
              steps. Results are informational only and are not a medical diagnosis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            Trigger Emergency Alert
          </button>
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-12">

      {/* Main Split: Intake Form + Result Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-[#DCE6F1] rounded-xl p-6 sm:p-8 space-y-6"
        >
          <div className="p-4 bg-[#EAF4FF] border border-[#BFDBFE] rounded-lg text-xs text-[#102A43] leading-relaxed">
            <strong>Non-diagnostic disclaimer:</strong> This tool uses Gemini AI to organize
            patient-reported information into urgency tiers. It does not diagnose medical
            conditions or replace evaluation by a licensed clinician.
          </div>

          {error && (
            <div className="p-4 text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#334E68] mb-1.5">
              Main Health Concern *
            </label>
            <input
              type="text"
              required
              minLength={5}
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="e.g., Persistent dry cough and mild fever for two days"
              className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-[#334E68] mb-2">
              Select Reported Symptoms * ({selectedSymptoms.length} selected)
            </p>
            <div className="flex flex-wrap gap-2">
              {SYMPTOM_OPTIONS.map((symptom) => {
                const active = selectedSymptoms.includes(symptom);
                return (
                  <button
                    key={symptom}
                    type="button"
                    onClick={() => toggleSymptom(symptom)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'bg-[#F5F8FC] text-[#334E68] border-[#DCE6F1] hover:border-[#9FB3C8]'
                    }`}
                  >
                    {symptom}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-medium text-[#334E68] mb-1.5">
                Duration *
              </label>
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
              >
                <option>Less than 6 hours</option>
                <option>6–24 hours</option>
                <option>1–2 days</option>
                <option>3–7 days</option>
                <option>More than 1 week</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[#334E68]">
                  Self-Reported Severity (1–10)
                </label>
                <span className="font-mono text-sm font-semibold text-[#102A43] tabular-nums">
                  {severityScore} / 10
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={severityScore}
                onChange={(e) => setSeverityScore(Number(e.target.value))}
                className="w-full accent-[#2563EB]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#DCE6F1] space-y-4">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs font-medium text-[#334E68]">
                Optional Vital Readings
              </p>
              <label className="inline-flex items-center gap-2 text-xs text-[#486581] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSimulatedReading}
                  onChange={(e) => setIsSimulatedReading(e.target.checked)}
                  className="accent-[#0D9488]"
                />
                Mark as simulated demo reading
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-[#627D98] mb-1">Temp (°C)</label>
                <input
                  type="text"
                  value={temperatureC}
                  onChange={(e) => setTemperatureC(e.target.value)}
                  placeholder="37.2"
                  className="w-full px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg tabular-nums focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#627D98] mb-1">Heart Rate (bpm)</label>
                <input
                  type="number"
                  min={30}
                  max={240}
                  value={heartRateBpm}
                  onChange={(e) => setHeartRateBpm(e.target.value)}
                  placeholder="78"
                  className="w-full px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg tabular-nums focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#627D98] mb-1">SpO2 (%)</label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={spo2Percent}
                  onChange={(e) => setSpo2Percent(e.target.value)}
                  placeholder="98"
                  className="w-full px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg tabular-nums focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334E68] mb-1.5">
              Additional Context (Optional)
            </label>
            <textarea
              rows={3}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="Include medications taken, recent travel, or anything that worsens/improves symptoms..."
              className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Analyzing symptoms...' : 'Run AI Triage Assessment'}
          </button>
        </form>

        {/* Triage Assessment Result Panel */}
        <div className="lg:col-span-5 bg-white border border-[#DCE6F1] rounded-xl p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-[#102A43] mb-4">Triage Assessment Output</h2>

          {!latestResult ? (
            <div className="py-12 text-center">
              <ShieldAlert className="w-8 h-8 text-[#9FB3C8] mx-auto mb-3" />
              <p className="text-sm font-medium text-[#334E68]">No active assessment yet</p>
              <p className="text-xs text-[#627D98] mt-1 max-w-xs mx-auto leading-relaxed">
                Complete the questionnaire on the left to generate a structured urgency
                category, next steps, and warning signs.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-baseline justify-between border-b border-[#DCE6F1] pb-4">
                <div>
                  <p className="text-xs text-[#627D98] font-mono tabular-nums">
                    {latestResult.referenceCode}
                  </p>
                  <p className={`text-xl mt-1 ${urgencyStyle(latestResult.urgencyCategory).textClass}`}>
                    {urgencyStyle(latestResult.urgencyCategory).label}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#627D98]">Acuity index</p>
                  <p className="text-2xl font-bold font-mono text-[#102A43] tabular-nums">
                    {latestResult.riskScore}/100
                  </p>
                </div>
              </div>

              <div className="text-sm text-[#334E68] leading-relaxed">
                {latestResult.aiSummary}
              </div>

              {latestResult.requiresClinicalReview && (
                <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg flex items-start gap-2.5 text-xs text-[#92400E]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                  <span>
                    This case has been flagged for human physician review inside the Doctor Dashboard.
                  </span>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-[#102A43] mb-2">Possible Next Steps</p>
                <ul className="space-y-2 text-sm text-[#486581]">
                  {latestResult.possibleNextSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {latestResult.warningFlags.length > 0 && (
                <div className="pt-4 border-t border-[#DCE6F1]">
                  <p className="text-xs font-semibold text-[#DC2626] mb-2">
                    Red-Flag Warning Signs
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#7F1D1D] list-disc pl-4">
                    {latestResult.warningFlags.map((flag, i) => (
                      <li key={i}>{flag}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="pt-4 border-t border-[#DCE6F1] text-xs text-[#627D98] leading-relaxed">
                {latestResult.disclaimer}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Patient Submission History */}
      <section className="bg-white border border-[#DCE6F1] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE6F1] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#102A43]">Your Submission History</h2>
          <span className="text-xs text-[#627D98] tabular-nums">
            {history.length} {history.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {loadingHistory ? (
          <div className="p-8 text-sm text-[#627D98]">Loading submissions...</div>
        ) : history.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#627D98]">
            No symptom submissions yet. Your assessments and doctor review notes will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F5F8FC] border-b border-[#DCE6F1] text-xs font-medium text-[#486581]">
                <tr>
                  <th className="px-6 py-3">Reference</th>
                  <th className="px-6 py-3">Chief Complaint</th>
                  <th className="px-6 py-3">Triage Tier</th>
                  <th className="px-6 py-3">Review Status</th>
                  <th className="px-6 py-3">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE6F1]">
                {history.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F5F8FC]/60">
                    <td className="px-6 py-3.5 font-mono text-xs text-[#334E68] tabular-nums whitespace-nowrap">
                      {row.referenceCode}
                    </td>
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-[#102A43]">{row.chiefComplaint}</p>
                      {row.doctorNotes && (
                        <p className="text-xs text-[#0D9488] mt-1">
                          Clinician note: {row.doctorNotes}
                        </p>
                      )}
                    </td>
                    <td className={`px-6 py-3.5 whitespace-nowrap text-xs ${urgencyStyle(row.urgencyCategory).textClass}`}>
                      {urgencyStyle(row.urgencyCategory).label}
                      {row.riskScore !== null ? ` (${row.riskScore})` : ''}
                    </td>
                    <td className="px-6 py-3.5 whitespace-nowrap text-xs text-[#486581] capitalize">
                      {row.status.replace('_', ' ')}
                    </td>
                    <td className="px-6 py-3.5 whitespace-nowrap text-xs text-[#627D98] tabular-nums">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
