export type UserRole = 'patient' | 'doctor' | 'admin';

export interface UserInfo {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface PatientProfile {
  id: number;
  userId: number;
  age: number;
  gender: string;
  phone: string;
  address: string;
  bloodGroup: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  knownConditions: string;
}

export interface DoctorProfile {
  id: number;
  userId: number;
  specialty: string;
  licenseNumber: string;
  department: string;
  phone: string;
  availabilityStatus: 'on_duty' | 'on_call' | 'off_duty';
  avatarUrl: string;
}

export interface PublicOverview {
  stats: {
    registeredPatients: number;
    activePhysicians: number;
    completedAssessments: number;
    openAlerts: number;
  };
  clinicalTeam: Array<{
    id: number;
    fullName: string;
    specialty: string;
    department: string;
    availabilityStatus: string;
    avatarUrl: string;
  }>;
}

export interface SubmissionRecord {
  id: number;
  referenceCode: string;
  chiefComplaint: string;
  status: 'pending_review' | 'in_review' | 'reviewed' | 'escalated';
  doctorNotes: string;
  reviewedAt: string | null;
  createdAt: string;
  symptoms: string[] | null;
  duration: string | null;
  severityScore: number | null;
  temperatureC: string | null;
  heartRateBpm: number | null;
  spo2Percent: number | null;
  additionalNotes: string | null;
  isSimulatedReading: boolean | null;
  urgencyCategory: 'routine' | 'priority' | 'urgent' | 'critical' | null;
  riskScore: number | null;
  aiSummary: string | null;
  possibleNextSteps: string[] | null;
  warningFlags: string[] | null;
  requiresClinicalReview: boolean | null;
  disclaimer?: string | null;
  modelUsed: string | null;
  assignedDoctorName?: string | null;
  patientId?: number;
  patientName?: string;
  patientEmail?: string;
  patientAge?: number;
  patientGender?: string;
  patientPhone?: string;
  bloodGroup?: string;
  knownConditions?: string;
}

export interface EmergencyAlertRecord {
  id: number;
  alertCode: string;
  patientId: number;
  submissionId: number | null;
  alertType: string;
  severity: 'urgent' | 'critical';
  message: string;
  locationInfo: string;
  status: 'triggered' | 'acknowledged' | 'escalated' | 'resolved';
  notificationStatus: string;
  notificationChannel: string;
  acknowledgedAt: string | null;
  escalatedAt: string | null;
  resolvedAt: string | null;
  clinicalFollowUp: string;
  createdAt: string;
  patientName?: string;
  patientPhone?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}

export interface AdminUserRow {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  specialty: string | null;
  department: string | null;
  licenseNumber: string | null;
  availabilityStatus: string | null;
  age: number | null;
  gender: string | null;
  phone: string | null;
}

export interface ContactInquiryRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'new' | 'responded' | 'closed';
  createdAt: string;
}

export interface AuditLogRow {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export type AppView =
  | 'home'
  | 'auth'
  | 'symptoms'
  | 'alerts'
  | 'doctor'
  | 'admin'
  | 'contact';
