import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  Clock,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { InlineAlert, LoadingState, StatCard, EmptyState } from '../../components/ui/Common';
import { AlertStatusBadge, PriorityBadge, SourceBadge } from '../../components/ui/Badge';
import { api, ApiError } from '../../lib/api';
import { AlertItem, Measurement } from '../../types';
import { formatDateTime, formatRelativeTime, MEASUREMENT_LABELS } from '../../lib/utils';

interface OverviewResponse {
  stats: {
    totalAssignedPatients: number;
    patientsWithPendingAlerts: number;
    patientsWithMissingMeasurements: number;
    alertsAwaitingReview: number;
  };
  recentMeasurements: Measurement[];
  recentAlerts: AlertItem[];
  recentAuditLogs: Array<{
    id: string;
    action: string;
    summary: string;
    createdAt: string;
    actor?: { fullName: string; role: string } | null;
  }>;
}

export function ClinicianDashboard() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<OverviewResponse>('/clinician/overview')
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load overview.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <DashboardLayout title="Clinician Overview">
        <LoadingState label="Loading monitoring overview..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Clinician Overview"
      subtitle="Monitoring summary scoped strictly to your assigned patients."
      actions={
        <Link to="/clinician/alerts" className="btn-primary">
          <Bell className="h-4 w-4" />
          Manage Alerts
        </Link>
      }
    >
      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Assigned Patients"
          value={data?.stats.totalAssignedPatients ?? 0}
          subtext="Active monitoring caseload"
          icon={Users}
          accent="navy"
        />
        <StatCard
          label="Patients With Alerts"
          value={data?.stats.patientsWithPendingAlerts ?? 0}
          subtext="Open threshold notifications"
          icon={AlertCircle}
          accent="red"
        />
        <StatCard
          label="Alerts Awaiting Review"
          value={data?.stats.alertsAwaitingReview ?? 0}
          subtext="New, awaiting confirmation, or acknowledged"
          icon={Bell}
          accent="amber"
        />
        <StatCard
          label="Missing Measurements"
          value={data?.stats.patientsWithMissingMeasurements ?? 0}
          subtext="Patients with overdue reminders"
          icon={Clock}
          accent="blue"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Alerts */}
        <div className="xl:col-span-7 card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-navy-800">Recent Threshold Alerts</h2>
            <Link to="/clinician/alerts" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
              Open Alert Queue
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!data || data.recentAlerts.length === 0 ? (
            <EmptyState
              title="No active alerts"
              description="Threshold crossings for your assigned patients will appear here."
            />
          ) : (
            <div className="space-y-3">
              {data.recentAlerts.map((a) => (
                <Link
                  key={a.id}
                  to={`/clinician/patients/${a.patientId}`}
                  className="block rounded-xl border border-slate-200 p-4 transition hover:border-brand-300 hover:bg-slate-50/60"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-navy-800">
                        {a.patient?.user.fullName}
                      </span>
                      <PriorityBadge priority={a.priority} />
                    </div>
                    <AlertStatusBadge status={a.status} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {a.title} · <strong>{a.value} {a.unit}</strong> ({a.thresholdSummary})
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(a.createdAt)}</p>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="xl:col-span-5 card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-navy-800 flex items-center gap-2">
              <Activity className="h-4.5 w-4.5 text-tealcare-600" />
              Recent Measurements
            </h2>
            <Link to="/clinician/patients" className="text-xs font-semibold text-brand-600 hover:underline">
              All Patients
            </Link>
          </div>

          <div className="space-y-3">
            {data?.recentMeasurements.map((m) => (
              <Link
                key={m.id}
                to={`/clinician/patients/${m.patientId}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 hover:bg-slate-50 transition"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-navy-800 truncate">
                    {m.patient?.user.fullName}
                  </p>
                  <p className="text-xs text-slate-600">
                    {MEASUREMENT_LABELS[m.type]?.short}:{' '}
                    <span className={m.isAbnormal ? 'font-bold text-rose-700' : 'font-semibold'}>
                      {m.value} {m.unit}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400">{formatRelativeTime(m.measuredAt)}</p>
                </div>
                <SourceBadge sourceType={m.sourceType} />
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Audit Activity */}
      <div className="card p-6 space-y-4">
        <h2 className="text-base font-bold text-navy-800 flex items-center gap-2">
          <ShieldCheck className="h-4.5 w-4.5 text-brand-600" />
          Recent Monitoring Audit Trail
        </h2>
        <div className="divide-y divide-slate-100">
          {data?.recentAuditLogs.map((log) => (
            <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
              <div className="space-y-0.5">
                <span className="font-mono text-[10px] font-semibold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded mr-2">
                  {log.action}
                </span>
                <span className="text-slate-700">{log.summary}</span>
              </div>
              <span className="text-slate-400 shrink-0">{formatDateTime(log.createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
