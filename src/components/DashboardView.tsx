import { useState } from 'react';
import {
  ArrowRight,
  Box,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Send,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { api, formatRelativeTime } from '../api';
import type { CompanySnapshot, EmployeePublic } from '../types';
import { Avatar } from './Avatar';

export type NavTab =
  | 'office3d'
  | 'dashboard'
  | 'linkedin'
  | 'finance'
  | 'command'
  | 'orgchart'
  | 'employees'
  | 'chambers'
  | 'chat'
  | 'tasks'
  | 'approvals'
  | 'admin';

interface DashboardViewProps {
  snapshot: CompanySnapshot;
  onNavigate: (tab: NavTab, context?: { teamId?: string; filter?: string }) => void;
  onSelectEmployee: (employeeId: string) => void;
}

function formatHours(h: number): string {
  const rounded = Math.round(h * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
}

export function DashboardView({
  snapshot,
  onNavigate,
  onSelectEmployee,
}: DashboardViewProps) {
  const [bossReport, setBossReport] = useState<string | null>(null);
  const [reportAt, setReportAt] = useState<string | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const onlineCount =
    (snapshot.owner.presence === 'ONLINE' ? 1 : 0) +
    snapshot.employees.filter((e) => e.presence === 'ONLINE').length;
  const activeProjects = snapshot.projects.filter((p) => p.status === 'Active').length;
  const openTasks = snapshot.tasks.filter(
    (t) => t.status !== 'Completed' && t.status !== 'Verified'
  ).length;
  const completedTasks = snapshot.tasks.filter(
    (t) => t.status === 'Completed' || t.status === 'Verified'
  ).length;
  const pendingApprovals = snapshot.approvals.filter((a) => a.status === 'Pending');

  const totalWorked = snapshot.tasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);
  const totalEstimated = snapshot.tasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
  const totalRemaining = Math.max(0, Math.round((totalEstimated - totalWorked) * 10) / 10);

  const manager = snapshot.employees.find((e) => e.roleLevel === 'MANAGER') ?? snapshot.employees[0];
  const pm = snapshot.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER');
  const staff = snapshot.employees.filter(
    (e) => e.roleLevel === 'EMPLOYEE' || e.roleLevel === 'TEAM_LEADER'
  );

  const allPeople: EmployeePublic[] = [
    snapshot.owner,
    ...(manager ? [manager] : []),
    ...(pm ? [pm] : []),
    ...staff,
  ];

  async function handleGenerateReport() {
    setLoadingReport(true);
    setReportError(null);
    try {
      const res = await api.generateBossReport();
      setBossReport(res.report);
      setReportAt(res.generatedAt);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to generate executive report.');
    } finally {
      setLoadingReport(false);
    }
  }

  const currency = snapshot.officePolicy?.currency || '$';
  const totalPayroll = allPeople.reduce(
    (s, p) => s + (p.monthlySalary || 0) + (p.bonusThisMonth || 0),
    0
  );
  const totalOpsExpenses = (snapshot.monthlyExpenses || []).reduce(
    (s, e) => s + (e.amount || 0),
    0
  );
  const grandMonthlySpend = totalPayroll + totalOpsExpenses;

  const kpis: Array<{
    label: string;
    value: string;
    sub: string;
    tone?: string;
    onClick: () => void;
  }> = [
    {
      label: 'Total Team',
      value: String(1 + snapshot.employees.length),
      sub: `1 Boss · ${snapshot.employees.filter((e) => e.roleLevel === 'MANAGER').length} Mgr · ${snapshot.employees.filter((e) => e.roleLevel === 'PROJECT_MANAGER').length} PM · ${staff.length} Staff`,
      onClick: () => onNavigate('orgchart'),
    },
    {
      label: 'Monthly Spend',
      value: `${currency}${grandMonthlySpend.toLocaleString()}`,
      sub: `Payroll ${currency}${totalPayroll.toLocaleString()} + ${currency}${totalOpsExpenses.toLocaleString()} ops`,
      tone: 'text-blue-700',
      onClick: () => onNavigate('finance'),
    },
    {
      label: 'Work Done',
      value: formatHours(totalWorked),
      sub: `${completedTasks} completed tasks`,
      tone: 'text-emerald-700',
      onClick: () => onNavigate('tasks'),
    },
    {
      label: 'Remaining Work',
      value: formatHours(totalRemaining),
      sub: `${openTasks} open tasks`,
      tone: totalRemaining > 0 ? 'text-amber-700' : 'text-emerald-700',
      onClick: () => onNavigate('tasks'),
    },
    {
      label: 'Working Days',
      value: `${snapshot.officePolicy?.totalWorkingDaysInMonth ?? 22}d`,
      sub: `${(snapshot.holidays || []).length} Holidays · ${onlineCount} online`,
      onClick: () => onNavigate('finance'),
    },
    {
      label: 'Pending Approvals',
      value: String(pendingApprovals.length),
      sub: `${activeProjects} active projects`,
      tone: pendingApprovals.length > 0 ? 'text-rose-700' : 'text-slate-900',
      onClick: () => onNavigate('approvals'),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Emergency Stop Alert if active */}
      {snapshot.automationEmergencyStopped && (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm text-rose-900">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
            <span>
              <strong>Desktop Automation Emergency Stop is active.</strong> All local browser and
              office automations are halted until cleared by the Boss.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="px-3.5 py-2 rounded-md bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            Manage Controls
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <section>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {kpis.map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-4 transition-colors"
            >
              <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${kpi.tone ?? 'text-slate-900'}`}
              >
                {kpi.value}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 truncate">{kpi.sub}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Complete 1-1-1-5 Company Roster with Done/Remaining Work */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {snapshot.companyName} — Complete Team & Live Work Status
            </h2>
            <p className="text-xs text-slate-500">
              Click any member (Boss, Manager, Project Manager, or Employee) to inspect tasks, done
              vs. remaining hours, or edit their role definition
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('office3d')}
              className="h-9 px-3.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Box className="w-3.5 h-3.5" />
              <span>Open 3D Office</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('linkedin')}
              className="h-9 px-3.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>LinkedIn Excel</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="h-9 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Payroll & Holidays</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('orgchart')}
              className="h-9 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Org Hierarchy</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Member</th>
                <th className="py-2.5 px-4">Role Level</th>
                <th className="py-2.5 px-4">Current Work / Task</th>
                <th className="py-2.5 px-4 text-right">Done</th>
                <th className="py-2.5 px-4 text-right">Remaining</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {allPeople.map((person) => {
                const isBoss = person.roleLevel === 'OWNER';
                const pTasks = isBoss
                  ? snapshot.tasks
                  : snapshot.tasks.filter((t) => t.assignedToId === person.id);
                const pUsed = pTasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);
                const pEst = pTasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
                const pRem = Math.max(0, Math.round((pEst - pUsed) * 10) / 10);
                const leadTask = isBoss
                  ? null
                  : pTasks.find((t) => t.status !== 'Completed') ?? pTasks[0];

                const roleLabel =
                  person.roleLevel === 'OWNER'
                    ? 'Boss'
                    : person.roleLevel === 'MANAGER'
                      ? 'Manager'
                      : person.roleLevel === 'PROJECT_MANAGER'
                        ? 'Project Manager'
                        : 'Employee';

                return (
                  <tr
                    key={person.id}
                    onClick={() => onSelectEmployee(person.id)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-6">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={person.name}
                          avatarUrl={person.avatarUrl}
                          size="xs"
                          tone={isBoss || person.roleLevel === 'MANAGER' ? 'blue' : 'slate'}
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {person.name}{' '}
                            <span className="font-mono text-xs text-slate-400">{person.id}</span>
                          </div>
                          <div className="text-xs text-slate-500 truncate">{person.title}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-700">
                      {roleLabel} · {person.workerKind}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-xs text-slate-800 truncate">
                        {isBoss
                          ? `Overseeing ${snapshot.projects.length} projects & ${snapshot.tasks.length} tasks`
                          : leadTask
                            ? leadTask.title
                            : 'No active task assigned'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-emerald-700 font-medium">
                      {formatHours(pUsed)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-amber-700 font-medium">
                      {formatHours(pRem)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs font-medium">
                      <span
                        className={
                          person.onLeave
                            ? 'text-amber-700'
                            : person.presence === 'ONLINE'
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                        }
                      >
                        {person.onLeave
                          ? 'On Leave'
                          : person.presence === 'ONLINE'
                            ? 'Online'
                            : 'Offline'}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <span className="text-xs font-medium text-blue-600">Details & Edit</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Executive Split: Manager Daily Briefing + Pending Approvals */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              {manager && <Avatar name={manager.name} avatarUrl={manager.avatarUrl} size="md" />}
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Manager Executive Briefing
                </h2>
                <p className="text-xs text-slate-500">
                  {manager ? `${manager.name} (${manager.id})` : 'Operations Manager'} · Live
                  synthesis across all {1 + snapshot.employees.length} accounts & tasks
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingReport}
                onClick={handleGenerateReport}
                className="h-9 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingReport ? 'animate-spin' : ''}`} />
                <span>{loadingReport ? 'Compiling...' : 'Generate Daily Report'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('command')}
                className="h-9 px-3.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Issue Command</span>
              </button>
            </div>
          </div>

          {reportError && (
            <div className="mt-4 p-3 rounded-md bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {reportError}
            </div>
          )}

          {bossReport ? (
            <div className="mt-4 space-y-3">
              <div className="text-xs font-mono text-slate-500">
                Generated {reportAt ? formatRelativeTime(reportAt) : 'just now'} by{' '}
                {manager ? `${manager.id} ${manager.name}` : 'Manager'}
              </div>
              <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {bossReport}
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Latest orchestrated directive from Boss through Manager & Project Manager:
              </p>
              {snapshot.commandRuns[0] ? (
                <div className="p-4 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono">{snapshot.commandRuns[0].id}</span>
                    <span>{formatRelativeTime(snapshot.commandRuns[0].createdAt)}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-900">
                    {snapshot.commandRuns[0].instruction}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {snapshot.commandRuns[0].executiveSummary}
                  </p>
                </div>
              ) : (
                <div className="py-6 text-center text-sm text-slate-500">
                  No commands executed yet. Click Issue Command to delegate work.
                </div>
              )}
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>
                  Click Generate Daily Report for a fresh briefing across the Manager, PM, and{' '}
                  {staff.length} employees.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Pending Boss Approvals */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Boss Approval Queue
              </h2>
              <p className="text-xs text-slate-500">
                Sensitive releases, credentials & desktop actions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Review All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {pendingApprovals.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              All governance requests are resolved.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingApprovals.slice(0, 4).map((apr) => (
                <div key={apr.id} className="py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono">
                      {apr.id} · {apr.category}
                    </span>
                    <span className="text-amber-700 font-medium">Pending</span>
                  </div>
                  <div className="text-sm font-medium text-slate-900">{apr.title}</div>
                  <div className="text-xs text-slate-500">
                    Requested by {apr.requestedByName} · {formatRelativeTime(apr.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent Audit Activity */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Recent Governance & Activity Log
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            View Full Audit Trail
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {snapshot.auditLogs.slice(0, 6).map((log) => (
            <div
              key={log.id}
              className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <div className="min-w-0">
                <span className="font-medium text-slate-900">{log.actorName}</span>
                <span className="text-slate-600"> — {log.action}</span>
                <span className="text-xs text-slate-400">
                  {' '}
                  · {log.category} · {log.target}
                </span>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                {formatRelativeTime(log.timestamp)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
