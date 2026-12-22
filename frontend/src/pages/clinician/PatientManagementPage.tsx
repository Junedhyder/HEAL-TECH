import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search, Users } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { EmptyState, InlineAlert, LoadingState } from '../../components/ui/Common';
import { Badge, SourceBadge } from '../../components/ui/Badge';
import { api, ApiError } from '../../lib/api';
import { formatRelativeTime } from '../../lib/utils';

interface PatientListItem {
  id: string;
  patientCode: string;
  fullName: string;
  email: string;
  isDemo: boolean;
  primaryCondition: string;
  lastReadingAt: string | null;
  lastReadingSummary: string | null;
  lastReadingSource: string | null;
  pendingAlertCount: number;
  overdueCount: number;
  latestStatus: 'PENDING_ALERT' | 'AWAITING_CONFIRMATION' | 'MISSING_DATA' | 'NO_DATA' | 'WITHIN_RANGE';
}

export function PatientManagementPage() {
  const [patients, setPatients] = useState<PatientListItem[]>([]);
  const [search, setSearch] = useState('');
  const [condition, setCondition] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (condition !== 'ALL') params.set('condition', condition);
      if (status !== 'ALL') params.set('status', status);

      const res = await api.get<{ patients: PatientListItem[] }>(
        `/clinician/patients?${params.toString()}`
      );
      setPatients(res.patients);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to fetch patients.');
    } finally {
      setLoading(false);
    }
  }, [search, condition, status]);

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [load]);

  const renderStatusBadge = (s: PatientListItem['latestStatus']) => {
    switch (s) {
      case 'AWAITING_CONFIRMATION':
        return <Badge variant="amber">Awaiting Confirmation</Badge>;
      case 'PENDING_ALERT':
        return <Badge variant="red">Pending Alert</Badge>;
      case 'MISSING_DATA':
        return <Badge variant="blue">Overdue Reading</Badge>;
      case 'NO_DATA':
        return <Badge variant="slate">No Measurements</Badge>;
      default:
        return <Badge variant="teal">Within Demo Range</Badge>;
    }
  };

  return (
    <DashboardLayout
      title="Patient Management"
      subtitle="Search and filter patients assigned to your care team."
    >
      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      <div className="card p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by patient name, ID, or condition..."
            className="input-field pl-10"
          />
        </div>
        <select
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          className="input-field md:w-52"
          aria-label="Filter by condition"
        >
          <option value="ALL">All Conditions</option>
          <option value="Hypertension">Hypertension</option>
          <option value="Diabetes">Diabetes</option>
          <option value="Heart Failure">Heart Failure</option>
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="input-field md:w-48"
          aria-label="Filter by status"
        >
          <option value="ALL">All Statuses</option>
          <option value="ALERTS">With Pending Alerts</option>
          <option value="CONFIRMATION">Awaiting Confirmation</option>
          <option value="MISSING">With Missing Readings</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingState label="Loading assigned patients..." />
        ) : patients.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="No assigned patients found"
              description="Try clearing your search or filter criteria."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Patient</th>
                  <th className="px-5 py-3">Patient ID</th>
                  <th className="px-5 py-3">Chronic Condition</th>
                  <th className="px-5 py-3">Last Reading</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-center">Pending Alerts</th>
                  <th className="px-5 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-5 py-4">
                      <p className="font-bold text-navy-800">{p.fullName}</p>
                      <p className="text-xs text-slate-500">{p.email}</p>
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-600">{p.patientCode}</td>
                    <td className="px-5 py-4 text-xs text-slate-700 font-medium">{p.primaryCondition}</td>
                    <td className="px-5 py-4">
                      {p.lastReadingAt ? (
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-navy-800">{p.lastReadingSummary}</p>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-500">
                              {formatRelativeTime(p.lastReadingAt)}
                            </span>
                            {p.lastReadingSource && <SourceBadge sourceType={p.lastReadingSource} />}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No measurements yet</span>
                      )}
                    </td>
                    <td className="px-5 py-4">{renderStatusBadge(p.latestStatus)}</td>
                    <td className="px-5 py-4 text-center">
                      <span
                        className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-xs font-bold ${
                          p.pendingAlertCount > 0
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {p.pendingAlertCount}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        to={`/clinician/patients/${p.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50 transition"
                      >
                        Open Profile
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
