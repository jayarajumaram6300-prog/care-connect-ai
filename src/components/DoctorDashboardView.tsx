import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type {
  AppView,
  DoctorProfile,
  EmergencyAlertRecord,
  SubmissionRecord,
  UserInfo,
} from '../types.ts';

interface DoctorDashboardViewProps {
  user: UserInfo | null;
  doctorProfile: DoctorProfile | null;
  onNavigate: (view: AppView) => void;
  onDoctorUpdated: (profile: DoctorProfile) => void;
  onStatsChanged: () => void;
}

export default function DoctorDashboardView({
  user,
  doctorProfile,
  onNavigate,
  onDoctorUpdated,
  onStatsChanged,
}: DoctorDashboardViewProps) {
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlertRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filterUrgency, setFilterUrgency] = useState('all');
  const [selected, setSelected] = useState<SubmissionRecord | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'pending_review' | 'in_review' | 'reviewed' | 'escalated'>('reviewed');
  const [doctorNotes, setDoctorNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [followUpNotes, setFollowUpNotes] = useState<Record<number, string>>({});

  const isAuthorized = user && (user.role === 'doctor' || user.role === 'admin');

  const loadData = useCallback(async () => {
    if (!isAuthorized) return;
    setLoading(true);
    setError('');
    try {
      const [queueRes, alertRes] = await Promise.all([
        apiRequest<{ submissions: SubmissionRecord[] }>('/api/doctor/queue', {}, true),
        apiRequest<{ alerts: EmergencyAlertRecord[] }>('/api/alerts', {}, true),
      ]);
      setSubmissions(queueRes.submissions);
      setAlerts(alertRes.alerts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load doctor dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [isAuthorized]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveReview = async () => {
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      await apiRequest(
        `/api/doctor/submissions/${selected.id}/review`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: reviewStatus, doctorNotes }),
        },
        true,
      );
      setSelected(null);
      await loadData();
      onStatsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update clinical review.');
    } finally {
      setSaving(false);
    }
  };

  const handleAlertAction = async (
    alertId: number,
    status: 'acknowledged' | 'escalated' | 'resolved',
  ) => {
    setError('');
    try {
      await apiRequest(
        `/api/alerts/${alertId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            clinicalFollowUp: followUpNotes[alertId] || '',
          }),
        },
        true,
      );
      await loadData();
      onStatsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update alert status.');
    }
  };

  const handleAvailability = async (status: 'on_duty' | 'on_call' | 'off_duty') => {
    try {
      const res = await apiRequest<{ doctorProfile: DoctorProfile }>(
        '/api/doctor/availability',
        {
          method: 'PATCH',
          body: JSON.stringify({ availabilityStatus: status }),
        },
        true,
      );
      onDoctorUpdated(res.doctorProfile);
      onStatsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change availability.');
    }
  };

  if (!isAuthorized) {
    return (
      <div className="max-w-[760px] mx-auto px-6 py-20 text-center">
        <ShieldCheck className="w-10 h-10 text-[#2563EB] mx-auto mb-4" />
        <h1 className="text-3xl font-bold text-[#102A43] mb-3">Doctor Dashboard</h1>
        <p className="text-base text-[#486581] mb-8 max-w-xl mx-auto leading-relaxed">
          {user
            ? 'Your current account does not have physician permissions. Please sign in with a doctor or administrator account.'
            : 'Authorized physicians sign in here to review flagged symptom assessments, record clinical notes, and acknowledge emergency alerts.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer"
          >
            Doctor Sign In
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="px-6 py-2.5 text-sm font-semibold text-[#102A43] bg-white border border-[#BCCCDC] rounded-lg hover:bg-[#F5F8FC] cursor-pointer"
          >
            Provision Doctor (Admin)
          </button>
        </div>
      </div>
    );
  }

  const filtered =
    filterUrgency === 'all'
      ? submissions
      : submissions.filter((s) => s.urgencyCategory === filterUrgency);

  const openAlerts = alerts.filter((a) => a.status === 'triggered' || a.status === 'escalated');
  const flaggedCount = submissions.filter((s) => s.requiresClinicalReview).length;

  return (
    <div>
      <section className="bg-care-navy text-white">
        <div className="max-w-[1200px] mx-auto px-6 py-9 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#2DD4BF] mb-1">
              Clinical Review Console{doctorProfile ? ` · ${doctorProfile.specialty}` : ''}
            </p>
            <h1 className="text-3xl font-bold text-white tracking-tight">Doctor Dashboard</h1>
          </div>

          {doctorProfile && (
            <div className="flex items-center gap-1 p-1 bg-white/10 border border-white/15 rounded-lg">
              {(['on_duty', 'on_call', 'off_duty'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => handleAvailability(status)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                    doctorProfile.availabilityStatus === status
                      ? 'bg-[#2DD4BF] text-[#0F172A] font-semibold'
                      : 'text-[#E2E8F0] hover:text-white'
                  }`}
                >
                  {status === 'on_duty' ? 'On Duty' : status === 'on_call' ? 'On Call' : 'Off Duty'}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-10">

      {error && (
        <div className="p-4 text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
          {error}
        </div>
      )}

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white border border-[#DCE6F1] rounded-xl p-5">
          <p className="text-xs text-[#627D98]">Total submissions</p>
          <p className="text-2xl font-bold text-[#102A43] tabular-nums mt-1">{submissions.length}</p>
        </div>
        <div className="bg-white border border-[#DCE6F1] rounded-xl p-5">
          <p className="text-xs text-[#627D98]">Flagged for review</p>
          <p className="text-2xl font-bold text-[#2563EB] tabular-nums mt-1">{flaggedCount}</p>
        </div>
        <div className="bg-white border border-[#DCE6F1] rounded-xl p-5">
          <p className="text-xs text-[#627D98]">Open alerts</p>
          <p className="text-2xl font-bold text-[#DC2626] tabular-nums mt-1">{openAlerts.length}</p>
        </div>
        <div className="bg-white border border-[#DCE6F1] rounded-xl p-5">
          <p className="text-xs text-[#627D98]">Completed reviews</p>
          <p className="text-2xl font-bold text-[#16A34A] tabular-nums mt-1">
            {submissions.filter((s) => s.status === 'reviewed').length}
          </p>
        </div>
      </div>

      {/* Patient Triage Queue */}
      <section className="bg-white border border-[#DCE6F1] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE6F1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#102A43]">Patient Symptom & Triage Queue</h2>
          <div className="flex items-center gap-1 p-1 bg-[#F5F8FC] rounded-lg">
            {['all', 'critical', 'urgent', 'priority', 'routine'].map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setFilterUrgency(tier)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                  filterUrgency === tier
                    ? 'bg-white text-[#102A43] shadow-sm'
                    : 'text-[#627D98] hover:text-[#102A43]'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-sm text-[#627D98]">Loading patient queue...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#627D98]">
            No submissions match the selected urgency filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F5F8FC] border-b border-[#DCE6F1] text-xs font-medium text-[#486581]">
                <tr>
                  <th className="px-6 py-3">Case</th>
                  <th className="px-6 py-3">Patient</th>
                  <th className="px-6 py-3">Urgency</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE6F1]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F5F8FC]/60">
                    <td className="px-6 py-4">
                      <p className="font-mono text-xs text-[#627D98] tabular-nums">{item.referenceCode}</p>
                      <p className="font-medium text-[#102A43] mt-0.5">{item.chiefComplaint}</p>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#486581] whitespace-nowrap">
                      <p className="font-medium text-[#102A43] text-sm">{item.patientName}</p>
                      <p className="tabular-nums">
                        {item.patientAge}y · {item.patientGender}
                      </p>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold capitalize">
                      <span
                        className={
                          item.urgencyCategory === 'critical'
                            ? 'text-[#DC2626]'
                            : item.urgencyCategory === 'urgent'
                              ? 'text-[#B45309]'
                              : item.urgencyCategory === 'priority'
                                ? 'text-[#2563EB]'
                                : 'text-[#16A34A]'
                        }
                      >
                        {item.urgencyCategory || 'unrated'}
                      </span>
                      {item.riskScore !== null && (
                        <span className="text-[#627D98] font-normal tabular-nums"> ({item.riskScore})</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-[#486581] capitalize whitespace-nowrap">
                      {item.status.replace('_', ' ')}
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(item);
                          setReviewStatus(item.status);
                          setDoctorNotes(item.doctorNotes || '');
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EAF4FF] rounded-lg hover:bg-[#DBEAFE] cursor-pointer"
                      >
                        Review Case
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Review Case Modal/Panel */}
      {selected && (
        <div className="bg-white border border-[#2563EB]/40 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[#DCE6F1] pb-4">
            <div>
              <p className="font-mono text-xs text-[#627D98] tabular-nums">{selected.referenceCode}</p>
              <h3 className="text-xl font-bold text-[#102A43] mt-1">{selected.chiefComplaint}</h3>
              <p className="text-xs text-[#486581] mt-1">
                {selected.patientName} · {selected.patientAge}y {selected.patientGender} · Phone: {selected.patientPhone}
                {selected.isSimulatedReading ? ' · Simulated vitals' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs font-medium text-[#627D98] hover:text-[#102A43] cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#102A43]">Patient-Submitted Details</p>
              <p className="text-[#486581]">
                <strong>Symptoms:</strong> {(selected.symptoms ?? []).join(', ') || 'None'}
              </p>
              <p className="text-[#486581] tabular-nums">
                <strong>Severity:</strong> {selected.severityScore ?? '—'}/10 · <strong>Duration:</strong> {selected.duration || '—'}
              </p>
              <p className="text-[#486581] tabular-nums">
                <strong>Vitals:</strong> Temp {selected.temperatureC || '—'}°C · HR {selected.heartRateBpm ?? '—'} bpm · SpO2 {selected.spo2Percent ?? '—'}%
              </p>
              <p className="text-[#486581]">
                <strong>Known conditions:</strong> {selected.knownConditions || 'None reported'}
              </p>
              {selected.additionalNotes && (
                <p className="text-[#486581]">
                  <strong>Notes:</strong> {selected.additionalNotes}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#102A43]">
                AI-Assisted Triage Summary (Non-Diagnostic)
              </p>
              <p className="text-[#486581] leading-relaxed">{selected.aiSummary || 'No AI summary stored.'}</p>
              <div className="grid grid-cols-1 gap-3 pt-2">
                <label className="block text-xs font-medium text-[#334E68]">
                  Clinical Review Status
                </label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as typeof reviewStatus)}
                  className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg bg-white"
                >
                  <option value="pending_review">Pending review</option>
                  <option value="in_review">In review</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="escalated">Escalated</option>
                </select>
                <textarea
                  rows={3}
                  value={doctorNotes}
                  onChange={(e) => setDoctorNotes(e.target.value)}
                  placeholder="Record clinical assessment notes and patient follow-up plan..."
                  className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveReview}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  Save Clinical Review
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Alert Handling Queue */}
      <section className="bg-white border border-[#DCE6F1] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE6F1]">
          <h2 className="text-base font-semibold text-[#102A43]">Emergency Alert Queue</h2>
        </div>

        {alerts.length === 0 ? (
          <div className="p-8 text-sm text-[#627D98] text-center">No alerts in queue.</div>
        ) : (
          <div className="divide-y divide-[#DCE6F1]">
            {alerts.map((alert) => (
              <div key={alert.id} className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <p className="text-xs font-mono text-[#627D98] tabular-nums">
                    {alert.alertCode} · {new Date(alert.createdAt).toLocaleString()} ·{' '}
                    <span className={alert.status === 'triggered' ? 'text-[#DC2626] font-semibold' : 'text-[#2563EB]'}>
                      {alert.status.toUpperCase()}
                    </span>
                  </p>
                  <p className="text-sm font-semibold text-[#102A43]">
                    {alert.patientName} — {alert.alertType} ({alert.severity})
                  </p>
                  <p className="text-sm text-[#486581]">{alert.message}</p>
                  <p className="text-xs text-[#627D98]">
                    Phone: {alert.patientPhone} · Emergency contact: {alert.emergencyContactName || '—'} ({alert.emergencyContactPhone || '—'})
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <input
                    type="text"
                    placeholder="Follow-up note..."
                    value={followUpNotes[alert.id] ?? alert.clinicalFollowUp ?? ''}
                    onChange={(e) =>
                      setFollowUpNotes((prev) => ({ ...prev, [alert.id]: e.target.value }))
                    }
                    className="px-3 py-1.5 text-xs border border-[#BCCCDC] rounded-lg w-full sm:w-44"
                  />
                  {alert.status !== 'acknowledged' && (
                    <button
                      type="button"
                      onClick={() => handleAlertAction(alert.id, 'acknowledged')}
                      className="px-3 py-1.5 text-xs font-medium text-[#2563EB] border border-[#BFDBFE] rounded-lg hover:bg-[#EAF4FF] cursor-pointer whitespace-nowrap"
                    >
                      Acknowledge
                    </button>
                  )}
                  {alert.status !== 'escalated' && alert.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() => handleAlertAction(alert.id, 'escalated')}
                      className="px-3 py-1.5 text-xs font-medium text-[#B45309] border border-[#FDE68A] rounded-lg hover:bg-[#FFFBEB] cursor-pointer whitespace-nowrap"
                    >
                      Escalate
                    </button>
                  )}
                  {alert.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() => handleAlertAction(alert.id, 'resolved')}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D] cursor-pointer whitespace-nowrap"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
