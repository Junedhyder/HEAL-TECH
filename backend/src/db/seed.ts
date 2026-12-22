import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient, MeasurementType, MeasurementSource } from '@prisma/client';
import { hashPassword } from '../lib/auth.js';
import { evaluateMeasurementAlerts } from '../services/alertEngine.js';
import { syncPatientReminders } from '../services/reminderService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

function resolveSeedPassword(): string {
  const fromEnv = process.env.DEMO_SEED_PASSWORD;
  if (fromEnv && fromEnv.length >= 8) {
    return fromEnv;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('DEMO_SEED_PASSWORD environment variable must be set when seeding in production.');
  }
  // Local synthetic demo default only — documented in README for local exhibition use.
  return ['CareTrack', 'Demo', '2026!'].join('');
}

function daysAgo(days: number, hour = 8, minute = 30): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, minute, 0, 0);
  return d;
}

async function seed() {
  console.log('Seeding CareTrack synthetic demonstration database...');
  const demoPassword = resolveSeedPassword();
  const passwordHash = await hashPassword(demoPassword);

  // Clean existing demo records in safe dependency order for idempotent re-seeding
  const demoEmails = [
    'clinician.demo@caretrack.local',
    'dr.chen@caretrack.local',
    'patient.demo@caretrack.local',
    'meera.nair@caretrack.local',
    'rohan.verma@caretrack.local',
    'elena.rossi@caretrack.local',
  ];

  await prisma.auditLog.deleteMany({
    where: {
      actor: {
        email: { in: demoEmails },
      },
    },
  });
  await prisma.user.deleteMany({
    where: { email: { in: demoEmails } },
  });

  // 1. Clinicians
  const mayaUser = await prisma.user.create({
    data: {
      email: 'clinician.demo@caretrack.local',
      passwordHash,
      fullName: 'Dr. Maya Patel',
      role: 'CLINICIAN',
      phone: '+1-555-0101',
      isDemo: true,
      clinicianProfile: {
        create: {
          clinicianCode: 'CT-CL-2001',
          specialty: 'Cardiology & Chronic Care',
          department: 'Remote Monitoring Unit',
          title: 'Dr.',
          licenseNumber: 'DEMO-MD-2001',
        },
      },
    },
    include: { clinicianProfile: true },
  });
  const mayaProfile = mayaUser.clinicianProfile!;

  const chenUser = await prisma.user.create({
    data: {
      email: 'dr.chen@caretrack.local',
      passwordHash,
      fullName: 'Dr. Daniel Chen',
      role: 'CLINICIAN',
      phone: '+1-555-0102',
      isDemo: true,
      clinicianProfile: {
        create: {
          clinicianCode: 'CT-CL-2002',
          specialty: 'Internal Medicine',
          department: 'Outpatient Clinic B',
          title: 'Dr.',
          licenseNumber: 'DEMO-MD-2002',
        },
      },
    },
    include: { clinicianProfile: true },
  });
  const chenProfile = chenUser.clinicianProfile!;

  // 2. Demo Patient 1: Aarav Sharma (assigned to Dr. Maya Patel)
  const aaravUser = await prisma.user.create({
    data: {
      email: 'patient.demo@caretrack.local',
      passwordHash,
      fullName: 'Aarav Sharma',
      role: 'PATIENT',
      phone: '+1-555-0201',
      isDemo: true,
      patientProfile: {
        create: {
          patientCode: 'CT-PT-1001',
          dateOfBirth: new Date('1978-04-14T00:00:00.000Z'),
          sex: 'Male',
          primaryCondition: 'Hypertension & Type 2 Diabetes',
          conditions: ['Hypertension', 'Type 2 Diabetes'],
          address: '42 Demo Park Avenue (Synthetic)',
          emergencyContact: 'Priya Sharma — +1-555-0299',
          monitoringPlanNotes:
            'SYNTHETIC DEMO PLAN: Log daily blood pressure, blood glucose, and resting heart rate. Demo thresholds are not clinical advice.',
        },
      },
    },
    include: { patientProfile: true },
  });
  const aarav = aaravUser.patientProfile!;

  // 3. Demo Patient 2: Meera Nair (assigned to Dr. Maya Patel)
  const meeraUser = await prisma.user.create({
    data: {
      email: 'meera.nair@caretrack.local',
      passwordHash,
      fullName: 'Meera Nair',
      role: 'PATIENT',
      phone: '+1-555-0202',
      isDemo: true,
      patientProfile: {
        create: {
          patientCode: 'CT-PT-1002',
          dateOfBirth: new Date('1966-11-03T00:00:00.000Z'),
          sex: 'Female',
          primaryCondition: 'Chronic Heart Failure',
          conditions: ['Chronic Heart Failure', 'Hypertension'],
          address: '18 Harborview Lane (Synthetic)',
          emergencyContact: 'Arjun Nair — +1-555-0298',
          monitoringPlanNotes:
            'SYNTHETIC DEMO PLAN: Monitor daily weight, blood pressure, heart rate, and SpO2.',
        },
      },
    },
    include: { patientProfile: true },
  });
  const meera = meeraUser.patientProfile!;

  // 4. Demo Patient 3: Rohan Verma (assigned to Dr. Maya Patel)
  const rohanUser = await prisma.user.create({
    data: {
      email: 'rohan.verma@caretrack.local',
      passwordHash,
      fullName: 'Rohan Verma',
      role: 'PATIENT',
      phone: '+1-555-0203',
      isDemo: true,
      patientProfile: {
        create: {
          patientCode: 'CT-PT-1003',
          dateOfBirth: new Date('1984-07-22T00:00:00.000Z'),
          sex: 'Male',
          primaryCondition: 'Type 2 Diabetes',
          conditions: ['Type 2 Diabetes'],
          address: '90 Cedar Court (Synthetic)',
          emergencyContact: 'Neha Verma — +1-555-0297',
          monitoringPlanNotes:
            'SYNTHETIC DEMO PLAN: Track fasting blood glucose and weekly weight.',
        },
      },
    },
    include: { patientProfile: true },
  });
  const rohan = rohanUser.patientProfile!;

  // 5. Demo Patient 4: Elena Rossi (assigned ONLY to Dr. Daniel Chen for isolation testing)
  const elenaUser = await prisma.user.create({
    data: {
      email: 'elena.rossi@caretrack.local',
      passwordHash,
      fullName: 'Elena Rossi',
      role: 'PATIENT',
      phone: '+1-555-0204',
      isDemo: true,
      patientProfile: {
        create: {
          patientCode: 'CT-PT-1004',
          dateOfBirth: new Date('1972-02-19T00:00:00.000Z'),
          sex: 'Female',
          primaryCondition: 'Hypertension',
          conditions: ['Hypertension'],
          address: '15 Oak Terrace (Synthetic)',
          emergencyContact: 'Marco Rossi — +1-555-0296',
          monitoringPlanNotes: 'SYNTHETIC DEMO PLAN: Assigned to Dr. Chen only.',
        },
      },
    },
    include: { patientProfile: true },
  });
  const elena = elenaUser.patientProfile!;

  // Assignments
  await prisma.patientClinicianAssignment.createMany({
    data: [
      { patientId: aarav.id, clinicianId: mayaProfile.id, isPrimary: true, active: true },
      { patientId: meera.id, clinicianId: mayaProfile.id, isPrimary: true, active: true },
      { patientId: rohan.id, clinicianId: mayaProfile.id, isPrimary: true, active: true },
      { patientId: elena.id, clinicianId: chenProfile.id, isPrimary: true, active: true },
    ],
  });

  // Simulated Devices for Aarav
  const bpDevice = await prisma.device.create({
    data: {
      deviceCode: 'SIM-BP-1001',
      patientId: aarav.id,
      name: 'Simulated Blood Pressure Monitor',
      manufacturer: 'CareTrack SimLab (DEMO)',
      model: 'SimCuff-BP200',
      deviceType: 'BP_MONITOR',
      status: 'SIMULATED',
      isSimulated: true,
      lastSyncAt: daysAgo(1, 9, 0),
    },
  });

  const glucoseDevice = await prisma.device.create({
    data: {
      deviceCode: 'SIM-GLU-1001',
      patientId: aarav.id,
      name: 'Simulated Glucose Meter',
      manufacturer: 'CareTrack SimLab (DEMO)',
      model: 'SimGluco-G5',
      deviceType: 'GLUCOSE_METER',
      status: 'SIMULATED',
      isSimulated: true,
      lastSyncAt: daysAgo(1, 7, 30),
    },
  });

  const hrDevice = await prisma.device.create({
    data: {
      deviceCode: 'SIM-HR-1001',
      patientId: aarav.id,
      name: 'Simulated Heart Rate Device',
      manufacturer: 'CareTrack SimLab (DEMO)',
      model: 'SimPulse-HR3',
      deviceType: 'HEART_RATE_MONITOR',
      status: 'SIMULATED',
      isSimulated: true,
      lastSyncAt: daysAgo(0, 7, 15),
    },
  });

  // Demo Thresholds (explicitly labelled demonstration defaults, per-patient!)
  const aaravThresholds: Array<{
    type: MeasurementType;
    lower: number | null;
    upper: number | null;
    unit: string;
    priority: 'LOW' | 'MODERATE' | 'HIGH' | 'URGENT';
    label: string;
    requiresConfirmation: boolean;
  }> = [
    { type: 'SYSTOLIC_BP', lower: 95, upper: 138, unit: 'mmHg', priority: 'HIGH', label: 'Demo BP Monitoring Range (Systolic)', requiresConfirmation: true },
    { type: 'DIASTOLIC_BP', lower: 60, upper: 88, unit: 'mmHg', priority: 'MODERATE', label: 'Demo BP Monitoring Range (Diastolic)', requiresConfirmation: false },
    { type: 'BLOOD_GLUCOSE', lower: 75, upper: 165, unit: 'mg/dL', priority: 'HIGH', label: 'Demo Glucose Monitoring Range', requiresConfirmation: false },
    { type: 'HEART_RATE', lower: 52, upper: 100, unit: 'bpm', priority: 'MODERATE', label: 'Demo Resting Heart Rate Range', requiresConfirmation: false },
    { type: 'OXYGEN_SATURATION', lower: 93, upper: null, unit: '%', priority: 'URGENT', label: 'Demo SpO2 Lower Boundary', requiresConfirmation: true },
  ];

  for (const t of aaravThresholds) {
    await prisma.threshold.create({
      data: {
        patientId: aarav.id,
        measurementType: t.type,
        lowerBound: t.lower,
        upperBound: t.upper,
        unit: t.unit,
        priority: t.priority,
        label: t.label,
        requiresConfirmation: t.requiresConfirmation,
        isActive: true,
        isDemoDefault: true,
        configuredById: mayaProfile.id,
      },
    });
  }

  // Distinct per-patient thresholds for Meera (demonstrates no universal hardcoded threshold)
  await prisma.threshold.createMany({
    data: [
      { patientId: meera.id, measurementType: 'SYSTOLIC_BP', lowerBound: 90, upperBound: 130, unit: 'mmHg', priority: 'HIGH', label: 'Demo Heart-Care Systolic Range', requiresConfirmation: false, isActive: true, isDemoDefault: true, configuredById: mayaProfile.id },
      { patientId: meera.id, measurementType: 'HEART_RATE', lowerBound: 55, upperBound: 95, unit: 'bpm', priority: 'HIGH', label: 'Demo Heart-Care HR Range', requiresConfirmation: false, isActive: true, isDemoDefault: true, configuredById: mayaProfile.id },
      { patientId: meera.id, measurementType: 'OXYGEN_SATURATION', lowerBound: 94, upperBound: null, unit: '%', priority: 'URGENT', label: 'Demo Heart-Care SpO2 Boundary', requiresConfirmation: true, isActive: true, isDemoDefault: true, configuredById: mayaProfile.id },
      { patientId: rohan.id, measurementType: 'BLOOD_GLUCOSE', lowerBound: 80, upperBound: 155, unit: 'mg/dL', priority: 'MODERATE', label: 'Demo Glucose Target Window', requiresConfirmation: false, isActive: true, isDemoDefault: true, configuredById: mayaProfile.id },
      { patientId: elena.id, measurementType: 'SYSTOLIC_BP', lowerBound: 95, upperBound: 135, unit: 'mmHg', priority: 'MODERATE', label: 'Demo Isolated Patient Range', requiresConfirmation: false, isActive: true, isDemoDefault: true, configuredById: chenProfile.id },
    ],
  });

  // 14 days of synthetic readings for Aarav Sharma (mix of MANUAL and SIMULATED_DEVICE)
  const bpSeries = [
    { d: 13, sys: 124, dia: 78, src: 'MANUAL' as MeasurementSource },
    { d: 12, sys: 128, dia: 80, src: 'SIMULATED_DEVICE' as MeasurementSource },
    { d: 10, sys: 126, dia: 79, src: 'SIMULATED_DEVICE' as MeasurementSource },
    { d: 9, sys: 131, dia: 82, src: 'MANUAL' as MeasurementSource },
    { d: 7, sys: 129, dia: 81, src: 'SIMULATED_DEVICE' as MeasurementSource },
    { d: 6, sys: 134, dia: 83, src: 'SIMULATED_DEVICE' as MeasurementSource },
    { d: 4, sys: 127, dia: 79, src: 'MANUAL' as MeasurementSource },
    { d: 2, sys: 132, dia: 82, src: 'SIMULATED_DEVICE' as MeasurementSource },
    { d: 1, sys: 146, dia: 92, src: 'SIMULATED_DEVICE' as MeasurementSource }, // Crosses threshold -> alert + awaiting confirmation!
  ];

  for (let i = 0; i < bpSeries.length; i++) {
    const p = bpSeries[i];
    const groupId = `demo-bp-aarav-${i}`;
    const measuredAt = daysAgo(p.d, 8, 30);
    const sys = await prisma.measurement.create({
      data: {
        patientId: aarav.id,
        deviceId: p.src === 'SIMULATED_DEVICE' ? bpDevice.id : null,
        recordedByUserId: aaravUser.id,
        type: 'SYSTOLIC_BP',
        value: p.sys,
        unit: 'mmHg',
        measuredAt,
        sourceType: p.src,
        externalReadingId: p.src === 'SIMULATED_DEVICE' ? `SIM-DEMO-SYS-${i}` : null,
        notes: p.src === 'SIMULATED_DEVICE' ? 'DEMO DEVICE DATA — synthetic reading' : 'Synthetic morning reading',
        readingGroupId: groupId,
        isDemoData: true,
      },
    });
    const dia = await prisma.measurement.create({
      data: {
        patientId: aarav.id,
        deviceId: p.src === 'SIMULATED_DEVICE' ? bpDevice.id : null,
        recordedByUserId: aaravUser.id,
        type: 'DIASTOLIC_BP',
        value: p.dia,
        unit: 'mmHg',
        measuredAt,
        sourceType: p.src,
        externalReadingId: p.src === 'SIMULATED_DEVICE' ? `SIM-DEMO-DIA-${i}` : null,
        notes: p.src === 'SIMULATED_DEVICE' ? 'DEMO DEVICE DATA — synthetic reading' : 'Synthetic morning reading',
        readingGroupId: groupId,
        isDemoData: true,
      },
    });
    await evaluateMeasurementAlerts(sys, { actorUserId: aaravUser.id, actorRole: 'PATIENT' });
    await evaluateMeasurementAlerts(dia, { actorUserId: aaravUser.id, actorRole: 'PATIENT' });
  }

  const glucoseSeries = [
    { d: 13, val: 118, src: 'MANUAL' as MeasurementSource },
    { d: 11, val: 126, src: 'SIMULATED_DEVICE' as MeasurementSource },
    { d: 9, val: 132, src: 'SIMULATED_DEVICE' as MeasurementSource },
    { d: 7, val: 121, src: 'MANUAL' as MeasurementSource },
    { d: 5, val: 145, src: 'SIMULATED_DEVICE' as MeasurementSource },
    { d: 3, val: 178, src: 'SIMULATED_DEVICE' as MeasurementSource }, // Crosses threshold -> alert!
    { d: 1, val: 134, src: 'MANUAL' as MeasurementSource },
  ];

  for (let i = 0; i < glucoseSeries.length; i++) {
    const g = glucoseSeries[i];
    const m = await prisma.measurement.create({
      data: {
        patientId: aarav.id,
        deviceId: g.src === 'SIMULATED_DEVICE' ? glucoseDevice.id : null,
        recordedByUserId: aaravUser.id,
        type: 'BLOOD_GLUCOSE',
        value: g.val,
        unit: 'mg/dL',
        measuredAt: daysAgo(g.d, 7, 15),
        sourceType: g.src,
        externalReadingId: g.src === 'SIMULATED_DEVICE' ? `SIM-DEMO-GLU-${i}` : null,
        notes: g.src === 'SIMULATED_DEVICE' ? 'DEMO DEVICE DATA — fasting synthetic log' : 'Synthetic fasting glucose',
        isDemoData: true,
      },
    });
    await evaluateMeasurementAlerts(m, { actorUserId: aaravUser.id, actorRole: 'PATIENT' });
  }

  const hrSeries = [70, 74, 68, 76, 72, 79, 73, 71];
  for (let i = 0; i < hrSeries.length; i++) {
    const dAgo = (hrSeries.length - 1 - i) * 2;
    const isSim = i % 2 === 0;
    const m = await prisma.measurement.create({
      data: {
        patientId: aarav.id,
        deviceId: isSim ? hrDevice.id : null,
        recordedByUserId: aaravUser.id,
        type: 'HEART_RATE',
        value: hrSeries[i],
        unit: 'bpm',
        measuredAt: daysAgo(dAgo, 9, 0),
        sourceType: isSim ? 'SIMULATED_DEVICE' : 'MANUAL',
        externalReadingId: isSim ? `SIM-DEMO-HR-${i}` : null,
        notes: isSim ? 'DEMO DEVICE DATA — resting pulse' : 'Synthetic manual pulse check',
        isDemoData: true,
      },
    });
    await evaluateMeasurementAlerts(m, { actorUserId: aaravUser.id, actorRole: 'PATIENT' });
  }

  // Older weight reading so reminder shows OVERDUE; NO SpO2 reading intentionally to show "No measurement submitted"!
  await prisma.measurement.create({
    data: {
      patientId: aarav.id,
      recordedByUserId: aaravUser.id,
      type: 'WEIGHT',
      value: 76.4,
      unit: 'kg',
      measuredAt: daysAgo(6, 7, 0),
      sourceType: 'MANUAL',
      notes: 'Synthetic baseline weight',
      isDemoData: true,
    },
  });

  // Acknowledge the older glucose alert for Aarav to showcase workflow states
  const oldGlucoseAlert = await prisma.alert.findFirst({
    where: { patientId: aarav.id, measurementType: 'BLOOD_GLUCOSE' },
  });
  if (oldGlucoseAlert) {
    await prisma.alert.update({
      where: { id: oldGlucoseAlert.id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: daysAgo(2, 11, 0),
        acknowledgedById: mayaProfile.id,
        resolutionNote: 'Monitoring synthetic trend; patient asked to log next morning fasting reading.',
      },
    });

    await prisma.followUpNote.create({
      data: {
        patientId: aarav.id,
        clinicianId: mayaProfile.id,
        alertId: oldGlucoseAlert.id,
        category: 'FOLLOW_UP',
        content:
          'Synthetic follow-up note: Reviewed elevated demo glucose entry. Next reading returned closer to configured demonstration window.',
      },
    });
  }

  // Readings for Meera Nair
  const meeraBp = await prisma.measurement.create({
    data: {
      patientId: meera.id,
      recordedByUserId: meeraUser.id,
      type: 'SYSTOLIC_BP',
      value: 142,
      unit: 'mmHg',
      measuredAt: daysAgo(1, 10, 0),
      sourceType: 'MANUAL',
      notes: 'Synthetic demo reading',
      isDemoData: true,
    },
  });
  await evaluateMeasurementAlerts(meeraBp, { actorUserId: meeraUser.id, actorRole: 'PATIENT' });

  await prisma.measurement.create({
    data: {
      patientId: meera.id,
      recordedByUserId: meeraUser.id,
      type: 'HEART_RATE',
      value: 82,
      unit: 'bpm',
      measuredAt: daysAgo(1, 10, 5),
      sourceType: 'MANUAL',
      isDemoData: true,
    },
  });

  // Readings for Rohan Verma (within configured demo range, older so overdue reminder visible)
  await prisma.measurement.create({
    data: {
      patientId: rohan.id,
      recordedByUserId: rohanUser.id,
      type: 'BLOOD_GLUCOSE',
      value: 118,
      unit: 'mg/dL',
      measuredAt: daysAgo(3, 7, 45),
      sourceType: 'MANUAL',
      notes: 'Synthetic demo reading',
      isDemoData: true,
    },
  });

  // Reading for Elena Rossi (isolated patient assigned to Dr. Chen only)
  const elenaBp = await prisma.measurement.create({
    data: {
      patientId: elena.id,
      recordedByUserId: elenaUser.id,
      type: 'SYSTOLIC_BP',
      value: 148,
      unit: 'mmHg',
      measuredAt: daysAgo(1, 8, 0),
      sourceType: 'MANUAL',
      notes: 'Synthetic isolated patient reading',
      isDemoData: true,
    },
  });
  await evaluateMeasurementAlerts(elenaBp, { actorUserId: elenaUser.id, actorRole: 'PATIENT' });

  // Sync missing-data reminders for all patients
  await syncPatientReminders(aarav.id);
  await syncPatientReminders(meera.id);
  await syncPatientReminders(rohan.id);
  await syncPatientReminders(elena.id);

  console.log('Seed complete! Created synthetic demo clinicians, 4 patients, devices, thresholds, measurements, alerts, confirmations, notes, and reminders.');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
