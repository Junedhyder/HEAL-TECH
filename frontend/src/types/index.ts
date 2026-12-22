export type UserRole = 'PATIENT' | 'CLINICIAN';
export type MeasurementType =
  | 'SYSTOLIC_BP'
  | 'DIASTOLIC_BP'
  | 'BLOOD_GLUCOSE'
  | 'HEART_RATE'
  | 'WEIGHT'
  | 'OXYGEN_SATURATION';
export type MeasurementSource = 'MANUAL' | 'DEVICE' | 'SIMULATED_DEVICE';
export type MeasurementStatus = 'SUBMITTED' | 'AWAITING_CONFIRMATION' | 'CONFIRMED' | 'DISPUTED';
export type AlertPriority = 'LOW' | 'MODERATE' | 'HIGH' | 'URGENT';
export type AlertStatus = 'NEW' | 'AWAITING_CONFIRMATION' | 'ACKNOWLEDGED' | 'REVIEWED' | 'CLOSED';
export type ReminderStatus = 'PENDING' | 'OVERDUE' | 'SUBMITTED' | 'AWAITING_CONFIRMATION' | 'DISMISSED';

export interface PatientProfile {
  id: string;
  userId: string;
  patientCode: string;
  dateOfBirth: string | null;
  sex: string | null;
  primaryCondition: string;
  conditions: string[];
  address: string | null;
  emergencyContact: string | null;
  monitoringPlanNotes: string | null;
  user?: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    isDemo?: boolean;
  };
  assignments?: Array<{
    clinician: {
      id: string;
      specialty: string;
      department: string;
      user: { fullName: string; email: string };
    };
  }>;
}

export interface ClinicianProfile {
  id: string;
  userId: string;
  clinicianCode: string;
  specialty: string;
  department: string;
  title: string;
  licenseNumber: string | null;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone: string | null;
  isDemo: boolean;
  createdAt: string;
  patientProfile: PatientProfile | null;
  clinicianProfile: ClinicianProfile | null;
}

export interface Device {
  id: string;
  deviceCode: string;
  patientId: string;
  name: string;
  manufacturer: string;
  model: string;
  deviceType: string;
  status: string;
  isSimulated: boolean;
  lastSyncAt: string | null;
  _count?: { measurements: number };
  patient?: { id: string; patientCode: string; user: { fullName: string } };
}

export interface MeasurementConfirmation {
  id: string;
  measurementId: string;
  status: 'PENDING' | 'CONFIRMED' | 'REPORTED_INCORRECT';
  reason: string | null;
  patientResponseNote: string | null;
  requestedAt: string;
  respondedAt: string | null;
  measurement?: Measurement;
  requestedBy?: { fullName: string; role: string } | null;
}

export interface Measurement {
  id: string;
  patientId: string;
  deviceId: string | null;
  type: MeasurementType;
  value: number;
  unit: string;
  measuredAt: string;
  sourceType: MeasurementSource;
  externalReadingId: string | null;
  notes: string | null;
  status: MeasurementStatus;
  isAbnormal: boolean;
  isDemoData: boolean;
  readingGroupId: string | null;
  device?: { id?: string; name: string; deviceCode: string; isSimulated: boolean } | null;
  alerts?: Array<{ id: string; status: AlertStatus; priority: AlertPriority; thresholdSummary?: string }>;
  confirmations?: MeasurementConfirmation[];
  patient?: { user: { fullName: string }; patientCode?: string };
}

export interface Threshold {
  id: string;
  patientId: string;
  measurementType: MeasurementType;
  lowerBound: number | null;
  upperBound: number | null;
  unit: string;
  priority: AlertPriority;
  label: string | null;
  requiresConfirmation: boolean;
  isActive: boolean;
  isDemoDefault: boolean;
  configuredById: string;
  updatedAt: string;
  configuredBy?: { user: { fullName: string } };
}

export interface AlertItem {
  id: string;
  patientId: string;
  measurementId: string;
  thresholdId: string | null;
  title: string;
  message: string;
  measurementType: MeasurementType;
  value: number;
  unit: string;
  thresholdSummary: string;
  breachDirection: 'ABOVE_UPPER' | 'BELOW_LOWER';
  priority: AlertPriority;
  status: AlertStatus;
  acknowledgedAt: string | null;
  reviewedAt: string | null;
  closedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
  patient?: { id?: string; patientCode?: string; user: { fullName: string; email?: string } };
  measurement?: Measurement;
  assignedClinician?: { user: { fullName: string } } | null;
  acknowledgedBy?: { user: { fullName: string } } | null;
  reviewedBy?: { user: { fullName: string } } | null;
  closedBy?: { user: { fullName: string } } | null;
}

export interface ReminderItem {
  id: string;
  patientId: string;
  measurementType: MeasurementType;
  expectedFrequencyHours: number;
  dueAt: string;
  status: ReminderStatus;
  lastMeasurementAt: string | null;
  lastRemindedAt: string | null;
  message: string;
  dataState: {
    code: 'NO_MEASUREMENT' | 'PENDING' | 'SUBMITTED' | 'AWAITING_CONFIRMATION' | 'OVERDUE' | 'DISMISSED';
    label: string;
  };
  patient?: {
    id: string;
    patientCode: string;
    primaryCondition: string;
    fullName: string;
    email: string;
  };
}

export interface FollowUpNote {
  id: string;
  patientId: string;
  alertId: string | null;
  category: 'FOLLOW_UP' | 'THRESHOLD_REVIEW' | 'MISSING_DATA_OUTREACH' | 'GENERAL';
  content: string;
  createdAt: string;
  clinician: { user: { fullName: string } };
  alert?: { id: string; title: string; status: AlertStatus } | null;
}

export interface TrendResponse {
  granularity: 'daily' | 'weekly' | 'monthly';
  range: { from: string; to: string };
  totalReadings: number;
  thresholds: Array<{
    measurementType: MeasurementType;
    lowerBound: number | null;
    upperBound: number | null;
    unit: string;
    isDemoDefault: boolean;
  }>;
  series: {
    bloodPressure: Array<{
      date: string;
      systolic: number | null;
      diastolic: number | null;
      sources: string[];
      isAbnormal: boolean;
      isDemoData: boolean;
    }>;
    bloodGlucose: Array<{
      date: string;
      value: number;
      count: number;
      sources: string[];
      isAbnormal: boolean;
      isDemoData: boolean;
    }>;
    heartRate: Array<{
      date: string;
      value: number;
      count: number;
      sources: string[];
      isAbnormal: boolean;
      isDemoData: boolean;
    }>;
    weight: Array<{
      date: string;
      value: number;
      count: number;
      sources: string[];
      isAbnormal: boolean;
      isDemoData: boolean;
    }>;
    oxygenSaturation: Array<{
      date: string;
      value: number;
      count: number;
      sources: string[];
      isAbnormal: boolean;
      isDemoData: boolean;
    }>;
  };
}
