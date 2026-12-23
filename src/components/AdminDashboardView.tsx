import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2, Lock } from 'lucide-react';
import { apiRequest, setMemorySessionToken } from '../lib/api.ts';
import type {
  AdminUserRow,
  AuditLogRow,
  ContactInquiryRow,
  DoctorProfile,
  PatientProfile,
  UserInfo,
  UserRole,
} from '../types.ts';

interface AdminDashboardViewProps {
  user: UserInfo | null;
  onAuthenticated: (payload: {
    user: UserInfo;
    patientProfile: PatientProfile | null;
    doctorProfile: DoctorProfile | null;
  }) => void;
  onStatsChanged: () => void;
}

type AdminTab = 'overview' | 'users' | 'inquiries' | 'audit';

const URGENCY_COLORS: Record<string, string> = {
  routine: '#16A34A',
  priority: '#2563EB',
  urgent: '#F59E0B',
  critical: '#DC2626',
};

const ALERT_COLORS = ['#DC2626', '#2563EB', '#F59E0B', '#16A34A'];

export default function AdminDashboardView({
  user,
  onAuthenticated,
  onStatsChanged,
}: AdminDashboardViewProps) {
  const [adminStatus, setAdminStatus] = useState<{
    configured: boolean;
    source: 'env' | 'claimed' | 'unclaimed';
  } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<AdminTab>('overview');

  const [overview, setOverview] = useState<{
    totals: {
      users: number;
      patients: number;
      doctors: number;
      submissions: number;
      newInquiries: number;
      auditEvents: number;
    };
    urgencyDistribution: Array<{ category: string; count: number }>;
    alertStatusDistribution: Array<{ status: string; count: number }>;
  } | null>(null);
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiryRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Add Doctor form
  const [docName, setDocName] = useState('');
  const [docEmail, setDocEmail] = useState('');
  const [docPassword, setDocPassword] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('Internal Medicine');
  const [docLicense, setDocLicense] = useState('');
  const [docDept, setDocDept] = useState('Acute Triage Unit');
  const [docPhone, setDocPhone] = useState('');
  const [docSuccess, setDocSuccess] = useState('');

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) {
      apiRequest<{ configured: boolean; source: 'env' | 'claimed' | 'unclaimed' }>(
        '/api/auth/admin-status',
      )
        .then(setAdminStatus)
        .catch(() => setError('Unable to check admin configuration.'));
    }
  }, [isAdmin]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const [ov, u, inq, logs] = await Promise.all([
        apiRequest<NonNullable<typeof overview>>('/api/admin/overview', {}, true),
        apiRequest<{ users: AdminUserRow[] }>('/api/admin/users', {}, true),
        apiRequest<{ messages: ContactInquiryRow[] }>('/api/admin/contact-messages', {}, true),
        apiRequest<{ logs: AuditLogRow[] }>('/api/admin/audit-logs', {}, true),
      ]);
      setOverview(ov);
      setUsersList(u.users);
      setInquiries(inq.messages);
      setAuditLogs(logs.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console data.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleAdminUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setAuthBusy(true);
    try {
      const endpoint =
        adminStatus?.source === 'unclaimed' ? '/api/auth/claim-admin' : '/api/auth/admin-login';
      const data = await apiRequest<{
        token: string;
        user: UserInfo;
        patientProfile: PatientProfile | null;
        doctorProfile: DoctorProfile | null;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setMemorySessionToken(data.token);
      onAuthenticated(data);
      setPasscode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateUser = async (id: number, patch: { role?: UserRole; isActive?: boolean }) => {
    setError('');
    try {
      await apiRequest(
        `/api/admin/users/${id}`,
        { method: 'PATCH', body: JSON.stringify(patch) },
        true,
      );
      await loadAdminData();
      onStatsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const handleCreateDoctor = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setDocSuccess('');
    try {
      await apiRequest(
        '/api/admin/doctors',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: docName,
            email: docEmail,
            password: docPassword,
            specialty: docSpecialty,
            licenseNumber: docLicense,
            department: docDept,
            phone: docPhone,
          }),
        },
        true,
      );
      setDocSuccess(`Physician account created for ${docName}.`);
      setDocName('');
      setDocEmail('');
      setDocPassword('');
      setDocLicense('');
      setDocPhone('');
      await loadAdminData();
      onStatsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create doctor account.');
    }
  };

  const handleInquiryStatus = async (id: number, status: 'new' | 'responded' | 'closed') => {
    try {
      await apiRequest(
        `/api/admin/contact-messages/${id}`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
        true,
      );
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update inquiry.');
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-[520px] mx-auto px-6 py-16">
        <div className="bg-white border border-[#DCE6F1] rounded-xl p-8">
          <Lock className="w-8 h-8 text-[#102A43] mb-4" />
          <h1 className="text-2xl font-bold text-[#102A43] mb-2">
            {adminStatus?.source === 'unclaimed'
              ? 'First-Run Admin Setup'
              : 'Administrator Sign In'}
          </h1>
          <p className="text-sm text-[#486581] mb-6 leading-relaxed">
            {adminStatus?.source === 'unclaimed'
              ? 'No administrator passcode is configured yet. Choose an 8+ character passcode to claim the Admin Console. You can also configure ADMIN_PASSCODE in Settings → Secrets.'
              : 'Enter the administrator passcode to manage users, doctor accounts, contact inquiries, and platform audit logs.'}
          </p>

          {error && (
            <div className="mb-4 p-3 text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
              {error}
            </div>
          )}

          <form onSubmit={handleAdminUnlock} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#334E68] mb-1.5">
                {adminStatus?.source === 'unclaimed'
                  ? 'Create Admin Passcode (8+ chars)'
                  : 'Admin Passcode'}
              </label>
              <input
                type="password"
                required
                minLength={adminStatus?.source === 'unclaimed' ? 8 : 1}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <button
              type="submit"
              disabled={authBusy || !adminStatus}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-[#102A43] rounded-lg hover:bg-[#1D3E5E] disabled:opacity-60 cursor-pointer"
            >
              {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              {adminStatus?.source === 'unclaimed'
                ? 'Set Passcode & Open Console'
                : 'Unlock Admin Console'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-care-navy text-white">
        <div className="max-w-[1200px] mx-auto px-6 py-9 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#2DD4BF] mb-1">Governance & Reporting</p>
            <h1 className="text-3xl font-bold text-white tracking-tight">Admin Dashboard</h1>
          </div>
          <div className="flex items-center gap-1 p-1 bg-white/10 border border-white/15 rounded-lg w-fit">
            {(
              [
                ['overview', 'Overview'],
                ['users', 'Users & Doctors'],
                ['inquiries', 'Contact Inbox'],
                ['audit', 'Audit Logs'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap transition-colors ${
                  tab === key
                    ? 'bg-[#2DD4BF] text-[#0F172A] font-semibold'
                    : 'text-[#E2E8F0] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-8">

      {error && (
        <div className="p-4 text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="p-8 text-sm text-[#627D98]">Loading platform analytics...</div>
      ) : null}

      {tab === 'overview' && overview && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {[
              ['Users', overview.totals.users],
              ['Patients', overview.totals.patients],
              ['Doctors', overview.totals.doctors],
              ['Submissions', overview.totals.submissions],
              ['New Inquiries', overview.totals.newInquiries],
              ['Audit Events', overview.totals.auditEvents],
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-white border border-[#DCE6F1] rounded-xl p-5">
                <p className="text-xs text-[#627D98]">{label}</p>
                <p className="text-2xl font-bold text-[#102A43] tabular-nums mt-1">{value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#DCE6F1] rounded-xl p-6">
              <h2 className="text-base font-semibold text-[#102A43] mb-4">
                Triage Urgency Distribution
              </h2>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.urgencyDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#486581' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#486581' }} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {overview.urgencyDistribution.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={URGENCY_COLORS[entry.category] || '#2563EB'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-[#DCE6F1] rounded-xl p-6">
              <h2 className="text-base font-semibold text-[#102A43] mb-4">
                Alert Status Breakdown
              </h2>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={overview.alertStatusDistribution}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      outerRadius={88}
                      label
                    >
                      {overview.alertStatusDistribution.map((_, idx) => (
                        <Cell key={idx} fill={ALERT_COLORS[idx % ALERT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-8">
          <form
            onSubmit={handleCreateDoctor}
            className="bg-white border border-[#DCE6F1] rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-[#102A43]">Provision Physician Account</h2>
            {docSuccess && (
              <div className="p-3 text-sm text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg">
                {docSuccess}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="text"
                required
                placeholder="Full name (e.g., Dr. Kavya Nair)"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg"
              />
              <input
                type="email"
                required
                placeholder="Doctor email"
                value={docEmail}
                onChange={(e) => setDocEmail(e.target.value)}
                className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Temporary password (8+ chars)"
                value={docPassword}
                onChange={(e) => setDocPassword(e.target.value)}
                className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Specialty"
                value={docSpecialty}
                onChange={(e) => setDocSpecialty(e.target.value)}
                className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="License number"
                value={docLicense}
                onChange={(e) => setDocLicense(e.target.value)}
                className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Department"
                value={docDept}
                onChange={(e) => setDocDept(e.target.value)}
                className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg"
              />
              <input
                type="tel"
                required
                placeholder="Contact phone"
                value={docPhone}
                onChange={(e) => setDocPhone(e.target.value)}
                className="px-3 py-2 text-sm border border-[#BCCCDC] rounded-lg"
              />
              <button
                type="submit"
                className="px-5 py-2 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer"
              >
                Create Doctor Account
              </button>
            </div>
          </form>

          <div className="bg-white border border-[#DCE6F1] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE6F1]">
              <h2 className="text-base font-semibold text-[#102A43]">Account & Role Directory</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F5F8FC] border-b border-[#DCE6F1] text-xs font-medium text-[#486581]">
                  <tr>
                    <th className="px-6 py-3">User</th>
                    <th className="px-6 py-3">Details</th>
                    <th className="px-6 py-3">Role</th>
                    <th className="px-6 py-3">Account</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE6F1]">
                  {usersList.map((row) => (
                    <tr key={row.id}>
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-[#102A43]">{row.fullName}</p>
                        <p className="text-xs text-[#627D98]">{row.email}</p>
                      </td>
                      <td className="px-6 py-3.5 text-xs text-[#486581]">
                        {row.specialty
                          ? `${row.specialty} · ${row.licenseNumber}`
                          : row.age
                            ? `Patient, ${row.age}y ${row.gender}`
                            : 'Platform account'}
                      </td>
                      <td className="px-6 py-3.5">
                        <select
                          value={row.role}
                          onChange={(e) =>
                            handleUpdateUser(row.id, { role: e.target.value as UserRole })
                          }
                          className="px-2.5 py-1 text-xs border border-[#BCCCDC] rounded-md bg-white"
                        >
                          <option value="patient">patient</option>
                          <option value="doctor">doctor</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="px-6 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateUser(row.id, { isActive: !row.isActive })}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                            row.isActive
                              ? 'text-[#16A34A] border-[#BBF7D0] bg-[#F0FDF4]'
                              : 'text-[#DC2626] border-[#FECACA] bg-[#FEF2F2]'
                          }`}
                        >
                          {row.isActive ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'inquiries' && (
        <div className="bg-white border border-[#DCE6F1] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#DCE6F1]">
            <h2 className="text-base font-semibold text-[#102A43]">Contact Us Submissions</h2>
          </div>
          {inquiries.length === 0 ? (
            <div className="p-8 text-sm text-[#627D98] text-center">No enquiries received yet.</div>
          ) : (
            <div className="divide-y divide-[#DCE6F1]">
              {inquiries.map((inq) => (
                <div key={inq.id} className="p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <p className="text-xs text-[#627D98] tabular-nums">
                      CN-INQ-{inq.id} · {inq.name} ({inq.email}) · {new Date(inq.createdAt).toLocaleString()}
                    </p>
                    <p className="text-sm font-semibold text-[#102A43]">{inq.subject}</p>
                    <p className="text-sm text-[#486581]">{inq.message}</p>
                  </div>
                  <select
                    value={inq.status}
                    onChange={(e) =>
                      handleInquiryStatus(inq.id, e.target.value as 'new' | 'responded' | 'closed')
                    }
                    className="px-3 py-1.5 text-xs border border-[#BCCCDC] rounded-lg bg-white shrink-0"
                  >
                    <option value="new">New</option>
                    <option value="responded">Responded</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-[#DCE6F1] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#DCE6F1]">
            <h2 className="text-base font-semibold text-[#102A43]">Platform Audit Logs</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F8FC] border-b border-[#DCE6F1] font-medium text-[#486581]">
                <tr>
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-6 py-3">Actor</th>
                  <th className="px-6 py-3">Action</th>
                  <th className="px-6 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE6F1]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-6 py-3 font-mono text-[#627D98] tabular-nums whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-3 text-[#334E68] whitespace-nowrap">
                      {log.actorEmail} · {log.actorRole}
                    </td>
                    <td className="px-6 py-3 font-mono font-medium text-[#102A43] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-6 py-3 text-[#486581]">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
