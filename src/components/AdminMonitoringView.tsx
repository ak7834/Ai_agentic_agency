import { useState } from 'react';
import { CalendarOff, CheckCircle2, Search } from 'lucide-react';
import { api, formatRelativeTime } from '../api';
import type { CompanySnapshot } from '../types';

interface AdminMonitoringViewProps {
  snapshot: CompanySnapshot;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onSelectEmployee: (employeeId: string) => void;
}

export function AdminMonitoringView({
  snapshot,
  onSnapshotUpdate,
  onSelectEmployee,
}: AdminMonitoringViewProps) {
  const [subTab, setSubTab] = useState<'logins' | 'holidays' | 'audit'>('logins');
  const [presenceFilter, setPresenceFilter] = useState<string>('ALL');
  const [auditSearch, setAuditSearch] = useState('');

  const canManage =
    snapshot.currentUser.roleLevel === 'OWNER' ||
    snapshot.currentUser.roleLevel === 'CEO' ||
    snapshot.currentUser.roleLevel === 'MANAGER';

  const online = snapshot.employees.filter((e) => e.presence === 'ONLINE').length;
  const offline = snapshot.employees.filter((e) => e.presence === 'OFFLINE').length;
  const never = snapshot.employees.filter((e) => e.presence === 'NEVER_LOGGED_IN').length;

  const filteredEmployees = snapshot.employees.filter((e) => {
    if (presenceFilter === 'ALL') return true;
    return e.presence === presenceFilter;
  });

  const filteredAudit = snapshot.auditLogs.filter((log) => {
    if (!auditSearch.trim()) return true;
    const q = auditSearch.trim().toLowerCase();
    return `${log.actorName} ${log.category} ${log.action} ${log.target}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('logins')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'logins'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Login Monitoring ({online} Online · {never} Never Logged In)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('holidays')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'holidays'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Team Holidays & Leave Control
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'audit'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Security Audit Logs ({snapshot.auditLogs.length})
          </button>
        </div>
      </div>

      {/* TAB 1: Login Monitoring */}
      {subTab === 'logins' && (
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setPresenceFilter(presenceFilter === 'ONLINE' ? 'ALL' : 'ONLINE')}
              className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300"
            >
              <div className="text-xs text-slate-500">Online Right Now</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {online}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setPresenceFilter(presenceFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
              className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300"
            >
              <div className="text-xs text-slate-500">Signed Out / Offline</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {offline}
              </div>
            </button>
            <button
              type="button"
              onClick={() =>
                setPresenceFilter(
                  presenceFilter === 'NEVER_LOGGED_IN' ? 'ALL' : 'NEVER_LOGGED_IN'
                )
              }
              className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300"
            >
              <div className="text-xs text-slate-500">Never Logged In Yet</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                {never}
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Employee Account Login Status Table */}
            <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Employee Session & Login Roster ({filteredEmployees.length})
                </h3>
                {presenceFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setPresenceFilter('ALL')}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Show All
                  </button>
                )}
              </div>
              <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">ID</th>
                      <th className="py-2.5 px-4">Account</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Last Login</th>
                      <th className="py-2.5 px-4">Device / Browser</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredEmployees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-500">{emp.id}</td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => onSelectEmployee(emp.id)}
                            className="font-medium text-slate-900 hover:text-blue-600"
                          >
                            {emp.name}
                          </button>{' '}
                          <span className="font-mono text-slate-400">@{emp.username}</span>
                        </td>
                        <td className="py-2.5 px-4 font-medium whitespace-nowrap">
                          {emp.presence === 'ONLINE' ? (
                            <span className="text-emerald-700">Online</span>
                          ) : emp.presence === 'NEVER_LOGGED_IN' ? (
                            <span className="text-amber-700">Never Logged In</span>
                          ) : (
                            <span className="text-slate-500">Offline</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatRelativeTime(emp.lastLoginAt)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                          {emp.lastDevice ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Authentication Event Stream */}
            <section className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Authentication Event Log
                </h3>
              </div>
              <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
                {snapshot.loginLogs.map((log) => (
                  <div key={log.id} className="p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold ${
                          log.event === 'LOGIN_FAILED'
                            ? 'text-rose-700'
                            : log.event === 'LOGIN_SUCCESS'
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {log.event.replace('_', ' ')}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {formatRelativeTime(log.timestamp)}
                      </span>
                    </div>
                    <div className="text-slate-900 font-medium">
                      {log.name} <span className="font-mono text-slate-400">@{log.username}</span>
                    </div>
                    <div className="text-slate-500">
                      {log.device}
                      {log.reason ? ` · ${log.reason}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: Team Holidays & Leave Control */}
      {subTab === 'holidays' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Team Holiday & Leave Schedule Control
            </h3>
            <p className="text-xs text-slate-500">
              Place any entire team on holiday or return them to active duty in one click; AI
              orchestration respects leave status automatically
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {snapshot.teams.map((team) => {
              const members = snapshot.employees.filter((e) => e.teamId === team.id);
              const onLeaveCount = members.filter((m) => m.onLeave).length;
              return (
                <div
                  key={team.id}
                  className="px-6 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{team.name}</div>
                    <div className="text-xs text-slate-500">
                      {members.length} members · {onLeaveCount} currently on leave
                      {team.holidayReason ? ` · ${team.holidayReason}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span
                      className={`text-xs font-medium ${
                        team.onHoliday ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {team.onHoliday ? 'Team on Holiday' : 'Active Duty'}
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await api.toggleTeamHoliday(
                            team.id,
                            !team.onHoliday,
                            !team.onHoliday ? 'Declared holiday by Owner' : undefined
                          );
                          onSnapshotUpdate(res.snapshot);
                        }}
                        className="h-9 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {team.onHoliday ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                            <span>End Holiday</span>
                          </>
                        ) : (
                          <>
                            <CalendarOff className="w-3.5 h-3.5 text-amber-700" />
                            <span>Put Team on Holiday</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: Immutable Audit Logs */}
      {subTab === 'audit' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Immutable Security & Activity Audit Trail
            </h3>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter by actor, category, target..."
                className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-300 text-xs"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-6">Time</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-6 text-right">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredAudit.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-6 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {formatRelativeTime(log.timestamp)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {log.actorName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{log.category}</td>
                    <td className="py-2.5 px-4 text-slate-700">{log.action}</td>
                    <td className="py-2.5 px-6 text-right font-mono text-slate-500 whitespace-nowrap">
                      {log.target}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
