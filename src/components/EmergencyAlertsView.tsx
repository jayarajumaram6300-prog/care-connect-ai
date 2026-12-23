import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Loader2, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { AppView, EmergencyAlertRecord, PatientProfile, UserInfo } from '../types.ts';

interface EmergencyAlertsViewProps {
  user: UserInfo | null;
  patientProfile: PatientProfile | null;
  onNavigate: (view: AppView) => void;
  onStatsChanged: () => void;
}

function statusLabel(status: string): { text: string; className: string } {
  switch (status) {
    case 'triggered':
      return { text: 'Triggered', className: 'text-[#DC2626] font-semibold' };
    case 'escalated':
      return { text: 'Escalated', className: 'text-[#B45309] font-semibold' };
    case 'acknowledged':
      return { text: 'Acknowledged', className: 'text-[#2563EB] font-semibold' };
    case 'resolved':
      return { text: 'Resolved', className: 'text-[#16A34A] font-semibold' };
    default:
      return { text: status, className: 'text-[#486581]' };
  }
}

export default function EmergencyAlertsView({
  user,
  patientProfile,
  onNavigate,
  onStatsChanged,
}: EmergencyAlertsViewProps) {
  const [alerts, setAlerts] = useState<EmergencyAlertRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [alertType, setAlertType] = useState('Severe Symptom Escalation');
  const [severity, setSeverity] = useState<'urgent' | 'critical'>('urgent');
  const [message, setMessage] = useState('');
  const [locationInfo, setLocationInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAlerts = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await apiRequest<{ alerts: EmergencyAlertRecord[] }>('/api/alerts', {}, true);
      setAlerts(data.alerts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load alerts.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{ alert: EmergencyAlertRecord; notice: string }>(
        '/api/alerts',
        {
          method: 'POST',
          body: JSON.stringify({
            alertType,
            severity,
            message,
            locationInfo: locationInfo.trim() || 'Not provided',
          }),
        },
        true,
      );
      setNotice(data.notice);
      setMessage('');
      setLocationInfo('');
      await loadAlerts();
      onStatsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit emergency alert.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-[780px] mx-auto px-6 py-20 text-center">
        <p className="text-sm font-medium text-[#DC2626] mb-2">Module 6</p>
        <h1 className="text-3xl font-bold text-[#102A43] mb-4">Emergency Alert Workflow</h1>
        <p className="text-base text-[#486581] mb-8 max-w-xl mx-auto">
          Sign in to trigger an alert in the authorized CareNexus clinical queue or track
          previous alert acknowledgements and timestamps.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="px-6 py-3 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer"
        >
          Sign In to Access Alerts
        </button>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-gradient-to-r from-[#FFF5F5] via-white to-[#FFF7ED] border-b border-[#FECACA]/70">
        <div className="max-w-[1200px] mx-auto px-6 py-9">
          <p className="text-sm font-semibold text-[#DC2626] mb-1">Authorized Escalation Queue</p>
          <h1 className="text-3xl font-bold text-[#102A43] tracking-tight">
            Emergency Alert Management
          </h1>
          <p className="text-sm text-[#486581] mt-2 max-w-2xl">
            Alerts recorded here are queued directly inside the CareNexus Doctor Dashboard for
            authorized review, acknowledgement, and escalation tracking.
          </p>
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-10">

      {/* Honest safety disclaimer banner */}
      <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-start gap-3 text-sm text-[#7F1D1D]">
        <ShieldAlert className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Important delivery disclosure:</strong> External SMS, voice, and EMS
          dispatch gateways are not connected in this environment. CareNexus records alerts in
          the internal clinical queue and never reports external notification delivery as
          confirmed. For an immediate life-threatening emergency, call your local emergency
          number directly.
        </p>
      </div>

      {user.role === 'patient' && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#DCE6F1] rounded-xl p-6 sm:p-8 space-y-5"
        >
          <h2 className="text-lg font-semibold text-[#102A43]">Submit Priority Alert</h2>
          {!patientProfile && (
            <p className="text-sm text-[#B45309]">
              Please{' '}
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="underline font-medium cursor-pointer"
              >
                complete your patient profile
              </button>{' '}
              before triggering an alert.
            </p>
          )}
          {error && (
            <div className="p-3.5 text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3.5 text-sm text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
              <span>{notice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#334E68] mb-1.5">Alert Type *</label>
              <select
                value={alertType}
                onChange={(e) => setAlertType(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg bg-white focus:outline-none focus:border-[#DC2626]"
              >
                <option>Severe Symptom Escalation</option>
                <option>Chest Pain or Breathing Concern</option>
                <option>Sudden Dizziness or Fainting</option>
                <option>Urgent Medication Reaction</option>
                <option>Caregiver Assistance Request</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334E68] mb-1.5">Severity *</label>
              <div className="flex items-center gap-2 p-1 bg-[#F5F8FC] rounded-lg">
                <button
                  type="button"
                  onClick={() => setSeverity('urgent')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    severity === 'urgent'
                      ? 'bg-[#F59E0B] text-[#102A43]'
                      : 'text-[#486581] hover:text-[#102A43]'
                  }`}
                >
                  Urgent
                </button>
                <button
                  type="button"
                  onClick={() => setSeverity('critical')}
                  className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    severity === 'critical'
                      ? 'bg-[#DC2626] text-white'
                      : 'text-[#486581] hover:text-[#102A43]'
                  }`}
                >
                  Critical
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334E68] mb-1.5">
              Description of Urgent Concern *
            </label>
            <textarea
              rows={3}
              required
              minLength={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Summarize symptoms, onset time, and whether anyone is with you..."
              className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#DC2626]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334E68] mb-1.5">
              Current Location / Ward (Optional)
            </label>
            <input
              type="text"
              value={locationInfo}
              onChange={(e) => setLocationInfo(e.target.value)}
              placeholder="e.g., Home residence or room number"
              className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#DC2626]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !patientProfile}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Record Alert in Care Queue
          </button>
        </form>
      )}

      {/* Alert History Table */}
      <section className="bg-white border border-[#DCE6F1] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE6F1] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#102A43]">Alert History & Tracking</h2>
          <span className="text-xs text-[#627D98] tabular-nums">{alerts.length} alerts</span>
        </div>

        {loading ? (
          <div className="p-8 text-sm text-[#627D98]">Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#627D98]">
            No emergency alerts recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F5F8FC] border-b border-[#DCE6F1] text-xs font-medium text-[#486581]">
                <tr>
                  <th className="px-6 py-3">Code</th>
                  <th className="px-6 py-3">Type & Details</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Notification Channel</th>
                  <th className="px-6 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE6F1]">
                {alerts.map((alert) => {
                  const st = statusLabel(alert.status);
                  return (
                    <tr key={alert.id} className="hover:bg-[#F5F8FC]/60">
                      <td className="px-6 py-4 font-mono text-xs text-[#334E68] tabular-nums whitespace-nowrap">
                        {alert.alertCode}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-medium text-[#102A43]">
                          {alert.alertType}
                          <span className="text-xs font-normal text-[#627D98]"> · {alert.severity}</span>
                        </p>
                        <p className="text-xs text-[#486581] mt-1">{alert.message}</p>
                        {alert.clinicalFollowUp && (
                          <p className="text-xs text-[#0D9488] mt-1">
                            Follow-up: {alert.clinicalFollowUp}
                          </p>
                        )}
                      </td>
                      <td className={`px-6 py-4 text-xs whitespace-nowrap ${st.className}`}>
                        {st.text}
                      </td>
                      <td className="px-6 py-4 text-xs text-[#627D98]">
                        {alert.notificationChannel}
                      </td>
                      <td className="px-6 py-4 text-xs text-[#627D98] tabular-nums whitespace-nowrap">
                        <div>{new Date(alert.createdAt).toLocaleString()}</div>
                        {alert.acknowledgedAt && (
                          <div className="text-[#2563EB] mt-0.5">
                            Ack: {new Date(alert.acknowledgedAt).toLocaleString()}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
