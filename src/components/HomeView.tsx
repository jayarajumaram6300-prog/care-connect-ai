import { useState } from 'react';
import { ArrowRight, ShieldCheck, Stethoscope, Activity, Users, ClipboardCheck, BellRing } from 'lucide-react';
import type { AppView, PublicOverview } from '../types.ts';

interface HomeViewProps {
  overview: PublicOverview | null;
  loadingOverview: boolean;
  onNavigate: (view: AppView) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_carenexus_clinical_1798052039291.jpg';
const CONSULT_IMAGE = '/src/assets/images/feature_triage_consultation_1798052041028.jpg';

const WORKFLOW_STEPS = [
  {
    number: '01.',
    title: 'Patient Registration & Profile',
    description:
      'Patients securely register age, gender, known conditions, and emergency contacts in a centralized relational health record.',
    numClass: 'text-[#2563EB]',
    surfaceClass: 'hover:bg-[#EFF6FF]/60 hover:border-[#93C5FD]',
  },
  {
    number: '02.',
    title: 'Structured Symptom Intake',
    description:
      'A guided health questionnaire captures symptom duration, self-reported severity, and optional vital signs clearly marked when simulated.',
    numClass: 'text-[#0284C7]',
    surfaceClass: 'hover:bg-[#F0F9FF]/70 hover:border-[#7DD3FC]',
  },
  {
    number: '03.',
    title: 'AI-Assisted Urgency Triage',
    description:
      'Gemini evaluates submitted details to suggest Routine, Priority, Urgent, or Critical categories with clear red-flag guidance — never a diagnosis.',
    numClass: 'text-[#0D9488]',
    surfaceClass: 'hover:bg-[#F0FDFA]/70 hover:border-[#5EEAD4]',
  },
  {
    number: '04.',
    title: 'Clinician Review & Alert Queue',
    description:
      'Flagged submissions and emergency triggers surface immediately in the Doctor Dashboard for human acknowledgement, escalation, and follow-up.',
    numClass: 'text-[#DC2626]',
    surfaceClass: 'hover:bg-[#FEF2F2]/60 hover:border-[#FCA5A5]',
  },
];

export default function HomeView({ overview, loadingOverview, onNavigate }: HomeViewProps) {
  const [heroErr, setHeroErr] = useState(false);
  const [consultErr, setConsultErr] = useState(false);

  const stats = overview?.stats;

  return (
    <div>
      {/* Hero Split Section with luminous blue-to-teal wash */}
      <section className="bg-care-hero border-b border-[#D6E3F0]">
        <div className="max-w-[1200px] mx-auto px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-semibold text-[#0D9488] mb-3">
                Intelligent Patient Trigger Alert Notification Platform
              </p>
              <h1
                className="text-[#102A43] font-bold tracking-tight leading-[1.1] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.35rem)' }}
              >
                Coordinated patient triage and{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#2563EB] to-[#0D9488]">
                  clinical alert workflows.
                </span>
              </h1>
              <p className="text-base text-[#486581] leading-relaxed max-w-[54ch] mb-8">
                CareNexus connects patients, physicians, and administrators in one
                PostgreSQL-backed healthcare platform — pairing structured symptom
                reporting with AI-assisted informational triage and audited response
                queues.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('auth')}
                  className="btn-care-primary inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Patient Portal
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('doctor')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#102A43] bg-white border border-[#BFD3E6] rounded-lg hover:bg-[#EAF4FF] hover:border-[#2563EB] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Doctor Dashboard
                </button>
              </div>
              <p className="mt-6 text-xs text-[#627D98] leading-relaxed max-w-[56ch]">
                Clinical safety notice: AI-assisted triage feedback is informational only
                and is not a medical diagnosis. For life-threatening emergencies, contact
                local emergency services immediately.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative w-full h-full min-h-[280px] lg:min-h-[380px] rounded-2xl overflow-hidden bg-[#EAF4FF] border border-[#CFE0F2] shadow-lg shadow-[#102A43]/8">
                {!heroErr ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Bright modern hospital care coordination suite with clinicians monitoring patient care timelines"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroErr(true)}
                    className="w-full h-full object-cover lg:h-full"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#EAF4FF] to-[#CCFBF1]">
                    <Activity className="w-10 h-10 text-[#2563EB] mb-3" />
                    <p className="text-sm font-medium text-[#102A43]">
                      CareNexus Coordination Center
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-column color-coded live KPI strip */}
          <div className="mt-14 pt-8 border-t border-[#D6E3F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-[#DBEAFE] rounded-xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#627D98]">Registered patients</p>
                <p className="text-3xl font-bold text-[#102A43] tabular-nums mt-0.5" style={{ fontFamily: 'var(--font-display)' }}>
                  {loadingOverview ? '—' : (stats?.registeredPatients ?? 0)}
                </p>
                <p className="text-xs text-[#627D98] mt-0.5">Profiles stored in CareNexus</p>
              </div>
            </div>

            <div className="bg-white border border-[#BAE6FD] rounded-xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-lg bg-[#F0F9FF] text-[#0284C7] flex items-center justify-center shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#627D98]">Clinical physicians</p>
                <p className="text-3xl font-bold text-[#102A43] tabular-nums mt-0.5" style={{ fontFamily: 'var(--font-display)' }}>
                  {loadingOverview ? '—' : (stats?.activePhysicians ?? 0)}
                </p>
                <p className="text-xs text-[#627D98] mt-0.5">Active reviewer accounts</p>
              </div>
            </div>

            <div className="bg-white border border-[#99F6E4] rounded-xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-lg bg-[#F0FDFA] text-[#0D9488] flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#627D98]">Triage assessments</p>
                <p className="text-3xl font-bold text-[#0D9488] tabular-nums mt-0.5" style={{ fontFamily: 'var(--font-display)' }}>
                  {loadingOverview ? '—' : (stats?.completedAssessments ?? 0)}
                </p>
                <p className="text-xs text-[#627D98] mt-0.5">Structured intake evaluations</p>
              </div>
            </div>

            <div className="bg-white border border-[#FECACA] rounded-xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-lg bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#627D98]">Open priority alerts</p>
                <p className="text-3xl font-bold text-[#DC2626] tabular-nums mt-0.5" style={{ fontFamily: 'var(--font-display)' }}>
                  {loadingOverview ? '—' : (stats?.openAlerts ?? 0)}
                </p>
                <p className="text-xs text-[#627D98] mt-0.5">Awaiting clinician review</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Overview Section */}
      <section className="max-w-[1200px] mx-auto px-6 py-16 lg:py-20">
        <div className="max-w-2xl mb-12">
          <p className="text-sm font-semibold text-[#2563EB] mb-2">End-to-end care workflow</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#102A43] tracking-tight">
            Built so urgent patient signals never get buried in a queue.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.number}
              className={`bg-white border border-[#D6E3F0] rounded-xl p-7 transition-colors ${step.surfaceClass}`}
            >
              <h3 className="text-lg font-semibold text-[#102A43] mb-2">
                <span className={`font-mono mr-2 tabular-nums ${step.numClass}`}>
                  {step.number}
                </span>
                {step.title}
              </h3>
              <p className="text-sm text-[#486581] leading-relaxed">{step.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Deep Navy Split Feature Spotlight */}
      <section className="bg-care-navy text-white">
        <div className="max-w-[1200px] mx-auto px-6 py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-white/15 bg-white/5 h-full min-h-[260px] shadow-xl shadow-black/20">
              {!consultErr ? (
                <img
                  src={CONSULT_IMAGE}
                  alt="Physician consulting calmly with a patient in a bright outpatient clinic"
                  referrerPolicy="no-referrer"
                  onError={() => setConsultErr(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 bg-[#1E3A5F]">
                  <Stethoscope className="w-10 h-10 text-[#2DD4BF]" />
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-semibold text-[#2DD4BF] mb-2">Human-in-the-loop safety</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mb-4">
              AI assists organization. Qualified doctors make every clinical decision.
            </h2>
            <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed mb-6">
              Every symptom check generates an urgency recommendation, structured warning
              flags, and practical next steps stored alongside the patient&apos;s raw
              questionnaire. When a case requires attention, CareNexus routes it directly
              to the Doctor Dashboard and records an immutable audit trail.
            </p>
            <div className="space-y-3 text-sm text-[#E2E8F0] mb-8">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#2DD4BF] mt-0.5 shrink-0" />
                <span>Role-based access separates patient records, physician queues, and admin auditing.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#2DD4BF] mt-0.5 shrink-0" />
                <span>Alert tracking never claims external SMS or EMS delivery unless confirmed.</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('symptoms')}
                className="px-5 py-2.5 text-sm font-semibold text-[#0F172A] bg-[#2DD4BF] rounded-lg hover:bg-[#5EEAD4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Symptom Check
              </button>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-white/10 border border-white/25 rounded-lg hover:bg-[#DC2626] hover:border-[#DC2626] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Emergency Alerts
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Clinical Team Preview */}
      <section className="max-w-[1200px] mx-auto px-6 py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-sm font-semibold text-[#0D9488] mb-2">Clinical review team</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#102A43] tracking-tight">
              Physicians overseeing active CareNexus queues
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="text-sm font-semibold text-[#2563EB] hover:text-[#0D9488] hover:underline whitespace-nowrap shrink-0 cursor-pointer text-left sm:text-right transition-colors"
          >
            Contact onboarding team
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(overview?.clinicalTeam ?? []).map((doc) => (
            <div
              key={doc.id}
              className="bg-white border border-[#D6E3F0] hover:border-[#0D9488]/60 transition-colors rounded-xl p-6 flex items-start gap-4"
            >
              {doc.avatarUrl ? (
                <img
                  src={doc.avatarUrl}
                  alt={doc.fullName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-full object-cover ring-2 ring-[#CCFBF1] shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#2563EB] to-[#0D9488] text-white font-semibold text-lg flex items-center justify-center shrink-0">
                  {doc.fullName
                    .replace(/^Dr\.\s*/i, '')
                    .split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')}
                </div>
              )}
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-[#102A43] truncate">{doc.fullName}</h3>
                <p className="text-sm text-[#2563EB] font-medium mt-0.5">{doc.specialty}</p>
                <p className="text-xs text-[#627D98] mt-2">
                  {doc.department}
                  <span aria-hidden="true"> · </span>
                  <span className={doc.availabilityStatus === 'on_duty' ? 'text-[#16A34A] font-semibold' : 'text-[#0284C7] font-medium'}>
                    {doc.availabilityStatus === 'on_duty'
                      ? 'On duty'
                      : doc.availabilityStatus === 'on_call'
                        ? 'On call'
                        : 'Off duty'}
                  </span>
                </p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-[#627D98]">
          Note: Sample clinical accounts above are clearly labeled demonstration profiles seeded in PostgreSQL.
        </p>
      </section>
    </div>
  );
}
