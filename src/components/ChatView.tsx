import { FormEvent, useMemo, useState } from 'react';
import {
  CheckSquare,
  Hash,
  MessageSquarePlus,
  Paperclip,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import { api, formatTimeShort } from '../api';
import type { CompanySnapshot } from '../types';
import { Avatar } from './Avatar';

interface ChatViewProps {
  snapshot: CompanySnapshot;
  initialConversationId?: string | null;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onSelectEmployee: (employeeId: string) => void;
}

export function ChatView({
  snapshot,
  initialConversationId,
  onSnapshotUpdate,
  onSelectEmployee,
}: ChatViewProps) {
  const [selectedConvId, setSelectedConvId] = useState<string>(
    initialConversationId && snapshot.conversations.some((c) => c.id === initialConversationId)
      ? initialConversationId
      : 'CONV-DM-E001'
  );
  const [msgText, setMsgText] = useState('');
  const [attachment, setAttachment] = useState('');
  const [showAttachInput, setShowAttachInput] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [taskCreatedNotice, setTaskCreatedNotice] = useState<string | null>(null);

  // Start DM / Create Private Group modals
  const [showDmPicker, setShowDmPicker] = useState(false);
  const [dmSearch, setDmSearch] = useState('');
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);

  const activeConv =
    snapshot.conversations.find((c) => c.id === selectedConvId) ?? snapshot.conversations[0];

  const activeMessages = useMemo(() => {
    const list = snapshot.messages.filter((m) => m.conversationId === activeConv?.id);
    if (!msgSearch.trim()) return list;
    const q = msgSearch.trim().toLowerCase();
    return list.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        (m.attachmentName?.toLowerCase().includes(q) ?? false)
    );
  }, [snapshot.messages, activeConv?.id, msgSearch]);

  const companyGroups = snapshot.conversations.filter((c) =>
    ['MAIN_COMPANY', 'MANAGEMENT', 'PROJECT_MANAGERS', 'PRIVATE_GROUP'].includes(c.type)
  );
  const teamChambers = snapshot.conversations.filter((c) => c.type === 'TEAM_CHAMBER');
  const directChats = snapshot.conversations.filter((c) => c.type === 'DIRECT');

  const dmOtherEmployee =
    activeConv?.type === 'DIRECT'
      ? snapshot.employees.find(
          (e) =>
            activeConv.memberIds.includes(e.id) && e.id !== snapshot.currentUser.id
        )
      : undefined;

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!activeConv || !msgText.trim()) return;
    setSending(true);
    setChatError(null);
    const content = msgText.trim();
    const attach = attachment.trim() || undefined;
    setMsgText('');
    setAttachment('');
    setShowAttachInput(false);
    try {
      const res = await api.sendMessage(activeConv.id, content, attach, true);
      onSnapshotUpdate(res.snapshot);
      if (res.aiReplyError) setChatError(res.aiReplyError);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleStartDm(employeeId: string) {
    try {
      const res = await api.ensureDirectChat(employeeId);
      onSnapshotUpdate(res.snapshot);
      setSelectedConvId(res.conversation.id);
      setShowDmPicker(false);
      setDmSearch('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to open direct chat.');
    }
  }

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    if (!groupName.trim() || groupMembers.length === 0) return;
    try {
      const res = await api.createPrivateGroup(groupName, groupMembers);
      onSnapshotUpdate(res.snapshot);
      setSelectedConvId(res.conversation.id);
      setGroupName('');
      setGroupMembers([]);
      setShowGroupModal(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to create group.');
    }
  }

  async function handleConvertMessageToTask(content: string, senderId: string) {
    const assigneeId =
      dmOtherEmployee?.id ??
      (senderId !== 'OWNER' ? senderId : 'E001');
    try {
      const res = await api.createTask({
        title: content.slice(0, 72),
        description: `Created from chat (${activeConv?.name}): ${content}`,
        assignedToId: assigneeId,
        priority: 'Medium',
      });
      onSnapshotUpdate(res.snapshot);
      setTaskCreatedNotice(`Task created and assigned to ${assigneeId}.`);
      setTimeout(() => setTaskCreatedNotice(null), 4000);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not create task.');
    }
  }

  const dmCandidates = snapshot.employees.filter((e) => {
    if (e.id === snapshot.currentUser.id) return false;
    if (!dmSearch.trim()) return true;
    const q = dmSearch.trim().toLowerCase();
    return `${e.id} ${e.name} ${e.title} ${e.username}`.toLowerCase().includes(q);
  });

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[640px] max-h-[calc(100vh-160px)]">
      {/* Left Channel & Direct Message Rail */}
      <aside className="lg:col-span-4 xl:col-span-3 border-r border-slate-200 flex flex-col overflow-hidden bg-slate-50/60">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Company Communications
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowDmPicker(true)}
              title={`Direct message any of ${snapshot.employees.length} team members`}
              className="p-1.5 rounded-md text-slate-600 hover:text-blue-600 hover:bg-slate-100"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowGroupModal(true)}
              title="Create private group"
              className="p-1.5 rounded-md text-slate-600 hover:text-blue-600 hover:bg-slate-100"
            >
              <Users className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          {/* Core Company Groups */}
          <div>
            <div className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500">
              Company & Leadership Groups
            </div>
            <div className="space-y-0.5">
              {companyGroups.map((conv) => {
                const active = conv.id === activeConv?.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedConvId(conv.id)}
                    className={`w-full px-2.5 py-2 rounded-md text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                      active
                        ? 'bg-blue-600 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Hash className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      <span className="truncate">{conv.name}</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums shrink-0 ${
                        active ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {conv.memberIds.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct Messages */}
          <div>
            <div className="px-2 mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500">Direct Messages</span>
              <button
                type="button"
                onClick={() => setShowDmPicker(true)}
                className="text-[11px] font-medium text-blue-600 hover:underline"
              >
                + Any Employee
              </button>
            </div>
            <div className="space-y-0.5">
              {directChats.map((conv) => {
                const otherId = conv.memberIds.find((id) => id !== snapshot.currentUser.id);
                const emp = snapshot.employees.find((e) => e.id === otherId);
                const active = conv.id === activeConv?.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedConvId(conv.id)}
                    className={`w-full px-2.5 py-2 rounded-md text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                      active
                        ? 'bg-blue-600 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                  >
                    <span className="truncate">
                      {emp ? `${emp.name}` : conv.name}{' '}
                      {emp && (
                        <span className={active ? 'text-blue-200 font-mono' : 'text-slate-400 font-mono'}>
                          {emp.id}
                        </span>
                      )}
                    </span>
                    {emp && (
                      <span
                        className={`text-[10px] shrink-0 ${
                          active
                            ? 'text-blue-100'
                            : emp.presence === 'ONLINE'
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {emp.presence === 'ONLINE' ? 'Online' : 'Offline'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 10 Team Chambers */}
          <div>
            <div className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500">
              Team Chambers ({teamChambers.length})
            </div>
            <div className="space-y-0.5">
              {teamChambers.map((conv) => {
                const active = conv.id === activeConv?.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedConvId(conv.id)}
                    className={`w-full px-2.5 py-2 rounded-md text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                      active
                        ? 'bg-blue-600 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-200/60'
                    }`}
                  >
                    <span className="truncate">{conv.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Right Active Thread */}
      <div className="lg:col-span-8 xl:col-span-9 flex flex-col overflow-hidden">
        {activeConv && (
          <>
            {/* Thread Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {dmOtherEmployee && (
                  <Avatar
                    name={dmOtherEmployee.name}
                    avatarUrl={dmOtherEmployee.avatarUrl}
                    size="sm"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900 truncate">
                      {dmOtherEmployee ? dmOtherEmployee.name : activeConv.name}
                    </h3>
                    {dmOtherEmployee && (
                      <button
                        type="button"
                        onClick={() => onSelectEmployee(dmOtherEmployee.id)}
                        className="text-xs font-mono text-blue-600 hover:underline"
                      >
                        {dmOtherEmployee.id}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {dmOtherEmployee
                      ? `${dmOtherEmployee.title} · ${
                          dmOtherEmployee.onLeave
                            ? 'On Leave'
                            : dmOtherEmployee.presence === 'ONLINE'
                              ? 'Online'
                              : 'Offline'
                        }`
                      : activeConv.description}
                  </p>
                </div>
              </div>

              <div className="relative w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={msgSearch}
                  onChange={(e) => setMsgSearch(e.target.value)}
                  placeholder="Search messages..."
                  className="w-full h-8 pl-8 pr-2.5 rounded-md border border-slate-200 text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {taskCreatedNotice && (
              <div className="px-5 py-2 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-800">
                {taskCreatedNotice}
              </div>
            )}

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/40">
              {activeMessages.length === 0 ? (
                <div className="py-16 text-center text-sm text-slate-500">
                  No messages yet in {activeConv.name}. Type below to start a live conversation.
                </div>
              ) : (
                activeMessages.map((msg) => {
                  const mine = msg.senderId === snapshot.currentUser.id;
                  return (
                    <div
                      key={msg.id}
                      className={`max-w-2xl p-4 rounded-lg border text-sm ${
                        mine
                          ? 'ml-auto bg-blue-50/70 border-blue-200'
                          : 'mr-auto bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-xs">
                        <div className="font-semibold text-slate-900">
                          {msg.senderName}{' '}
                          <span className="font-normal text-slate-500">· {msg.senderTitle}</span>
                        </div>
                        <span className="font-mono text-slate-400 tabular-nums shrink-0">
                          {formatTimeShort(msg.createdAt)}
                        </span>
                      </div>

                      <p className="mt-2 text-slate-800 leading-relaxed whitespace-pre-line">
                        {msg.content}
                      </p>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                        <div className="flex items-center gap-3">
                          {msg.attachmentName && (
                            <span className="font-mono text-slate-700 inline-flex items-center gap-1">
                              <Paperclip className="w-3 h-3" />
                              {msg.attachmentName}
                            </span>
                          )}
                          {msg.linkedTaskId && (
                            <span className="font-mono text-blue-700">
                              Linked {msg.linkedTaskId}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleConvertMessageToTask(msg.content, msg.senderId)}
                          className="text-[11px] font-medium text-slate-500 hover:text-blue-600 inline-flex items-center gap-1"
                        >
                          <CheckSquare className="w-3 h-3" />
                          <span>Create Task</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {chatError && (
              <div className="px-5 py-2 bg-rose-50 border-t border-rose-200 text-xs text-rose-700">
                {chatError}
              </div>
            )}

            {/* Message Input */}
            <form onSubmit={handleSend} className="p-4 border-t border-slate-200 bg-white space-y-2">
              {showAttachInput && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={attachment}
                    onChange={(e) => setAttachment(e.target.value)}
                    placeholder="Attach deliverable filename (e.g. Q4_Companies.xlsx or TestPlan.pdf)"
                    className="flex-1 h-8 px-3 rounded-md border border-slate-200 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setAttachment('');
                      setShowAttachInput(false);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-700"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAttachInput((v) => !v)}
                  title="Attach file reference"
                  className="h-10 w-10 rounded-md border border-slate-300 hover:bg-slate-50 text-slate-600 flex items-center justify-center shrink-0"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder={`Message ${dmOtherEmployee ? dmOtherEmployee.name : activeConv.name} (English or Hinglish)...`}
                  className="flex-1 h-10 px-3.5 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={sending || !msgText.trim()}
                  className="h-10 px-4 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>{sending ? 'Replying...' : 'Send'}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Direct Message Any of 50 Employees Modal */}
      {showDmPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Start Direct Chat (All {snapshot.employees.length} Employees)
              </h3>
              <button
                type="button"
                onClick={() => setShowDmPicker(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={dmSearch}
              onChange={(e) => setDmSearch(e.target.value)}
              placeholder="Search by ID (E001–E007), name, or role..."
              className="mt-3 w-full h-9 px-3 rounded-md border border-slate-300 text-sm"
              autoFocus
            />
            <div className="mt-3 divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {dmCandidates.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => handleStartDm(emp.id)}
                  className="w-full py-2.5 px-2 flex items-center justify-between text-left hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={emp.name} avatarUrl={emp.avatarUrl} size="xs" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {emp.name}{' '}
                        <span className="font-mono text-xs text-slate-400">{emp.id}</span>
                      </div>
                      <div className="text-xs text-slate-500 truncate">{emp.title}</div>
                    </div>
                  </div>
                  <span
                    className={`text-xs shrink-0 ${
                      emp.presence === 'ONLINE' ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {emp.presence === 'ONLINE' ? 'Online' : 'Offline'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Private Group Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Create Private Group
              </h3>
              <button
                type="button"
                onClick={() => setShowGroupModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateGroup} className="mt-3 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Group Name</label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. HRMS Launch Taskforce"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Select Members ({groupMembers.length} selected)
                </label>
                <div className="border border-slate-200 rounded-md max-h-48 overflow-y-auto divide-y divide-slate-100">
                  {snapshot.employees.map((emp) => {
                    const checked = groupMembers.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setGroupMembers((prev) =>
                              checked ? prev.filter((id) => id !== emp.id) : [...prev, emp.id]
                            )
                          }
                        />
                        <span className="font-mono text-slate-500">{emp.id}</span>
                        <span className="font-medium text-slate-900">{emp.name}</span>
                        <span className="text-slate-400 truncate">— {emp.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGroupModal(false)}
                  className="h-9 px-3.5 rounded-md border border-slate-300 text-xs text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!groupName.trim() || groupMembers.length === 0}
                  className="h-9 px-4 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-medium"
                >
                  Create Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
