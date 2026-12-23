import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  appConfig,
  auditLogs,
  contactMessages,
  doctors,
  emergencyAlerts,
  patientSubmissions,
  patients,
  symptomReports,
  triageAssessments,
  users,
} from './src/db/schema.ts';
import {
  hashPassword,
  requireAuth,
  requireRole,
  signSessionToken,
  verifyPassword,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { generateSymptomTriage } from './src/lib/gemini.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

async function writeAuditLog(entry: {
  actorUserId?: number | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: entry.actorUserId ?? null,
      actorEmail: entry.actorEmail,
      actorRole: entry.actorRole,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: entry.details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

function makeCode(prefix: string): string {
  const num = crypto.randomInt(1000, 9999);
  const tail = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `${prefix}-${num}${tail}`;
}

async function getAdminAuthConfig(): Promise<{
  source: 'env' | 'claimed' | 'unclaimed';
  hash: string | null;
}> {
  const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
  if (envPasscode) {
    return { source: 'env', hash: null };
  }
  const rows = await db
    .select({ value: appConfig.value })
    .from(appConfig)
    .where(eq(appConfig.key, 'admin_passcode_hash'))
    .limit(1);
  if (rows[0]?.value) {
    return { source: 'claimed', hash: rows[0].value };
  }
  return { source: 'unclaimed', hash: null };
}

async function ensureAdminUserRecord(): Promise<{
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: string;
}> {
  const adminEmail = 'admin@carenexus.local';
  const existing = await db
    .select({
      id: users.id,
      uid: users.uid,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
    })
    .from(users)
    .where(eq(users.email, adminEmail))
    .limit(1);

  if (existing[0]) {
    if (existing[0].role !== 'admin') {
      const updated = await db
        .update(users)
        .set({ role: 'admin', isActive: true, updatedAt: new Date() })
        .where(eq(users.id, existing[0].id))
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
        });
      return updated[0]!;
    }
    return existing[0];
  }

  const inserted = await db
    .insert(users)
    .values({
      uid: 'carenexus_platform_admin',
      email: adminEmail,
      fullName: 'CareNexus Administrator',
      role: 'admin',
      isActive: true,
    })
    .returning({
      id: users.id,
      uid: users.uid,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
    });
  return inserted[0]!;
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'CareNexus API' });
});

// Public platform overview (aggregate stats + non-sensitive clinical team info)
app.get('/api/public/overview', async (_req: Request, res: Response) => {
  try {
    const [patCountRows, docCountRows, subCountRows, alertCountRows, teamRows] =
      await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(patients),
        db.select({ count: sql<number>`count(*)::int` }).from(doctors),
        db.select({ count: sql<number>`count(*)::int` }).from(triageAssessments),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(emergencyAlerts)
          .where(inArray(emergencyAlerts.status, ['triggered', 'escalated'])),
        db
          .select({
            id: doctors.id,
            fullName: users.fullName,
            specialty: doctors.specialty,
            department: doctors.department,
            availabilityStatus: doctors.availabilityStatus,
            avatarUrl: doctors.avatarUrl,
          })
          .from(doctors)
          .innerJoin(users, eq(doctors.userId, users.id))
          .where(eq(users.isActive, true))
          .limit(6),
      ]);

    res.json({
      stats: {
        registeredPatients: patCountRows[0]?.count ?? 0,
        activePhysicians: docCountRows[0]?.count ?? 0,
        completedAssessments: subCountRows[0]?.count ?? 0,
        openAlerts: alertCountRows[0]?.count ?? 0,
      },
      clinicalTeam: teamRows,
    });
  } catch (error) {
    console.error('Failed to load public overview:', error);
    res.status(500).json({ error: 'Unable to load platform overview right now.' });
  }
});

// Module 9: Public Contact Us form
const contactSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.').max(120),
  email: z.string().trim().email('Please provide a valid email address.').max(180),
  phone: z.string().trim().max(40).optional().default(''),
  subject: z.string().trim().min(3, 'Please include a short subject.').max(160),
  message: z.string().trim().min(10, 'Message should be at least 10 characters.').max(2500),
});

app.post('/api/contact', async (req: Request, res: Response) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid contact form data.' });
    return;
  }

  try {
    const [saved] = await db
      .insert(contactMessages)
      .values({
        name: parsed.data.name,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone,
        subject: parsed.data.subject,
        message: parsed.data.message,
        status: 'new',
      })
      .returning({
        id: contactMessages.id,
        createdAt: contactMessages.createdAt,
      });

    await writeAuditLog({
      actorEmail: parsed.data.email.toLowerCase(),
      actorRole: 'visitor',
      action: 'SUBMIT_CONTACT_INQUIRY',
      entityType: 'contact_message',
      entityId: String(saved?.id ?? ''),
      details: `Contact enquiry submitted: ${parsed.data.subject}`,
    });

    res.status(201).json({
      message: 'Thank you for contacting CareNexus. Your enquiry has been recorded.',
      referenceId: `CN-INQ-${saved?.id ?? ''}`,
      createdAt: saved?.createdAt,
    });
  } catch (error) {
    console.error('Contact form insert failed:', error);
    res.status(500).json({ error: 'Could not submit your enquiry. Please try again.' });
  }
});

// Admin auth status check (never leaks secrets)
app.get('/api/auth/admin-status', async (_req: Request, res: Response) => {
  try {
    const cfg = await getAdminAuthConfig();
    res.json({
      configured: cfg.source !== 'unclaimed',
      source: cfg.source,
    });
  } catch (error) {
    console.error('Admin status check failed:', error);
    res.status(500).json({ error: 'Unable to check admin configuration.' });
  }
});

// One-time admin password claim (only when ADMIN_PASSCODE env var is unset and unclaimed)
const claimAdminSchema = z.object({
  passcode: z
    .string()
    .min(8, 'Admin passcode must be at least 8 characters long.')
    .max(128),
});

app.post('/api/auth/claim-admin', async (req: Request, res: Response) => {
  const parsed = claimAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid passcode.' });
    return;
  }

  try {
    const cfg = await getAdminAuthConfig();
    if (cfg.source !== 'unclaimed') {
      res.status(409).json({
        error: 'Admin passcode is already configured. Please sign in with the existing passcode.',
      });
      return;
    }

    const passcodeHash = await hashPassword(parsed.data.passcode);
    const inserted = await db
      .insert(appConfig)
      .values({ key: 'admin_passcode_hash', value: passcodeHash })
      .onConflictDoNothing()
      .returning({ key: appConfig.key });

    if (inserted.length === 0) {
      res.status(409).json({ error: 'Admin passcode was already claimed.' });
      return;
    }

    const adminUser = await ensureAdminUserRecord();
    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      email: adminUser.email,
      role: 'admin',
    });

    await writeAuditLog({
      actorUserId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: 'admin',
      action: 'ADMIN_PASSCODE_CLAIMED',
      entityType: 'app_config',
      entityId: 'admin_passcode_hash',
      details: 'Initial administrator passcode was configured via first-run claim.',
    });

    res.status(201).json({
      token,
      user: adminUser,
      patientProfile: null,
      doctorProfile: null,
    });
  } catch (error) {
    console.error('Admin claim failed:', error);
    res.status(500).json({ error: 'Unable to configure admin passcode.' });
  }
});

// Admin passcode login
app.post('/api/auth/admin-login', async (req: Request, res: Response) => {
  const parsed = z.object({ passcode: z.string().min(1, 'Passcode is required.') }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Passcode required.' });
    return;
  }

  try {
    const cfg = await getAdminAuthConfig();
    let isValid = false;

    if (cfg.source === 'env') {
      const envCode = process.env['ADMIN_PASSCODE']?.trim() || '';
      const a = Buffer.from(parsed.data.passcode);
      const b = Buffer.from(envCode);
      isValid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (cfg.source === 'claimed' && cfg.hash) {
      isValid = await verifyPassword(parsed.data.passcode, cfg.hash);
    } else {
      res.status(409).json({
        error: 'Admin passcode has not been set yet. Complete the first-run setup form first.',
      });
      return;
    }

    if (!isValid) {
      res.status(401).json({ error: 'Incorrect administrator passcode.' });
      return;
    }

    const adminUser = await ensureAdminUserRecord();
    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      email: adminUser.email,
      role: 'admin',
    });

    await writeAuditLog({
      actorUserId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: 'admin',
      action: 'ADMIN_LOGIN',
      entityType: 'user',
      entityId: String(adminUser.id),
      details: 'Administrator signed into CareNexus Console.',
    });

    res.json({
      token,
      user: adminUser,
      patientProfile: null,
      doctorProfile: null,
    });
  } catch (error) {
    console.error('Admin login failed:', error);
    res.status(500).json({ error: 'Admin sign-in failed.' });
  }
});

// Module 2: Patient Registration
const registerPatientSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  age: z.coerce.number().int().min(1, 'Age must be between 1 and 120.').max(120),
  gender: z.enum(['Female', 'Male', 'Non-binary', 'Prefer not to say']),
  phone: z.string().trim().min(7, 'Please provide a valid phone number.').max(40),
  address: z.string().trim().max(240).optional().default(''),
  bloodGroup: z.string().trim().max(10).optional().default('Unknown'),
  emergencyContactName: z.string().trim().max(120).optional().default(''),
  emergencyContactPhone: z.string().trim().max(40).optional().default(''),
  knownConditions: z.string().trim().max(400).optional().default('None reported'),
});

app.post('/api/auth/register-patient', async (req: Request, res: Response) => {
  const parsed = registerPatientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const uid = `cn_${crypto.randomUUID()}`;

    const result = await db.transaction(async (tx) => {
      const [newUser] = await tx
        .insert(users)
        .values({
          uid,
          email,
          fullName: parsed.data.fullName,
          role: 'patient',
          passwordHash,
          isActive: true,
        })
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
        });

      const [newPatient] = await tx
        .insert(patients)
        .values({
          userId: newUser!.id,
          age: parsed.data.age,
          gender: parsed.data.gender,
          phone: parsed.data.phone,
          address: parsed.data.address,
          bloodGroup: parsed.data.bloodGroup || 'Unknown',
          emergencyContactName: parsed.data.emergencyContactName,
          emergencyContactPhone: parsed.data.emergencyContactPhone,
          knownConditions: parsed.data.knownConditions || 'None reported',
        })
        .returning();

      return { user: newUser!, patientProfile: newPatient! };
    });

    const token = signSessionToken({
      userId: result.user.id,
      uid: result.user.uid,
      email: result.user.email,
      role: result.user.role,
    });

    await writeAuditLog({
      actorUserId: result.user.id,
      actorEmail: result.user.email,
      actorRole: 'patient',
      action: 'PATIENT_REGISTERED',
      entityType: 'patient',
      entityId: String(result.patientProfile.id),
      details: 'New patient account created and stored in CareNexus database.',
    });

    res.status(201).json({
      token,
      user: result.user,
      patientProfile: result.patientProfile,
      doctorProfile: null,
    });
  } catch (error) {
    console.error('Patient registration failed:', error);
    res.status(500).json({ error: 'Registration failed. Please try again later.' });
  }
});

// Module 3: Email & Password Login (Patient / Doctor / Admin)
const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Please enter your password.'),
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        passwordHash: users.passwordHash,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const userRow = rows[0];
    if (!userRow || !userRow.passwordHash) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!userRow.isActive) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    const ok = await verifyPassword(parsed.data.password, userRow.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const [patientRows, doctorRows] = await Promise.all([
      db.select().from(patients).where(eq(patients.userId, userRow.id)).limit(1),
      db.select().from(doctors).where(eq(doctors.userId, userRow.id)).limit(1),
    ]);

    const token = signSessionToken({
      userId: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      role: userRow.role,
    });

    await writeAuditLog({
      actorUserId: userRow.id,
      actorEmail: userRow.email,
      actorRole: userRow.role,
      action: 'USER_LOGIN',
      entityType: 'user',
      entityId: String(userRow.id),
      details: `${userRow.role} signed in with email and password.`,
    });

    res.json({
      token,
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        fullName: userRow.fullName,
        role: userRow.role,
      },
      patientProfile: patientRows[0] ?? null,
      doctorProfile: doctorRows[0] ?? null,
    });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

// Current authenticated session profile
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const [patientRows, doctorRows] = await Promise.all([
      db.select().from(patients).where(eq(patients.userId, authUser.id)).limit(1),
      db.select().from(doctors).where(eq(doctors.userId, authUser.id)).limit(1),
    ]);

    res.json({
      user: {
        id: authUser.id,
        uid: authUser.uid,
        email: authUser.email,
        fullName: authUser.fullName,
        role: authUser.role,
      },
      patientProfile: patientRows[0] ?? null,
      doctorProfile: doctorRows[0] ?? null,
    });
  } catch (error) {
    console.error('Failed to fetch profile:', error);
    res.status(500).json({ error: 'Unable to load your profile.' });
  }
});

// Complete/update patient profile (used after Google Sign-In or from Patient Portal)
const patientProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  age: z.coerce.number().int().min(1).max(120),
  gender: z.enum(['Female', 'Male', 'Non-binary', 'Prefer not to say']),
  phone: z.string().trim().min(7).max(40),
  address: z.string().trim().max(240).optional().default(''),
  bloodGroup: z.string().trim().max(10).optional().default('Unknown'),
  emergencyContactName: z.string().trim().max(120).optional().default(''),
  emergencyContactPhone: z.string().trim().max(40).optional().default(''),
  knownConditions: z.string().trim().max(400).optional().default('None reported'),
});

app.put('/api/patient/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = patientProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data.' });
    return;
  }

  try {
    const authUser = req.authUser!;
    if (parsed.data.fullName) {
      await db
        .update(users)
        .set({ fullName: parsed.data.fullName, updatedAt: new Date() })
        .where(eq(users.id, authUser.id));
    }

    const [profile] = await db
      .insert(patients)
      .values({
        userId: authUser.id,
        age: parsed.data.age,
        gender: parsed.data.gender,
        phone: parsed.data.phone,
        address: parsed.data.address,
        bloodGroup: parsed.data.bloodGroup || 'Unknown',
        emergencyContactName: parsed.data.emergencyContactName,
        emergencyContactPhone: parsed.data.emergencyContactPhone,
        knownConditions: parsed.data.knownConditions || 'None reported',
      })
      .onConflictDoUpdate({
        target: patients.userId,
        set: {
          age: parsed.data.age,
          gender: parsed.data.gender,
          phone: parsed.data.phone,
          address: parsed.data.address,
          bloodGroup: parsed.data.bloodGroup || 'Unknown',
          emergencyContactName: parsed.data.emergencyContactName,
          emergencyContactPhone: parsed.data.emergencyContactPhone,
          knownConditions: parsed.data.knownConditions || 'None reported',
        },
      })
      .returning();

    await writeAuditLog({
      actorUserId: authUser.id,
      actorEmail: authUser.email,
      actorRole: authUser.role,
      action: 'PATIENT_PROFILE_UPDATED',
      entityType: 'patient',
      entityId: String(profile?.id ?? ''),
      details: 'Patient updated personal health profile details.',
    });

    res.json({ patientProfile: profile });
  } catch (error) {
    console.error('Patient profile update failed:', error);
    res.status(500).json({ error: 'Unable to save patient profile.' });
  }
});

// Logout audit record
app.post('/api/auth/logout', requireAuth, async (req: AuthRequest, res: Response) => {
  const authUser = req.authUser!;
  await writeAuditLog({
    actorUserId: authUser.id,
    actorEmail: authUser.email,
    actorRole: authUser.role,
    action: 'USER_LOGOUT',
    entityType: 'user',
    entityId: String(authUser.id),
    details: 'User signed out of CareNexus.',
  });
  res.json({ message: 'Signed out successfully.' });
});

// Modules 4 & 5: AI Symptom Checker & Triage Assessment
const symptomCheckSchema = z.object({
  chiefComplaint: z.string().trim().min(5, 'Please describe your main health concern.').max(280),
  symptoms: z.array(z.string().trim().min(1).max(80)).min(1, 'Select at least one symptom.').max(20),
  duration: z.string().trim().min(2, 'Please specify symptom duration.').max(80),
  severityScore: z.coerce.number().int().min(1).max(10),
  temperatureC: z.string().trim().max(12).optional().nullable(),
  heartRateBpm: z.coerce.number().int().min(30).max(240).optional().nullable(),
  spo2Percent: z.coerce.number().int().min(50).max(100).optional().nullable(),
  additionalNotes: z.string().trim().max(1200).optional().default(''),
  isSimulatedReading: z.boolean().optional().default(false),
});

app.post('/api/symptoms/analyze', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = symptomCheckSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid symptom submission.' });
    return;
  }

  try {
    const authUser = req.authUser!;
    const patRows = await db
      .select()
      .from(patients)
      .where(eq(patients.userId, authUser.id))
      .limit(1);

    const patient = patRows[0];
    if (!patient) {
      res.status(400).json({
        error: 'Please complete your patient profile (age, gender, phone) before submitting symptoms.',
      });
      return;
    }

    // Run real server-side Gemini AI triage assessment
    const triage = await generateSymptomTriage({
      chiefComplaint: parsed.data.chiefComplaint,
      symptoms: parsed.data.symptoms,
      duration: parsed.data.duration,
      severityScore: parsed.data.severityScore,
      age: patient.age,
      gender: patient.gender,
      knownConditions: patient.knownConditions,
      temperatureC: parsed.data.temperatureC || null,
      heartRateBpm: parsed.data.heartRateBpm ?? null,
      spo2Percent: parsed.data.spo2Percent ?? null,
      additionalNotes: parsed.data.additionalNotes,
    });

    // Pick an available doctor if clinical review is required
    let assignedDoctorId: number | null = null;
    if (triage.requiresClinicalReview || triage.urgencyCategory === 'urgent' || triage.urgencyCategory === 'critical') {
      const availDocs = await db
        .select({ id: doctors.id })
        .from(doctors)
        .where(inArray(doctors.availabilityStatus, ['on_duty', 'on_call']))
        .limit(1);
      assignedDoctorId = availDocs[0]?.id ?? null;
    }

    const referenceCode = makeCode('CN-SUB');

    const saved = await db.transaction(async (tx) => {
      const [submission] = await tx
        .insert(patientSubmissions)
        .values({
          referenceCode,
          patientId: patient.id,
          chiefComplaint: parsed.data.chiefComplaint,
          status:
            triage.urgencyCategory === 'critical'
              ? 'escalated'
              : 'pending_review',
          assignedDoctorId,
        })
        .returning();

      const [report] = await tx
        .insert(symptomReports)
        .values({
          submissionId: submission!.id,
          patientId: patient.id,
          symptoms: parsed.data.symptoms,
          duration: parsed.data.duration,
          severityScore: parsed.data.severityScore,
          temperatureC: parsed.data.temperatureC || null,
          heartRateBpm: parsed.data.heartRateBpm ?? null,
          spo2Percent: parsed.data.spo2Percent ?? null,
          additionalNotes: parsed.data.additionalNotes,
          isSimulatedReading: parsed.data.isSimulatedReading,
        })
        .returning();

      const [assessment] = await tx
        .insert(triageAssessments)
        .values({
          submissionId: submission!.id,
          urgencyCategory: triage.urgencyCategory,
          riskScore: triage.riskScore,
          aiSummary: triage.aiSummary,
          possibleNextSteps: triage.possibleNextSteps,
          warningFlags: triage.warningFlags,
          requiresClinicalReview: triage.requiresClinicalReview,
          disclaimer: triage.disclaimer,
          modelUsed: triage.modelUsed,
        })
        .returning();

      return { submission: submission!, report: report!, assessment: assessment! };
    });

    await writeAuditLog({
      actorUserId: authUser.id,
      actorEmail: authUser.email,
      actorRole: authUser.role,
      action: 'SYMPTOM_TRIAGE_CREATED',
      entityType: 'patient_submission',
      entityId: saved.submission.referenceCode,
      details: `Triage category: ${triage.urgencyCategory} (review required: ${triage.requiresClinicalReview}).`,
    });

    res.status(201).json(saved);
  } catch (error) {
    console.error('Symptom triage failed:', error);
    const message =
      error instanceof Error && error.message.includes('API')
        ? error.message
        : 'AI symptom assessment could not be completed right now. Please try again or contact a clinician directly.';
    res.status(502).json({ error: message });
  }
});

// Patient's own submissions history
app.get('/api/patient/submissions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const patRows = await db
      .select({ id: patients.id })
      .from(patients)
      .where(eq(patients.userId, authUser.id))
      .limit(1);

    const patient = patRows[0];
    if (!patient) {
      res.json({ submissions: [] });
      return;
    }

    const rows = await db
      .select({
        id: patientSubmissions.id,
        referenceCode: patientSubmissions.referenceCode,
        chiefComplaint: patientSubmissions.chiefComplaint,
        status: patientSubmissions.status,
        doctorNotes: patientSubmissions.doctorNotes,
        reviewedAt: patientSubmissions.reviewedAt,
        createdAt: patientSubmissions.createdAt,
        symptoms: symptomReports.symptoms,
        duration: symptomReports.duration,
        severityScore: symptomReports.severityScore,
        temperatureC: symptomReports.temperatureC,
        heartRateBpm: symptomReports.heartRateBpm,
        spo2Percent: symptomReports.spo2Percent,
        additionalNotes: symptomReports.additionalNotes,
        isSimulatedReading: symptomReports.isSimulatedReading,
        urgencyCategory: triageAssessments.urgencyCategory,
        riskScore: triageAssessments.riskScore,
        aiSummary: triageAssessments.aiSummary,
        possibleNextSteps: triageAssessments.possibleNextSteps,
        warningFlags: triageAssessments.warningFlags,
        requiresClinicalReview: triageAssessments.requiresClinicalReview,
        disclaimer: triageAssessments.disclaimer,
        modelUsed: triageAssessments.modelUsed,
        assignedDoctorName: users.fullName,
      })
      .from(patientSubmissions)
      .leftJoin(symptomReports, eq(symptomReports.submissionId, patientSubmissions.id))
      .leftJoin(triageAssessments, eq(triageAssessments.submissionId, patientSubmissions.id))
      .leftJoin(doctors, eq(doctors.id, patientSubmissions.assignedDoctorId))
      .leftJoin(users, eq(users.id, doctors.userId))
      .where(eq(patientSubmissions.patientId, patient.id))
      .orderBy(desc(patientSubmissions.createdAt));

    res.json({ submissions: rows });
  } catch (error) {
    console.error('Fetch patient submissions failed:', error);
    res.status(500).json({ error: 'Unable to load your symptom submissions.' });
  }
});

// Module 6: Emergency Alerts (role-scoped reads)
app.get('/api/alerts', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const baseQuery = db
      .select({
        id: emergencyAlerts.id,
        alertCode: emergencyAlerts.alertCode,
        patientId: emergencyAlerts.patientId,
        submissionId: emergencyAlerts.submissionId,
        alertType: emergencyAlerts.alertType,
        severity: emergencyAlerts.severity,
        message: emergencyAlerts.message,
        locationInfo: emergencyAlerts.locationInfo,
        status: emergencyAlerts.status,
        notificationStatus: emergencyAlerts.notificationStatus,
        notificationChannel: emergencyAlerts.notificationChannel,
        acknowledgedAt: emergencyAlerts.acknowledgedAt,
        escalatedAt: emergencyAlerts.escalatedAt,
        resolvedAt: emergencyAlerts.resolvedAt,
        clinicalFollowUp: emergencyAlerts.clinicalFollowUp,
        createdAt: emergencyAlerts.createdAt,
        patientName: users.fullName,
        patientPhone: patients.phone,
        emergencyContactName: patients.emergencyContactName,
        emergencyContactPhone: patients.emergencyContactPhone,
      })
      .from(emergencyAlerts)
      .innerJoin(patients, eq(emergencyAlerts.patientId, patients.id))
      .innerJoin(users, eq(patients.userId, users.id));

    if (authUser.role === 'doctor' || authUser.role === 'admin') {
      const rows = await baseQuery.orderBy(desc(emergencyAlerts.createdAt));
      res.json({ alerts: rows });
      return;
    }

    const patRows = await db
      .select({ id: patients.id })
      .from(patients)
      .where(eq(patients.userId, authUser.id))
      .limit(1);

    if (!patRows[0]) {
      res.json({ alerts: [] });
      return;
    }

    const rows = await baseQuery
      .where(eq(emergencyAlerts.patientId, patRows[0].id))
      .orderBy(desc(emergencyAlerts.createdAt));

    res.json({ alerts: rows });
  } catch (error) {
    console.error('Fetch alerts failed:', error);
    res.status(500).json({ error: 'Unable to load emergency alert history.' });
  }
});

// Trigger emergency alert (records in CareNexus queue; never falsely claims external SMS/EMS delivery)
const createAlertSchema = z.object({
  alertType: z.string().trim().min(3, 'Select an alert type.').max(100),
  severity: z.enum(['urgent', 'critical']).default('urgent'),
  message: z.string().trim().min(8, 'Please describe the urgent concern.').max(1000),
  locationInfo: z.string().trim().max(240).optional().default('Not provided'),
  submissionId: z.coerce.number().int().positive().optional().nullable(),
});

app.post('/api/alerts', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createAlertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid alert payload.' });
    return;
  }

  try {
    const authUser = req.authUser!;
    const patRows = await db
      .select({ id: patients.id })
      .from(patients)
      .where(eq(patients.userId, authUser.id))
      .limit(1);

    if (!patRows[0]) {
      res.status(400).json({
        error: 'Please complete your patient profile before submitting an emergency alert.',
      });
      return;
    }

    let validSubmissionId: number | null = null;
    if (parsed.data.submissionId) {
      const subCheck = await db
        .select({ id: patientSubmissions.id })
        .from(patientSubmissions)
        .where(
          and(
            eq(patientSubmissions.id, parsed.data.submissionId),
            eq(patientSubmissions.patientId, patRows[0].id),
          ),
        )
        .limit(1);
      validSubmissionId = subCheck[0]?.id ?? null;
    }

    const availDocs = await db
      .select({ id: doctors.id })
      .from(doctors)
      .where(inArray(doctors.availabilityStatus, ['on_duty', 'on_call']))
      .limit(1);

    const alertCode = makeCode('CN-ALT');
    const [created] = await db
      .insert(emergencyAlerts)
      .values({
        alertCode,
        patientId: patRows[0].id,
        submissionId: validSubmissionId,
        assignedDoctorId: availDocs[0]?.id ?? null,
        alertType: parsed.data.alertType,
        severity: parsed.data.severity,
        message: parsed.data.message,
        locationInfo: parsed.data.locationInfo || 'Not provided',
        status: 'triggered',
        notificationStatus: 'queued_in_app',
        notificationChannel: 'In-app Care Queue (No external SMS/EMS configured)',
      })
      .returning();

    await writeAuditLog({
      actorUserId: authUser.id,
      actorEmail: authUser.email,
      actorRole: authUser.role,
      action: 'EMERGENCY_ALERT_TRIGGERED',
      entityType: 'emergency_alert',
      entityId: alertCode,
      details: `${parsed.data.severity.toUpperCase()} alert queued in CareNexus dashboard (${parsed.data.alertType}). External SMS/EMS not configured.`,
    });

    res.status(201).json({
      alert: created,
      notice:
        'Alert recorded in the CareNexus clinical queue. External SMS/phone/EMS notification delivery is NOT configured or confirmed — call local emergency services directly for life-threatening emergencies.',
    });
  } catch (error) {
    console.error('Create emergency alert failed:', error);
    res.status(500).json({ error: 'Unable to record alert. Call emergency services directly if urgent.' });
  }
});

// Doctor / Admin: Acknowledge, escalate, or resolve an alert
const updateAlertSchema = z.object({
  status: z.enum(['acknowledged', 'escalated', 'resolved']),
  clinicalFollowUp: z.string().trim().max(1200).optional().default(''),
});

app.patch(
  '/api/alerts/:id/status',
  requireAuth,
  requireRole('doctor', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const alertId = Number(req.params['id']);
    if (!Number.isInteger(alertId) || alertId <= 0) {
      res.status(400).json({ error: 'Invalid alert identifier.' });
      return;
    }

    const parsed = updateAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status update.' });
      return;
    }

    try {
      const authUser = req.authUser!;
      const now = new Date();
      const updateValues: Partial<typeof emergencyAlerts.$inferInsert> = {
        status: parsed.data.status,
        clinicalFollowUp: parsed.data.clinicalFollowUp,
        acknowledgedByUserId: authUser.id,
      };
      if (parsed.data.status === 'acknowledged') updateValues.acknowledgedAt = now;
      if (parsed.data.status === 'escalated') updateValues.escalatedAt = now;
      if (parsed.data.status === 'resolved') updateValues.resolvedAt = now;

      const [updated] = await db
        .update(emergencyAlerts)
        .set(updateValues)
        .where(eq(emergencyAlerts.id, alertId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Alert not found.' });
        return;
      }

      await writeAuditLog({
        actorUserId: authUser.id,
        actorEmail: authUser.email,
        actorRole: authUser.role,
        action: `ALERT_${parsed.data.status.toUpperCase()}`,
        entityType: 'emergency_alert',
        entityId: updated.alertCode,
        details: `Alert status updated to ${parsed.data.status}.`,
      });

      res.json({ alert: updated });
    } catch (error) {
      console.error('Alert update failed:', error);
      res.status(500).json({ error: 'Unable to update alert status.' });
    }
  },
);

// Module 7: Doctor Dashboard routes
app.get(
  '/api/doctor/queue',
  requireAuth,
  requireRole('doctor', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          id: patientSubmissions.id,
          referenceCode: patientSubmissions.referenceCode,
          chiefComplaint: patientSubmissions.chiefComplaint,
          status: patientSubmissions.status,
          doctorNotes: patientSubmissions.doctorNotes,
          reviewedAt: patientSubmissions.reviewedAt,
          createdAt: patientSubmissions.createdAt,
          patientId: patients.id,
          patientName: users.fullName,
          patientEmail: users.email,
          patientAge: patients.age,
          patientGender: patients.gender,
          patientPhone: patients.phone,
          bloodGroup: patients.bloodGroup,
          knownConditions: patients.knownConditions,
          symptoms: symptomReports.symptoms,
          duration: symptomReports.duration,
          severityScore: symptomReports.severityScore,
          temperatureC: symptomReports.temperatureC,
          heartRateBpm: symptomReports.heartRateBpm,
          spo2Percent: symptomReports.spo2Percent,
          additionalNotes: symptomReports.additionalNotes,
          isSimulatedReading: symptomReports.isSimulatedReading,
          urgencyCategory: triageAssessments.urgencyCategory,
          riskScore: triageAssessments.riskScore,
          aiSummary: triageAssessments.aiSummary,
          possibleNextSteps: triageAssessments.possibleNextSteps,
          warningFlags: triageAssessments.warningFlags,
          requiresClinicalReview: triageAssessments.requiresClinicalReview,
          modelUsed: triageAssessments.modelUsed,
        })
        .from(patientSubmissions)
        .innerJoin(patients, eq(patientSubmissions.patientId, patients.id))
        .innerJoin(users, eq(patients.userId, users.id))
        .leftJoin(symptomReports, eq(symptomReports.submissionId, patientSubmissions.id))
        .leftJoin(triageAssessments, eq(triageAssessments.submissionId, patientSubmissions.id))
        .orderBy(desc(patientSubmissions.createdAt));

      res.json({ submissions: rows });
    } catch (error) {
      console.error('Doctor queue fetch failed:', error);
      res.status(500).json({ error: 'Unable to load patient review queue.' });
    }
  },
);

const doctorReviewSchema = z.object({
  status: z.enum(['pending_review', 'in_review', 'reviewed', 'escalated']),
  doctorNotes: z.string().trim().max(1600),
});

app.patch(
  '/api/doctor/submissions/:id/review',
  requireAuth,
  requireRole('doctor', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const submissionId = Number(req.params['id']);
    if (!Number.isInteger(submissionId) || submissionId <= 0) {
      res.status(400).json({ error: 'Invalid submission identifier.' });
      return;
    }

    const parsed = doctorReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review update.' });
      return;
    }

    try {
      const authUser = req.authUser!;
      const docRows = await db
        .select({ id: doctors.id })
        .from(doctors)
        .where(eq(doctors.userId, authUser.id))
        .limit(1);

      const [updated] = await db
        .update(patientSubmissions)
        .set({
          status: parsed.data.status,
          doctorNotes: parsed.data.doctorNotes,
          assignedDoctorId: docRows[0]?.id ?? undefined,
          reviewedAt: parsed.data.status === 'reviewed' || parsed.data.status === 'escalated' ? new Date() : undefined,
        })
        .where(eq(patientSubmissions.id, submissionId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Submission not found.' });
        return;
      }

      await writeAuditLog({
        actorUserId: authUser.id,
        actorEmail: authUser.email,
        actorRole: authUser.role,
        action: 'CLINICAL_REVIEW_UPDATED',
        entityType: 'patient_submission',
        entityId: updated.referenceCode,
        details: `Review status changed to ${parsed.data.status}.`,
      });

      res.json({ submission: updated });
    } catch (error) {
      console.error('Doctor review update failed:', error);
      res.status(500).json({ error: 'Unable to save clinical review.' });
    }
  },
);

app.patch(
  '/api/doctor/availability',
  requireAuth,
  requireRole('doctor'),
  async (req: AuthRequest, res: Response) => {
    const parsed = z
      .object({ availabilityStatus: z.enum(['on_duty', 'on_call', 'off_duty']) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid availability status.' });
      return;
    }

    try {
      const [updated] = await db
        .update(doctors)
        .set({ availabilityStatus: parsed.data.availabilityStatus })
        .where(eq(doctors.userId, req.authUser!.id))
        .returning();

      res.json({ doctorProfile: updated });
    } catch (error) {
      console.error('Availability update failed:', error);
      res.status(500).json({ error: 'Unable to update availability status.' });
    }
  },
);

// Module 8: Admin Dashboard routes
app.get(
  '/api/admin/overview',
  requireAuth,
  requireRole('admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const [
        userCountRows,
        patientCountRows,
        doctorCountRows,
        submissionCountRows,
        urgencyRows,
        alertStatusRows,
        contactNewRows,
        auditCountRows,
      ] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(users),
        db.select({ count: sql<number>`count(*)::int` }).from(patients),
        db.select({ count: sql<number>`count(*)::int` }).from(doctors),
        db.select({ count: sql<number>`count(*)::int` }).from(patientSubmissions),
        db
          .select({
            category: triageAssessments.urgencyCategory,
            count: sql<number>`count(*)::int`,
          })
          .from(triageAssessments)
          .groupBy(triageAssessments.urgencyCategory),
        db
          .select({
            status: emergencyAlerts.status,
            count: sql<number>`count(*)::int`,
          })
          .from(emergencyAlerts)
          .groupBy(emergencyAlerts.status),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(contactMessages)
          .where(eq(contactMessages.status, 'new')),
        db.select({ count: sql<number>`count(*)::int` }).from(auditLogs),
      ]);

      res.json({
        totals: {
          users: userCountRows[0]?.count ?? 0,
          patients: patientCountRows[0]?.count ?? 0,
          doctors: doctorCountRows[0]?.count ?? 0,
          submissions: submissionCountRows[0]?.count ?? 0,
          newInquiries: contactNewRows[0]?.count ?? 0,
          auditEvents: auditCountRows[0]?.count ?? 0,
        },
        urgencyDistribution: urgencyRows,
        alertStatusDistribution: alertStatusRows,
      });
    } catch (error) {
      console.error('Admin overview failed:', error);
      res.status(500).json({ error: 'Unable to load admin analytics.' });
    }
  },
);

app.get(
  '/api/admin/users',
  requireAuth,
  requireRole('admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
          specialty: doctors.specialty,
          department: doctors.department,
          licenseNumber: doctors.licenseNumber,
          availabilityStatus: doctors.availabilityStatus,
          age: patients.age,
          gender: patients.gender,
          phone: patients.phone,
        })
        .from(users)
        .leftJoin(doctors, eq(doctors.userId, users.id))
        .leftJoin(patients, eq(patients.userId, users.id))
        .orderBy(desc(users.createdAt));

      res.json({ users: rows });
    } catch (error) {
      console.error('Admin users fetch failed:', error);
      res.status(500).json({ error: 'Unable to load user directory.' });
    }
  },
);

const updateUserSchema = z.object({
  role: z.enum(['patient', 'doctor', 'admin']).optional(),
  isActive: z.boolean().optional(),
});

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    const targetId = Number(req.params['id']);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid user update payload.' });
      return;
    }

    try {
      const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
      if (parsed.data.role !== undefined) updates.role = parsed.data.role;
      if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;

      const [updated] = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, targetId))
        .returning({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
        });

      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      await writeAuditLog({
        actorUserId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: 'admin',
        action: 'ADMIN_USER_UPDATED',
        entityType: 'user',
        entityId: String(updated.id),
        details: `Updated ${updated.email} — role: ${updated.role}, active: ${updated.isActive}.`,
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Admin user update failed:', error);
      res.status(500).json({ error: 'Unable to update user account.' });
    }
  },
);

const createDoctorSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  specialty: z.string().trim().min(2).max(100),
  licenseNumber: z.string().trim().min(3).max(60),
  department: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(40),
  availabilityStatus: z.enum(['on_duty', 'on_call', 'off_duty']).default('on_duty'),
});

app.post(
  '/api/admin/doctors',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = createDoctorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid doctor details.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    try {
      const passwordHash = await hashPassword(parsed.data.password);
      const created = await db.transaction(async (tx) => {
        const [newUser] = await tx
          .insert(users)
          .values({
            uid: `cn_doc_${crypto.randomUUID()}`,
            email,
            fullName: parsed.data.fullName,
            role: 'doctor',
            passwordHash,
            isActive: true,
          })
          .returning({
            id: users.id,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
          });

        const [newDoc] = await tx
          .insert(doctors)
          .values({
            userId: newUser!.id,
            specialty: parsed.data.specialty,
            licenseNumber: parsed.data.licenseNumber,
            department: parsed.data.department,
            phone: parsed.data.phone,
            availabilityStatus: parsed.data.availabilityStatus,
            avatarUrl: '',
          })
          .returning();

        return { user: newUser!, doctor: newDoc! };
      });

      await writeAuditLog({
        actorUserId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorRole: 'admin',
        action: 'DOCTOR_PROVISIONED',
        entityType: 'doctor',
        entityId: created.doctor.licenseNumber,
        details: `Created physician account for ${created.user.fullName} (${created.doctor.specialty}).`,
      });

      res.status(201).json(created);
    } catch (error) {
      console.error('Create doctor failed:', error);
      res.status(409).json({ error: 'Email or license number already exists.' });
    }
  },
);

app.get(
  '/api/admin/contact-messages',
  requireAuth,
  requireRole('admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(contactMessages)
        .orderBy(desc(contactMessages.createdAt));
      res.json({ messages: rows });
    } catch (error) {
      console.error('Contact messages fetch failed:', error);
      res.status(500).json({ error: 'Unable to load contact inquiries.' });
    }
  },
);

app.patch(
  '/api/admin/contact-messages/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    const parsed = z.object({ status: z.enum(['new', 'responded', 'closed']) }).safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid inquiry update.' });
      return;
    }

    try {
      const [updated] = await db
        .update(contactMessages)
        .set({ status: parsed.data.status })
        .where(eq(contactMessages.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Inquiry not found.' });
        return;
      }

      res.json({ message: updated });
    } catch (error) {
      console.error('Contact message update failed:', error);
      res.status(500).json({ error: 'Unable to update inquiry status.' });
    }
  },
);

app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole('admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(100);
      res.json({ logs: rows });
    } catch (error) {
      console.error('Audit logs fetch failed:', error);
      res.status(500).json({ error: 'Unable to load audit logs.' });
    }
  },
);

// Vite middleware in dev / static dist in production
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`CareNexus server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
