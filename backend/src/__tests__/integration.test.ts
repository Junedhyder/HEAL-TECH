import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { prisma } from '../lib/prisma.js';
import { evaluateMeasurementAlerts } from '../services/alertEngine.js';

const DEMO_PASSWORD = ['CareTrack', 'Demo', '2026!'].join('');

describe('CareTrack Full-Stack API Integration Tests (PostgreSQL)', () => {
  let patientToken = '';
  let patientId = '';
  let otherPatientToken = '';
  let clinicianToken = '';
  let isolatedPatientId = '';
  let bpDeviceId = '';
  let createdAlertId = '';
  let createdMeasurementId = '';
  let createdExternalId = '';

  beforeAll(async () => {
    // Health check must confirm PostgreSQL connection
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.data.database).toBe('connected');

    // Login demo patient (Aarav Sharma)
    const pLogin = await request(app).post('/api/auth/login').send({
      email: 'patient.demo@caretrack.local',
      password: DEMO_PASSWORD,
    });
    expect(pLogin.status).toBe(200);
    patientToken = pLogin.body.data.token;
    patientId = pLogin.body.data.user.patientProfile.id;

    // Login secondary patient (Meera Nair) for isolation checks
    const oLogin = await request(app).post('/api/auth/login').send({
      email: 'meera.nair@caretrack.local',
      password: DEMO_PASSWORD,
    });
    expect(oLogin.status).toBe(200);
    otherPatientToken = oLogin.body.data.token;

    // Login demo clinician (Dr. Maya Patel)
    const cLogin = await request(app).post('/api/auth/login').send({
      email: 'clinician.demo@caretrack.local',
      password: DEMO_PASSWORD,
    });
    expect(cLogin.status).toBe(200);
    clinicianToken = cLogin.body.data.token;

    // Lookup Elena Rossi (assigned ONLY to Dr. Chen)
    const elena = await prisma.patientProfile.findFirstOrThrow({
      where: { patientCode: 'CT-PT-1004' },
    });
    isolatedPatientId = elena.id;

    // Fetch Aarav's simulated BP device
    const devs = await request(app)
      .get('/api/devices')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(devs.status).toBe(200);
    bpDeviceId = devs.body.data.devices.find((d: any) => d.deviceType === 'BP_MONITOR').id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('rejects invalid login credentials with 401 and unauthenticated access to protected APIs', async () => {
    const bad = await request(app).post('/api/auth/login').send({
      email: 'patient.demo@caretrack.local',
      password: 'WrongPassword123',
    });
    expect(bad.status).toBe(401);
    expect(bad.body.success).toBe(false);

    const unauth = await request(app).get('/api/patient/dashboard');
    expect(unauth.status).toBe(401);
  });

  it('enforces role-based access control between patients and clinicians', async () => {
    // Patient cannot access clinician endpoints
    const forbiddenClinician = await request(app)
      .get('/api/clinician/patients')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(forbiddenClinician.status).toBe(403);

    // Clinician cannot access patient-only submission endpoint
    const forbiddenPatient = await request(app)
      .get('/api/patient/dashboard')
      .set('Authorization', `Bearer ${clinicianToken}`);
    expect(forbiddenPatient.status).toBe(403);
  });

  it('enforces strict patient data isolation and clinician assignment isolation', async () => {
    // Clinician Maya cannot access Elena Rossi (assigned only to Dr. Chen)
    const unauthorizedRecord = await request(app)
      .get(`/api/clinician/patients/${isolatedPatientId}`)
      .set('Authorization', `Bearer ${clinicianToken}`);
    expect(unauthorizedRecord.status).toBe(403);

    // Other patient cannot ingest reading under Aarav's patientId
    const crossPatientIngest = await request(app)
      .post('/api/devices/ingest')
      .set('Authorization', `Bearer ${otherPatientToken}`)
      .send({
        patientId,
        deviceId: bpDeviceId,
        measurementType: 'SYSTOLIC_BP',
        value: 120,
        unit: 'mmHg',
        externalReadingId: `ISO-BLOCK-${Date.now()}`,
      });
    expect(crossPatientIngest.status).toBe(403);
  });

  it('rejects invalid measurement values, incompatible units, and future timestamps', async () => {
    const badUnit = await request(app)
      .post('/api/patient/measurements')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ type: 'HEART_RATE', value: 75, unit: 'mg/dL' });
    expect(badUnit.status).toBe(400);

    const badValue = await request(app)
      .post('/api/patient/measurements')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ type: 'SYSTOLIC_BP', value: 500, unit: 'mmHg' });
    expect(badValue.status).toBe(400);

    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const badTime = await request(app)
      .post('/api/patient/measurements')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ type: 'HEART_RATE', value: 72, unit: 'bpm', measuredAt: futureDate });
    expect(badTime.status).toBe(400);

    const badBpPair = await request(app)
      .post('/api/patient/measurements')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ mode: 'BP_PAIR', systolic: 80, diastolic: 120, unit: 'mmHg' });
    expect(badBpPair.status).toBe(400);
  });

  it('persists measurement, evaluates patient threshold, generates alert, and prevents duplicates', async () => {
    const submit = await request(app)
      .post('/api/patient/measurements')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        type: 'SYSTOLIC_BP',
        value: 152,
        unit: 'mmHg',
        sourceType: 'MANUAL',
        notes: 'Integration test elevated systolic reading',
      });

    expect(submit.status).toBe(201);
    expect(submit.body.data.measurement.value).toBe(152);
    expect(submit.body.data.measurement.isAbnormal).toBe(true);
    expect(submit.body.data.alertsCreated.length).toBeGreaterThanOrEqual(1);
    expect(submit.body.data.confirmationRequested).toBe(true);

    createdMeasurementId = submit.body.data.measurement.id;
    createdAlertId = submit.body.data.alertsCreated[0].id;

    // Re-running alert evaluation on the exact same measurement must NOT create duplicate alerts
    const rawMeasurement = await prisma.measurement.findUniqueOrThrow({
      where: { id: createdMeasurementId },
    });
    const reEval = await evaluateMeasurementAlerts(rawMeasurement);
    expect(reEval.createdAlerts.length).toBe(0);
  });

  it('supports patient confirmation workflow while preserving original reading value', async () => {
    // Meera cannot confirm Aarav's measurement
    const crossConfirm = await request(app)
      .post(`/api/patient/measurements/${createdMeasurementId}/confirm`)
      .set('Authorization', `Bearer ${otherPatientToken}`)
      .send({ action: 'CONFIRM' });
    expect(crossConfirm.status).toBe(403);

    const confirm = await request(app)
      .post(`/api/patient/measurements/${createdMeasurementId}/confirm`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ action: 'CONFIRM', note: 'Retook after resting; reading was accurate.' });

    expect(confirm.status).toBe(200);
    expect(confirm.body.data.measurement.value).toBe(152);
    expect(confirm.body.data.measurement.status).toBe('CONFIRMED');
  });

  it('allows clinician to acknowledge, review, close alert, and add follow-up note with audit trail', async () => {
    const ack = await request(app)
      .post(`/api/clinician/alerts/${createdAlertId}/acknowledge`)
      .set('Authorization', `Bearer ${clinicianToken}`)
      .send({ note: 'Acknowledged during integration test' });
    expect(ack.status).toBe(200);
    expect(ack.body.data.alert.status).toBe('ACKNOWLEDGED');

    const rev = await request(app)
      .post(`/api/clinician/alerts/${createdAlertId}/review`)
      .set('Authorization', `Bearer ${clinicianToken}`)
      .send({});
    expect(rev.status).toBe(200);
    expect(rev.body.data.alert.status).toBe('REVIEWED');

    const note = await request(app)
      .post(`/api/clinician/patients/${patientId}/notes`)
      .set('Authorization', `Bearer ${clinicianToken}`)
      .send({
        alertId: createdAlertId,
        category: 'FOLLOW_UP',
        content: 'Synthetic test follow-up note logged.',
      });
    expect(note.status).toBe(201);

    const close = await request(app)
      .post(`/api/clinician/alerts/${createdAlertId}/close`)
      .set('Authorization', `Bearer ${clinicianToken}`)
      .send({ note: 'Closed after review' });
    expect(close.status).toBe(200);
    expect(close.body.data.alert.status).toBe('CLOSED');

    const audit = await request(app)
      .get(`/api/clinician/alerts/${createdAlertId}/audit`)
      .set('Authorization', `Bearer ${clinicianToken}`);
    expect(audit.status).toBe(200);
    expect(audit.body.data.logs.length).toBeGreaterThanOrEqual(3);
  });

  it('ingests simulated device readings and blocks duplicate externalReadingId', async () => {
    createdExternalId = `INT-SIM-EXT-${Date.now()}`;

    const first = await request(app)
      .post('/api/devices/ingest')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        patientId,
        deviceId: bpDeviceId,
        measurementType: 'SYSTOLIC_BP',
        value: 125,
        unit: 'mmHg',
        sourceType: 'SIMULATED_DEVICE',
        externalReadingId: createdExternalId,
      });
    expect(first.status).toBe(201);
    expect(first.body.data.label).toBe('DEMO DEVICE DATA');
    expect(first.body.data.measurement.sourceType).toBe('SIMULATED_DEVICE');

    // Exact same externalReadingId must be rejected with 409 Conflict
    const dup = await request(app)
      .post('/api/devices/ingest')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        patientId,
        deviceId: bpDeviceId,
        measurementType: 'SYSTOLIC_BP',
        value: 125,
        unit: 'mmHg',
        sourceType: 'SIMULATED_DEVICE',
        externalReadingId: createdExternalId,
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_READING');
  });

  it('tracks missing measurements separately as reminders without generating clinical alerts', async () => {
    const remRes = await request(app)
      .get('/api/reminders')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(remRes.status).toBe(200);

    // Aarav intentionally has NO SpO2 reading in seed data
    const spo2Reminder = remRes.body.data.reminders.find(
      (r: any) => r.measurementType === 'OXYGEN_SATURATION'
    );
    expect(spo2Reminder).toBeDefined();
    expect(spo2Reminder.lastMeasurementAt).toBeNull();
    expect(spo2Reminder.dataState.code).toBe('NO_MEASUREMENT');

    // No clinical alert should exist for missing SpO2
    const spo2Alerts = await prisma.alert.findMany({
      where: { patientId, measurementType: 'OXYGEN_SATURATION' },
    });
    expect(spo2Alerts.length).toBe(0);
  });

  it('returns safe 404 JSON for unknown endpoints', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
