import { FormEvent, useState } from 'react';
import { CalendarOff, CheckCircle2, FileText, MessageSquare, Send } from 'lucide-react';
import { api, formatTimeShort } from '../api';
import type { CompanySnapshot } from '../types';
import { Avatar } from './Avatar';

interface TeamChambersViewProps {
  snapshot: CompanySnapshot;
  initialTeamId?: string;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onSelectEmployee: (employeeId: string) => void;
  onOpenDirectChat: (employeeId: string) => void;
}

export function TeamChambersView({
  snapshot,
  initialTeamId,
  onSnapshotUpdate,
  onSelectEmployee,
  onOpenDirectChat,
}: TeamChambersViewProps) {
  const [selectedTeamId, setSelectedTeamId] = useState(
    initialTeamId && snapshot.teams.some((t) => t.id === initialTeamId)
      ? initialTeamId
      : snapshot.teams[0]?.id ?? 'TEAM-01'
  );
  const [messageInput, setMessageInput] = useState('');
  const [sending, setSending] = useState(false);
  const [holidayBusy, setHolidayBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const canManage =
    snapshot.currentUser.roleLevel === 'OWNER' ||
    snapshot.currentUser.roleLevel === 'CEO' ||
    snapshot.currentUser.roleLevel === 'MANAGER';

  const team = snapshot.teams.find((t) => t.id === selectedTeamId) ?? snapshot.teams[0];
  const dept = snapshot.departments.find((d) => d.id === team?.departmentId);
  const pm = snapshot.employees.find((e) => e.id === team?.pmId);
  const members = snapshot.employees
    .filter((e) => e.teamId === team?.id)
    .sort((a, b) => (a.id === team?.leaderId ? -1 : b.id === team?.leaderId ? 1 : a.id.localeCompare(b.id)));
  const teamTasks = snapshot.tasks.filter((t) => t.teamId === team?.id);
  const chamberConv = snapshot.conversations.find(
    (c) => c.type === 'TEAM_CHAMBER' && c.teamId === team?.id
  );
  const chamberMessages = snapshot.messages.filter(
    (m) => m.conversationId === chamberConv?.id
  );

  async function handleToggleHoliday() {
    if (!team) return;
    setHolidayBusy(true);
    try {
      const nextState = !team.onHoliday;
      const res = await api.toggleTeamHoliday(
        team.id,
        nextState,
        nextState ? 'Team holiday declared by Owner' : undefined
      );
      onSnapshotUpdate(res.snapshot);
    } finally {
      setHolidayBusy(false);
    }
  }

  async function handleSendChamberMessage(e: FormEvent) {
    e.preventDefault();
    if (!chamberConv || !messageInput.trim()) return;
    setSending(true);
    setChatError(null);
    const text = messageInput.trim();
    setMessageInput('');
    try {
      const res = await api.sendMessage(chamberConv.id, text, undefined, true);
      onSnapshotUpdate(res.snapshot);
      if (res.aiReplyError) setChatError(res.aiReplyError);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send chamber message.');
    } finally {
      setSending(false);
    }
  }

  if (!team) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 10 Team Chamber Selector */}
      <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="font-display text-xs font-semibold text-slate-700">
            Team Chambers ({snapshot.teams.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {snapshot.teams.map((t) => {
            const active = t.id === team.id;
            const count = snapshot.employees.filter((e) => e.teamId === t.id).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTeamId(t.id)}
                className={`w-full px-4 py-3 text-left transition-colors ${
                  active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-medium truncate ${
                      active ? 'text-blue-700' : 'text-slate-900'
                    }`}
                  >
                    {t.name}
                  </span>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">{count}</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-500 flex items-center justify-between">
                  <span className="truncate">{t.aiAgentName}</span>
                  {t.onHoliday && (
                    <span className="text-amber-700 font-medium shrink-0 ml-2">Holiday</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Chamber Workspace */}
      <div className="lg:col-span-9 space-y-6">
        {/* Chamber Header */}
        <section className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">
                {dept?.name} · Overseen by PM {pm?.name ?? '—'} ({pm?.id}) · AI Agent:{' '}
                {team.aiAgentName}
              </div>
              <h2 className="mt-1 font-display text-xl font-semibold text-slate-900">
                {team.name} Chamber
              </h2>
              {team.onHoliday && (
                <p className="mt-1 text-xs font-medium text-amber-700">
                  Team is currently on holiday ({team.holidayReason || 'Declared by Owner'}). AI
                  delegation automatically routes around this team until returned to duty.
                </p>
              )}
            </div>

            {canManage && (
              <button
                type="button"
                disabled={holidayBusy}
                onClick={handleToggleHoliday}
                className={`h-9 px-4 rounded-md border text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                  team.onHoliday
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                {team.onHoliday ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Return Team to Duty</span>
                  </>
                ) : (
                  <>
                    <CalendarOff className="w-4 h-4" />
                    <span>Put Team on Holiday</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Members Roster Strip */}
          <div className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {members.map((emp) => {
              const isLeader = emp.id === team.leaderId;
              return (
                <div
                  key={emp.id}
                  className="p-3 rounded-md border border-slate-200 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onSelectEmployee(emp.id)}
                    className="flex items-center gap-3 text-left min-w-0"
                  >
                    <Avatar
                      name={emp.name}
                      avatarUrl={emp.avatarUrl}
                      size="sm"
                      tone={isLeader ? 'blue' : 'slate'}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {emp.name}{' '}
                        <span className="font-mono text-xs text-slate-400">({emp.id})</span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {isLeader ? 'Team Leader · ' : ''}
                        {emp.title}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDirectChat(emp.id)}
                    className="p-2 text-slate-500 hover:text-blue-600 rounded-md hover:bg-slate-50 shrink-0"
                    title={`Direct chat with ${emp.name}`}
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Chamber Tasks + Shared Files + Live Group Chat */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Team Group Chat */}
          <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg flex flex-col h-[420px]">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Chamber Group Chat
                </h3>
                <p className="text-xs text-slate-500">
                  Messages here are answered live by the Team Leader AI
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {chamberMessages.length} msgs
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {chamberMessages.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No messages in {team.name} Chamber yet. Send an instruction or check-in below.
                </div>
              ) : (
                chamberMessages.map((msg) => {
                  const mine = msg.senderId === snapshot.currentUser.id;
                  return (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-md border text-sm ${
                        mine
                          ? 'bg-blue-50/70 border-blue-200 ml-8'
                          : 'bg-slate-50 border-slate-200 mr-8'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900">
                          {msg.senderName}{' '}
                          <span className="font-normal text-slate-500">· {msg.senderTitle}</span>
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {formatTimeShort(msg.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-slate-800 leading-relaxed whitespace-pre-line">
                        {msg.content}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {chatError && (
              <div className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-xs text-rose-700">
                {chatError}
              </div>
            )}

            <form
              onSubmit={handleSendChamberMessage}
              className="p-3 border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder={`Message ${team.name} team...`}
                className="flex-1 h-10 px-3 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={sending || !messageInput.trim()}
                className="h-10 px-4 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Sending...' : 'Send'}</span>
              </button>
            </form>
          </section>

          {/* Chamber Tasks & Shared Files */}
          <div className="xl:col-span-5 space-y-6">
            <section className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="font-display text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
                Chamber Tasks ({teamTasks.length})
              </h3>
              {teamTasks.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No tasks assigned to this team yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {teamTasks.map((t) => {
                    const assignee = snapshot.employees.find((e) => e.id === t.assignedToId);
                    return (
                      <div key={t.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-slate-500">{t.code}</span>
                          <span className="font-medium text-slate-700">{t.status}</span>
                        </div>
                        <div className="text-sm font-medium text-slate-900">{t.title}</div>
                        <div className="text-xs text-slate-500">
                          Owner: {assignee?.name ?? t.assignedToId} · Due {t.deadline}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="font-display text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
                Shared Chamber Deliverables ({team.sharedFiles.length})
              </h3>
              <div className="divide-y divide-slate-100">
                {team.sharedFiles.map((file) => (
                  <div key={file.id} className="py-3 space-y-1">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                      <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate font-mono text-xs">{file.name}</span>
                    </div>
                    <p className="text-xs text-slate-600">{file.summary}</p>
                    <div className="text-[11px] text-slate-400">
                      {file.fileType} · Uploaded by {file.uploadedByName}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
