import { useState } from 'react';
import { Box, Pencil, Search } from 'lucide-react';
import type { CompanySnapshot, EmployeePublic } from '../types';
import { Avatar } from './Avatar';
import type { NavTab } from './DashboardView';

interface OrgChartViewProps {
  snapshot: CompanySnapshot;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onSelectEmployee: (employeeId: string) => void;
  onNavigate?: (tab: NavTab) => void;
}

function formatHours(h: number): string {
  const rounded = Math.round(h * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
}

export function OrgChartView({
  snapshot,
  onSelectEmployee,
  onNavigate,
}: OrgChartViewProps) {
  const [search, setSearch] = useState('');
  const [presenceFilter, setPresenceFilter] = useState('ALL');

  const managers = snapshot.employees.filter((e) => e.roleLevel === 'MANAGER');
  const pms = snapshot.employees.filter((e) => e.roleLevel === 'PROJECT_MANAGER');
  const employees = snapshot.employees.filter(
    (e) => e.roleLevel === 'EMPLOYEE' || e.roleLevel === 'TEAM_LEADER'
  );

  const q = search.trim().toLowerCase();

  function matchesFilters(emp: EmployeePublic): boolean {
    if (q) {
      const hay = `${emp.id} ${emp.name} ${emp.title} ${emp.username} ${emp.skills.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (presenceFilter === 'ONLINE' && emp.presence !== 'ONLINE') return false;
    if (presenceFilter === 'OFFLINE' && emp.presence !== 'OFFLINE') return false;
    if (presenceFilter === 'LEAVE' && !emp.onLeave) return false;
    if (presenceFilter === 'HUMAN' && emp.workerKind !== 'HUMAN') return false;
    return true;
  }

  function getWorkSummary(empId: string) {
    const tasks = snapshot.tasks.filter((t) => t.assignedToId === empId);
    const used = tasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);
    const est = tasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
    const rem = Math.max(0, Math.round((est - used) * 10) / 10);
    const leadTask = tasks.find((t) => t.status !== 'Completed') ?? tasks[0];
    const prj = leadTask?.projectId
      ? snapshot.projects.find((p) => p.id === leadTask.projectId)
      : snapshot.projects[0];
    return { tasksCount: tasks.length, used, est, rem, leadTask, prj };
  }

  const totalUsed = snapshot.tasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);
  const totalEst = snapshot.tasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
  const totalRem = Math.max(0, Math.round((totalEst - totalUsed) * 10) / 10);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, role, or ID (E001–E007)..."
              className="w-full h-9 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <select
            value={presenceFilter}
            onChange={(e) => setPresenceFilter(e.target.value)}
            className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="ONLINE">Online Only</option>
            <option value="OFFLINE">Offline Only</option>
            <option value="LEAVE">On Leave</option>
            <option value="HUMAN">Human Workers</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectEmployee('OWNER')}
            className="h-9 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit Boss & Company</span>
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('office3d')}
              className="h-9 px-3.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Box className="w-3.5 h-3.5" />
              <span>View in 3D Office</span>
            </button>
          )}
        </div>
      </section>

      {/* 4-Tier Visual Company Hierarchy: 1 Boss -> 1 Manager -> 1 Project Manager -> 5 Employees */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-8">
        {/* Tier 0: Boss / Owner */}
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-3">
            Tier 0 — Boss / Company Owner (1)
          </div>
          <button
            type="button"
            onClick={() => onSelectEmployee('OWNER')}
            className="w-full p-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-left flex flex-wrap items-center justify-between gap-4 transition-colors"
          >
            <div className="flex items-center gap-4 min-w-0">
              <Avatar
                name={snapshot.owner.name}
                avatarUrl={snapshot.owner.avatarUrl}
                size="lg"
                tone="blue"
              />
              <div className="min-w-0">
                <div className="text-xs font-mono text-slate-400">
                  OWNER · {snapshot.companyName}
                </div>
                <div className="font-display text-lg font-semibold truncate">
                  {snapshot.owner.name}
                </div>
                <div className="text-xs text-slate-300 truncate">{snapshot.owner.title}</div>
              </div>
            </div>
            <div className="text-right font-mono text-xs tabular-nums">
              <div className="text-emerald-400">Company Done: {formatHours(totalUsed)}</div>
              <div className="text-amber-300 mt-0.5">Remaining: {formatHours(totalRem)}</div>
              <div className="text-slate-400 mt-1 font-sans">Click to view or edit Boss</div>
            </div>
          </button>
        </div>

        {/* Tier 1: Manager */}
        <div className="pt-6 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-500 mb-3">
            Tier 1 — Manager ({managers.length}) · Reports to {snapshot.owner.name}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {managers.filter(matchesFilters).map((m) => {
              const work = getWorkSummary(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectEmployee(m.id)}
                  className="p-4 rounded-lg border border-slate-200 hover:border-blue-400 bg-slate-50/70 text-left flex items-start justify-between gap-4 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Avatar name={m.name} avatarUrl={m.avatarUrl} size="md" tone="blue" />
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-slate-500">
                        {m.id} · MANAGER ·{' '}
                        <span className={m.presence === 'ONLINE' ? 'text-emerald-700' : 'text-slate-500'}>
                          {m.presence === 'ONLINE' ? 'Online' : 'Offline'}
                        </span>
                      </div>
                      <div className="font-display text-base font-semibold text-slate-900 truncate">
                        {m.name}
                      </div>
                      <div className="text-xs text-slate-600 truncate">{m.title}</div>
                      {work.leadTask && (
                        <div className="mt-2 text-xs text-slate-700 truncate">
                          Work: <span className="font-medium">{work.leadTask.title}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums shrink-0">
                    <div className="text-emerald-700 font-semibold">{formatHours(work.used)} done</div>
                    <div className="text-amber-700 mt-0.5">{formatHours(work.rem)} left</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tier 2: Project Manager */}
        <div className="pt-6 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-500 mb-3">
            Tier 2 — Project Manager ({pms.length}) · Reports to {managers[0]?.name ?? 'Manager'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pms.filter(matchesFilters).map((pm) => {
              const work = getWorkSummary(pm.id);
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => onSelectEmployee(pm.id)}
                  className="p-4 rounded-lg border border-slate-200 hover:border-blue-400 bg-white text-left flex items-start justify-between gap-4 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Avatar name={pm.name} avatarUrl={pm.avatarUrl} size="md" tone="blue" />
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-slate-500">
                        {pm.id} · PROJECT MANAGER ·{' '}
                        <span className={pm.presence === 'ONLINE' ? 'text-emerald-700' : 'text-slate-500'}>
                          {pm.presence === 'ONLINE' ? 'Online' : 'Offline'}
                        </span>
                      </div>
                      <div className="font-display text-base font-semibold text-slate-900 truncate">
                        {pm.name}
                      </div>
                      <div className="text-xs text-slate-600 truncate">{pm.title}</div>
                      {work.leadTask && (
                        <div className="mt-2 text-xs text-slate-700 truncate">
                          Work: <span className="font-medium">{work.leadTask.title}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums shrink-0">
                    <div className="text-emerald-700 font-semibold">{formatHours(work.used)} done</div>
                    <div className="text-amber-700 mt-0.5">{formatHours(work.rem)} left</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tier 3: 5 Employees */}
        <div className="pt-6 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="text-xs font-semibold text-slate-500">
              Tier 3 — Execution Employees ({employees.length}) · Report to{' '}
              {pms[0]?.name ?? 'Project Manager'}
            </div>
            <span className="text-xs text-slate-400">
              Click any card to inspect work or edit role
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {employees.filter(matchesFilters).map((emp) => {
              const work = getWorkSummary(emp.id);
              const pct = work.est > 0 ? Math.min(100, Math.round((work.used / work.est) * 100)) : 0;
              return (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => onSelectEmployee(emp.id)}
                  className="p-4 rounded-lg border border-slate-200 hover:border-blue-400 bg-white text-left space-y-3 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={emp.name} avatarUrl={emp.avatarUrl} size="sm" tone="slate" />
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-slate-500">
                          {emp.id} · {emp.workerKind}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {emp.name}
                        </div>
                        <div className="text-xs text-slate-500 truncate">{emp.title}</div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        emp.onLeave
                          ? 'text-amber-700'
                          : emp.presence === 'ONLINE'
                            ? 'text-emerald-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {emp.onLeave ? 'Leave' : emp.presence === 'ONLINE' ? 'Online' : 'Offline'}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                    <div className="text-xs text-slate-800 font-medium truncate">
                      {work.leadTask ? work.leadTask.title : 'Awaiting assignment'}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
                      <span>
                        Done: <strong className="text-emerald-700">{formatHours(work.used)}</strong>
                      </span>
                      <span>
                        Left: <strong className="text-amber-700">{formatHours(work.rem)}</strong>
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 100 ? 'bg-emerald-600' : 'bg-blue-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
