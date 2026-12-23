import { useState, type FormEvent } from 'react';
import { Loader2, LogOut, ShieldCheck } from 'lucide-react';
import CareNexusLogo from './CareNexusLogo.tsx';
import { signInWithGoogle } from '../lib/firebase.ts';
import { apiRequest, setMemorySessionToken } from '../lib/api.ts';
import type { AppView, DoctorProfile, PatientProfile, UserInfo } from '../types.ts';

interface AuthViewProps {
  user: UserInfo | null;
  patientProfile: PatientProfile | null;
  doctorProfile: DoctorProfile | null;
  onAuthenticated: (payload: {
    user: UserInfo;
    patientProfile: PatientProfile | null;
    doctorProfile: DoctorProfile | null;
  }) => void;
  onLogout: () => void;
  onNavigate: (view: AppView) => void;
}

type AuthTab = 'login' | 'register';

export default function AuthView({
  user,
  patientProfile,
  doctorProfile,
  onAuthenticated,
  onLogout,
  onNavigate,
}: AuthViewProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Registration form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regAge, setRegAge] = useState('');
  const [regGender, setRegGender] = useState('Female');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regBloodGroup, setRegBloodGroup] = useState('O+');
  const [regEmergencyName, setRegEmergencyName] = useState('');
  const [regEmergencyPhone, setRegEmergencyPhone] = useState('');
  const [regConditions, setRegConditions] = useState('');

  // Complete profile state (when signed in via Google without patientProfile)
  const [pAge, setPAge] = useState(patientProfile ? String(patientProfile.age) : '');
  const [pGender, setPGender] = useState(patientProfile?.gender || 'Female');
  const [pPhone, setPPhone] = useState(patientProfile?.phone || '');
  const [pAddress, setPAddress] = useState(patientProfile?.address || '');
  const [pBloodGroup, setPBloodGroup] = useState(patientProfile?.bloodGroup || 'Unknown');
  const [pEmergencyName, setPEmergencyName] = useState(patientProfile?.emergencyContactName || '');
  const [pEmergencyPhone, setPEmergencyPhone] = useState(patientProfile?.emergencyContactPhone || '');
  const [pConditions, setPConditions] = useState(patientProfile?.knownConditions || '');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const data = await apiRequest<{
        token: string;
        user: UserInfo;
        patientProfile: PatientProfile | null;
        doctorProfile: DoctorProfile | null;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setMemorySessionToken(data.token);
      onAuthenticated(data);
      if (data.user.role === 'doctor') {
        onNavigate('doctor');
      } else if (data.user.role === 'admin') {
        onNavigate('admin');
      } else {
        onNavigate('symptoms');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const data = await apiRequest<{
        token: string;
        user: UserInfo;
        patientProfile: PatientProfile | null;
        doctorProfile: DoctorProfile | null;
      }>('/api/auth/register-patient', {
        method: 'POST',
        body: JSON.stringify({
          fullName: regName,
          email: regEmail,
          password: regPassword,
          age: Number(regAge),
          gender: regGender,
          phone: regPhone,
          address: regAddress,
          bloodGroup: regBloodGroup,
          emergencyContactName: regEmergencyName,
          emergencyContactPhone: regEmergencyPhone,
          knownConditions: regConditions || 'None reported',
        }),
      });
      setMemorySessionToken(data.token);
      onAuthenticated(data);
      setSuccess('Patient account created and saved.');
      onNavigate('symptoms');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      await signInWithGoogle();
      setMemorySessionToken(null);
      const data = await apiRequest<{
        user: UserInfo;
        patientProfile: PatientProfile | null;
        doctorProfile: DoctorProfile | null;
      }>('/api/auth/me', {}, true);
      onAuthenticated(data);
      setSuccess('Signed in with Google.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await apiRequest<{ patientProfile: PatientProfile }>(
        '/api/patient/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            age: Number(pAge),
            gender: pGender,
            phone: pPhone,
            address: pAddress,
            bloodGroup: pBloodGroup,
            emergencyContactName: pEmergencyName,
            emergencyContactPhone: pEmergencyPhone,
            knownConditions: pConditions || 'None reported',
          }),
        },
        true,
      );
      if (user) {
        onAuthenticated({ user, patientProfile: res.patientProfile, doctorProfile });
      }
      setSuccess('Your health profile has been saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className="max-w-[900px] mx-auto px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#DCE6F1] mb-8">
          <div>
            <p className="text-xs font-medium text-[#0D9488] mb-1">
              Signed in · {user.role.charAt(0).toUpperCase() + user.role.slice(1)} account
            </p>
            <h1 className="text-2xl font-bold text-[#102A43]">{user.fullName}</h1>
            <p className="text-sm text-[#486581]">{user.email}</p>
          </div>
          <div className="flex items-center gap-3">
            {user.role === 'patient' && (
              <button
                type="button"
                onClick={() => onNavigate('symptoms')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
              >
                Symptom Checker
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#DC2626] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-6 p-4 text-sm text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg">
            {success}
          </div>
        )}

        {user.role === 'patient' && (
          <form onSubmit={handleSaveProfile} className="bg-white border border-[#DCE6F1] rounded-xl p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-[#102A43]">
                {patientProfile ? 'Update Patient Health Profile' : 'Complete Your Patient Profile'}
              </h2>
              <p className="text-sm text-[#486581] mt-1">
                Required before submitting symptom reports or triggering emergency alerts.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Age *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={120}
                  value={pAge}
                  onChange={(e) => setPAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Gender *</label>
                <select
                  value={pGender}
                  onChange={(e) => setPGender(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
                >
                  <option>Female</option>
                  <option>Male</option>
                  <option>Non-binary</option>
                  <option>Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Blood Group</label>
                <select
                  value={pBloodGroup}
                  onChange={(e) => setPBloodGroup(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
                >
                  <option>Unknown</option>
                  <option>O+</option>
                  <option>O-</option>
                  <option>A+</option>
                  <option>A-</option>
                  <option>B+</option>
                  <option>B-</option>
                  <option>AB+</option>
                  <option>AB-</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={pPhone}
                  onChange={(e) => setPPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Address</label>
                <input
                  type="text"
                  value={pAddress}
                  onChange={(e) => setPAddress(e.target.value)}
                  placeholder="Street address, city"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Emergency Contact Name</label>
                <input
                  type="text"
                  value={pEmergencyName}
                  onChange={(e) => setPEmergencyName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Emergency Contact Phone</label>
                <input
                  type="tel"
                  value={pEmergencyPhone}
                  onChange={(e) => setPEmergencyPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334E68] mb-1.5">
                Known Conditions or Allergies
              </label>
              <textarea
                rows={3}
                value={pConditions}
                onChange={(e) => setPConditions(e.target.value)}
                placeholder="e.g., Seasonal asthma, hypertension, penicillin allergy (or None reported)"
                className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] disabled:opacity-60 cursor-pointer"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Health Profile
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="bg-care-hero min-h-[calc(100vh-160px)]">
      <div className="max-w-[1040px] mx-auto px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Left intro */}
          <div className="lg:col-span-5">
            <div className="mb-5">
              <CareNexusLogo size="lg" />
            </div>
            <p className="text-sm font-semibold text-[#0D9488] mb-2">Account Access</p>
            <h1 className="text-3xl font-bold text-[#102A43] tracking-tight mb-4">
              {tab === 'login' ? 'Sign in to your care portal' : 'Register a patient account'}
            </h1>
            <p className="text-sm text-[#486581] leading-relaxed mb-8">
              Patients can submit symptoms, track AI-assisted triage assessments, and record
              urgent alerts. Authorized doctors sign in with administrator-provisioned
              credentials to review flagged cases.
            </p>

            <div className="space-y-4 border-t border-[#D6E3F0] pt-6 text-sm text-[#486581]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#0D9488] mt-0.5 shrink-0" />
                <span>Passwords are salted and hashed with scrypt before storage in PostgreSQL.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                <span>Session tokens stay strictly in memory and expire automatically.</span>
              </div>
              <p className="text-xs text-[#627D98] pt-2">
                Need an administrator session? Open the{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="text-[#2563EB] font-medium hover:underline cursor-pointer"
                >
                  Admin Console
                </button>{' '}
                to unlock or provision doctor accounts.
              </p>
            </div>
          </div>

          {/* Right form card */}
          <div className="lg:col-span-7 bg-white border border-[#D6E3F0] rounded-2xl p-6 sm:p-8 shadow-sm shadow-[#102A43]/5">
            <div className="flex items-center gap-1 p-1 bg-[#EFF6FF] rounded-lg mb-6 w-fit">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError('');
                }}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  tab === 'login'
                    ? 'bg-white text-[#102A43] shadow-sm'
                    : 'text-[#486581] hover:text-[#102A43]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError('');
                }}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  tab === 'register'
                    ? 'bg-white text-[#102A43] shadow-sm'
                    : 'text-[#486581] hover:text-[#102A43]'
                }`}
              >
                Patient Registration
              </button>
            </div>

            {error && (
              <div className="mb-5 p-3.5 text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
                {error}
              </div>
            )}
            {success && (
              <div className="mb-5 p-3.5 text-sm text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg">
                {success}
              </div>
            )}

            {tab === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-care-primary w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Sign In with Email
                </button>

              <div className="relative my-4 flex items-center">
                <div className="flex-grow border-t border-[#DCE6F1]" />
                <span className="px-3 text-xs text-[#627D98]">or</span>
                <div className="flex-grow border-t border-[#DCE6F1]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 text-sm font-medium text-[#102A43] bg-white border border-[#BCCCDC] rounded-lg hover:bg-[#F5F8FC] transition-colors cursor-pointer"
              >
                Continue with Google
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Password (8+ chars) *</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Age *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={regAge}
                    onChange={(e) => setRegAge(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Gender *</label>
                  <select
                    value={regGender}
                    onChange={(e) => setRegGender(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
                  >
                    <option>Female</option>
                    <option>Male</option>
                    <option>Non-binary</option>
                    <option>Prefer not to say</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Contact Phone *</label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="+1 (555) 123-4567"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Blood Group</label>
                  <select
                    value={regBloodGroup}
                    onChange={(e) => setRegBloodGroup(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg bg-white focus:outline-none focus:border-[#2563EB]"
                  >
                    <option>Unknown</option>
                    <option>O+</option>
                    <option>O-</option>
                    <option>A+</option>
                    <option>A-</option>
                    <option>B+</option>
                    <option>B-</option>
                    <option>AB+</option>
                    <option>AB-</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Residential Address</label>
                <input
                  type="text"
                  value={regAddress}
                  onChange={(e) => setRegAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Emergency Contact Name</label>
                  <input
                    type="text"
                    value={regEmergencyName}
                    onChange={(e) => setRegEmergencyName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334E68] mb-1.5">Emergency Contact Phone</label>
                  <input
                    type="tel"
                    value={regEmergencyPhone}
                    onChange={(e) => setRegEmergencyPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334E68] mb-1.5">Known Conditions / Allergies</label>
                <input
                  type="text"
                  value={regConditions}
                  onChange={(e) => setRegConditions(e.target.value)}
                  placeholder="Optional — e.g., asthma, diabetes, none"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#BCCCDC] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <p className="text-xs text-[#627D98]">
                Please use fictional or non-sensitive test details when exploring in demonstration mode.
              </p>

              <button
                type="submit"
                disabled={busy}
                className="btn-care-primary w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Create Patient Account
              </button>
            </form>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
