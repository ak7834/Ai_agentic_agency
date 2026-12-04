import { FormEvent, useState } from 'react';
import { CheckCircle2, FileCheck2, Pause, Play, Plus, RotateCcw, X } from 'lucide-react';
import { api, formatRelativeTime } from '../api';
import type { CompanySnapshot, Task, TaskPriority, TaskStatus } from '../types';

interface ProjectsTasksViewProps {
  snapshot: CompanySnapshot;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onSelectEmployee: (employeeId: string) => void;
}

const STATUS_ORDER: TaskStatus[] = [
  'Assigned',
  'Accepted',
  'In Progress',
  'Waiting for Approval',
  'Submitted',
  'Under Review',
  'Rejected / Rework Required',
  'Verified',
  'Completed',
];

function statusTone(status: TaskStatus): string {
  switch (status) {
    case 'Completed':
    case 'Verified':
      return 'text-emerald-700';
    case 'Waiting for Approval':
    case 'Under Review':
    case 'Submitted':
      return 'text-amber-700';
    case 'Rejected / Rework Required':
      return 'text-rose-700';
    default:
      return 'text-slate-700';
  }
}

export function ProjectsTasksView({
  snapshot,
  onSnapshotUpdate,
  onSelectEmployee,
}: ProjectsTasksViewProps) {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);

  // Task creation state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedToId, setAssignedToId] = useState(
    snapshot.employees.find((e) => e.roleLevel === 'EMPLOYEE')?.id ??
      snapshot.employees[0]?.id ??
      'E003'
  );
  const [projectId, setProjectId] = useState<string>(snapshot.projects[0]?.id ?? '');
  const [priority, setPriority] = useState<TaskPriority>('High');
  const [deadline, setDeadline] = useState(
    new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)
  );

  // Project creation state
  const [prjName, setPrjName] = useState('');
  const [prjDesc, setPrjDesc] = useState('');
  const [prjDeptId, setPrjDeptId] = useState(snapshot.departments[0]?.id ?? 'DEPT-CORE');
  const [prjPmId, setPrjPmId] = useState(
    snapshot.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER')?.id ??
      snapshot.employees[0]?.id ??
      'E002'
  );
  const [prjDeadline, setPrjDeadline] = useState(
    new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)
  );

  // Review drawer state
  const [evidenceInput, setEvidenceInput] = useState('');
  const [artifactInput, setArtifactInput] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canVerify = snapshot.currentUser.roleLevel !== 'EMPLOYEE';
  const canManageProjects =
    snapshot.currentUser.roleLevel === 'OWNER' ||
    snapshot.currentUser.roleLevel === 'CEO' ||
    snapshot.currentUser.roleLevel === 'MANAGER';

  const selectedTask: Task | undefined = snapshot.tasks.find((t) => t.id === selectedTaskId);
  const filteredTasks = snapshot.tasks.filter(
    (t) => statusFilter === 'ALL' || t.status === statusFilter
  );

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.createTask({
        title,
        description,
        assignedToId,
        projectId: projectId || null,
        priority,
        deadline,
      });
      onSnapshotUpdate(res.snapshot);
      setTitle('');
      setDescription('');
      setShowTaskModal(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateProject(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const teamIds = snapshot.teams
        .filter((t) => t.departmentId === prjDeptId)
        .map((t) => t.id);
      const res = await api.createProject({
        name: prjName,
        description: prjDesc,
        departmentId: prjDeptId,
        pmId: prjPmId,
        teamIds,
        deadline: prjDeadline,
      });
      onSnapshotUpdate(res.snapshot);
      setPrjName('');
      setPrjDesc('');
      setShowProjectModal(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleTransition(task: Task, nextStatus: TaskStatus) {
    setBusy(true);
    setActionError(null);
    try {
      const res = await api.updateTaskStatus(task.id, {
        status: nextStatus,
        note: reviewNote.trim() || undefined,
        evidenceSummary: evidenceInput.trim() || undefined,
        evidenceArtifact: artifactInput.trim() || undefined,
      });
      onSnapshotUpdate(res.snapshot);
      setReviewNote('');
      setEvidenceInput('');
      setArtifactInput('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Status update blocked.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Projects Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Active Company Projects ({snapshot.projects.length})
            </h2>
            <p className="text-xs text-slate-500">
              Owner and leadership can pause, resume, or launch cross-team projects
            </p>
          </div>
          {canManageProjects && (
            <button
              type="button"
              onClick={() => setShowProjectModal(true)}
              className="h-9 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Project</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {snapshot.projects.map((prj) => {
            const pm = snapshot.employees.find((e) => e.id === prj.pmId);
            const prjTasks = snapshot.tasks.filter((t) => t.projectId === prj.id);
            const doneCount = prjTasks.filter(
              (t) => t.status === 'Completed' || t.status === 'Verified'
            ).length;

            return (
              <div
                key={prj.id}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-500">{prj.code}</span>
                    <span
                      className={`font-medium ${
                        prj.status === 'Active'
                          ? 'text-emerald-700'
                          : prj.status === 'Paused'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {prj.status}
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-display text-sm font-semibold text-slate-900">
                    {prj.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{prj.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>PM: {pm?.name ?? prj.pmId}</span>
                    <span className="font-mono tabular-nums">Due {prj.deadline}</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full"
                      style={{ width: `${prj.progress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-600 tabular-nums">
                      {prj.progress}% · {doneCount}/{prjTasks.length} verified
                    </span>
                    {canManageProjects && (
                      <button
                        type="button"
                        onClick={async () => {
                          const next = prj.status === 'Active' ? 'Paused' : 'Active';
                          const res = await api.updateProjectStatus(prj.id, next);
                          onSnapshotUpdate(res.snapshot);
                        }}
                        className="text-xs font-medium text-slate-600 hover:text-blue-600 inline-flex items-center gap-1"
                      >
                        {prj.status === 'Active' ? (
                          <>
                            <Pause className="w-3 h-3" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>Resume</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Task Verification Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Task Verification Pipeline (9-Stage Governance)
            </h2>
            <p className="text-xs text-slate-500">
              Work cannot be declared Completed without submitted evidence and Team Leader / PM /
              Owner verification
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700"
            >
              <option value="ALL">All Statuses ({snapshot.tasks.length})</option>
              {STATUS_ORDER.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowTaskModal(true)}
              className="h-9 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Assign Task</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Code</th>
                <th className="py-2.5 px-4">Task Deliverable</th>
                <th className="py-2.5 px-4">Assignee</th>
                <th className="py-2.5 px-4">Priority</th>
                <th className="py-2.5 px-4">Time (Used / Left)</th>
                <th className="py-2.5 px-4">Verification Stage</th>
                <th className="py-2.5 px-4">Deadline</th>
                <th className="py-2.5 px-5 text-right">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTasks.map((task) => {
                const assignee = snapshot.employees.find((e) => e.id === task.assignedToId);
                const est = task.estimatedHours ?? 12;
                const used = task.hoursWorked ?? 0;
                const left = Math.max(0, Math.round((est - used) * 10) / 10);
                return (
                  <tr key={task.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {task.code}
                    </td>
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-medium text-slate-900">{task.title}</div>
                      {task.evidenceArtifact && (
                        <div className="text-xs font-mono text-slate-500">
                          Evidence: {task.evidenceArtifact}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {assignee ? (
                        <button
                          type="button"
                          onClick={() => onSelectEmployee(assignee.id)}
                          className="text-xs font-medium text-slate-800 hover:text-blue-600"
                        >
                          {assignee.name}{' '}
                          <span className="font-mono text-slate-400">({assignee.id})</span>
                        </button>
                      ) : (
                        task.assignedToId
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {task.priority}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className="text-slate-900 font-medium">{used}h</span>
                      <span className="text-slate-400"> / </span>
                      <span className={left === 0 ? 'text-emerald-700' : 'text-amber-700'}>
                        {left}h left
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${statusTone(task.status)}`}
                    >
                      {task.status}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {task.deadline}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTaskId(task.id);
                          setEvidenceInput(task.evidenceSummary ?? '');
                          setArtifactInput(task.evidenceArtifact ?? '');
                          setActionError(null);
                        }}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Inspect / Verify</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Task Verification & Evidence Drawer */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
          <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {selectedTask.code} · {selectedTask.priority} Priority · Due {selectedTask.deadline}
                </div>
                <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                  {selectedTask.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTaskId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div>
                <div className="text-xs font-semibold text-slate-500">Current Stage</div>
                <div className={`mt-1 text-sm font-semibold ${statusTone(selectedTask.status)}`}>
                  {selectedTask.status}
                </div>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                  {selectedTask.description}
                </p>
              </div>

              {actionError && (
                <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {actionError}
                </div>
              )}

              {/* Evidence & Review Inputs */}
              <div className="p-4 rounded-md bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-semibold text-slate-800">
                  Execution Evidence & Verification Notes
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    Deliverable / Evidence Summary
                  </label>
                  <textarea
                    rows={2}
                    value={evidenceInput}
                    onChange={(e) => setEvidenceInput(e.target.value)}
                    placeholder="Summarize completed work, test pass counts, or output verification..."
                    className="w-full p-2.5 rounded-md border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    Attached Artifact Filename
                  </label>
                  <input
                    type="text"
                    value={artifactInput}
                    onChange={(e) => setArtifactInput(e.target.value)}
                    placeholder="e.g. Verified_Report.xlsx"
                    className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    Reviewer / Audit Note
                  </label>
                  <input
                    type="text"
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Optional note recorded in task history..."
                    className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs"
                  />
                </div>

                {/* Workflow Action Buttons */}
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTransition(selectedTask, 'In Progress')}
                    className="h-9 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    Mark In Progress
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTransition(selectedTask, 'Submitted')}
                    className="h-9 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                  >
                    Submit Evidence
                  </button>
                  {canVerify && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition(selectedTask, 'Verified')}
                        className="h-9 px-3 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verify Work</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition(selectedTask, 'Completed')}
                        className="h-9 px-3 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                      >
                        Finalize Completed
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransition(selectedTask, 'Rejected / Rework Required')}
                        className="h-9 px-3 rounded-md border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-medium inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reject / Rework</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Chronological History */}
              <div>
                <h4 className="text-xs font-semibold text-slate-500 mb-2">
                  Audit & Status Trail
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {selectedTask.history.map((h) => (
                    <div key={h.id} className="p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className={`font-semibold ${statusTone(h.status)}`}>{h.status}</span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {formatRelativeTime(h.timestamp)}
                        </span>
                      </div>
                      <div className="text-slate-700">{h.note}</div>
                      <div className="text-slate-400">By {h.actorName}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assign New Task Modal */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Assign Direct Task
              </h3>
              <button
                type="button"
                onClick={() => setShowTaskModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Task Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Execute 20 attendance API test cases"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-2.5 rounded-md border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Assign To</label>
                <select
                  value={assignedToId}
                  onChange={(e) => setAssignedToId(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm bg-white"
                >
                  {snapshot.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.id} — {emp.name} ({emp.title})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Project</label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Standalone Task</option>
                    {snapshot.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm bg-white"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Deadline</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTaskModal(false)}
                  className="h-9 px-3.5 rounded-md border border-slate-300 text-xs text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                >
                  Assign Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Project Modal */}
      {showProjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Launch New Project
              </h3>
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Project Name</label>
                <input
                  type="text"
                  value={prjName}
                  onChange={(e) => setPrjName(e.target.value)}
                  placeholder="e.g. Client Billing & CRM Portal"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Scope</label>
                <textarea
                  rows={2}
                  value={prjDesc}
                  onChange={(e) => setPrjDesc(e.target.value)}
                  className="w-full p-2.5 rounded-md border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Department</label>
                  <select
                    value={prjDeptId}
                    onChange={(e) => setPrjDeptId(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm bg-white"
                  >
                    {snapshot.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Project Manager</label>
                  <select
                    value={prjPmId}
                    onChange={(e) => setPrjPmId(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm bg-white"
                  >
                    {snapshot.employees
                      .filter((e) => e.roleLevel === 'PROJECT_MANAGER')
                      .map((pm) => (
                        <option key={pm.id} value={pm.id}>
                          {pm.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Deadline</label>
                <input
                  type="date"
                  value={prjDeadline}
                  onChange={(e) => setPrjDeadline(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 text-sm font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProjectModal(false)}
                  className="h-9 px-3.5 rounded-md border border-slate-300 text-xs text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
