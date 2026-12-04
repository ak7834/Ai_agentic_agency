import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { api, formatRelativeTime } from '../api';
import type { CommandRun, CompanySnapshot } from '../types';
import type { NavTab } from './DashboardView';

interface CommandCenterViewProps {
  snapshot: CompanySnapshot;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onNavigate: (tab: NavTab) => void;
  onSelectEmployee: (employeeId: string) => void;
}

const PRESET_COMMANDS = [
  {
    label: 'Client Portal Release (with Approval Gate)',
    targetId: 'E001',
    text: 'Client portal v2 ka staging deploy prepare karo, security checklist complete karo aur Boss approval ke baad production release report bhejo.',
  },
  {
    label: 'Sprint Plan via Project Manager (E002)',
    targetId: 'E002',
    text: 'All 5 employees ka remaining work audit karo, blockers resolve karo aur next sprint milestone update submit karo.',
  },
  {
    label: 'Direct QA Task to Nora Collins (E006)',
    targetId: 'E006',
    text: 'Aaj portal checkout aur auth module ke 20 QA test cases execute karo, bug list banao aur Project Manager Sarah ko verification ke liye bhejo.',
  },
];

export function CommandCenterView({
  snapshot,
  onSnapshotUpdate,
  onNavigate,
  onSelectEmployee,
}: CommandCenterViewProps) {
  const [targetId, setTargetId] = useState('E001');
  const [deadline, setDeadline] = useState(
    new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10)
  );
  const [instruction, setInstruction] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    snapshot.commandRuns[0]?.id ?? null
  );

  const selectedRun: CommandRun | undefined =
    snapshot.commandRuns.find((r) => r.id === selectedRunId) ?? snapshot.commandRuns[0];

  async function handleDispatch(e: FormEvent) {
    e.preventDefault();
    if (!instruction.trim()) return;
    setRunning(true);
    setError(null);
    try {
      const res = await api.runAiCommand({
        instruction: instruction.trim(),
        targetId,
        deadline,
      });
      onSnapshotUpdate(res.snapshot);
      setSelectedRunId(res.commandRun.id);
      setInstruction('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute AI command.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Command Composer */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              AI Command Center — Chain-of-Command Orchestration
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Issue a command in English or Hinglish to Boss AI, any Manager, Project Manager, Team,
              or specific Employee. Tasks, verification stages, chamber updates, and Owner approval
              gates are created automatically.
            </p>
          </div>
        </div>

        <form onSubmit={handleDispatch} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-8">
              <label
                htmlFor="cmd-target"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Assign Work To
              </label>
              <select
                id="cmd-target"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                <optgroup label="Manager & Project Manager">
                  {snapshot.employees
                    .filter((e) => ['CEO', 'MANAGER', 'PROJECT_MANAGER'].includes(e.roleLevel))
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.id} — {e.name} ({e.title})
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Team Chambers">
                  {snapshot.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.onHoliday ? '(On Holiday)' : ''}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="5 Execution Employees">
                  {snapshot.employees
                    .filter((e) => ['TEAM_LEADER', 'EMPLOYEE'].includes(e.roleLevel))
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.id} — {e.name} ({e.title})
                      </option>
                    ))}
                </optgroup>
              </select>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="cmd-deadline"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Target Deadline
              </label>
              <input
                id="cmd-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cmd-instruction"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Your Directive (English or Hinglish)
            </label>
            <textarea
              id="cmd-instruction"
              rows={3}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Example: LinkedIn se 50 software companies ka verified business data collect karo, Excel report banao aur verification ke baad mujhe submit karo."
              className="w-full p-3.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              required
            />
          </div>

          {/* Preset Prompts */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Quick examples:</span>
            {PRESET_COMMANDS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setTargetId(preset.targetId);
                  setInstruction(preset.text);
                }}
                className="px-3 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-4 pt-2">
            <p className="text-xs text-slate-500">
              Sensitive external access or local desktop operations automatically trigger an Owner
              Approval request.
            </p>
            <button
              type="submit"
              disabled={running || !instruction.trim()}
              className="h-10 px-5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{running ? 'Orchestrating Hierarchy...' : 'Dispatch Command'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Execution History & Live Delegation Chain */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Command History */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Command History ({snapshot.commandRuns.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {snapshot.commandRuns.map((run) => {
              const active = run.id === selectedRun?.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setSelectedRunId(run.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-medium text-slate-700">{run.id}</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeTime(run.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-900 line-clamp-2">
                    {run.instruction}
                  </div>
                  <div className="mt-1.5 text-xs text-slate-500">
                    To: {run.targetName} · {run.createdTaskIds.length} tasks
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Live Chain-of-Command Pipeline */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6">
          {!selectedRun ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Dispatch a command above to view the live reporting chain.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="pb-4 border-b border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono">
                    {selectedRun.id} · Issued by {selectedRun.issuedByName} · Target:{' '}
                    {selectedRun.targetName}
                  </span>
                  {selectedRun.deadline && (
                    <span className="font-mono tabular-nums">Due {selectedRun.deadline}</span>
                  )}
                </div>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                  {selectedRun.instruction}
                </h3>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                  {selectedRun.executiveSummary}
                </p>

                {selectedRun.createdApprovalId && (
                  <div className="mt-4 p-3.5 rounded-md bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-amber-900">
                      <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        Owner approval gate created ({selectedRun.createdApprovalId}) before
                        external or sensitive execution proceeds.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('approvals')}
                      className="text-xs font-medium text-amber-900 underline inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>Open Approval Center</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Hierarchy Handoff Steps */}
              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-3">
                  Live Delegation & Verification Chain
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {selectedRun.stages.map((stage) => (
                    <div key={`${selectedRun.id}-${stage.stageOrder}`} className="p-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-500 tabular-nums">
                            0{stage.stageOrder}.
                          </span>
                          <span className="font-semibold text-slate-900">{stage.level}</span>
                          <span className="text-slate-400">·</span>
                          <button
                            type="button"
                            onClick={() => onSelectEmployee(stage.actorId)}
                            className="text-blue-700 hover:underline font-medium"
                          >
                            {stage.actorName} ({stage.actorId})
                          </button>
                          <span className="text-slate-500">— {stage.actorTitle}</span>
                        </div>
                        <span
                          className={`text-xs font-medium inline-flex items-center gap-1 ${
                            stage.status === 'Completed' || stage.status === 'Verified'
                              ? 'text-emerald-700'
                              : stage.status === 'Waiting for Approval'
                                ? 'text-amber-700'
                                : 'text-blue-700'
                          }`}
                        >
                          {stage.status === 'Completed' || stage.status === 'Verified' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{stage.status}</span>
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed pl-6">
                        {stage.actionSummary}
                      </p>
                      {stage.deliverable && (
                        <div className="pl-6 text-xs text-slate-500 inline-flex items-center gap-1.5">
                          <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-mono">{stage.deliverable}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Linked Tasks */}
              {selectedRun.createdTaskIds.length > 0 && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-600">
                    Created Tasks:{' '}
                    <span className="font-mono text-slate-900">
                      {selectedRun.createdTaskIds.join(', ')}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('tasks')}
                    className="font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                  >
                    <span>Track in Tasks & Verification</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
