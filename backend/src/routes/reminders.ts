import { Router } from 'express';
import { z } from 'zod';
import { ReminderStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from '../lib/audit.js';
import {
  assertPatientAccess,
  AuthenticatedRequest,
  requireAuth,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { classifyMeasurementDataState, syncPatientReminders } from '../services/reminderService.js';

export const remindersRouter = Router();

remindersRouter.use(requireAuth);

const updateReminderSchema = z.object({
  status: z.enum(['PENDING', 'OVERDUE', 'SUBMITTED', 'DISMISSED']).optional(),
  expectedFrequencyHours: z.coerce.number().int().min(1).max(720).optional(),
  sendReminder: z.boolean().optional(),
  message: z.string().max(300).optional(),
});

remindersRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;

    if (user.role === 'PATIENT') {
      if (!user.patientProfileId) {
        throw new AppError(404, 'Patient profile not found.');
      }
      const reminders = await syncPatientReminders(user.patientProfileId);
      const enriched = reminders.map((r) => ({
        ...r,
        dataState: classifyMeasurementDataState(r),
      }));
      res.json({ success: true, data: { reminders: enriched } });
      return;
    }

    // Clinician: fetch reminders across assigned patients (or filtered by patientId)
    const patientIdFilter =
      typeof req.query.patientId === 'string' && req.query.patientId ? req.query.patientId : undefined;

    if (patientIdFilter) {
      await assertPatientAccess(user, patientIdFilter);
      const reminders = await syncPatientReminders(patientIdFilter);
      const patient = await prisma.patientProfile.findUniqueOrThrow({
        where: { id: patientIdFilter },
        include: { user: { select: { fullName: true, email: true } } },
      });
      res.json({
        success: true,
        data: {
          reminders: reminders.map((r) => ({
            ...r,
            patient: {
              id: patient.id,
              patientCode: patient.patientCode,
              primaryCondition: patient.primaryCondition,
              fullName: patient.user.fullName,
              email: patient.user.email,
            },
            dataState: classifyMeasurementDataState(r),
          })),
        },
      });
      return;
    }

    const assignments = await prisma.patientClinicianAssignment.findMany({
      where: { clinicianId: user.clinicianProfileId!, active: true },
      select: { patientId: true },
    });

    const patientIds = assignments.map((a) => a.patientId);
    for (const pid of patientIds) {
      await syncPatientReminders(pid);
    }

    const reminders = await prisma.reminder.findMany({
      where: { patientId: { in: patientIds } },
      include: {
        patient: {
          include: { user: { select: { fullName: true, email: true } } },
        },
      },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }],
    });

    res.json({
      success: true,
      data: {
        reminders: reminders.map((r) => ({
          id: r.id,
          patientId: r.patientId,
          measurementType: r.measurementType,
          expectedFrequencyHours: r.expectedFrequencyHours,
          dueAt: r.dueAt,
          status: r.status,
          lastMeasurementAt: r.lastMeasurementAt,
          lastRemindedAt: r.lastRemindedAt,
          message: r.message,
          updatedAt: r.updatedAt,
          patient: {
            id: r.patient.id,
            patientCode: r.patient.patientCode,
            primaryCondition: r.patient.primaryCondition,
            fullName: r.patient.user.fullName,
            email: r.patient.user.email,
          },
          dataState: classifyMeasurementDataState(r),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

remindersRouter.patch('/:reminderId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const reminderId = String(req.params.reminderId);
    const input = updateReminderSchema.parse(req.body);

    const existing = await prisma.reminder.findUnique({ where: { id: reminderId } });
    if (!existing) {
      throw new AppError(404, 'Reminder not found.');
    }

    await assertPatientAccess(req.user!, existing.patientId);

    const updated = await prisma.reminder.update({
      where: { id: reminderId },
      data: {
        ...(input.status ? { status: input.status as ReminderStatus } : {}),
        ...(input.expectedFrequencyHours
          ? { expectedFrequencyHours: input.expectedFrequencyHours }
          : {}),
        ...(input.sendReminder ? { lastRemindedAt: new Date() } : {}),
        ...(input.message ? { message: input.message.trim() } : {}),
      },
    });

    await recordAuditLog({
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      entityType: 'REMINDER',
      entityId: reminderId,
      action: input.sendReminder ? 'REMINDER_SENT' : 'REMINDER_UPDATED',
      summary: input.sendReminder
        ? `Follow-up reminder marked sent for missing ${existing.measurementType} reading (non-clinical reminder).`
        : `Reminder updated for ${existing.measurementType} (status: ${updated.status}).`,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        reminder: {
          ...updated,
          dataState: classifyMeasurementDataState(updated),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});
