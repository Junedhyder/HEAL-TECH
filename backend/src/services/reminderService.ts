import { MeasurementType, Reminder, ReminderStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { ALL_MEASUREMENT_TYPES, MEASUREMENT_SPECS } from '../lib/units.js';

const DEFAULT_TRACKED_TYPES: MeasurementType[] = [
  'SYSTOLIC_BP',
  'DIASTOLIC_BP',
  'BLOOD_GLUCOSE',
  'HEART_RATE',
  'WEIGHT',
  'OXYGEN_SATURATION',
];

/**
 * Reconciles reminder records for a patient from their actual stored measurements.
 * IMPORTANT:
 * - Missing data is NEVER treated as zero or normal.
 * - Missing data NEVER creates a clinical Alert — only a separate Reminder status.
 */
export async function syncPatientReminders(patientId: string): Promise<Reminder[]> {
  const existingReminders = await prisma.reminder.findMany({
    where: { patientId },
  });

  const existingByType = new Map(existingReminders.map((r) => [r.measurementType, r]));
  const typesToCheck = existingReminders.length > 0 ? ALL_MEASUREMENT_TYPES : DEFAULT_TRACKED_TYPES;
  const now = new Date();
  const updated: Reminder[] = [];

  for (const type of typesToCheck) {
    const existing = existingByType.get(type);
    const spec = MEASUREMENT_SPECS[type];
    const freqHours = existing?.expectedFrequencyHours ?? spec.expectedFrequencyHours;

    const latest = await prisma.measurement.findFirst({
      where: { patientId, type },
      orderBy: { measuredAt: 'desc' },
      select: { measuredAt: true, status: true },
    });

    let status: ReminderStatus;
    let dueAt: Date;
    let message: string;

    if (!latest) {
      status = existing?.status === 'DISMISSED' ? 'DISMISSED' : 'OVERDUE';
      dueAt = existing?.dueAt ?? now;
      message = `No ${spec.shortLabel.toLowerCase()} measurement submitted yet. Please record a reading when available.`;
    } else if (latest.status === 'AWAITING_CONFIRMATION') {
      status = 'AWAITING_CONFIRMATION';
      dueAt = new Date(latest.measuredAt.getTime() + freqHours * 3600 * 1000);
      message = `Latest ${spec.shortLabel.toLowerCase()} reading is awaiting confirmation.`;
    } else {
      dueAt = new Date(latest.measuredAt.getTime() + freqHours * 3600 * 1000);
      if (existing?.status === 'DISMISSED' && dueAt.getTime() < now.getTime()) {
        status = 'DISMISSED';
        message = `Reminder dismissed. Last ${spec.shortLabel.toLowerCase()} reading was recorded earlier.`;
      } else if (dueAt.getTime() < now.getTime()) {
        status = 'OVERDUE';
        const hoursAgo = Math.round((now.getTime() - latest.measuredAt.getTime()) / 3600000);
        message = `${spec.shortLabel} reading is overdue (last submitted ${hoursAgo}h ago).`;
      } else {
        const hoursUntilDue = (dueAt.getTime() - now.getTime()) / 3600000;
        status = hoursUntilDue <= 6 ? 'PENDING' : 'SUBMITTED';
        message =
          status === 'PENDING'
            ? `Next ${spec.shortLabel.toLowerCase()} reading is due soon.`
            : `${spec.shortLabel} reading submitted within the expected window.`;
      }
    }

    const record = await prisma.reminder.upsert({
      where: {
        patientId_measurementType: { patientId, measurementType: type },
      },
      create: {
        patientId,
        measurementType: type,
        expectedFrequencyHours: freqHours,
        dueAt,
        status,
        lastMeasurementAt: latest?.measuredAt ?? null,
        message,
      },
      update: {
        dueAt,
        status,
        lastMeasurementAt: latest?.measuredAt ?? null,
        message,
      },
    });

    updated.push(record);
  }

  return updated;
}

export function classifyMeasurementDataState(reminder: Reminder): {
  code: 'NO_MEASUREMENT' | 'PENDING' | 'SUBMITTED' | 'AWAITING_CONFIRMATION' | 'OVERDUE' | 'DISMISSED';
  label: string;
} {
  if (!reminder.lastMeasurementAt) {
    return { code: 'NO_MEASUREMENT', label: 'No measurement submitted' };
  }
  switch (reminder.status) {
    case 'AWAITING_CONFIRMATION':
      return { code: 'AWAITING_CONFIRMATION', label: 'Measurement awaiting confirmation' };
    case 'OVERDUE':
      return { code: 'OVERDUE', label: 'Overdue measurement' };
    case 'PENDING':
      return { code: 'PENDING', label: 'Measurement pending' };
    case 'DISMISSED':
      return { code: 'DISMISSED', label: 'Reminder dismissed' };
    default:
      return { code: 'SUBMITTED', label: 'Measurement submitted' };
  }
}
