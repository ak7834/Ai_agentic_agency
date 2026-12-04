import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  generateBossExecutiveReport,
  generateEmployeeChatReply,
  orchestrateCompanyCommand,
} from './server/gemini';
import {
  buildLinkedInCsv,
  buildLinkedInWorkbookBuffer,
  linkedinWorker,
} from './server/linkedinWorker';
import { titanStore } from './server/store';
import type {
  AuthUser,
  CommandRun,
  LinkedInDataType,
  RoleLevel,
  TaskPriority,
  TaskStatus,
} from './src/types';

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
      authToken?: string;
    }
  }
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

function extractToken(req: Request): string | undefined {
  const headerToken = req.header('x-titan-token');
  if (headerToken) return headerToken;
  const authHeader = req.header('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  const user = titanStore.getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireOwnerOrLeadership(req: Request, res: Response, next: NextFunction): void {
  const role = req.authUser?.roleLevel;
  if (role === 'OWNER' || role === 'CEO' || role === 'MANAGER') {
    next();
    return;
  }
  res.status(403).json({ error: 'Owner or executive leadership permission required.' });
}

function requireOwner(req: Request, res: Response, next: NextFunction): void {
  if (req.authUser?.roleLevel === 'OWNER') {
    next();
    return;
  }
  res.status(403).json({ error: 'Company Owner administrative permission required.' });
}

// --- Public Auth Endpoints ---
app.get('/api/auth/accounts-preview', (_req, res) => {
  const state = titanStore.getRawState();
  const sampleAccounts = [
    {
      id: state.owner.id,
      username: state.owner.username,
      name: state.owner.name,
      title: state.owner.title,
      roleLevel: state.owner.roleLevel,
      hint: 'owner123',
    },
    ...state.employees.map((e) => ({
      id: e.id,
      username: e.username,
      name: e.name,
      title: e.title,
      roleLevel: e.roleLevel,
      hint: 'titan123',
    })),
  ];
  res.json({
    companyName: state.companyName,
    totalEmployees: state.employees.length,
    totalTeams: state.teams.length,
    sampleAccounts,
  });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password, device } = req.body as {
    username?: string;
    password?: string;
    device?: string;
  };
  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required.' });
    return;
  }
  const clientDevice =
    typeof device === 'string' && device.trim()
      ? device.trim().slice(0, 80)
      : 'Web Browser · Desktop';
  const result = titanStore.login(username, password, clientDevice);
  if (!result.ok) {
    res.status(401).json({ error: result.error });
    return;
  }
  res.json({
    token: result.token,
    user: result.user,
    snapshot: titanStore.getSnapshot(result.user),
  });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  if (req.authToken) {
    titanStore.logout(req.authToken);
  }
  res.json({ ok: true });
});

app.get('/api/snapshot', requireAuth, (req, res) => {
  res.json(titanStore.getSnapshot(req.authUser!));
});

app.patch('/api/owner', requireAuth, requireOwner, (req, res) => {
  titanStore.updateOwner(req.authUser!.id, req.body ?? {});
  res.json({ snapshot: titanStore.getSnapshot(req.authUser!) });
});

// --- Office Working Days, Holidays & Monthly Expenses ---
app.patch('/api/office/policy', requireAuth, requireOwnerOrLeadership, (req, res) => {
  titanStore.updateOfficePolicy(req.authUser!.id, req.body ?? {});
  res.json({ snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/expenses', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const { title, category, vendor, amount, dueDate, status, notes } = req.body as {
    title?: string;
    category?:
      | 'Office Rent'
      | 'Cloud & AI APIs'
      | 'Software & Tools'
      | 'Utilities & Internet'
      | 'Hardware & Pantry'
      | 'Other';
    vendor?: string;
    amount?: number;
    dueDate?: string;
    status?: 'Paid' | 'Scheduled';
    notes?: string;
  };
  if (!title?.trim() || typeof amount !== 'number' || Number.isNaN(amount) || amount < 0) {
    res.status(400).json({ error: 'Valid expense title and non-negative amount are required.' });
    return;
  }
  const expense = titanStore.addMonthlyExpense(req.authUser!.id, {
    title,
    category: category ?? 'Other',
    vendor: vendor ?? 'Studio Vendor',
    amount,
    dueDate: dueDate ?? new Date().toISOString().slice(0, 10),
    status: status ?? 'Scheduled',
    notes,
  });
  res.json({ expense, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.patch('/api/expenses/:id/toggle', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const updated = titanStore.toggleMonthlyExpenseStatus(req.authUser!.id, req.params.id);
  if (!updated) {
    res.status(404).json({ error: 'Expense not found.' });
    return;
  }
  res.json({ expense: updated, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.delete('/api/expenses/:id', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const ok = titanStore.deleteMonthlyExpense(req.authUser!.id, req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Expense not found.' });
    return;
  }
  res.json({ ok: true, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/holidays', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const { date, title, type, notes } = req.body as {
    date?: string;
    title?: string;
    type?: 'Public Holiday' | 'Company Holiday' | 'Optional Leave';
    notes?: string;
  };
  if (!date?.trim() || !title?.trim()) {
    res.status(400).json({ error: 'Holiday date and title are required.' });
    return;
  }
  const holiday = titanStore.addHoliday(req.authUser!.id, {
    date: date.trim(),
    title,
    type: type ?? 'Company Holiday',
    notes: notes ?? '',
  });
  res.json({ holiday, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.delete('/api/holidays/:id', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const ok = titanStore.deleteHoliday(req.authUser!.id, req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Holiday not found.' });
    return;
  }
  res.json({ ok: true, snapshot: titanStore.getSnapshot(req.authUser!) });
});

// --- Employees & Organization ---
app.post('/api/employees', requireAuth, requireOwner, (req, res) => {
  const { name, title, roleLevel, teamId, workerKind, skills } = req.body as {
    name?: string;
    title?: string;
    roleLevel?: RoleLevel;
    teamId?: string;
    workerKind?: 'AI' | 'HUMAN';
    skills?: string[];
  };
  if (!name?.trim() || !title?.trim() || !teamId) {
    res.status(400).json({ error: 'Name, job title, and team are required.' });
    return;
  }
  const result = titanStore.addEmployee(req.authUser!.id, {
    name,
    title,
    roleLevel: roleLevel ?? 'EMPLOYEE',
    teamId,
    workerKind: workerKind ?? 'AI',
    skills: Array.isArray(skills) ? skills : [],
  });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({
    employee: result.employee,
    tempPassword: result.tempPassword,
    snapshot: titanStore.getSnapshot(req.authUser!),
  });
});

app.patch('/api/employees/:id', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const result = titanStore.updateEmployee(req.authUser!.id, req.params.id, req.body ?? {});
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({
    employee: result.employee,
    snapshot: titanStore.getSnapshot(req.authUser!),
  });
});

app.post('/api/employees/:id/transfer', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const { targetTeamId } = req.body as { targetTeamId?: string };
  if (!targetTeamId) {
    res.status(400).json({ error: 'targetTeamId is required.' });
    return;
  }
  const result = titanStore.transferEmployee(req.authUser!.id, req.params.id, targetTeamId);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({
    employee: result.employee,
    snapshot: titanStore.getSnapshot(req.authUser!),
  });
});

app.post('/api/employees/:id/reset-password', requireAuth, requireOwner, (req, res) => {
  const result = titanStore.resetEmployeePassword(req.authUser!.id, req.params.id);
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json({
    tempPassword: result.tempPassword,
    snapshot: titanStore.getSnapshot(req.authUser!),
  });
});

// --- Teams & Holidays ---
app.post('/api/teams/:id/holiday', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const { onHoliday, reason } = req.body as { onHoliday?: boolean; reason?: string };
  const result = titanStore.toggleTeamHoliday(
    req.authUser!.id,
    req.params.id,
    Boolean(onHoliday),
    reason
  );
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json({ snapshot: titanStore.getSnapshot(req.authUser!) });
});

// --- Projects & Tasks ---
app.post('/api/projects', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const { name, description, departmentId, pmId, teamIds, deadline } = req.body as {
    name?: string;
    description?: string;
    departmentId?: string;
    pmId?: string;
    teamIds?: string[];
    deadline?: string;
  };
  if (!name?.trim() || !departmentId || !pmId) {
    res.status(400).json({ error: 'Project name, department, and PM are required.' });
    return;
  }
  titanStore.createProject(req.authUser!.id, {
    name,
    description: description ?? '',
    departmentId,
    pmId,
    teamIds: Array.isArray(teamIds) ? teamIds : [],
    deadline: deadline || new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
  });
  res.json({ snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.patch('/api/projects/:id/status', requireAuth, requireOwnerOrLeadership, (req, res) => {
  const { status } = req.body as { status?: 'Active' | 'Paused' | 'Completed' };
  if (!status) {
    res.status(400).json({ error: 'status is required.' });
    return;
  }
  const updated = titanStore.toggleProjectStatus(req.authUser!.id, req.params.id, status);
  if (!updated) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({ snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/tasks', requireAuth, (req, res) => {
  const { title, description, assignedToId, projectId, priority, deadline, estimatedHours } =
    req.body as {
      title?: string;
      description?: string;
      assignedToId?: string;
      projectId?: string | null;
      priority?: TaskPriority;
      deadline?: string;
      estimatedHours?: number;
    };
  if (!title?.trim() || !assignedToId) {
    res.status(400).json({ error: 'Task title and assignee are required.' });
    return;
  }
  const task = titanStore.createTask(req.authUser!.id, {
    title,
    description: description ?? '',
    assignedToId,
    projectId: projectId ?? null,
    priority,
    deadline,
    estimatedHours,
  });
  res.json({ task, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.patch('/api/tasks/:id/hours', requireAuth, (req, res) => {
  const { hoursToAdd, estimatedHours } = req.body as {
    hoursToAdd?: number;
    estimatedHours?: number;
  };
  if (typeof hoursToAdd !== 'number' && typeof estimatedHours !== 'number') {
    res.status(400).json({ error: 'hoursToAdd or estimatedHours is required.' });
    return;
  }
  const result = titanStore.logTaskHours(
    req.authUser!.id,
    req.params.id,
    typeof hoursToAdd === 'number' ? hoursToAdd : 0,
    estimatedHours
  );
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json({ task: result.task, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.patch('/api/tasks/:id/status', requireAuth, (req, res) => {
  const { status, note, evidenceSummary, evidenceArtifact } = req.body as {
    status?: TaskStatus;
    note?: string;
    evidenceSummary?: string;
    evidenceArtifact?: string;
  };
  if (!status) {
    res.status(400).json({ error: 'status is required.' });
    return;
  }
  const result = titanStore.updateTaskStatus(
    req.authUser!.id,
    req.authUser!.roleLevel,
    req.params.id,
    status,
    note,
    evidenceSummary,
    evidenceArtifact
  );
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ task: result.task, snapshot: titanStore.getSnapshot(req.authUser!) });
});

// --- Chat & Conversations ---
app.post('/api/chat/direct', requireAuth, (req, res) => {
  const { targetEmployeeId } = req.body as { targetEmployeeId?: string };
  if (!targetEmployeeId) {
    res.status(400).json({ error: 'targetEmployeeId is required.' });
    return;
  }
  const conversation = titanStore.ensureDirectConversation(req.authUser!.id, targetEmployeeId);
  res.json({ conversation, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/chat/groups', requireAuth, (req, res) => {
  const { name, memberIds } = req.body as { name?: string; memberIds?: string[] };
  if (!name?.trim() || !Array.isArray(memberIds) || memberIds.length === 0) {
    res.status(400).json({ error: 'Group name and at least one member are required.' });
    return;
  }
  const conversation = titanStore.createPrivateGroup(req.authUser!.id, name, memberIds);
  res.json({ conversation, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/chat/:conversationId/messages', requireAuth, async (req, res) => {
  const { content, attachmentName, triggerAiReply = true } = req.body as {
    content?: string;
    attachmentName?: string;
    triggerAiReply?: boolean;
  };
  if (!content?.trim()) {
    res.status(400).json({ error: 'Message content cannot be empty.' });
    return;
  }

  const state = titanStore.getRawState();
  const conv = state.conversations.find((c) => c.id === req.params.conversationId);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  titanStore.addMessage({
    conversationId: conv.id,
    senderId: req.authUser!.id,
    content,
    attachmentName,
  });

  // Determine which AI employee should respond in this channel
  let aiReplyError: string | undefined;
  if (triggerAiReply) {
    const manager = state.employees.find((e) => e.roleLevel === 'MANAGER') ?? state.employees[0];
    const pm = state.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER') ?? manager;
    let responderId: string | null = null;
    if (conv.type === 'DIRECT') {
      responderId = conv.memberIds.find((id) => id !== req.authUser!.id) ?? null;
    } else if (conv.type === 'TEAM_CHAMBER' && conv.teamId) {
      const team = state.teams.find((t) => t.id === conv.teamId);
      responderId = team?.pmId ?? team?.leaderId ?? pm?.id ?? null;
    } else if (conv.type === 'MAIN_COMPANY' || conv.type === 'MANAGEMENT') {
      responderId = manager?.id ?? null;
    } else if (conv.type === 'PROJECT_MANAGERS') {
      responderId = pm?.id ?? null;
    } else {
      responderId = conv.memberIds.find((id) => id !== req.authUser!.id && id !== 'OWNER') ?? null;
    }

    if (responderId && responderId !== 'OWNER' && responderId !== req.authUser!.id) {
      const responder = titanStore.getEmployeePublic(responderId);
      if (responder) {
        if (responder.onLeave) {
          titanStore.addMessage({
            conversationId: conv.id,
            senderId: responder.id,
            content: `[Out of Office] ${responder.name} is currently on leave${responder.leaveReason ? ` (${responder.leaveReason})` : ''}. Please reassign urgent items or contact the reporting manager.`,
          });
        } else if (responder.agentPaused || responder.accountDisabled) {
          titanStore.addMessage({
            conversationId: conv.id,
            senderId: responder.id,
            content: `[Agent Paused] Automated AI replies for ${responder.name} are currently paused by Owner settings.`,
          });
        } else {
          try {
            const recentHistory = state.messages
              .filter((m) => m.conversationId === conv.id)
              .slice(-10)
              .map((m) => ({ senderName: m.senderName, content: m.content }));
            const assignedTasks = state.tasks.filter((t) => t.assignedToId === responder.id);
            const replyText = await generateEmployeeChatReply({
              responder,
              senderName: req.authUser!.name,
              senderRole: req.authUser!.title,
              conversationName: conv.name,
              recentHistory,
              userMessage: content,
              assignedTasks,
              companyStats: {
                totalEmployees: state.employees.length,
                onlineCount: state.employees.filter((e) => e.presence === 'ONLINE').length,
                pendingTasks: state.tasks.filter((t) => t.status !== 'Completed').length,
                pendingApprovals: state.approvals.filter((a) => a.status === 'Pending').length,
              },
            });
            titanStore.addMessage({
              conversationId: conv.id,
              senderId: responder.id,
              content: replyText,
            });
          } catch (err) {
            aiReplyError =
              err instanceof Error ? err.message : 'Unable to generate AI employee reply.';
          }
        }
      }
    }
  }

  res.json({
    aiReplyError,
    snapshot: titanStore.getSnapshot(req.authUser!),
  });
});

// --- AI Command Center & Boss Reports (Gemini 4 Hydrogen) ---
app.post('/api/ai/command', requireAuth, async (req, res) => {
  const { instruction, targetId, deadline } = req.body as {
    instruction?: string;
    targetId?: string;
    deadline?: string;
  };
  if (!instruction?.trim()) {
    res.status(400).json({ error: 'Please enter a command instruction.' });
    return;
  }

  const state = titanStore.getRawState();
  const leadManager = state.employees.find((e) => e.roleLevel === 'MANAGER') ?? state.employees[0];
  const resolvedTargetId = targetId || leadManager?.id || 'E001';
  let targetLabel = leadManager ? `${leadManager.name} (${leadManager.title})` : 'Company Manager';
  if (resolvedTargetId.startsWith('TEAM-')) {
    const t = state.teams.find((tm) => tm.id === resolvedTargetId);
    if (t) targetLabel = `${t.name} Team`;
  } else {
    const emp = state.employees.find((e) => e.id === resolvedTargetId);
    if (emp) targetLabel = `${emp.name} (${emp.title})`;
  }

  try {
    const result = await orchestrateCompanyCommand({
      instruction: instruction.trim(),
      targetId: resolvedTargetId,
      targetLabel,
      deadline,
      state,
    });

    const createdTaskIds: string[] = [];
    for (const tSpec of result.tasksToCreate ?? []) {
      const validAssignee =
        state.employees.find((e) => e.id === tSpec.assignedToId)?.id ?? leadManager?.id ?? 'E001';
      const created = titanStore.createTask(req.authUser!.id, {
        title: tSpec.title,
        description: tSpec.description,
        assignedToId: validAssignee,
        projectId: state.projects[0]?.id ?? null,
        priority: tSpec.priority || 'High',
        deadline: deadline || undefined,
        status: tSpec.requiresApproval ? 'Waiting for Approval' : 'Assigned',
        evidenceArtifact: tSpec.deliverableArtifact,
      });
      createdTaskIds.push(created.id);
    }

    let createdApprovalId: string | undefined;
    if (result.approvalRequest?.needed) {
      const apr = titanStore.createApproval({
        title: result.approvalRequest.title,
        category: result.approvalRequest.category,
        requestedById: leadManager?.id ?? 'E001',
        description: result.approvalRequest.description,
        impactScope: result.approvalRequest.impactScope,
        linkedTaskId: createdTaskIds[0],
      });
      createdApprovalId = apr.id;
    }

    if (result.chamberAnnouncement?.teamId && result.chamberAnnouncement?.message) {
      const chamberConv =
        state.conversations.find(
          (c) => c.type === 'TEAM_CHAMBER' && c.teamId === result.chamberAnnouncement.teamId
        ) ?? state.conversations.find((c) => c.type === 'TEAM_CHAMBER');
      if (chamberConv) {
        titanStore.addMessage({
          conversationId: chamberConv.id,
          senderId: leadManager?.id ?? 'E001',
          content: result.chamberAnnouncement.message,
          linkedTaskId: createdTaskIds[0],
        });
      }
    }

    const commandRun: CommandRun = {
      id: `CMD-${String(state.commandRuns.length + 1).padStart(2, '0')}`,
      issuedById: req.authUser!.id,
      issuedByName: req.authUser!.name,
      targetId: resolvedTargetId,
      targetName: targetLabel,
      instruction: instruction.trim(),
      deadline,
      executiveSummary: result.executiveSummary,
      stages: result.stages,
      createdTaskIds,
      createdApprovalId,
      createdAt: new Date().toISOString(),
    };
    titanStore.recordCommandRun(commandRun);

    res.json({
      commandRun,
      snapshot: titanStore.getSnapshot(req.authUser!),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to execute AI orchestration command.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/boss-report', requireAuth, async (req, res) => {
  try {
    const state = titanStore.getRawState();
    const leadManager = state.employees.find((e) => e.roleLevel === 'MANAGER') ?? state.employees[0];
    const report = await generateBossExecutiveReport(state);
    titanStore.addAudit(
      req.authUser!.id,
      'AI Command',
      'Generated Manager daily executive briefing',
      leadManager ? `${leadManager.id} ${leadManager.name}` : 'Manager'
    );
    res.json({ report, generatedAt: new Date().toISOString() });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to generate executive report.';
    res.status(502).json({ error: message });
  }
});

// --- Approvals & Desktop Automation Controls ---
app.post('/api/approvals/:id/resolve', requireAuth, requireOwner, (req, res) => {
  const { decision, ownerNote } = req.body as {
    decision?: 'Approved' | 'Rejected';
    ownerNote?: string;
  };
  if (decision !== 'Approved' && decision !== 'Rejected') {
    res.status(400).json({ error: 'decision must be Approved or Rejected.' });
    return;
  }
  const resolved = titanStore.resolveApproval(req.authUser!.id, req.params.id, decision, ownerNote);
  if (!resolved) {
    res.status(404).json({ error: 'Approval request not found.' });
    return;
  }
  res.json({ approval: resolved, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.patch('/api/automation/policy', requireAuth, requireOwner, (req, res) => {
  const { appName, allowed, requiresApproval } = req.body as {
    appName?: string;
    allowed?: boolean;
    requiresApproval?: boolean;
  };
  if (!appName) {
    res.status(400).json({ error: 'appName is required.' });
    return;
  }
  titanStore.toggleAutomationPolicy(
    req.authUser!.id,
    appName,
    Boolean(allowed),
    Boolean(requiresApproval)
  );
  res.json({ snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/automation/emergency-stop', requireAuth, requireOwner, (req, res) => {
  const { stop } = req.body as { stop?: boolean };
  titanStore.triggerEmergencyStop(req.authUser!.id, Boolean(stop));
  res.json({ snapshot: titanStore.getSnapshot(req.authUser!) });
});

// --- Continuous Timed LinkedIn Data Extraction & Custom Excel Export ---
app.post('/api/linkedin-jobs', requireAuth, (req, res) => {
  const {
    title,
    assignedToId,
    dataType,
    targetQuery,
    location,
    industry,
    durationMinutes,
    excelColumns,
    templateFileName,
  } = req.body as {
    title?: string;
    assignedToId?: string;
    dataType?: LinkedInDataType;
    targetQuery?: string;
    location?: string;
    industry?: string;
    durationMinutes?: number;
    excelColumns?: string[];
    templateFileName?: string;
  };

  if (!assignedToId || !targetQuery?.trim()) {
    res.status(400).json({ error: 'Assigned employee and LinkedIn search target query are required.' });
    return;
  }

  const validTypes: LinkedInDataType[] = ['PEOPLE', 'COMPANIES', 'JOBS', 'POSTS', 'ALL'];
  const resolvedType: LinkedInDataType =
    dataType && validTypes.includes(dataType) ? dataType : 'ALL';

  const result = titanStore.createLinkedInJob(req.authUser!.id, {
    title: title ?? '',
    assignedToId,
    dataType: resolvedType,
    targetQuery: targetQuery.trim(),
    location: location ?? '',
    industry: industry ?? '',
    durationMinutes: Number(durationMinutes) || 5,
    excelColumns: Array.isArray(excelColumns) ? excelColumns : [],
    templateFileName,
  });

  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  // Kick off continuous background extraction loop immediately for the assigned duration
  linkedinWorker.startJob(result.job.id);

  res.json({
    job: result.job,
    snapshot: titanStore.getSnapshot(req.authUser!),
  });
});

app.post('/api/linkedin-jobs/:id/pause', requireAuth, (req, res) => {
  const job = linkedinWorker.pauseJob(req.authUser!.id, req.params.id);
  if (!job) {
    res.status(404).json({ error: 'LinkedIn extraction job not found.' });
    return;
  }
  res.json({ job, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/linkedin-jobs/:id/resume', requireAuth, (req, res) => {
  const job = linkedinWorker.resumeJob(req.authUser!.id, req.params.id);
  if (!job) {
    res.status(404).json({ error: 'LinkedIn extraction job not found.' });
    return;
  }
  res.json({ job, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/linkedin-jobs/:id/stop', requireAuth, (req, res) => {
  const job = linkedinWorker.stopJob(req.authUser!.id, req.params.id);
  if (!job) {
    res.status(404).json({ error: 'LinkedIn extraction job not found.' });
    return;
  }
  res.json({ job, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.post('/api/linkedin-jobs/:id/run-batch', requireAuth, async (req, res) => {
  const result = await linkedinWorker.triggerImmediateBatch(req.params.id);
  if (!result.ok) {
    res.status(400).json({ error: result.error, snapshot: titanStore.getSnapshot(req.authUser!) });
    return;
  }
  res.json({ ok: true, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.delete('/api/linkedin-jobs/:id', requireAuth, (req, res) => {
  linkedinWorker.cancelJobTimer(req.params.id);
  const ok = titanStore.deleteLinkedInJob(req.authUser!.id, req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'LinkedIn extraction job not found.' });
    return;
  }
  res.json({ ok: true, snapshot: titanStore.getSnapshot(req.authUser!) });
});

app.get('/api/linkedin-jobs/:id/export', requireAuth, (req, res) => {
  const job = titanStore.getLinkedInJob(req.params.id);
  if (!job) {
    res.status(404).json({ error: 'LinkedIn extraction job not found.' });
    return;
  }
  const format = String(req.query.format || 'xlsx').toLowerCase();
  const safeSlug = job.id.toLowerCase().replace(/[^a-z0-9-]+/g, '-');

  if (format === 'csv') {
    const csv = buildLinkedInCsv(job);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-linkedin-data.csv"`);
    res.send(csv);
    return;
  }

  const xlsxBuffer = buildLinkedInWorkbookBuffer(job);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-linkedin-data.xlsx"`);
  res.send(xlsxBuffer);
});

// --- Frontend Serving (Vite Dev Middleware or Static Production Build) ---
async function startServer() {
  linkedinWorker.bootResumeRunningJobs();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TITAN AI Company OS listening on http://localhost:${PORT}`);
  });
}

startServer();
