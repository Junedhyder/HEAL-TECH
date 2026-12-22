import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  MessageSquarePlus,
  SlidersHorizontal,
} from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { InlineAlert, LoadingState, Modal } from '../../components/ui/Common';
import {
  AlertStatusBadge,
  Badge,
  MeasurementStatusBadge,
  PriorityBadge,
  ReminderStatusBadge,
  SourceBadge,
} from '../../components/ui/Badge';
import { TrendCharts } from '../../components/charts/TrendCharts';
import { api, ApiError } from '../../lib/api';
import {
  AlertItem,
  FollowUpNote,
  Measurement,
  PatientProfile,
  ReminderItem,
  Threshold,
  TrendResponse,
} from '../../types';
import { formatDateTime, MEASUREMENT_LABELS } from '../../lib/utils';

interface PatientDetailPayload {
  patient: PatientProfile;
  measurements: Measurement[];
  thresholds: Threshold[];
  alerts: AlertItem[];
  followUpNotes: FollowUpNote[];
  reminders: ReminderItem[];
}

export function PatientDetailsPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const [detail, setDetail] = useState<PatientDetailPayload | null>(null);
  const [trends, setTrends] = useState<TrendResponse | null>(null);
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [noteContent, setNoteContent] = useState('');
  const [noteCategory, setNoteCategory] = useState<'FOLLOW_UP' | 'THRESHOLD_REVIEW' | 'MISSING_DATA_OUTREACH' | 'GENERAL'>('FOLLOW_UP');
  const [noteBusy, setNoteBusy] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState<Measurement | null>(null);
  const [confirmReason, setConfirmReason] = useState('');

  const load = useCallback(async () => {
    if (!patientId) return;
    try {
      setError(null);
      const [dRes, tRes] = await Promise.all([
        api.get<PatientDetailPayload>(`/clinician/patients/${patientId}`),
        api.get<TrendResponse>(`/clinician/patients/${patientId}/trends?granularity=${granularity}`),
      ]);
      setDetail(dRes);
      setTrends(tRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load patient details.');
    } finally {
      setLoading(false);
    }
  }, [patientId, granularity]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !noteContent.trim()) return;
    setNoteBusy(true);
    try {
      await api.post(`/clinician/patients/${patientId}/notes`, {
        category: noteCategory,
        content: noteContent.trim(),
      });
      setNoteContent('');
      setFeedback('Follow-up note saved.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save follow-up note.');
    } finally {
      setNoteBusy(false);
    }
  };

  const handleAlertAction = async (
    alertId: string,
    action: 'acknowledge' | 'review' | 'close'
  ) => {
    try {
      await api.post(`/clinician/alerts/${alertId}/${action}`, {});
      setFeedback(`Alert marked as ${action === 'acknowledge' ? 'acknowledged' : action === 'review' ? 'reviewed' : 'closed'}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Alert update failed.');
    }
  };

  const handleRequestConfirmation = async () => {
    if (!patientId || !confirmTarget) return;
    try {
      await api.post(`/clinician/patients/${patientId}/request-confirmation`, {
        measurementId: confirmTarget.id,
        reason: confirmReason || undefined,
      });
      setFeedback('Confirmation requested from patient. Original reading remains intact.');
      setConfirmTarget(null);
      setConfirmReason('');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not request confirmation.');
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Patient Details">
        <LoadingState label="Loading patient record..." />
      </DashboardLayout>
    );
  }

  if (!detail) {
    return (
      <DashboardLayout title="Patient Details">
        <InlineAlert type="error" message={error || 'Patient not found or unauthorised.'} />
        <Link to="/clinician/patients" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" /> Back to Patients
        </Link>
      </DashboardLayout>
    );
  }

  const p = detail.patient;

  return (
    <DashboardLayout
      title={p.user?.fullName || 'Patient Profile'}
      subtitle={`${p.patientCode} · ${p.primaryCondition}`}
      actions={
        <div className="flex items-center gap-2">
          <Link to={`/clinician/thresholds?patientId=${p.id}`} className="btn-secondary text-xs">
            <SlidersHorizontal className="h-4 w-4" />
            Configure Thresholds
          </Link>
          <Link to="/clinician/patients" className="btn-secondary text-xs">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        </div>
      }
    >
      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}
      {feedback && <InlineAlert type="success" message={feedback} onDismiss={() => setFeedback(null)} />}

      {/* Patient Profile Summary */}
      <div className="card p-6 grid grid-cols-1 md:grid-cols-4 gap-5">
        <div>
          <p className="text-[11px] font-semibold uppercase text-slate-500">Conditions</p>
          <p className="text-sm font-bold text-navy-800 mt-1">{p.primaryCondition}</p>
          <p className="text-xs text-slate-500 mt-0.5">{p.user?.email}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase text-slate-500">Contact / Emergency</p>
          <p className="text-xs font-medium text-navy-800 mt-1">{p.user?.phone || 'Not provided'}</p>
          <p className="text-xs text-slate-500 mt-0.5">{p.emergencyContact || 'No emergency contact'}</p>
        </div>
        <div className="md:col-span-2">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Monitoring Plan Notes</p>
          <p className="text-xs text-slate-700 mt-1 leading-relaxed">
            {p.monitoringPlanNotes || 'No monitoring notes added yet.'}
          </p>
        </div>
      </div>

      {/* Trends */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="text-base font-bold text-navy-800">Longitudinal Health Trends</h2>
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
            {(['daily', 'weekly', 'monthly'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  granularity === g ? 'bg-white text-navy-800 shadow-sm' : 'text-slate-600'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        {trends && <TrendCharts trends={trends} />}
      </div>

      {/* Alerts + Missing Data */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="card p-6 space-y-4">
          <h2 className="text-base font-bold text-navy-800 flex items-center gap-2">
            <Bell className="h-4.5 w-4.5 text-brand-600" />
            Patient Alerts ({detail.alerts.length})
          </h2>
          {detail.alerts.length === 0 ? (
            <p className="text-xs text-slate-500">No threshold alerts recorded for this patient.</p>
          ) : (
            <div className="space-y-3">
              {detail.alerts.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-navy-800">{a.title}</span>
                      <PriorityBadge priority={a.priority} />
                    </div>
                    <AlertStatusBadge status={a.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    <strong>{a.value} {a.unit}</strong> · Boundary: {a.thresholdSummary}
                  </p>
                  <p className="text-[11px] text-slate-400">{formatDateTime(a.createdAt)}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {a.status === 'NEW' && (
                      <button onClick={() => handleAlertAction(a.id, 'acknowledge')} className="btn-primary text-xs py-1 px-2.5">
                        Acknowledge
                      </button>
                    )}
                    {(a.status === 'NEW' || a.status === 'ACKNOWLEDGED') && (
                      <button onClick={() => handleAlertAction(a.id, 'review')} className="btn-teal text-xs py-1 px-2.5">
                        Mark Reviewed
                      </button>
                    )}
                    {a.status !== 'CLOSED' && (
                      <button onClick={() => handleAlertAction(a.id, 'close')} className="btn-secondary text-xs py-1 px-2.5">
                        Close
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-6 space-y-4">
          <h2 className="text-base font-bold text-navy-800 flex items-center gap-2">
            <Clock className="h-4.5 w-4.5 text-amber-600" />
            Missing / Overdue Measurements
          </h2>
          <div className="space-y-2.5">
            {detail.reminders.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-navy-800">
                    {MEASUREMENT_LABELS[r.measurementType]?.label}
                  </p>
                  <p className="text-xs text-slate-500">{r.message}</p>
                </div>
                <ReminderStatusBadge status={r.status} hasData={Boolean(r.lastMeasurementAt)} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Measurement History Table */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-navy-800">Measurement History</h2>
          <Badge variant="purple">Source &amp; Confirmation Tracked</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Date &amp; Time</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Value</th>
                <th className="px-5 py-3">Source</th>
                <th className="px-5 py-3">Confirmation</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {detail.measurements.map((m) => (
                <tr key={m.id} className={m.isAbnormal ? 'bg-rose-50/30' : ''}>
                  <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {formatDateTime(m.measuredAt)}
                  </td>
                  <td className="px-5 py-3 font-semibold text-navy-800 whitespace-nowrap">
                    {MEASUREMENT_LABELS[m.type]?.short}
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap">
                    <span className={m.isAbnormal ? 'font-bold text-rose-700' : 'font-semibold text-navy-800'}>
                      {m.value} {m.unit}
                    </span>
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap">
                    <SourceBadge sourceType={m.sourceType} />
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap">
                    <MeasurementStatusBadge status={m.status} />
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    {m.status !== 'AWAITING_CONFIRMATION' && m.status !== 'CONFIRMED' ? (
                      <button
                        onClick={() => {
                          setConfirmTarget(m);
                          setConfirmReason('');
                        }}
                        className="btn-secondary text-xs py-1 px-2.5"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Request Confirmation
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Follow-Up Notes */}
      <div className="card p-6 space-y-5">
        <h2 className="text-base font-bold text-navy-800 flex items-center gap-2">
          <MessageSquarePlus className="h-4.5 w-4.5 text-brand-600" />
          Follow-Up Notes
        </h2>

        <form onSubmit={handleAddNote} className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={noteCategory}
              onChange={(e) => setNoteCategory(e.target.value as any)}
              className="input-field text-xs"
            >
              <option value="FOLLOW_UP">Follow-Up</option>
              <option value="THRESHOLD_REVIEW">Threshold Review</option>
              <option value="MISSING_DATA_OUTREACH">Missing Data Outreach</option>
              <option value="GENERAL">General Note</option>
            </select>
            <input
              required
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              className="input-field sm:col-span-2 text-xs"
              placeholder="Record a factual follow-up or outreach note..."
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={noteBusy} className="btn-primary text-xs py-2">
              {noteBusy ? 'Saving...' : 'Add Follow-Up Note'}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {detail.followUpNotes.length === 0 ? (
            <p className="text-xs text-slate-500">No follow-up notes recorded yet.</p>
          ) : (
            detail.followUpNotes.map((n) => (
              <div key={n.id} className="rounded-xl border border-slate-200 p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="blue">{n.category.replace(/_/g, ' ')}</Badge>
                  <span className="text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</span>
                </div>
                <p className="text-sm text-slate-700 pt-1">{n.content}</p>
                <p className="text-[11px] text-slate-500">— {n.clinician.user.fullName}</p>
              </div>
            ))
          )}
        </div>
      </div>

      <Modal
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        title="Request Reading Confirmation"
        description="Ask the patient to verify this reading. The original stored value will remain unchanged."
      >
        {confirmTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm">
              <p className="font-bold text-navy-800">
                {MEASUREMENT_LABELS[confirmTarget.type]?.label}: {confirmTarget.value} {confirmTarget.unit}
              </p>
              <p className="text-xs text-slate-500 mt-1">{formatDateTime(confirmTarget.measuredAt)}</p>
            </div>
            <div>
              <label htmlFor="req-reason" className="label-text">Reason for Confirmation</label>
              <textarea
                id="req-reason"
                rows={3}
                value={confirmReason}
                onChange={(e) => setConfirmReason(e.target.value)}
                className="input-field resize-none"
                placeholder="e.g., Please confirm you were seated for 5 minutes before this reading."
              />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmTarget(null)} className="btn-secondary">Cancel</button>
              <button onClick={handleRequestConfirmation} className="btn-primary">
                Send Confirmation Request
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
