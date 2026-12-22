import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Clock } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { InlineAlert, LoadingState } from '../../components/ui/Common';
import { Badge, ReminderStatusBadge } from '../../components/ui/Badge';
import { api, ApiError } from '../../lib/api';
import { ReminderItem } from '../../types';
import { formatDateTime, MEASUREMENT_LABELS } from '../../lib/utils';

export function MissingDataPage() {
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'OVERDUE' | 'NO_MEASUREMENT'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ reminders: ReminderItem[] }>('/reminders');
      setReminders(res.reminders);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load missing measurement reminders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sendReminder = async (id: string) => {
    try {
      await api.patch(`/reminders/${id}`, { sendReminder: true });
      setFeedback('Follow-up reminder marked as sent (non-clinical reminder workflow).');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update reminder.');
    }
  };

  const filtered = reminders.filter((r) => {
    if (filter === 'OVERDUE') return r.status === 'OVERDUE' || r.status === 'PENDING';
    if (filter === 'NO_MEASUREMENT') return !r.lastMeasurementAt;
    return true;
  });

  return (
    <DashboardLayout
      title="Missing & Overdue Measurements"
      subtitle="Track expected measurements separately from clinical alerts. Missing entries are never treated as zero."
    >
      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}
      {feedback && <InlineAlert type="success" message={feedback} onDismiss={() => setFeedback(null)} />}

      <div className="card p-4 flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          {[
            { id: 'ALL', label: 'All Tracked' },
            { id: 'OVERDUE', label: 'Overdue / Pending' },
            { id: 'NO_MEASUREMENT', label: 'Never Submitted' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as any)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === tab.id ? 'bg-white text-navy-800 shadow-sm' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <Badge variant="amber">Reminder Workflow (Non-Clinical Alert)</Badge>
      </div>

      {loading ? (
        <LoadingState label="Checking expected measurements..." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Patient</th>
                  <th className="px-5 py-3">Measurement</th>
                  <th className="px-5 py-3">Last Submitted</th>
                  <th className="px-5 py-3">State</th>
                  <th className="px-5 py-3">Last Reminder</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/clinician/patients/${r.patientId}`}
                        className="font-bold text-navy-800 hover:text-brand-600"
                      >
                        {r.patient?.fullName}
                      </Link>
                      <p className="text-[11px] text-slate-500">{r.patient?.patientCode}</p>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-700">
                      {MEASUREMENT_LABELS[r.measurementType]?.label}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {r.lastMeasurementAt ? formatDateTime(r.lastMeasurementAt) : 'No measurement submitted'}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <ReminderStatusBadge status={r.status} hasData={Boolean(r.lastMeasurementAt)} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {r.lastRemindedAt ? formatDateTime(r.lastRemindedAt) : 'Not sent'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {r.status === 'OVERDUE' || r.status === 'PENDING' ? (
                        <button
                          onClick={() => sendReminder(r.id)}
                          className="btn-secondary text-xs py-1 px-2.5"
                        >
                          <Bell className="h-3.5 w-3.5" />
                          Log Reminder Sent
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Clock className="h-3.5 w-3.5" /> Tracked
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
