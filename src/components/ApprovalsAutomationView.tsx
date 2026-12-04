import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Laptop,
  OctagonAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api, formatRelativeTime } from '../api';
import type { CompanySnapshot } from '../types';

interface ApprovalsAutomationViewProps {
  snapshot: CompanySnapshot;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
}

export function ApprovalsAutomationView({
  snapshot,
  onSnapshotUpdate,
}: ApprovalsAutomationViewProps) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOwner = snapshot.currentUser.roleLevel === 'OWNER';

  async function handleDecision(id: string, decision: 'Approved' | 'Rejected') {
    setBusyId(id);
    setError(null);
    try {
      const res = await api.resolveApproval(id, decision, notes[id]);
      onSnapshotUpdate(res.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve approval.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEmergencyStop() {
    setBusyId('EMERGENCY');
    setError(null);
    try {
      const res = await api.setEmergencyStop(!snapshot.automationEmergencyStopped);
      onSnapshotUpdate(res.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update emergency stop.');
    } finally {
      setBusyId(null);
    }
  }

  function downloadEvidenceCsv(filename: string, log: string) {
    const csv = `Deliverable,Evidence Log,Exported At\n"${filename}","${log.replace(/"/g, '""')}","${new Date().toISOString()}"\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Owner Governance Approval Center */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Owner Approval Center
            </h2>
            <p className="text-xs text-slate-500">
              External integrations, official API authorizations, sensitive desktop exports, and
              budget decisions require explicit Owner approval
            </p>
          </div>
          {!isOwner && (
            <span className="text-xs font-medium text-amber-700">
              Read-only view (Sign in as Owner to approve or reject)
            </span>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {snapshot.approvals.map((apr) => (
            <div key={apr.id} className="p-6 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-3xl">
                  <div className="text-xs text-slate-500">
                    <span className="font-mono font-medium text-slate-700">{apr.id}</span> ·{' '}
                    {apr.category} · Requested by {apr.requestedByName} ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatRelativeTime(apr.createdAt)}
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">{apr.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{apr.description}</p>
                  <div className="text-xs text-slate-500">Scope: {apr.impactScope}</div>
                </div>

                <div className="text-xs font-semibold shrink-0">
                  {apr.status === 'Pending' ? (
                    <span className="text-amber-700">Waiting Owner Decision</span>
                  ) : apr.status === 'Approved' ? (
                    <span className="text-emerald-700">Approved</span>
                  ) : (
                    <span className="text-rose-700">Rejected</span>
                  )}
                </div>
              </div>

              {apr.status === 'Pending' && isOwner ? (
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    value={notes[apr.id] ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [apr.id]: e.target.value }))}
                    placeholder="Add optional Owner note or scope constraint..."
                    className="flex-1 min-w-[220px] h-9 px-3 rounded-md border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyId === apr.id}
                    onClick={() => handleDecision(apr.id, 'Approved')}
                    className="h-9 px-4 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === apr.id}
                    onClick={() => handleDecision(apr.id, 'Rejected')}
                    className="h-9 px-4 rounded-md border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              ) : (
                apr.ownerNote && (
                  <div className="text-xs text-slate-600 pt-1">
                    Owner Note: <span className="text-slate-900">{apr.ownerNote}</span>
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Desktop Automation Policy & Emergency Stop */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Laptop className="w-5 h-5 text-slate-600 mt-0.5 shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Desktop Automation Governance & Local Agent Policy
              </h2>
              <p className="text-xs text-slate-500">
                Browser sandbox mode active in web preview; connect local Windows Desktop Agent for
                approved Chrome, Excel, Word, PDF, and IDE execution
              </p>
            </div>
          </div>

          {isOwner && (
            <button
              type="button"
              disabled={busyId === 'EMERGENCY'}
              onClick={handleEmergencyStop}
              className={`h-10 px-4 rounded-md text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                snapshot.automationEmergencyStopped
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : 'bg-rose-700 hover:bg-rose-800 text-white'
              }`}
            >
              {snapshot.automationEmergencyStopped ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Clear Emergency Stop</span>
                </>
              ) : (
                <>
                  <OctagonAlert className="w-4 h-4" />
                  <span>Emergency Stop All Automations</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* App Permissions Matrix */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Application / Tool</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Permitted Scope</th>
                <th className="py-2.5 px-4">Access</th>
                <th className="py-2.5 px-6 text-right">Owner Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {snapshot.automationPolicies.map((pol) => (
                <tr key={pol.appName} className="hover:bg-slate-50">
                  <td className="py-3 px-6 font-medium text-slate-900 whitespace-nowrap">
                    {pol.appName}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                    {pol.category}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{pol.permittedActions}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      disabled={!isOwner}
                      onClick={async () => {
                        const res = await api.updateAutomationPolicy(
                          pol.appName,
                          !pol.allowed,
                          pol.requiresApproval
                        );
                        onSnapshotUpdate(res.snapshot);
                      }}
                      className={`text-xs font-medium ${
                        pol.allowed ? 'text-emerald-700' : 'text-rose-700'
                      } ${isOwner ? 'hover:underline' : 'cursor-default'}`}
                    >
                      {pol.allowed ? 'Allowed' : 'Blocked'}
                    </button>
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={!isOwner}
                      onClick={async () => {
                        const res = await api.updateAutomationPolicy(
                          pol.appName,
                          pol.allowed,
                          !pol.requiresApproval
                        );
                        onSnapshotUpdate(res.snapshot);
                      }}
                      className={`text-xs font-medium ${
                        pol.requiresApproval ? 'text-amber-700' : 'text-slate-600'
                      } ${isOwner ? 'hover:underline' : 'cursor-default'}`}
                    >
                      {pol.requiresApproval ? 'Approval Required' : 'Pre-Authorized'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Automation Execution Evidence Log */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/50">
          <h3 className="font-display text-xs font-semibold text-slate-700 mb-3">
            Execution Evidence & Automation Runs
          </h3>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
            {snapshot.automationRuns.map((run) => (
              <div
                key={run.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="text-slate-500">
                    <span className="font-mono text-slate-700">{run.id}</span> · {run.employeeName}{' '}
                    ({run.employeeId}) · {run.appName}
                  </div>
                  <div className="text-sm font-medium text-slate-900">{run.actionTitle}</div>
                  <div className="text-slate-600">{run.evidenceLog}</div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span
                    className={`font-medium ${
                      run.status === 'Completed'
                        ? 'text-emerald-700'
                        : run.status === 'Stopped by Owner'
                          ? 'text-rose-700'
                          : run.status === 'Waiting Approval'
                            ? 'text-amber-700'
                            : 'text-blue-700'
                    }`}
                  >
                    {run.status}
                  </span>
                  {run.outputFile && (
                    <button
                      type="button"
                      onClick={() => downloadEvidenceCsv(run.outputFile!, run.evidenceLog)}
                      className="text-blue-600 hover:text-blue-700 font-medium inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
