import { FormEvent, useState } from 'react';
import { MessageSquare, Plus, Search, UserCog, X } from 'lucide-react';
import { api, formatRelativeTime } from '../api';
import type { CompanySnapshot, RoleLevel } from '../types';
import { Avatar } from './Avatar';

interface EmployeeDirectoryViewProps {
  snapshot: CompanySnapshot;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onSelectEmployee: (employeeId: string) => void;
  onOpenDirectChat: (employeeId: string) => void;
}

export function EmployeeDirectoryView({
  snapshot,
  onSnapshotUpdate,
  onSelectEmployee,
  onOpenDirectChat,
}: EmployeeDirectoryViewProps) {
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);

  // Add Employee form state
  const [newName, setNewName] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newTeamId, setNewTeamId] = useState(snapshot.teams[0]?.id ?? 'TEAM-01');
  const [newRole, setNewRole] = useState<RoleLevel>('EMPLOYEE');
  const [newKind, setNewKind] = useState<'AI' | 'HUMAN'>('AI');
  const [newSkills, setNewSkills] = useState('');
  const [creating, setCreating] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<{
    id: string;
    username: string;
    tempPassword: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const isOwner = snapshot.currentUser.roleLevel === 'OWNER';
  const q = search.trim().toLowerCase();

  const filtered = snapshot.employees.filter((emp) => {
    if (q) {
      const hay = `${emp.id} ${emp.name} ${emp.username} ${emp.title} ${emp.skills.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (teamFilter === 'MANAGER' && emp.roleLevel !== 'MANAGER') return false;
    if (teamFilter === 'PROJECT_MANAGER' && emp.roleLevel !== 'PROJECT_MANAGER') return false;
    if (teamFilter === 'EMPLOYEE' && emp.roleLevel !== 'EMPLOYEE' && emp.roleLevel !== 'TEAM_LEADER')
      return false;
    if (statusFilter === 'ONLINE' && emp.presence !== 'ONLINE') return false;
    if (statusFilter === 'OFFLINE' && emp.presence !== 'OFFLINE') return false;
    if (statusFilter === 'NEVER' && emp.presence !== 'NEVER_LOGGED_IN') return false;
    if (statusFilter === 'LEAVE' && !emp.onLeave) return false;
    if (statusFilter === 'DISABLED' && !emp.accountDisabled) return false;
    return true;
  });

  async function handleCreateEmployee(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setCreating(true);
    try {
      const res = await api.addEmployee({
        name: newName,
        title: newTitle,
        teamId: newTeamId,
        roleLevel: newRole,
        workerKind: newKind,
        skills: newSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      onSnapshotUpdate(res.snapshot);
      setCreatedBanner({
        id: res.employee.id,
        username: res.employee.username,
        tempPassword: res.tempPassword,
      });
      setNewName('');
      setNewTitle('');
      setNewSkills('');
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add employee.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      {createdBanner && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-4 text-sm text-emerald-950">
          <div>
            <strong>New Account Provisioned:</strong>{' '}
            <span className="font-mono">{createdBanner.id}</span> · Username:{' '}
            <span className="font-mono font-semibold">{createdBanner.username}</span> · Temporary
            Password:{' '}
            <span className="font-mono font-semibold select-all">
              {createdBanner.tempPassword}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCreatedBanner(null)}
            className="text-xs font-medium text-emerald-800 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search members by ID, name, username, or skill..."
              className="w-full h-9 pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Staff ({snapshot.employees.length})</option>
            <option value="MANAGER">
              Managers ({snapshot.employees.filter((e) => e.roleLevel === 'MANAGER').length})
            </option>
            <option value="PROJECT_MANAGER">
              Project Managers ({snapshot.employees.filter((e) => e.roleLevel === 'PROJECT_MANAGER').length})
            </option>
            <option value="EMPLOYEE">
              Employees ({snapshot.employees.filter((e) => e.roleLevel === 'EMPLOYEE' || e.roleLevel === 'TEAM_LEADER').length})
            </option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Login States</option>
            <option value="ONLINE">Online Now</option>
            <option value="OFFLINE">Offline</option>
            <option value="NEVER">Never Logged In</option>
            <option value="LEAVE">On Leave</option>
            <option value="DISABLED">Disabled Accounts</option>
          </select>
        </div>

        {isOwner && (
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="h-9 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Employee</span>
          </button>
        )}
      </section>

      {/* High-Density Employee Directory Grid */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong className="font-mono text-slate-900">{filtered.length}</strong> of{' '}
            <strong className="font-mono text-slate-900">{snapshot.employees.length}</strong>{' '}
            employee accounts
          </span>
          <span>Click any row to open profile, transfer team, or reset password</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">ID</th>
                <th className="py-2.5 px-4">Employee</th>
                <th className="py-2.5 px-4">Username</th>
                <th className="py-2.5 px-4">Role Level</th>
                <th className="py-2.5 px-4">Work (Done / Left)</th>
                <th className="py-2.5 px-4">Login Status</th>
                <th className="py-2.5 px-4">Last Login</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    No members matched your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((emp) => {
                  const empTasks = snapshot.tasks.filter((t) => t.assignedToId === emp.id);
                  const used = empTasks.reduce((s, t) => s + (t.hoursWorked ?? 0), 0);
                  const est = empTasks.reduce((s, t) => s + (t.estimatedHours ?? 12), 0);
                  const rem = Math.max(0, Math.round((est - used) * 10) / 10);
                  const roleLabel =
                    emp.roleLevel === 'MANAGER'
                      ? 'Manager'
                      : emp.roleLevel === 'PROJECT_MANAGER'
                        ? 'Project Manager'
                        : 'Employee';
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {emp.id}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectEmployee(emp.id)}
                          className="flex items-center gap-2.5 text-left group"
                        >
                          <Avatar name={emp.name} avatarUrl={emp.avatarUrl} size="xs" />
                          <div>
                            <div className="font-medium text-slate-900 group-hover:text-blue-600">
                              {emp.name}
                            </div>
                            <div className="text-xs text-slate-500">{emp.title}</div>
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {emp.username}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {roleLabel} · {emp.workerKind}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className="text-emerald-700 font-medium">{used}h</span>
                        <span className="text-slate-400"> / </span>
                        <span className={rem === 0 ? 'text-emerald-700' : 'text-amber-700'}>
                          {rem}h left
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                        {emp.accountDisabled ? (
                          <span className="text-rose-700">Disabled</span>
                        ) : emp.onLeave ? (
                          <span className="text-amber-700">On Leave</span>
                        ) : emp.presence === 'ONLINE' ? (
                          <span className="text-emerald-700">Online</span>
                        ) : emp.presence === 'NEVER_LOGGED_IN' ? (
                          <span className="text-amber-700">Never Logged In</span>
                        ) : (
                          <span className="text-slate-500">Offline</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatRelativeTime(emp.lastLoginAt)}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenDirectChat(emp.id)}
                            className="text-xs font-medium text-slate-600 hover:text-blue-600 inline-flex items-center gap-1"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectEmployee(emp.id)}
                            className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                          >
                            <UserCog className="w-3.5 h-3.5" />
                            <span>Manage</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Employee Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Add New Employee Account
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEmployee} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Full Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Rohan Verma"
                  className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Job Title</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Senior Java Developer"
                  className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Team</label>
                  <select
                    value={newTeamId}
                    onChange={(e) => setNewTeamId(e.target.value)}
                    className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm bg-white"
                  >
                    {snapshot.teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Account Type
                  </label>
                  <select
                    value={newKind}
                    onChange={(e) => setNewKind(e.target.value as 'AI' | 'HUMAN')}
                    className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm bg-white"
                  >
                    <option value="AI">AI Employee</option>
                    <option value="HUMAN">Human Employee</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Role Level
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as RoleLevel)}
                  className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm bg-white"
                >
                  <option value="EMPLOYEE">Employee</option>
                  <option value="PROJECT_MANAGER">Project Manager</option>
                  <option value="MANAGER">Manager</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Skills (comma separated)
                </label>
                <input
                  type="text"
                  value={newSkills}
                  onChange={(e) => setNewSkills(e.target.value)}
                  placeholder="Spring Boot, MySQL, REST APIs"
                  className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm"
                />
              </div>

              {formError && (
                <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="h-10 px-4 rounded-md border border-slate-300 text-sm text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="h-10 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
                >
                  {creating ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
