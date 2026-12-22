import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, History } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { EmptyState, InlineAlert, LoadingState, Modal } from '../../components/ui/Common';
import { AlertStatusBadge, PriorityBadge, SourceBadge } from '../../components/ui/Badge';
import { api, ApiError } from '../../lib/api';
import { AlertItem } from '../../types';
import { formatDateTime } from '../../lib/utils';

interface AuditRow {
  id: string;
  action: string;
  summary: string;
  createdAt: string;
  actor?: { fullName: string; role: string } | null;
}

export function AlertManagementPage() {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [auditModal, setAuditModal] = useState<{ alert: AlertItem; logs: AuditRow[] } | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (priorityFilter !== 'ALL') params.set('priority', priorityFilter);
      const res = await api.get<{ alerts: AlertItem[] }>(`/clinician/alerts?${params.toString()}`);
      setAlerts(res.alerts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load alerts.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (alertId: string, action: 'acknowledge' | 'review' | 'close') => {
    setBusyId(alertId);
    setError(null);
    setFeedback(null);
    try {
      await api.post(`/clinician/alerts/${alertId}/${action}`, {});
      setFeedback(`Alert status updated to ${action.toUpperCase()} and recorded in audit trail.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const openAudit = async (alert: AlertItem) => {
    try {
      const res = await api.get<{ logs: AuditRow[] }>(`/clinician/alerts/${alert.id}/audit`);
      setAuditModal({ alert, logs: res.logs });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load audit trail.');
    }
  };

  return (
    <DashboardLayout
      title="Alert Management"
      subtitle="Review threshold-crossing notifications, transition workflow statuses, and inspect audit logs."
    >
      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}
      {feedback && <InlineAlert type="success" message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="card p-4 flex flex-wrap gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field w-52 text-xs"
          aria-label="Filter by alert status"
        >
          <option value="ALL">All Statuses</option>
          <option value="NEW">New</option>
          <option value="AWAITING_CONFIRMATION">Awaiting Confirmation</option>
          <option value="ACKNOWLEDGED">Acknowledged</option>
          <option value="REVIEWED">Reviewed</option>
          <option value="CLOSED">Closed</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="input-field w-48 text-xs"
          aria-label="Filter by priority"
        >
          <option value="ALL">All Priorities</option>
          <option value="URGENT">Urgent Review</option>
          <option value="HIGH">High Priority</option>
          <option value="MODERATE">Moderate</option>
          <option value="LOW">Low</option>
        </select>
      </div>

      {loading ? (
        <LoadingState label="Loading alerts..." />
      ) : alerts.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No alerts match the selected filters"
          description="Try broadening your status or priority filter."
        />
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <div key={alert.id} className="card p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <Link
                    to={`/clinician/patients/${alert.patientId}`}
                    className="text-base font-bold text-navy-800 hover:text-brand-600"
                  >
                    {alert.patient?.user.fullName}
                  </Link>
                  <PriorityBadge priority={alert.priority} />
                  {alert.measurement?.sourceType && (
                    <SourceBadge sourceType={alert.measurement.sourceType} />
                  )}
                </div>
                <AlertStatusBadge status={alert.status} />
              </div>

              <div className="space-y-1">
                <p className="text-sm font-semibold text-navy-800">
                  {alert.title}: <span className="text-rose-700">{alert.value} {alert.unit}</span>
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">{alert.message}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <span className="text-[11px] text-slate-500">
                  Boundary: <strong>{alert.thresholdSummary}</strong> · Created {formatDateTime(alert.createdAt)}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => openAudit(alert)}
                    className="btn-secondary text-xs py-1.5 px-3"
                  >
                    <History className="h-3.5 w-3.5" />
                    Audit Trail
                  </button>
                  {(alert.status === 'NEW' || alert.status === 'AWAITING_CONFIRMATION') && (
                    <button
                      disabled={busyId === alert.id}
                      onClick={() => act(alert.id, 'acknowledge')}
                      className="btn-primary text-xs py-1.5 px-3"
                    >
                      Acknowledge
                    </button>
                  )}
                  {(alert.status === 'NEW' || alert.status === 'ACKNOWLEDGED') && (
                    <button
                      disabled={busyId === alert.id}
                      onClick={() => act(alert.id, 'review')}
                      className="btn-teal text-xs py-1.5 px-3"
                    >
                      Mark Reviewed
                    </button>
                  )}
                  {alert.status !== 'CLOSED' && (
                    <button
                      disabled={busyId === alert.id}
                      onClick={() => act(alert.id, 'close')}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      Close
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(auditModal)}
        onClose={() => setAuditModal(null)}
        title="Alert Audit Trail"
        description={auditModal?.alert.title}
        maxWidth="max-w-xl"
      >
        {auditModal && (
          <div className="space-y-3">
            {auditModal.logs.map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-navy-800">{log.action}</span>
                  <span className="text-slate-400">{formatDateTime(log.createdAt)}</span>
                </div>
                <p className="text-slate-600">{log.summary}</p>
                <p className="text-[11px] text-slate-400">
                  Actor: {log.actor?.fullName || 'System'} ({log.actor?.role || 'ENGINE'})
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
