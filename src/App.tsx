import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import CareNexusLogo from './components/CareNexusLogo.tsx';
import Navbar from './components/Navbar.tsx';
import HomeView from './components/HomeView.tsx';
import AuthView from './components/AuthView.tsx';
import SymptomTriageView from './components/SymptomTriageView.tsx';
import EmergencyAlertsView from './components/EmergencyAlertsView.tsx';
import DoctorDashboardView from './components/DoctorDashboardView.tsx';
import AdminDashboardView from './components/AdminDashboardView.tsx';
import ContactView from './components/ContactView.tsx';
import { auth, firebaseSignOut } from './lib/firebase.ts';
import { apiRequest, getMemorySessionToken, setMemorySessionToken } from './lib/api.ts';
import type {
  AppView,
  DoctorProfile,
  PatientProfile,
  PublicOverview,
  UserInfo,
} from './types.ts';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  const [user, setUser] = useState<UserInfo | null>(null);
  const [patientProfile, setPatientProfile] = useState<PatientProfile | null>(null);
  const [doctorProfile, setDoctorProfile] = useState<DoctorProfile | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<PublicOverview>('/api/public/overview');
      setOverview(data);
    } catch {
      // keep existing overview on transient failure
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Restore Firebase Auth session on load if signed in via Google
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !getMemorySessionToken()) {
        try {
          const data = await apiRequest<{
            user: UserInfo;
            patientProfile: PatientProfile | null;
            doctorProfile: DoctorProfile | null;
          }>('/api/auth/me', {}, true);
          setUser(data.user);
          setPatientProfile(data.patientProfile);
          setDoctorProfile(data.doctorProfile);
        } catch {
          // ignore if token unavailable
        }
      }
    });
    return () => unsub();
  }, []);

  const handleAuthenticated = (payload: {
    user: UserInfo;
    patientProfile: PatientProfile | null;
    doctorProfile: DoctorProfile | null;
  }) => {
    setUser(payload.user);
    setPatientProfile(payload.patientProfile);
    setDoctorProfile(payload.doctorProfile);
    loadOverview();
  };

  const handleLogout = async () => {
    try {
      if (user) {
        await apiRequest('/api/auth/logout', { method: 'POST' }, true);
      }
    } catch {
      // proceed with client sign-out regardless
    }
    setMemorySessionToken(null);
    if (auth.currentUser) {
      await firebaseSignOut().catch(() => {});
    }
    setUser(null);
    setPatientProfile(null);
    setDoctorProfile(null);
    setView('home');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FC] text-[#102A43]">
      <Navbar currentView={view} onNavigate={setView} user={user} onLogout={handleLogout} />

      <main className="flex-1">
        {view === 'home' && (
          <HomeView
            overview={overview}
            loadingOverview={loadingOverview}
            onNavigate={setView}
          />
        )}
        {view === 'auth' && (
          <AuthView
            user={user}
            patientProfile={patientProfile}
            doctorProfile={doctorProfile}
            onAuthenticated={handleAuthenticated}
            onLogout={handleLogout}
            onNavigate={setView}
          />
        )}
        {view === 'symptoms' && (
          <SymptomTriageView
            user={user}
            patientProfile={patientProfile}
            onNavigate={setView}
            onStatsChanged={loadOverview}
          />
        )}
        {view === 'alerts' && (
          <EmergencyAlertsView
            user={user}
            patientProfile={patientProfile}
            onNavigate={setView}
            onStatsChanged={loadOverview}
          />
        )}
        {view === 'doctor' && (
          <DoctorDashboardView
            user={user}
            doctorProfile={doctorProfile}
            onNavigate={setView}
            onDoctorUpdated={setDoctorProfile}
            onStatsChanged={loadOverview}
          />
        )}
        {view === 'admin' && (
          <AdminDashboardView
            user={user}
            onAuthenticated={handleAuthenticated}
            onStatsChanged={loadOverview}
          />
        )}
        {view === 'contact' && <ContactView />}
      </main>

      <footer className="bg-care-navy text-white mt-12">
        <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <CareNexusLogo size="sm" theme="dark" />
            <p className="text-xs text-[#CBD5E1] mt-2 max-w-md leading-relaxed">
              Intelligent Patient Trigger Alert Notification Platform. Informational
              AI triage only — not a clinically validated diagnostic system.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#CBD5E1]">
            <button type="button" onClick={() => setView('home')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
              Home
            </button>
            <button type="button" onClick={() => setView('symptoms')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
              Symptom Checker
            </button>
            <button type="button" onClick={() => setView('alerts')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
              Emergency Alerts
            </button>
            <button type="button" onClick={() => setView('doctor')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
              Doctor Portal
            </button>
            <button type="button" onClick={() => setView('admin')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
              Admin Console
            </button>
            <button type="button" onClick={() => setView('contact')} className="hover:text-[#5EEAD4] transition-colors cursor-pointer">
              Contact Us
            </button>
            {user && (
              <button type="button" onClick={handleLogout} className="text-[#FCA5A5] hover:underline cursor-pointer">
                Sign Out
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
