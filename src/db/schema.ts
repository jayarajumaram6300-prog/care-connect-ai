import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('patient'), // 'patient' | 'doctor' | 'admin'
    passwordHash: text('password_hash'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [index('idx_users_role').on(table.role)],
);

export const patients = pgTable(
  'patients',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    age: integer('age').notNull(),
    gender: text('gender').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull().default(''),
    bloodGroup: text('blood_group').notNull().default('Unknown'),
    emergencyContactName: text('emergency_contact_name').notNull().default(''),
    emergencyContactPhone: text('emergency_contact_phone').notNull().default(''),
    knownConditions: text('known_conditions').notNull().default('None reported'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('idx_patients_user_id').on(table.userId)],
);

export const doctors = pgTable(
  'doctors',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    specialty: text('specialty').notNull(),
    licenseNumber: text('license_number').notNull().unique(),
    department: text('department').notNull(),
    phone: text('phone').notNull(),
    availabilityStatus: text('availability_status').notNull().default('on_duty'), // 'on_duty' | 'on_call' | 'off_duty'
    avatarUrl: text('avatar_url').notNull().default(''),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('idx_doctors_availability').on(table.availabilityStatus)],
);

export const patientSubmissions = pgTable(
  'patient_submissions',
  {
    id: serial('id').primaryKey(),
    referenceCode: text('reference_code').notNull().unique(),
    patientId: integer('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    chiefComplaint: text('chief_complaint').notNull(),
    status: text('status').notNull().default('pending_review'), // 'pending_review' | 'in_review' | 'reviewed' | 'escalated'
    assignedDoctorId: integer('assigned_doctor_id').references(() => doctors.id, {
      onDelete: 'set null',
    }),
    doctorNotes: text('doctor_notes').notNull().default(''),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('idx_submissions_patient').on(table.patientId),
    index('idx_submissions_status').on(table.status),
    index('idx_submissions_created').on(table.createdAt),
  ],
);

export const symptomReports = pgTable(
  'symptom_reports',
  {
    id: serial('id').primaryKey(),
    submissionId: integer('submission_id')
      .notNull()
      .references(() => patientSubmissions.id, { onDelete: 'cascade' }),
    patientId: integer('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    symptoms: jsonb('symptoms').$type<string[]>().notNull(),
    duration: text('duration').notNull(),
    severityScore: integer('severity_score').notNull(),
    temperatureC: text('temperature_c'),
    heartRateBpm: integer('heart_rate_bpm'),
    spo2Percent: integer('spo2_percent'),
    additionalNotes: text('additional_notes').notNull().default(''),
    isSimulatedReading: boolean('is_simulated_reading').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('idx_symptom_submission').on(table.submissionId)],
);

export const triageAssessments = pgTable(
  'triage_assessments',
  {
    id: serial('id').primaryKey(),
    submissionId: integer('submission_id')
      .notNull()
      .unique()
      .references(() => patientSubmissions.id, { onDelete: 'cascade' }),
    urgencyCategory: text('urgency_category').notNull(), // 'routine' | 'priority' | 'urgent' | 'critical'
    riskScore: integer('risk_score').notNull(),
    aiSummary: text('ai_summary').notNull(),
    possibleNextSteps: jsonb('possible_next_steps').$type<string[]>().notNull(),
    warningFlags: jsonb('warning_flags').$type<string[]>().notNull(),
    requiresClinicalReview: boolean('requires_clinical_review').notNull().default(false),
    disclaimer: text('disclaimer')
      .notNull()
      .default(
        'This AI-assisted information is for educational and care-navigation support only and is NOT a medical diagnosis. Final clinical decisions rest solely with qualified healthcare professionals.',
      ),
    modelUsed: text('model_used').notNull().default('gemini-helium'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('idx_triage_urgency').on(table.urgencyCategory)],
);

export const emergencyAlerts = pgTable(
  'emergency_alerts',
  {
    id: serial('id').primaryKey(),
    alertCode: text('alert_code').notNull().unique(),
    patientId: integer('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    submissionId: integer('submission_id').references(() => patientSubmissions.id, {
      onDelete: 'set null',
    }),
    assignedDoctorId: integer('assigned_doctor_id').references(() => doctors.id, {
      onDelete: 'set null',
    }),
    alertType: text('alert_type').notNull(),
    severity: text('severity').notNull().default('urgent'), // 'urgent' | 'critical'
    message: text('message').notNull(),
    locationInfo: text('location_info').notNull().default('Not provided'),
    status: text('status').notNull().default('triggered'), // 'triggered' | 'acknowledged' | 'escalated' | 'resolved'
    notificationStatus: text('notification_status').notNull().default('queued_in_app'), // 'queued_in_app' | 'awaiting_external_confirmation' | 'confirmed_external'
    notificationChannel: text('notification_channel').notNull().default('In-app Care Queue (No external SMS/EMS configured)'),
    acknowledgedByUserId: integer('acknowledged_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    acknowledgedAt: timestamp('acknowledged_at'),
    escalatedAt: timestamp('escalated_at'),
    resolvedAt: timestamp('resolved_at'),
    clinicalFollowUp: text('clinical_follow_up').notNull().default(''),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [
    index('idx_alerts_status').on(table.status),
    index('idx_alerts_patient').on(table.patientId),
    index('idx_alerts_created').on(table.createdAt),
  ],
);

export const contactMessages = pgTable(
  'contact_messages',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull().default(''),
    subject: text('subject').notNull(),
    message: text('message').notNull(),
    status: text('status').notNull().default('new'), // 'new' | 'responded' | 'closed'
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('idx_contact_status').on(table.status)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    details: text('details').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [index('idx_audit_created').on(table.createdAt)],
);

export const appConfig = pgTable('app_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// Relations
export const usersRelations = relations(users, ({ one }) => ({
  patientProfile: one(patients, {
    fields: [users.id],
    references: [patients.userId],
  }),
  doctorProfile: one(doctors, {
    fields: [users.id],
    references: [doctors.userId],
  }),
}));

export const patientsRelations = relations(patients, ({ one, many }) => ({
  user: one(users, {
    fields: [patients.userId],
    references: [users.id],
  }),
  submissions: many(patientSubmissions),
  alerts: many(emergencyAlerts),
}));

export const doctorsRelations = relations(doctors, ({ one, many }) => ({
  user: one(users, {
    fields: [doctors.userId],
    references: [users.id],
  }),
  assignedSubmissions: many(patientSubmissions),
  assignedAlerts: many(emergencyAlerts),
}));

export const patientSubmissionsRelations = relations(patientSubmissions, ({ one }) => ({
  patient: one(patients, {
    fields: [patientSubmissions.patientId],
    references: [patients.id],
  }),
  assignedDoctor: one(doctors, {
    fields: [patientSubmissions.assignedDoctorId],
    references: [doctors.id],
  }),
  symptomReport: one(symptomReports, {
    fields: [patientSubmissions.id],
    references: [symptomReports.submissionId],
  }),
  triageAssessment: one(triageAssessments, {
    fields: [patientSubmissions.id],
    references: [triageAssessments.submissionId],
  }),
}));
