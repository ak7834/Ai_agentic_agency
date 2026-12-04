import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Briefcase,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  KeyRound,
  MessageSquare,
  Monitor,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  ShieldBan,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api, formatRelativeTime } from '../api';
import type { CompanySnapshot, EmployeePublic, Project, RoleLevel, WorkerKind } from '../types';
import { Avatar } from './Avatar';

interface EmployeeDrawerProps {
  employee: EmployeePublic;
  snapshot: CompanySnapshot;
  onClose: () => void;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onOpenDirectChat: (employeeId: string) => void;
  onSelectEmployee: (employeeId: string) => void;
}

function formatHours(h: number): string {
  const rounded = Math.round(h * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
}

function formatRoleLabel(role: RoleLevel): string {
  if (role === 'OWNER') return 'Boss / Company Owner';
  if (role === 'MANAGER') return 'Manager';
  if (role === 'PROJECT_MANAGER') return 'Project Manager';
  if (role === 'TEAM_LEADER') return 'Team Leader';
  if (role === 'CEO') return 'Executive';
  return 'Employee';
}

export function EmployeeDrawer({
  employee,
  snapshot,
  onClose,
  onSnapshotUpdate,
  onOpenDirectChat,
  onSelectEmployee,
}: EmployeeDrawerProps) {
  const isBossProfile = employee.roleLevel === 'OWNER' || employee.id === 'OWNER';

  const [targetTeamId, setTargetTeamId] = useState(employee.teamId ?? snapshot.teams[0]?.id ?? '');
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Inline Edit Member / Boss State
  const [editing, setEditing] = useState(false);
  const [editCompanyName, setEditCompanyName] = useState(snapshot.companyName);
  const [editName, setEditName] = useState(employee.name);
  const [editTitle, setEditTitle] = useState(employee.title);
  const [editRoleLevel, setEditRoleLevel] = useState<RoleLevel>(employee.roleLevel);
  const [editWorkerKind, setEditWorkerKind] = useState<WorkerKind>(employee.workerKind);
  const [editSkills, setEditSkills] = useState(employee.skills.join(', '));
  const [editPersona, setEditPersona] = useState(employee.agentPersona);
  const [editSalary, setEditSalary] = useState(String(employee.monthlySalary ?? 0));
  const [editBonus, setEditBonus] = useState(String(employee.bonusThisMonth ?? 0));
  const [editSalaryStatus, setEditSalaryStatus] = useState<'Paid' | 'Scheduled'>(
    employee.salaryStatus ?? 'Scheduled'
  );
  const [editWorkingDays, setEditWorkingDays] = useState(String(employee.workingDaysPerMonth ?? 22));
  const [editDaysWorked, setEditDaysWorked] = useState(String(employee.daysWorkedThisMonth ?? 16));
  const [editHolidaysTaken, setEditHolidaysTaken] = useState(
    String(employee.holidaysTakenThisMonth ?? 0)
  );
  const [editWeeklyOff, setEditWeeklyOff] = useState(employee.weeklyOffDays || 'Sat & Sun');
  const [editWorkShift, setEditWorkShift] = useState(employee.workShift || '09:30 AM – 06:30 PM');
  const [editComputerApp, setEditComputerApp] = useState(
    employee.activeComputerApp || 'Active Workstation'
  );

  useEffect(() => {
    setTargetTeamId(employee.teamId ?? snapshot.teams[0]?.id ?? '');
    setTempPassword(null);
    setFeedback(null);
    setEditing(false);
    setEditCompanyName(snapshot.companyName);
    setEditName(employee.name);
    setEditTitle(employee.title);
    setEditRoleLevel(employee.roleLevel);
    setEditWorkerKind(employee.workerKind);
    setEditSkills(employee.skills.join(', '));
    setEditPersona(employee.agentPersona);
    setEditSalary(String(employee.monthlySalary ?? 0));
    setEditBonus(String(employee.bonusThisMonth ?? 0));
    setEditSalaryStatus(employee.salaryStatus ?? 'Scheduled');
    setEditWorkingDays(String(employee.workingDaysPerMonth ?? 22));
    setEditDaysWorked(String(employee.daysWorkedThisMonth ?? 16));
    setEditHolidaysTaken(String(employee.holidaysTakenThisMonth ?? 0));
    setEditWeeklyOff(employee.weeklyOffDays || 'Sat & Sun');
    setEditWorkShift(employee.workShift || '09:30 AM – 06:30 PM');
    setEditComputerApp(employee.activeComputerApp || 'Active Workstation');
  }, [
    employee.id,
    employee.name,
    employee.title,
    employee.roleLevel,
    employee.workerKind,
    employee.skills,
    employee.agentPersona,
    employee.teamId,
    employee.monthlySalary,
    employee.bonusThisMonth,
    employee.salaryStatus,
    employee.workingDaysPerMonth,
    employee.daysWorkedThisMonth,
    employee.holidaysTakenThisMonth,
    employee.weeklyOffDays,
    employee.workShift,
    employee.activeComputerApp,
    snapshot.companyName,
    snapshot.teams,
  ]);

  const isOwner = snapshot.currentUser.roleLevel === 'OWNER';
  const canManage =
    isOwner ||
    snapshot.currentUser.roleLevel === 'CEO' ||
    snapshot.currentUser.roleLevel === 'MANAGER';

  const team = snapshot.teams.find((t) => t.id === employee.teamId);
  const dept = snapshot.departments.find((d) => d.id === employee.departmentId);

  const companyManager = snapshot.employees.find((e) => e.roleLevel === 'MANAGER');
  const companyPm = snapshot.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER');
  const companyStaff = snapshot.employees.filter(
    (e) => e.roleLevel === 'EMPLOYEE' || e.roleLevel === 'TEAM_LEADER'
  );

  const assignedTasks = useMemo(
    () =>
      isBossProfile
        ? snapshot.tasks
        : snapshot.tasks.filter((t) => t.assignedToId === employee.id),
    [isBossProfile, snapshot.tasks, employee.id]
  );

  // Resolve projects this member is working on
  const memberProjects = useMemo(() => {
    if (isBossProfile) return snapshot.projects;
    const projectMap = new Map<string, Project>();
    for (const task of assignedTasks) {
      if (task.projectId) {
        const prj = snapshot.projects.find((p) => p.id === task.projectId);
        if (prj) projectMap.set(prj.id, prj);
      }
    }
    if (employee.teamId) {
      for (const prj of snapshot.projects) {
        if (prj.teamIds.includes(employee.teamId)) {
          projectMap.set(prj.id, prj);
        }
      }
    }
    for (const prj of snapshot.projects) {
      if (prj.pmId === employee.id) {
        projectMap.set(prj.id, prj);
      }
    }
    if (projectMap.size === 0 && employee.departmentId) {
      const deptPrj = snapshot.projects.find((p) => p.departmentId === employee.departmentId);
      if (deptPrj) projectMap.set(deptPrj.id, deptPrj);
    }
    if (projectMap.size === 0 && snapshot.projects[0]) {
      projectMap.set(snapshot.projects[0].id, snapshot.projects[0]);
    }
    return Array.from(projectMap.values());
  }, [isBossProfile, assignedTasks, employee.departmentId, employee.id, employee.teamId, snapshot.projects]);

  const primaryProject = memberProjects[0];

  // Leadership resolution: Boss -> Manager -> Project Manager
  const projectLeader = primaryProject
    ? snapshot.employees.find((e) => e.id === primaryProject.pmId) ?? companyPm
    : companyPm;

  const reportingManager = dept
    ? snapshot.employees.find((e) => e.id === dept.managerId) ?? companyManager
    : companyManager;

  // Calculate work done vs remaining across assigned tasks (or entire company for Boss)
  const workStats = useMemo(() => {
    const totalEstimated = assignedTasks.reduce((sum, t) => sum + (t.estimatedHours ?? 12), 0);
    const totalWorked = assignedTasks.reduce((sum, t) => sum + (t.hoursWorked ?? 0), 0);
    const totalRemaining = Math.max(0, Math.round((totalEstimated - totalWorked) * 10) / 10);
    const pct =
      totalEstimated > 0 ? Math.min(100, Math.round((totalWorked / totalEstimated) * 100)) : 0;
    const completedCount = assignedTasks.filter(
      (t) => t.status === 'Completed' || t.status === 'Verified'
    ).length;
    const remainingCount = assignedTasks.length - completedCount;
    return {
      totalEstimated,
      totalWorked,
      totalRemaining,
      pct,
      completedCount,
      remainingCount,
    };
  }, [assignedTasks]);

  // Co-workers on primary project (or direct team for Boss)
  const projectCoWorkers = useMemo(() => {
    if (isBossProfile) return snapshot.employees;
    if (!primaryProject) return snapshot.employees.filter((e) => e.id !== employee.id);
    const memberIdSet = new Set<string>();
    memberIdSet.add(primaryProject.pmId);
    for (const emp of snapshot.employees) {
      if (emp.teamId && primaryProject.teamIds.includes(emp.teamId)) {
        memberIdSet.add(emp.id);
      }
    }
    for (const t of snapshot.tasks) {
      if (t.projectId === primaryProject.id) {
        memberIdSet.add(t.assignedToId);
      }
    }
    memberIdSet.delete(employee.id);
    return snapshot.employees
      .filter((e) => memberIdSet.has(e.id))
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [isBossProfile, employee.id, primaryProject, snapshot.employees, snapshot.tasks]);

  const loginHistory = snapshot.loginLogs
    .filter((l) => l.employeeId === employee.id)
    .slice(0, 5);

  async function runAction(fn: () => Promise<void>) {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const sharedFinancePatch = {
      monthlySalary: Math.max(0, Number(editSalary) || 0),
      bonusThisMonth: Math.max(0, Number(editBonus) || 0),
      salaryStatus: editSalaryStatus,
      workingDaysPerMonth: Math.max(1, Math.min(31, Number(editWorkingDays) || 22)),
      daysWorkedThisMonth: Math.max(0, Math.min(31, Number(editDaysWorked) || 0)),
      holidaysTakenThisMonth: Math.max(0, Math.min(31, Number(editHolidaysTaken) || 0)),
      weeklyOffDays: editWeeklyOff.trim() || 'Sat & Sun',
      workShift: editWorkShift.trim() || '09:30 AM – 06:30 PM',
      activeComputerApp: editComputerApp.trim() || 'Active Workstation',
    };

    await runAction(async () => {
      if (isBossProfile) {
        const res = await api.updateOwner({
          companyName: editCompanyName.trim(),
          name: editName.trim(),
          title: editTitle.trim(),
          ...sharedFinancePatch,
        });
        onSnapshotUpdate(res.snapshot);
        setEditing(false);
        setFeedback('Updated Boss profile, salary, working days & computer activity.');
      } else {
        const parsedSkills = editSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const res = await api.updateEmployee(employee.id, {
          name: editName.trim(),
          title: editTitle.trim(),
          roleLevel: editRoleLevel,
          workerKind: editWorkerKind,
          skills: parsedSkills,
          agentPersona: editPersona.trim(),
          ...sharedFinancePatch,
        });
        onSnapshotUpdate(res.snapshot);
        setEditing(false);
        setFeedback(`Updated profile, salary & schedule for ${editName.trim()}.`);
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35">
      <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar
              name={employee.name}
              avatarUrl={employee.avatarUrl}
              size="lg"
              tone={isBossProfile ? 'blue' : 'slate'}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
                <span>{employee.id}</span>
                <span>·</span>
                <span>@{employee.username}</span>
                <span>·</span>
                <span>{formatRoleLabel(employee.roleLevel)}</span>
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900 truncate">
                {employee.name}
              </h3>
              <p className="text-sm text-slate-600 truncate">
                {employee.title}
                {isBossProfile
                  ? ` · ${snapshot.companyName}`
                  : team
                    ? ` · ${team.name}`
                    : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {((isBossProfile && isOwner) || (!isBossProfile && canManage)) && (
              <button
                type="button"
                onClick={() => setEditing((prev) => !prev)}
                className="h-8 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{editing ? 'Close Edit' : isBossProfile ? 'Edit Boss' : 'Edit Role'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {feedback && (
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-sm text-slate-700">
              {feedback}
            </div>
          )}

          {tempPassword && (
            <div className="p-4 rounded-md bg-amber-50 border border-amber-200 text-sm">
              <div className="font-medium text-amber-900">
                Temporary Password Generated (shown once)
              </div>
              <div className="mt-1.5 font-mono text-base font-semibold text-amber-950 select-all">
                {tempPassword}
              </div>
              <div className="mt-1 text-xs text-amber-800">
                Stored only as a salted hash in the database. Share securely with {employee.name}.
              </div>
            </div>
          )}

          {/* Inline Complete UI Profile & Role Editor */}
          {editing && (
            <form
              onSubmit={handleSaveProfile}
              className="p-4 rounded-lg bg-slate-50 border border-slate-300 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">
                  {isBossProfile
                    ? 'Edit Boss & Company Profile'
                    : `Define Role & Details — ${employee.id}`}
                </h4>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>

              {isBossProfile && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editCompanyName}
                    onChange={(e) => setEditCompanyName(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Job Title</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                  />
                </div>
              </div>

              {!isBossProfile && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Hierarchy Role
                      </label>
                      <select
                        value={editRoleLevel}
                        onChange={(e) => setEditRoleLevel(e.target.value as RoleLevel)}
                        className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                      >
                        <option value="MANAGER">Manager</option>
                        <option value="PROJECT_MANAGER">Project Manager</option>
                        <option value="EMPLOYEE">Employee</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Worker Type
                      </label>
                      <select
                        value={editWorkerKind}
                        onChange={(e) => setEditWorkerKind(e.target.value as WorkerKind)}
                        className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                      >
                        <option value="AI">AI Worker</option>
                        <option value="HUMAN">Human Worker</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Skills (comma separated)
                    </label>
                    <input
                      type="text"
                      value={editSkills}
                      onChange={(e) => setEditSkills(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Role Scope & Responsibilities
                    </label>
                    <textarea
                      rows={2}
                      value={editPersona}
                      onChange={(e) => setEditPersona(e.target.value)}
                      className="w-full p-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 resize-none"
                    />
                  </div>
                </>
              )}

              {/* Salary, Working Days, Holidays & Desktop App Fields */}
              <div className="pt-2 border-t border-slate-200 space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Monthly Salary ({snapshot.officePolicy?.currency || '$'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editSalary}
                      onChange={(e) => setEditSalary(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Bonus ({snapshot.officePolicy?.currency || '$'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editBonus}
                      onChange={(e) => setEditBonus(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Salary Status
                    </label>
                    <select
                      value={editSalaryStatus}
                      onChange={(e) =>
                        setEditSalaryStatus(e.target.value as 'Paid' | 'Scheduled')
                      }
                      className="w-full h-9 px-2 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                    >
                      <option value="Paid">Paid</option>
                      <option value="Scheduled">Scheduled</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Working Days / Mo
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={editWorkingDays}
                      onChange={(e) => setEditWorkingDays(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Days Worked
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={31}
                      value={editDaysWorked}
                      onChange={(e) => setEditDaysWorked(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Holidays Taken
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={31}
                      value={editHolidaysTaken}
                      onChange={(e) => setEditHolidaysTaken(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Weekly Off Days
                    </label>
                    <input
                      type="text"
                      value={editWeeklyOff}
                      onChange={(e) => setEditWeeklyOff(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Work Shift
                    </label>
                    <input
                      type="text"
                      value={editWorkShift}
                      onChange={(e) => setEditWorkShift(e.target.value)}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Active 3D Computer App / Work
                  </label>
                  <input
                    type="text"
                    value={editComputerApp}
                    onChange={(e) => setEditComputerApp(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-medium"
                >
                  {busy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* 1. Active Project + Hierarchy Chain */}
          <section className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{isBossProfile ? 'Company Executive Oversight' : 'Active Project'}</span>
                  {!isBossProfile && primaryProject && (
                    <>
                      <span>·</span>
                      <span className="font-mono">{primaryProject.code}</span>
                    </>
                  )}
                </div>
                <div className="mt-1 font-display text-base font-semibold text-slate-900">
                  {isBossProfile
                    ? `${snapshot.companyName} (${snapshot.projects.length} Active Projects)`
                    : primaryProject
                      ? primaryProject.name
                      : 'Company Operations'}
                </div>
                {!isBossProfile && primaryProject && (
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                    {primaryProject.description}
                  </p>
                )}
                {isBossProfile && (
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                    1 Boss · {snapshot.employees.filter((e) => e.roleLevel === 'MANAGER').length}{' '}
                    Manager ·{' '}
                    {snapshot.employees.filter((e) => e.roleLevel === 'PROJECT_MANAGER').length}{' '}
                    Project Manager · {companyStaff.length} Employees
                  </p>
                )}
              </div>
              {!isBossProfile && primaryProject && (
                <div className="text-right shrink-0 text-xs">
                  <div className="font-semibold text-emerald-700">{primaryProject.status}</div>
                  <div className="font-mono text-slate-500 tabular-nums mt-0.5">
                    Due {primaryProject.deadline}
                  </div>
                </div>
              )}
            </div>

            {memberProjects.length > 1 && (
              <div className="text-xs text-slate-500 pt-2 border-t border-slate-200">
                {isBossProfile ? 'Projects: ' : 'Also contributing to: '}
                <span className="text-slate-800 font-medium">
                  {(isBossProfile ? memberProjects : memberProjects.slice(1))
                    .map((p) => `${p.name} (${p.code})`)
                    .join(', ')}
                </span>
              </div>
            )}

            {/* Leadership Line: Boss -> Manager -> Project Manager */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200 text-xs">
              <div>
                <div className="text-slate-500">Boss / Owner</div>
                <button
                  type="button"
                  onClick={() => onSelectEmployee('OWNER')}
                  className="mt-1 text-left font-semibold text-blue-700 hover:underline block"
                >
                  {isBossProfile ? `${snapshot.owner.name} (Self)` : snapshot.owner.name}
                  <span className="block font-mono font-normal text-[11px] text-slate-500">
                    OWNER · {snapshot.owner.title}
                  </span>
                </button>
              </div>

              <div>
                <div className="text-slate-500">Manager</div>
                {reportingManager ? (
                  <button
                    type="button"
                    onClick={() => onSelectEmployee(reportingManager.id)}
                    className="mt-1 text-left font-semibold text-blue-700 hover:underline block"
                  >
                    {reportingManager.id === employee.id
                      ? `${reportingManager.name} (Self)`
                      : reportingManager.name}
                    <span className="block font-mono font-normal text-[11px] text-slate-500">
                      {reportingManager.id} · {reportingManager.title}
                    </span>
                  </button>
                ) : (
                  <div className="mt-1 font-medium text-slate-800">Unassigned</div>
                )}
              </div>

              <div>
                <div className="text-slate-500">Project Manager</div>
                {projectLeader ? (
                  <button
                    type="button"
                    onClick={() => onSelectEmployee(projectLeader.id)}
                    className="mt-1 text-left font-semibold text-blue-700 hover:underline block"
                  >
                    {projectLeader.id === employee.id
                      ? `${projectLeader.name} (Self)`
                      : projectLeader.name}
                    <span className="block font-mono font-normal text-[11px] text-slate-500">
                      {projectLeader.id} · {projectLeader.title}
                    </span>
                  </button>
                ) : (
                  <div className="mt-1 font-medium text-slate-800">Unassigned</div>
                )}
              </div>
            </div>
          </section>

          {/* 1B. Salary, Working Days, Holidays & Live 3D Computer Activity */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-slate-500" />
                <span>Salary, Working Days & Desktop Screen</span>
              </h4>
              <span className="text-xs font-mono text-slate-500">
                {snapshot.officePolicy?.monthLabel || 'This Month'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-md border border-slate-200 bg-white">
                <div className="text-[11px] text-slate-500">Monthly Payout</div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {snapshot.officePolicy?.currency || '$'}
                  {((employee.monthlySalary ?? 0) + (employee.bonusThisMonth ?? 0)).toLocaleString()}
                </div>
                <div className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                  Base {snapshot.officePolicy?.currency || '$'}
                  {(employee.monthlySalary ?? 0).toLocaleString()}
                  {employee.bonusThisMonth
                    ? ` + ${snapshot.officePolicy?.currency || '$'}${employee.bonusThisMonth.toLocaleString()}`
                    : ''}{' '}
                  ·{' '}
                  <span
                    className={
                      employee.salaryStatus === 'Paid'
                        ? 'text-emerald-700 font-semibold'
                        : 'text-amber-700 font-semibold'
                    }
                  >
                    {employee.salaryStatus || 'Scheduled'}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-md border border-slate-200 bg-white">
                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                  <CalendarDays className="w-3 h-3 text-slate-400" />
                  <span>Working Days</span>
                </div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {employee.daysWorkedThisMonth ?? 16} / {employee.workingDaysPerMonth ?? 22}d
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {Math.max(
                    0,
                    (employee.workingDaysPerMonth ?? 22) - (employee.daysWorkedThisMonth ?? 16)
                  )}
                  d left · Off: {employee.weeklyOffDays || 'Sat & Sun'}
                </div>
              </div>

              <div className="p-3 rounded-md border border-slate-200 bg-white">
                <div className="text-[11px] text-slate-500">Holidays & Shift</div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {employee.holidaysTakenThisMonth ?? 0} leave taken
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                  {employee.workShift || '09:30 AM – 06:30 PM'}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Monitor className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">Live on 3D Computer Monitor</div>
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {employee.activeComputerApp || 'Active Workstation'}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-mono text-slate-500 shrink-0">
                {employee.onLeave ? 'Standby' : 'Animated'}
              </span>
            </div>

            {/* Active / Completed Continuous LinkedIn Extraction Jobs for this member */}
            {(snapshot.linkedinJobs || []).filter((j) =>
              isBossProfile ? true : j.assignedToId === employee.id
            ).length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Continuous LinkedIn Excel Jobs</span>
                </div>
                {(snapshot.linkedinJobs || [])
                  .filter((j) => (isBossProfile ? true : j.assignedToId === employee.id))
                  .slice(0, 3)
                  .map((job) => (
                    <div
                      key={job.id}
                      className="p-2.5 rounded-md border border-slate-200 bg-white flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">
                          {job.targetQuery}{' '}
                          <span className="font-mono text-[11px] text-slate-400">
                            · {job.dataType}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          <span
                            className={
                              job.status === 'Running'
                                ? 'text-blue-700 font-semibold'
                                : job.status === 'Completed'
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-amber-700 font-semibold'
                            }
                          >
                            {job.status}
                          </span>{' '}
                          · {job.records.length} rows · {job.durationMinutes}m window
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => api.downloadLinkedInExport(job.id, 'xlsx')}
                        className="h-7 px-2.5 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-medium inline-flex items-center gap-1 shrink-0"
                      >
                        <Download className="w-3 h-3" />
                        <span>.xlsx</span>
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </section>

          {/* 2. Work Done vs Remaining Progress */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>
                  {isBossProfile
                    ? 'Company-Wide Work Done vs Remaining'
                    : 'Work Done vs Remaining Progress'}
                </span>
              </h4>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                {workStats.pct}% complete
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-md border border-slate-200 bg-white">
                <div className="text-[11px] text-slate-500">Work Done</div>
                <div className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                  {formatHours(workStats.totalWorked)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {workStats.completedCount} done tasks
                </div>
              </div>
              <div className="p-3 rounded-md border border-slate-200 bg-white">
                <div className="text-[11px] text-slate-500">Remaining Work</div>
                <div
                  className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                    workStats.totalRemaining === 0 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {formatHours(workStats.totalRemaining)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {workStats.remainingCount} open tasks
                </div>
              </div>
              <div className="p-3 rounded-md border border-slate-200 bg-white">
                <div className="text-[11px] text-slate-500">Total Allocated</div>
                <div className="mt-1 font-mono text-lg font-semibold text-slate-800 tabular-nums">
                  {formatHours(workStats.totalEstimated)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {assignedTasks.length} total tasks
                </div>
              </div>
            </div>

            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  workStats.pct >= 100 ? 'bg-emerald-600' : 'bg-blue-600'
                }`}
                style={{ width: `${workStats.pct}%` }}
              />
            </div>
          </section>

          {/* 3. Assigned Tasks List with Per-Task Done/Remaining & Live Logging */}
          <section className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900">
                {isBossProfile
                  ? `All Company Tasks (${assignedTasks.length})`
                  : `What ${employee.name.split(' ')[0]} Works On (${assignedTasks.length})`}
              </h4>
              <span className="text-xs text-slate-500">Log hours live to update remaining</span>
            </div>

            {assignedTasks.length === 0 ? (
              <p className="text-xs text-slate-500">No tasks currently assigned.</p>
            ) : (
              <div className="space-y-3">
                {assignedTasks.map((t) => {
                  const est = t.estimatedHours ?? 12;
                  const used = t.hoursWorked ?? 0;
                  const left = Math.max(0, Math.round((est - used) * 10) / 10);
                  const pct = est > 0 ? Math.min(100, Math.round((used / est) * 100)) : 0;
                  const taskProject = snapshot.projects.find((p) => p.id === t.projectId);
                  const assignee = snapshot.employees.find((e) => e.id === t.assignedToId);
                  const isDone = t.status === 'Completed' || t.status === 'Verified';

                  return (
                    <div
                      key={t.id}
                      className="p-3.5 rounded-md border border-slate-200 bg-white space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-slate-500">
                          {t.code}
                          {taskProject ? ` · ${taskProject.code}` : ''}
                          {isBossProfile && assignee ? ` · ${assignee.name}` : ''} · Due{' '}
                          {t.deadline}
                        </span>
                        <span
                          className={`font-medium ${
                            isDone
                              ? 'text-emerald-700'
                              : t.status === 'Waiting for Approval' ||
                                  t.status === 'Under Review' ||
                                  t.status === 'Submitted'
                                ? 'text-amber-700'
                                : 'text-blue-700'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>

                      <div>
                        <div className="text-sm font-medium text-slate-900">{t.title}</div>
                        <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                          {t.description}
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                          <span className="text-slate-700">
                            Done: <strong>{formatHours(used)}</strong> · Remaining:{' '}
                            <strong className={left === 0 ? 'text-emerald-700' : 'text-amber-700'}>
                              {formatHours(left)}
                            </strong>{' '}
                            / {formatHours(est)} ({pct}%)
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAction(async () => {
                                  const res = await api.logTaskHours(t.id, 1);
                                  onSnapshotUpdate(res.snapshot);
                                })
                              }
                              className="px-2 py-0.5 rounded border border-slate-300 hover:bg-slate-50 text-[11px] font-sans font-medium text-slate-700 inline-flex items-center gap-0.5"
                            >
                              <Plus className="w-3 h-3" />
                              <span>1h</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAction(async () => {
                                  const res = await api.logTaskHours(t.id, 2);
                                  onSnapshotUpdate(res.snapshot);
                                })
                              }
                              className="px-2 py-0.5 rounded border border-slate-300 hover:bg-slate-50 text-[11px] font-sans font-medium text-slate-700 inline-flex items-center gap-0.5"
                            >
                              <Plus className="w-3 h-3" />
                              <span>2h</span>
                            </button>
                            {!isDone && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runAction(async () => {
                                    const res = await api.updateTaskStatus(t.id, {
                                      status: 'Completed',
                                      note: 'Marked completed from member detail panel.',
                                    });
                                    onSnapshotUpdate(res.snapshot);
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-sans font-medium text-emerald-800 inline-flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Done</span>
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 100 || isDone ? 'bg-emerald-600' : 'bg-blue-600'
                            }`}
                            style={{ width: `${isDone ? 100 : pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Co-Workers / Reporting Team */}
          <section className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500" />
                <span>
                  {isBossProfile
                    ? `Company Staff (${projectCoWorkers.length} members)`
                    : `Project Co-Workers (${projectCoWorkers.length} other ${
                        projectCoWorkers.length === 1 ? 'member' : 'members'
                      })`}
                </span>
              </h4>
              {primaryProject && !isBossProfile && (
                <span className="text-xs font-mono text-slate-500">{primaryProject.code}</span>
              )}
            </div>

            {projectCoWorkers.length === 0 ? (
              <p className="text-xs text-slate-500">No additional co-workers assigned yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md max-h-60 overflow-y-auto">
                {projectCoWorkers.map((peer) => {
                  const peerTasks = snapshot.tasks.filter((t) => t.assignedToId === peer.id);
                  const peerUsed = peerTasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);
                  const peerEst = peerTasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
                  const peerRem = Math.max(0, Math.round((peerEst - peerUsed) * 10) / 10);

                  return (
                    <button
                      key={peer.id}
                      type="button"
                      onClick={() => onSelectEmployee(peer.id)}
                      className="w-full px-3 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar
                          name={peer.name}
                          avatarUrl={peer.avatarUrl}
                          size="xs"
                          tone={
                            peer.roleLevel === 'MANAGER' || peer.roleLevel === 'PROJECT_MANAGER'
                              ? 'blue'
                              : 'slate'
                          }
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {peer.name}{' '}
                            <span className="font-mono font-normal text-slate-400">{peer.id}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {formatRoleLabel(peer.roleLevel)} · {peer.title}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                          {formatHours(peerUsed)} / {formatHours(peerRem)} left
                        </div>
                        <div
                          className={`text-[11px] font-medium ${
                            peer.onLeave
                              ? 'text-amber-700'
                              : peer.presence === 'ONLINE'
                                ? 'text-emerald-700'
                                : 'text-slate-400'
                          }`}
                        >
                          {peer.onLeave
                            ? 'Leave'
                            : peer.presence === 'ONLINE'
                              ? 'Online'
                              : 'Offline'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 5. Quick Primary Actions (for non-Boss members) */}
          {!isBossProfile && (
            <div className="flex items-center gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  onOpenDirectChat(employee.id);
                  onClose();
                }}
                className="flex-1 h-10 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Open Direct Chat</span>
              </button>
              {isOwner && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const res = await api.resetPassword(employee.id);
                      setTempPassword(res.tempPassword);
                      onSnapshotUpdate(res.snapshot);
                    })
                  }
                  className="h-10 px-4 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Reset Password</span>
                </button>
              )}
            </div>
          )}

          {/* 6. Account & Presence Metadata */}
          <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-200 text-sm">
            <div>
              <div className="text-xs text-slate-500">Login Status</div>
              <div
                className={`mt-1 font-medium ${
                  employee.presence === 'ONLINE'
                    ? 'text-emerald-700'
                    : employee.presence === 'NEVER_LOGGED_IN'
                      ? 'text-amber-700'
                      : 'text-slate-700'
                }`}
              >
                {employee.presence === 'ONLINE'
                  ? 'Online Now'
                  : employee.presence === 'NEVER_LOGGED_IN'
                    ? 'Never Logged In'
                    : 'Offline'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Last Login</div>
              <div className="mt-1 font-mono text-xs text-slate-800 tabular-nums">
                {formatRelativeTime(employee.lastLoginAt)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Leave / Availability</div>
              <div
                className={`mt-1 font-medium ${employee.onLeave ? 'text-amber-700' : 'text-slate-800'}`}
              >
                {employee.onLeave ? `On Leave (${employee.leaveReason || 'Approved'})` : 'Active Duty'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Worker Mode</div>
              <div className="mt-1 text-slate-800">
                {employee.workerKind === 'HUMAN'
                  ? 'Human Account'
                  : employee.agentPaused
                    ? 'AI Agent Paused'
                    : employee.agentModel}
              </div>
            </div>
          </div>

          {/* Skills & Role Scope */}
          <div>
            <h4 className="text-xs font-semibold text-slate-500">Skills & Role Scope</h4>
            <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{employee.agentPersona}</p>
            <p className="mt-2 text-xs text-slate-500">{employee.skills.join(' · ')}</p>
          </div>

          {/* Team Transfer Control (only when >1 team exists) */}
          {!isBossProfile &&
            canManage &&
            snapshot.teams.length > 1 &&
            employee.roleLevel !== 'CEO' &&
            employee.roleLevel !== 'MANAGER' && (
              <div className="pt-4 border-t border-slate-200">
                <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-slate-500" />
                  <span>Transfer to Another Team</span>
                </h4>
                <div className="mt-3 flex items-center gap-2">
                  <select
                    value={targetTeamId}
                    onChange={(e) => setTargetTeamId(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                  >
                    {snapshot.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || targetTeamId === employee.teamId}
                    onClick={() =>
                      runAction(async () => {
                        const res = await api.transferEmployee(employee.id, targetTeamId);
                        onSnapshotUpdate(res.snapshot);
                        setFeedback(`Transferred ${employee.name} successfully.`);
                      })
                    }
                    className="h-10 px-4 rounded-md bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-medium whitespace-nowrap"
                  >
                    Transfer
                  </button>
                </div>
              </div>
            )}

          {/* Administrative Controls */}
          {!isBossProfile && canManage && (
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-900">Account & Agent Controls</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const res = await api.updateEmployee(employee.id, {
                        onLeave: !employee.onLeave,
                        leaveReason: employee.onLeave ? '' : 'Scheduled leave by Boss',
                      });
                      onSnapshotUpdate(res.snapshot);
                      setFeedback(
                        employee.onLeave
                          ? `${employee.name} returned to active duty.`
                          : `${employee.name} placed on leave.`
                      );
                    })
                  }
                  className="h-10 px-3 rounded-md border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <CalendarOff className="w-4 h-4" />
                  <span>{employee.onLeave ? 'End Leave' : 'Place on Leave'}</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const res = await api.updateEmployee(employee.id, {
                        agentPaused: !employee.agentPaused,
                      });
                      onSnapshotUpdate(res.snapshot);
                      setFeedback(
                        employee.agentPaused
                          ? `Resumed AI Agent for ${employee.name}.`
                          : `Paused AI Agent for ${employee.name}.`
                      );
                    })
                  }
                  className="h-10 px-3 rounded-md border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {employee.agentPaused ? (
                    <>
                      <PlayCircle className="w-4 h-4 text-emerald-600" />
                      <span>Resume AI Agent</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-4 h-4 text-amber-600" />
                      <span>Stop AI Agent</span>
                    </>
                  )}
                </button>

                {isOwner && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(async () => {
                        const res = await api.updateEmployee(employee.id, {
                          accountDisabled: !employee.accountDisabled,
                        });
                        onSnapshotUpdate(res.snapshot);
                        setFeedback(
                          employee.accountDisabled
                            ? `Re-enabled login access for ${employee.name}.`
                            : `Disabled login account for ${employee.name}.`
                        );
                      })
                    }
                    className={`sm:col-span-2 h-10 px-3 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                      employee.accountDisabled
                        ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                        : 'border-rose-300 text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    {employee.accountDisabled ? (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Enable Login Account</span>
                      </>
                    ) : (
                      <>
                        <ShieldBan className="w-4 h-4" />
                        <span>Disable Login Account</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Login History */}
          <div className="pt-4 border-t border-slate-200">
            <h4 className="text-sm font-semibold text-slate-900">Recent Login Activity</h4>
            {loginHistory.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No login sessions recorded yet.</p>
            ) : (
              <div className="mt-2 divide-y divide-slate-100">
                {loginHistory.map((log) => (
                  <div key={log.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <span
                        className={
                          log.event === 'LOGIN_FAILED'
                            ? 'text-rose-700 font-medium'
                            : log.event === 'LOGIN_SUCCESS'
                              ? 'text-emerald-700 font-medium'
                              : 'text-slate-600'
                        }
                      >
                        {log.event.replace('_', ' ')}
                      </span>
                      <span className="text-slate-400"> · {log.device}</span>
                    </div>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {formatRelativeTime(log.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
