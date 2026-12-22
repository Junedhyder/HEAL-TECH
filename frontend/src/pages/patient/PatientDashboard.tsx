import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Droplets,
  HeartPulse,
  PlusCircle,
} from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { InlineAlert, LoadingState, StatCard, EmptyState } from '../../components/ui/Common';
import {
  AlertStatusBadge,
  Badge,
  ReminderStatusBadge,
  SourceBadge,
} from '../../components/ui/Badge';
import { TrendCharts } from '../../components/charts/TrendCharts';
import { api, ApiError } from '../../lib/api';
import {
  AlertItem,
  Measurement,
  MeasurementConfirmation,
  PatientProfile,
  ReminderItem,
  TrendResponse,
} from '../../types';
import { formatDateTime, formatRelativeTime, MEASUREMENT_LABELS } from '../../lib/utils';

interface DashboardData {
  profile: PatientProfile;
  latestOverall: Measurement | null;
  latestByType: Record<string, Measurement>;
  pendingConfirmationsCount: number;
  pendingConfirmations: MeasurementConfirmation[];
  missingOrOverdueCount: number;
  reminders: ReminderItem[];
  recentAlerts: AlertItem[];
}

export function PatientDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [trends, setTrends] = useState<TrendResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [dash, trendData] = await Promise.all([
        api.get<DashboardData>('/patient/dashboard'),
        api.get<TrendResponse>('/patient/trends?granularity=daily'),
      ]);
      setData(dash);
      setTrends(trendData);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirm = async (measurementId: string, action: 'CONFIRM' | 'REPORT_INCORRECT') => {
    setActionBusy(measurementId);
    setFeedback(null);
    try {
      await api.post(`/patient/measurements/${measurementId}/confirm`, {
        action,
        note:
          action === 'CONFIRM'
            ? 'Confirmed via patient dashboard.'
            : 'Patient reported this reading may be incorrect via dashboard.',
      });
      setFeedback(
        action === 'CONFIRM'
          ? 'Reading confirmed. Your original measurement has been preserved and your clinician has been notified.'
          : 'Reading flagged as possibly incorrect. The original reading remains preserved for your care team to review.'
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update confirmation.');
    } finally {
      setActionBusy(null);
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Patient Dashboard">
        <LoadingState label="Loading your health dashboard..." />
      </DashboardLayout>
    );
  }

  const latestSys = data?.latestByType?.SYSTOLIC_BP;
  const latestDia = data?.latestByType?.DIASTOLIC_BP;
  const latestGlucose = data?.latestByType?.BLOOD_GLUCOSE;
  const latestHr = data?.latestByType?.HEART_RATE;

  const bpDisplay =
    latestSys || latestDia ? `${latestSys?.value ?? '—'} / ${latestDia?.value ?? '—'} mmHg` : 'No reading';
  const bpSub = latestSys
    ? `${formatRelativeTime(latestSys.measuredAt)}`
    : 'Submit your first BP reading';

  return (
    <DashboardLayout
      title={`Welcome, ${data?.profile.user?.fullName || 'Patient'}`}
      subtitle={`${data?.profile.patientCode} · ${data?.profile.primaryCondition}`}
      actions={
        <Link to="/patient/measurements/new" className="btn-primary">
          <PlusCircle className="h-4 w-4" />
          Log Measurement
        </Link>
      }
    >
      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}
      {feedback && <InlineAlert type="success" message={feedback} onDismiss={() => setFeedback(null)} />}

      {/* Pending Confirmation Action Banner */}
      {data && data.pendingConfirmationsCount > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-amber-900">
                  {data.pendingConfirmationsCount} reading{data.pendingConfirmationsCount > 1 ? 's' : ''} awaiting your confirmation
                </h2>
                <p className="text-xs text-amber-800 mt-0.5">
                  Please confirm whether the measurement below was taken accurately. Original values are never overwritten.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {data.pendingConfirmations.map((c) => {
              const m = c.measurement;
              if (!m) return null;
              return (
                <div
                  key={c.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-white border border-amber-200 px-4 py-3"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-navy-800">
                        {MEASUREMENT_LABELS[m.type]?.label}: {m.value} {m.unit}
                      </span>
                      <SourceBadge sourceType={m.sourceType} />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Recorded {formatDateTime(m.measuredAt)}
                      {c.reason ? ` · ${c.reason}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      disabled={actionBusy === m.id}
                      onClick={() => handleConfirm(m.id, 'CONFIRM')}
                      className="btn-teal text-xs py-1.5 px-3"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm Reading
                    </button>
                    <button
                      disabled={actionBusy === m.id}
                      onClick={() => handleConfirm(m.id, 'REPORT_INCORRECT')}
                      className="btn-secondary text-xs py-1.5 px-3 text-rose-700 border-rose-200 hover:bg-rose-50"
                    >
                      May Be Incorrect
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Latest Blood Pressure"
          value={bpDisplay}
          subtext={bpSub}
          icon={Activity}
          accent="blue"
          badge={latestSys ? <SourceBadge sourceType={latestSys.sourceType} /> : undefined}
        />
        <StatCard
          label="Latest Blood Glucose"
          value={latestGlucose ? `${latestGlucose.value} ${latestGlucose.unit}` : 'No reading'}
          subtext={latestGlucose ? formatRelativeTime(latestGlucose.measuredAt) : 'Not yet submitted'}
          icon={Droplets}
          accent="teal"
          badge={latestGlucose ? <SourceBadge sourceType={latestGlucose.sourceType} /> : undefined}
        />
        <StatCard
          label="Latest Heart Rate"
          value={latestHr ? `${latestHr.value} ${latestHr.unit}` : 'No reading'}
          subtext={latestHr ? formatRelativeTime(latestHr.measuredAt) : 'Not yet submitted'}
          icon={HeartPulse}
          accent="red"
          badge={latestHr ? <SourceBadge sourceType={latestHr.sourceType} /> : undefined}
        />
        <StatCard
          label="Last Recorded Reading"
          value={data?.latestOverall ? formatRelativeTime(data.latestOverall.measuredAt) : 'None yet'}
          subtext={
            data?.latestOverall
              ? `${MEASUREMENT_LABELS[data.latestOverall.type]?.short} · ${formatDateTime(data.latestOverall.measuredAt)}`
              : 'Log a measurement to begin'
          }
          icon={Clock}
          accent="navy"
          badge={data?.latestOverall ? <SourceBadge sourceType={data.latestOverall.sourceType} /> : undefined}
        />
      </div>

      {/* Status Overview Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link to="/patient/alerts" className="card p-4 flex items-center justify-between hover:shadow-cardHover transition">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pending Confirmations</p>
            <p className="text-2xl font-bold text-navy-800 mt-1">{data?.pendingConfirmationsCount ?? 0}</p>
          </div>
          <Badge variant={(data?.pendingConfirmationsCount ?? 0) > 0 ? 'amber' : 'teal'}>
            {(data?.pendingConfirmationsCount ?? 0) > 0 ? 'Action Needed' : 'Clear'}
          </Badge>
        </Link>
        <Link to="/patient/devices" className="card p-4 flex items-center justify-between hover:shadow-cardHover transition">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Missing / Overdue</p>
            <p className="text-2xl font-bold text-navy-800 mt-1">{data?.missingOrOverdueCount ?? 0}</p>
          </div>
          <Badge variant={(data?.missingOrOverdueCount ?? 0) > 0 ? 'amber' : 'teal'}>
            {(data?.missingOrOverdueCount ?? 0) > 0 ? 'Reminder Active' : 'Up to Date'}
          </Badge>
        </Link>
        <div className="card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assigned Care Team</p>
            <p className="text-sm font-bold text-navy-800 mt-1">
              {data?.profile.assignments?.[0]?.clinician.user.fullName || 'Not yet assigned'}
            </p>
          </div>
          <Badge variant="blue">Connected</Badge>
        </div>
      </div>

      {/* Trend Preview */}
      {trends && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-navy-800">Recent Health Trends</h2>
            <Link to="/patient/history" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
              Full History &amp; Trends
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <TrendCharts trends={trends} compact />
        </div>
      )}

      {/* Alerts & Missing Data Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-navy-800 flex items-center gap-2">
              <Bell className="h-4.5 w-4.5 text-brand-600" />
              Recent Alerts
            </h2>
            <Link to="/patient/alerts" className="text-xs font-semibold text-brand-600 hover:underline">
              View All
            </Link>
          </div>

          {!data || data.recentAlerts.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No recent threshold alerts"
              description="All recent readings are within your clinician-configured demonstration boundaries."
            />
          ) : (
            <div className="space-y-3">
              {data.recentAlerts.map((alert) => (
                <div key={alert.id} className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-navy-800">{alert.title}</span>
                    <AlertStatusBadge status={alert.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    Recorded <strong>{alert.value} {alert.unit}</strong> · Boundary: {alert.thresholdSummary}
                  </p>
                  <p className="text-[11px] text-slate-400">{formatDateTime(alert.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-navy-800 flex items-center gap-2">
              <Clock className="h-4.5 w-4.5 text-amber-600" />
              Measurement Reminders
            </h2>
            <Link to="/patient/devices" className="text-xs font-semibold text-brand-600 hover:underline">
              Manage Devices
            </Link>
          </div>

          <div className="space-y-2.5">
            {data?.reminders.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-navy-800">
                    {MEASUREMENT_LABELS[r.measurementType]?.label}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{r.message}</p>
                </div>
                <ReminderStatusBadge status={r.status} hasData={Boolean(r.lastMeasurementAt)} />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Missing measurements are tracked separately as reminders and are never treated as zero or normal readings.
          </p>
        </div>
      </div>
    </DashboardLayout>
  );
}
