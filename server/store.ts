import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ApprovalRequest,
  AuditLog,
  AuthUser,
  ChatMessage,
  CommandRun,
  CompanySnapshot,
  Conversation,
  EmployeePublic,
  EmployeeRecord,
  LinkedInDataType,
  LinkedInExtractionJob,
  LinkedInJobLog,
  LinkedInRecord,
  MonthlyExpense,
  OfficeHoliday,
  OfficeSchedulePolicy,
  Project,
  RoleLevel,
  Task,
  TaskPriority,
  TaskStatus,
} from '../src/types';
import {
  COMPACT_SCHEMA_VERSION,
  createInitialDatabase,
  DatabaseState,
  ensureAllMembersHaveProjectTasks,
  hashPassword,
  verifyPassword,
} from './seed';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'titan-db.json');

interface ActiveSession {
  token: string;
  userId: string;
  device: string;
  createdAt: string;
  lastSeenAt: string;
}

class TitanStore {
  private state: DatabaseState;
  private sessions = new Map<string, ActiveSession>();

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): DatabaseState {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (
          parsed &&
          parsed.schemaVersion === COMPACT_SCHEMA_VERSION &&
          parsed.owner &&
          Array.isArray(parsed.employees) &&
          parsed.employees.length > 0
        ) {
          let dirty = false;
          if (!Array.isArray(parsed.linkedinJobs)) {
            parsed.linkedinJobs = [];
            dirty = true;
          }
          if (ensureAllMembersHaveProjectTasks(parsed)) {
            dirty = true;
          }
          if (dirty) {
            this.saveState(parsed);
          }
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if persisted file is unreadable
    }
    const fresh = createInitialDatabase();
    this.saveState(fresh);
    return fresh;
  }

  private saveState(nextState: DatabaseState = this.state): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(nextState, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  private stripSecrets(rec: EmployeeRecord): EmployeePublic {
    const { passwordHash: _h, passwordSalt: _s, ...pub } = rec;
    return pub;
  }

  private toAuthUser(rec: EmployeeRecord): AuthUser {
    return {
      id: rec.id,
      username: rec.username,
      name: rec.name,
      title: rec.title,
      roleLevel: rec.roleLevel,
      avatarUrl: rec.avatarUrl,
      teamId: rec.teamId,
      departmentId: rec.departmentId,
    };
  }

  private findAccountById(id: string): EmployeeRecord | undefined {
    if (id === 'OWNER') return this.state.owner;
    return this.state.employees.find((e) => e.id === id);
  }

  private findAccountByUsername(username: string): EmployeeRecord | undefined {
    const normalized = username.trim().toLowerCase();
    if (this.state.owner.username.toLowerCase() === normalized) return this.state.owner;
    return this.state.employees.find(
      (e) => e.username.toLowerCase() === normalized || e.id.toLowerCase() === normalized
    );
  }

  public addAudit(
    actorId: string,
    category: AuditLog['category'],
    action: string,
    target: string
  ): void {
    const actor = this.findAccountById(actorId);
    this.state.auditLogs.unshift({
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      actorId,
      actorName: actor?.name ?? actorId,
      category,
      action,
      target,
      timestamp: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 250) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 250);
    }
  }

  public login(
    username: string,
    password: string,
    device: string
  ): { ok: true; token: string; user: AuthUser } | { ok: false; error: string } {
    const account = this.findAccountByUsername(username);
    const now = new Date().toISOString();

    if (!account) {
      this.state.loginLogs.unshift({
        id: `LOG-${Date.now()}`,
        employeeId: 'UNKNOWN',
        username,
        name: username,
        event: 'LOGIN_FAILED',
        device,
        timestamp: now,
        reason: 'Account not found',
      });
      this.saveState();
      return { ok: false, error: 'Invalid username or password.' };
    }

    if (account.accountDisabled) {
      this.state.loginLogs.unshift({
        id: `LOG-${Date.now()}`,
        employeeId: account.id,
        username: account.username,
        name: account.name,
        event: 'LOGIN_FAILED',
        device,
        timestamp: now,
        reason: 'Account disabled by Owner',
      });
      this.saveState();
      return { ok: false, error: 'This account has been temporarily disabled by the Owner.' };
    }

    if (!verifyPassword(password, account.passwordHash, account.passwordSalt)) {
      this.state.loginLogs.unshift({
        id: `LOG-${Date.now()}`,
        employeeId: account.id,
        username: account.username,
        name: account.name,
        event: 'LOGIN_FAILED',
        device,
        timestamp: now,
        reason: 'Incorrect password',
      });
      this.saveState();
      return { ok: false, error: 'Invalid username or password.' };
    }

    const token = crypto.randomBytes(24).toString('hex');
    this.sessions.set(token, {
      token,
      userId: account.id,
      device,
      createdAt: now,
      lastSeenAt: now,
    });

    account.presence = 'ONLINE';
    account.lastLoginAt = now;
    account.lastDevice = device;

    this.state.loginLogs.unshift({
      id: `LOG-${Date.now()}`,
      employeeId: account.id,
      username: account.username,
      name: account.name,
      event: 'LOGIN_SUCCESS',
      device,
      timestamp: now,
    });
    if (this.state.loginLogs.length > 250) {
      this.state.loginLogs = this.state.loginLogs.slice(0, 250);
    }
    this.addAudit(account.id, 'Auth', `Logged in from ${device}`, account.username);
    this.saveState();

    return { ok: true, token, user: this.toAuthUser(account) };
  }

  public logout(token: string): void {
    const session = this.sessions.get(token);
    if (!session) return;
    this.sessions.delete(token);

    const account = this.findAccountById(session.userId);
    if (!account) return;

    const stillHasSession = Array.from(this.sessions.values()).some(
      (s) => s.userId === account.id
    );
    const now = new Date().toISOString();
    if (!stillHasSession && account.id !== 'OWNER') {
      account.presence = 'OFFLINE';
    }
    account.lastLogoutAt = now;

    this.state.loginLogs.unshift({
      id: `LOG-${Date.now()}`,
      employeeId: account.id,
      username: account.username,
      name: account.name,
      event: 'LOGOUT',
      device: session.device,
      timestamp: now,
    });
    this.addAudit(account.id, 'Auth', 'Signed out of workspace', account.username);
    this.saveState();
  }

  public getUserByToken(token: string | undefined): AuthUser | null {
    if (!token) return null;
    const session = this.sessions.get(token);
    if (!session) return null;
    const account = this.findAccountById(session.userId);
    if (!account || account.accountDisabled) return null;
    session.lastSeenAt = new Date().toISOString();
    return this.toAuthUser(account);
  }

  public getRawState(): DatabaseState {
    return this.state;
  }

  public getEmployeePublic(id: string): EmployeePublic | null {
    const rec = this.findAccountById(id);
    return rec ? this.stripSecrets(rec) : null;
  }

  public getSnapshot(currentUser: AuthUser): CompanySnapshot {
    const freshCurrentUser =
      currentUser.id === 'OWNER'
        ? this.toAuthUser(this.state.owner)
        : this.toAuthUser(
            this.state.employees.find((e) => e.id === currentUser.id) ?? this.state.owner
          );
    return {
      companyName: this.state.companyName || 'TITAN Studio',
      owner: this.stripSecrets(this.state.owner),
      currentUser: freshCurrentUser,
      departments: this.state.departments,
      teams: this.state.teams,
      employees: this.state.employees.map((e) => this.stripSecrets(e)),
      projects: this.state.projects,
      tasks: this.state.tasks,
      conversations: this.state.conversations,
      messages: this.state.messages,
      approvals: this.state.approvals,
      commandRuns: this.state.commandRuns,
      automationPolicies: this.state.automationPolicies,
      automationRuns: this.state.automationRuns,
      automationEmergencyStopped: this.state.automationEmergencyStopped,
      officePolicy: this.state.officePolicy,
      holidays: this.state.holidays,
      monthlyExpenses: this.state.monthlyExpenses,
      linkedinJobs: (this.state.linkedinJobs || []).map((job) => ({
        ...job,
        remainingMs:
          job.status === 'Running'
            ? Math.max(0, new Date(job.endsAt).getTime() - Date.now())
            : job.remainingMs,
      })),
      loginLogs: this.state.loginLogs,
      auditLogs: this.state.auditLogs,
    };
  }

  public updateOwner(
    actorId: string,
    patch: Partial<{
      name: string;
      title: string;
      companyName: string;
      monthlySalary: number;
      bonusThisMonth: number;
      salaryStatus: 'Paid' | 'Scheduled';
      workingDaysPerMonth: number;
      daysWorkedThisMonth: number;
      holidaysTakenThisMonth: number;
      weeklyOffDays: string;
      workShift: string;
      activeComputerApp: string;
    }>
  ): { ok: true } {
    if (typeof patch.name === 'string' && patch.name.trim()) {
      this.state.owner.name = patch.name.trim();
    }
    if (typeof patch.title === 'string' && patch.title.trim()) {
      this.state.owner.title = patch.title.trim();
    }
    if (typeof patch.companyName === 'string' && patch.companyName.trim()) {
      this.state.companyName = patch.companyName.trim();
    }
    if (typeof patch.monthlySalary === 'number' && patch.monthlySalary >= 0) {
      this.state.owner.monthlySalary = Math.round(patch.monthlySalary);
    }
    if (typeof patch.bonusThisMonth === 'number' && patch.bonusThisMonth >= 0) {
      this.state.owner.bonusThisMonth = Math.round(patch.bonusThisMonth);
    }
    if (patch.salaryStatus === 'Paid' || patch.salaryStatus === 'Scheduled') {
      this.state.owner.salaryStatus = patch.salaryStatus;
    }
    if (typeof patch.workingDaysPerMonth === 'number' && patch.workingDaysPerMonth > 0) {
      this.state.owner.workingDaysPerMonth = Math.min(31, Math.round(patch.workingDaysPerMonth));
    }
    if (typeof patch.daysWorkedThisMonth === 'number' && patch.daysWorkedThisMonth >= 0) {
      this.state.owner.daysWorkedThisMonth = Math.min(31, Math.round(patch.daysWorkedThisMonth));
    }
    if (typeof patch.holidaysTakenThisMonth === 'number' && patch.holidaysTakenThisMonth >= 0) {
      this.state.owner.holidaysTakenThisMonth = Math.min(31, Math.round(patch.holidaysTakenThisMonth));
    }
    if (typeof patch.weeklyOffDays === 'string' && patch.weeklyOffDays.trim()) {
      this.state.owner.weeklyOffDays = patch.weeklyOffDays.trim();
    }
    if (typeof patch.workShift === 'string' && patch.workShift.trim()) {
      this.state.owner.workShift = patch.workShift.trim();
    }
    if (typeof patch.activeComputerApp === 'string' && patch.activeComputerApp.trim()) {
      this.state.owner.activeComputerApp = patch.activeComputerApp.trim();
    }
    this.addAudit(
      actorId,
      'Account',
      `Updated Boss/Company profile (${this.state.companyName} · ${this.state.owner.name})`,
      'OWNER'
    );
    this.saveState();
    return { ok: true };
  }

  public updateOfficePolicy(
    actorId: string,
    patch: Partial<OfficeSchedulePolicy>
  ): { ok: true } {
    const p = this.state.officePolicy;
    if (typeof patch.monthLabel === 'string' && patch.monthLabel.trim()) {
      p.monthLabel = patch.monthLabel.trim();
    }
    if (typeof patch.currency === 'string' && patch.currency.trim()) {
      p.currency = patch.currency.trim().slice(0, 4);
    }
    if (typeof patch.monthlyBudget === 'number' && patch.monthlyBudget >= 0) {
      p.monthlyBudget = Math.round(patch.monthlyBudget);
    }
    if (typeof patch.workingDaysSchedule === 'string' && patch.workingDaysSchedule.trim()) {
      p.workingDaysSchedule = patch.workingDaysSchedule.trim();
    }
    if (typeof patch.officeHours === 'string' && patch.officeHours.trim()) {
      p.officeHours = patch.officeHours.trim();
    }
    if (typeof patch.totalWorkingDaysInMonth === 'number' && patch.totalWorkingDaysInMonth > 0) {
      p.totalWorkingDaysInMonth = Math.min(31, Math.round(patch.totalWorkingDaysInMonth));
    }
    if (typeof patch.totalHolidaysInMonth === 'number' && patch.totalHolidaysInMonth >= 0) {
      p.totalHolidaysInMonth = Math.min(31, Math.round(patch.totalHolidaysInMonth));
    }
    this.addAudit(actorId, 'Account', `Updated office schedule & monthly budget (${p.monthLabel})`, 'OFFICE');
    this.saveState();
    return { ok: true };
  }

  public addMonthlyExpense(
    actorId: string,
    input: {
      title: string;
      category: MonthlyExpense['category'];
      vendor: string;
      amount: number;
      dueDate: string;
      status?: 'Paid' | 'Scheduled';
      notes?: string;
    }
  ): MonthlyExpense {
    const expense: MonthlyExpense = {
      id: `EXP-${String(this.state.monthlyExpenses.length + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`,
      title: input.title.trim(),
      category: input.category,
      vendor: input.vendor.trim() || 'Studio Vendor',
      amount: Math.max(0, Math.round(input.amount)),
      dueDate: input.dueDate || new Date().toISOString().slice(0, 10),
      status: input.status ?? 'Scheduled',
      notes: input.notes?.trim() || undefined,
    };
    this.state.monthlyExpenses.unshift(expense);
    this.addAudit(
      actorId,
      'Account',
      `Added monthly expense "${expense.title}" (${this.state.officePolicy.currency}${expense.amount})`,
      expense.id
    );
    this.saveState();
    return expense;
  }

  public toggleMonthlyExpenseStatus(actorId: string, expenseId: string): MonthlyExpense | null {
    const exp = this.state.monthlyExpenses.find((e) => e.id === expenseId);
    if (!exp) return null;
    exp.status = exp.status === 'Paid' ? 'Scheduled' : 'Paid';
    this.addAudit(actorId, 'Account', `Marked expense "${exp.title}" as ${exp.status}`, exp.id);
    this.saveState();
    return exp;
  }

  public deleteMonthlyExpense(actorId: string, expenseId: string): boolean {
    const idx = this.state.monthlyExpenses.findIndex((e) => e.id === expenseId);
    if (idx === -1) return false;
    const [removed] = this.state.monthlyExpenses.splice(idx, 1);
    this.addAudit(actorId, 'Account', `Removed monthly expense "${removed.title}"`, removed.id);
    this.saveState();
    return true;
  }

  public addHoliday(
    actorId: string,
    input: { date: string; title: string; type: OfficeHoliday['type']; notes: string }
  ): OfficeHoliday {
    const holiday: OfficeHoliday = {
      id: `HOL-${Date.now().toString().slice(-4)}`,
      date: input.date,
      title: input.title.trim(),
      type: input.type,
      notes: input.notes.trim() || 'Scheduled office holiday',
    };
    this.state.holidays.push(holiday);
    this.state.holidays.sort((a, b) => a.date.localeCompare(b.date));
    this.state.officePolicy.totalHolidaysInMonth = this.state.holidays.length;
    this.addAudit(actorId, 'Leave', `Added office holiday "${holiday.title}" on ${holiday.date}`, holiday.id);
    this.saveState();
    return holiday;
  }

  public deleteHoliday(actorId: string, holidayId: string): boolean {
    const idx = this.state.holidays.findIndex((h) => h.id === holidayId);
    if (idx === -1) return false;
    const [removed] = this.state.holidays.splice(idx, 1);
    this.state.officePolicy.totalHolidaysInMonth = this.state.holidays.length;
    this.addAudit(actorId, 'Leave', `Removed office holiday "${removed.title}"`, removed.id);
    this.saveState();
    return true;
  }

  public transferEmployee(
    actorId: string,
    employeeId: string,
    targetTeamId: string
  ): { ok: true; employee: EmployeePublic } | { ok: false; error: string } {
    const emp = this.state.employees.find((e) => e.id === employeeId);
    const team = this.state.teams.find((t) => t.id === targetTeamId);
    if (!emp) return { ok: false, error: 'Employee not found.' };
    if (!team) return { ok: false, error: 'Target team not found.' };
    if (emp.roleLevel === 'CEO' || emp.roleLevel === 'MANAGER') {
      return { ok: false, error: 'Executive leadership accounts cannot be moved into a single team.' };
    }

    const oldTeam = this.state.teams.find((t) => t.id === emp.teamId);
    emp.teamId = team.id;
    emp.departmentId = team.departmentId;
    if (emp.id !== team.leaderId) {
      emp.managerId = team.leaderId;
      if (emp.roleLevel === 'TEAM_LEADER') {
        emp.roleLevel = 'EMPLOYEE';
      }
    }

    // Update team chamber membership while keeping old chat history untouched
    for (const conv of this.state.conversations) {
      if (conv.type === 'TEAM_CHAMBER') {
        if (conv.teamId === team.id && !conv.memberIds.includes(emp.id)) {
          conv.memberIds.push(emp.id);
        }
      }
    }

    this.addAudit(
      actorId,
      'Transfer',
      `Transferred ${emp.name} (${emp.id}) from ${oldTeam?.name ?? 'Unassigned'} to ${team.name}`,
      emp.id
    );
    this.saveState();
    return { ok: true, employee: this.stripSecrets(emp) };
  }

  public addEmployee(
    actorId: string,
    input: {
      name: string;
      title: string;
      roleLevel: RoleLevel;
      teamId: string;
      workerKind: 'AI' | 'HUMAN';
      skills: string[];
    }
  ): { ok: true; employee: EmployeePublic; tempPassword: string } | { ok: false; error: string } {
    const team = this.state.teams.find((t) => t.id === input.teamId);
    if (!team) return { ok: false, error: 'Selected team does not exist.' };
    const nextNum = this.state.employees.length + 1;
    const id = `E${String(nextNum).padStart(3, '0')}`;
    const baseUser = input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.');
    const username = this.state.employees.some((e) => e.username === baseUser)
      ? `${baseUser}.${nextNum}`
      : baseUser;
    const tempPassword = `Titan@${Math.floor(1000 + Math.random() * 9000)}`;
    const { hash, salt } = hashPassword(tempPassword);

    const topManager = this.state.employees.find((e) => e.roleLevel === 'MANAGER');
    const topPm = this.state.employees.find((e) => e.roleLevel === 'PROJECT_MANAGER');
    const resolvedManagerId =
      input.roleLevel === 'MANAGER'
        ? 'OWNER'
        : input.roleLevel === 'PROJECT_MANAGER'
          ? (topManager?.id ?? 'OWNER')
          : (topPm?.id ?? team.leaderId);

    const record: EmployeeRecord = {
      id,
      username,
      name: input.name.trim(),
      title: input.title.trim(),
      roleLevel: input.roleLevel,
      workerKind: input.workerKind,
      departmentId: team.departmentId,
      teamId: input.roleLevel === 'MANAGER' ? null : team.id,
      managerId: resolvedManagerId,
      skills: input.skills.length > 0 ? input.skills : ['General Operations'],
      agentModel: input.workerKind === 'AI' ? 'gemini-4-hydrogen' : 'Human Account',
      agentPersona: `${input.title.trim()} in ${team.name}.`,
      agentPaused: false,
      accountDisabled: false,
      onLeave: false,
      presence: 'NEVER_LOGGED_IN',
      lastLoginAt: null,
      lastLogoutAt: null,
      lastDevice: null,
      performanceScore: 90,
      monthlySalary: input.roleLevel === 'MANAGER' ? 8800 : input.roleLevel === 'PROJECT_MANAGER' ? 7200 : 5200,
      bonusThisMonth: 0,
      salaryStatus: 'Scheduled',
      workingDaysPerMonth: this.state.officePolicy.totalWorkingDaysInMonth || 22,
      daysWorkedThisMonth: 15,
      holidaysTakenThisMonth: 0,
      weeklyOffDays: 'Sat & Sun',
      workShift: this.state.officePolicy.officeHours || '09:30 AM – 06:30 PM',
      activeComputerApp: `${input.title.trim()} Workspace`,
      computerScreenMode:
        input.roleLevel === 'MANAGER'
          ? 'MANAGER_OPS'
          : input.roleLevel === 'PROJECT_MANAGER'
            ? 'PM_KANBAN'
            : 'FRONTEND_CODE',
      passwordHash: hash,
      passwordSalt: salt,
    };

    this.state.employees.push(record);
    ensureAllMembersHaveProjectTasks(this.state);

    const mainConv = this.state.conversations.find((c) => c.id === 'CONV-MAIN');
    if (mainConv && !mainConv.memberIds.includes(id)) mainConv.memberIds.push(id);
    const teamConv = this.state.conversations.find((c) => c.teamId === team.id);
    if (teamConv && !teamConv.memberIds.includes(id)) teamConv.memberIds.push(id);

    this.addAudit(actorId, 'Account', `Created member account ${record.name} (${id}) as ${record.roleLevel}`, id);
    this.saveState();
    return { ok: true, employee: this.stripSecrets(record), tempPassword };
  }

  public updateEmployee(
    actorId: string,
    employeeId: string,
    patch: Partial<{
      name: string;
      title: string;
      roleLevel: RoleLevel;
      skills: string[];
      agentPersona: string;
      managerId: string | null;
      accountDisabled: boolean;
      agentPaused: boolean;
      onLeave: boolean;
      leaveReason: string;
      workerKind: 'AI' | 'HUMAN';
      presence: 'ONLINE' | 'OFFLINE';
      monthlySalary: number;
      bonusThisMonth: number;
      salaryStatus: 'Paid' | 'Scheduled';
      workingDaysPerMonth: number;
      daysWorkedThisMonth: number;
      holidaysTakenThisMonth: number;
      weeklyOffDays: string;
      workShift: string;
      activeComputerApp: string;
    }>
  ): { ok: true; employee: EmployeePublic } | { ok: false; error: string } {
    const emp = this.state.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, error: 'Employee not found.' };

    let profileEdited = false;
    if (typeof patch.name === 'string' && patch.name.trim()) {
      emp.name = patch.name.trim();
      profileEdited = true;
    }
    if (typeof patch.title === 'string' && patch.title.trim()) {
      emp.title = patch.title.trim();
      profileEdited = true;
    }
    if (typeof patch.agentPersona === 'string' && patch.agentPersona.trim()) {
      emp.agentPersona = patch.agentPersona.trim();
      profileEdited = true;
    }
    if (Array.isArray(patch.skills)) {
      emp.skills = patch.skills.map((s) => s.trim()).filter(Boolean);
      profileEdited = true;
    }
    if (typeof patch.workerKind === 'string') {
      emp.workerKind = patch.workerKind;
      emp.agentModel = patch.workerKind === 'AI' ? 'gemini-4-hydrogen' : 'Human Account';
      profileEdited = true;
    }
    if (typeof patch.monthlySalary === 'number' && patch.monthlySalary >= 0) {
      emp.monthlySalary = Math.round(patch.monthlySalary);
      profileEdited = true;
    }
    if (typeof patch.bonusThisMonth === 'number' && patch.bonusThisMonth >= 0) {
      emp.bonusThisMonth = Math.round(patch.bonusThisMonth);
      profileEdited = true;
    }
    if (patch.salaryStatus === 'Paid' || patch.salaryStatus === 'Scheduled') {
      emp.salaryStatus = patch.salaryStatus;
      profileEdited = true;
    }
    if (typeof patch.workingDaysPerMonth === 'number' && patch.workingDaysPerMonth > 0) {
      emp.workingDaysPerMonth = Math.min(31, Math.round(patch.workingDaysPerMonth));
      profileEdited = true;
    }
    if (typeof patch.daysWorkedThisMonth === 'number' && patch.daysWorkedThisMonth >= 0) {
      emp.daysWorkedThisMonth = Math.min(31, Math.round(patch.daysWorkedThisMonth));
      profileEdited = true;
    }
    if (typeof patch.holidaysTakenThisMonth === 'number' && patch.holidaysTakenThisMonth >= 0) {
      emp.holidaysTakenThisMonth = Math.min(31, Math.round(patch.holidaysTakenThisMonth));
      profileEdited = true;
    }
    if (typeof patch.weeklyOffDays === 'string' && patch.weeklyOffDays.trim()) {
      emp.weeklyOffDays = patch.weeklyOffDays.trim();
      profileEdited = true;
    }
    if (typeof patch.workShift === 'string' && patch.workShift.trim()) {
      emp.workShift = patch.workShift.trim();
      profileEdited = true;
    }
    if (typeof patch.activeComputerApp === 'string' && patch.activeComputerApp.trim()) {
      emp.activeComputerApp = patch.activeComputerApp.trim();
      profileEdited = true;
    }
    if (
      patch.roleLevel &&
      ['MANAGER', 'PROJECT_MANAGER', 'TEAM_LEADER', 'EMPLOYEE'].includes(patch.roleLevel)
    ) {
      emp.roleLevel = patch.roleLevel;
      const defaultTeam = this.state.teams[0];
      const topManager = this.state.employees.find(
        (e) => e.roleLevel === 'MANAGER' && e.id !== emp.id
      );
      const topPm = this.state.employees.find(
        (e) => e.roleLevel === 'PROJECT_MANAGER' && e.id !== emp.id
      );
      if (patch.roleLevel === 'MANAGER') {
        emp.managerId = 'OWNER';
        emp.teamId = null;
      } else if (patch.roleLevel === 'PROJECT_MANAGER') {
        emp.managerId = topManager?.id ?? 'OWNER';
        if (defaultTeam) emp.teamId = defaultTeam.id;
      } else {
        emp.managerId = topPm?.id ?? defaultTeam?.leaderId ?? 'OWNER';
        if (defaultTeam && !emp.teamId) emp.teamId = defaultTeam.id;
      }
      profileEdited = true;
    }
    if (patch.managerId !== undefined) {
      emp.managerId = patch.managerId;
      profileEdited = true;
    }
    if (profileEdited) {
      this.addAudit(
        actorId,
        'Account',
        `Updated profile/role for ${emp.name} (${emp.title} · ${emp.roleLevel})`,
        emp.id
      );
    }

    if (typeof patch.accountDisabled === 'boolean') {
      emp.accountDisabled = patch.accountDisabled;
      if (patch.accountDisabled) {
        emp.presence = 'OFFLINE';
        for (const [tok, sess] of this.sessions.entries()) {
          if (sess.userId === emp.id) this.sessions.delete(tok);
        }
      }
      this.addAudit(
        actorId,
        'Account',
        `${patch.accountDisabled ? 'Disabled' : 'Re-enabled'} login account for ${emp.name}`,
        emp.id
      );
    }
    if (typeof patch.agentPaused === 'boolean') {
      emp.agentPaused = patch.agentPaused;
      this.addAudit(
        actorId,
        'Account',
        `${patch.agentPaused ? 'Paused' : 'Resumed'} AI Agent execution for ${emp.name}`,
        emp.id
      );
    }
    if (typeof patch.onLeave === 'boolean') {
      emp.onLeave = patch.onLeave;
      emp.leaveReason = patch.onLeave ? (patch.leaveReason || 'Approved leave') : undefined;
      this.addAudit(
        actorId,
        'Leave',
        `${patch.onLeave ? 'Placed on leave' : 'Returned from leave'}: ${emp.name}`,
        emp.id
      );
    }

    this.saveState();
    return { ok: true, employee: this.stripSecrets(emp) };
  }

  public resetEmployeePassword(
    actorId: string,
    employeeId: string
  ): { ok: true; tempPassword: string } | { ok: false; error: string } {
    const emp = this.state.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, error: 'Employee not found.' };
    const tempPassword = `Titan@${Math.floor(1000 + Math.random() * 9000)}`;
    const { hash, salt } = hashPassword(tempPassword);
    emp.passwordHash = hash;
    emp.passwordSalt = salt;
    this.addAudit(actorId, 'Account', `Reset password for ${emp.name} (${emp.username})`, emp.id);
    this.saveState();
    return { ok: true, tempPassword };
  }

  public toggleTeamHoliday(
    actorId: string,
    teamId: string,
    onHoliday: boolean,
    reason?: string
  ): { ok: true } | { ok: false; error: string } {
    const team = this.state.teams.find((t) => t.id === teamId);
    if (!team) return { ok: false, error: 'Team not found.' };
    team.onHoliday = onHoliday;
    team.holidayReason = onHoliday ? (reason || 'Owner-declared team holiday') : undefined;
    for (const emp of this.state.employees) {
      if (emp.teamId === teamId) {
        emp.onLeave = onHoliday;
        emp.leaveReason = onHoliday ? team.holidayReason : undefined;
      }
    }
    this.addAudit(
      actorId,
      'Leave',
      `${onHoliday ? 'Placed entire team on holiday' : 'Returned team to active duty'}: ${team.name}`,
      team.id
    );
    this.saveState();
    return { ok: true };
  }

  public createProject(
    actorId: string,
    input: { name: string; description: string; departmentId: string; pmId: string; teamIds: string[]; deadline: string }
  ): Project {
    const num = this.state.projects.length + 1;
    const project: Project = {
      id: `PRJ-${String(num).padStart(2, '0')}`,
      code: `PRJ-${100 + num}`,
      name: input.name.trim(),
      description: input.description.trim(),
      departmentId: input.departmentId,
      pmId: input.pmId,
      teamIds: input.teamIds,
      status: 'Active',
      deadline: input.deadline,
      progress: 10,
      createdAt: new Date().toISOString(),
    };
    this.state.projects.unshift(project);
    this.addAudit(actorId, 'Task', `Created project ${project.name}`, project.id);
    this.saveState();
    return project;
  }

  public toggleProjectStatus(actorId: string, projectId: string, status: Project['status']): Project | null {
    const prj = this.state.projects.find((p) => p.id === projectId);
    if (!prj) return null;
    prj.status = status;
    this.addAudit(actorId, 'Task', `Set project ${prj.name} status to ${status}`, prj.id);
    this.saveState();
    return prj;
  }

  public createTask(
    actorId: string,
    input: {
      title: string;
      description: string;
      assignedToId: string;
      projectId?: string | null;
      priority?: TaskPriority;
      deadline?: string;
      estimatedHours?: number;
      hoursWorked?: number;
      status?: TaskStatus;
      evidenceSummary?: string;
      evidenceArtifact?: string;
    }
  ): Task {
    const assignee = this.findAccountById(input.assignedToId);
    const actor = this.findAccountById(actorId);
    const num = 100 + this.state.tasks.length + 1;
    const now = new Date().toISOString();
    const initialStatus = input.status ?? 'Assigned';
    const estimatedHours =
      typeof input.estimatedHours === 'number' && input.estimatedHours > 0
        ? input.estimatedHours
        : 12;
    const hoursWorked =
      typeof input.hoursWorked === 'number' && input.hoursWorked >= 0 ? input.hoursWorked : 0;
    const task: Task = {
      id: `TSK-${num}`,
      code: `TITAN-${num}`,
      title: input.title.trim(),
      description: input.description.trim(),
      projectId: input.projectId ?? null,
      assignedById: actorId,
      assignedToId: input.assignedToId,
      teamId: assignee?.teamId ?? null,
      priority: input.priority ?? 'Medium',
      status: initialStatus,
      deadline: input.deadline || new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10),
      estimatedHours,
      hoursWorked,
      evidenceSummary: input.evidenceSummary,
      evidenceArtifact: input.evidenceArtifact,
      createdAt: now,
      updatedAt: now,
      history: [
        {
          id: `TH-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          status: initialStatus,
          actorId,
          actorName: actor?.name ?? actorId,
          note: `Task assigned to ${assignee?.name ?? input.assignedToId}`,
          timestamp: now,
        },
      ],
    };
    this.state.tasks.unshift(task);
    this.addAudit(actorId, 'Task', `Assigned task "${task.title}" to ${assignee?.name ?? input.assignedToId}`, task.id);
    this.saveState();
    return task;
  }

  public logTaskHours(
    actorId: string,
    taskId: string,
    hoursToAdd: number,
    estimatedHours?: number
  ): { ok: true; task: Task } | { ok: false; error: string } {
    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, error: 'Task not found.' };
    if (typeof estimatedHours === 'number' && estimatedHours > 0) {
      task.estimatedHours = Math.round(estimatedHours * 2) / 2;
    }
    if (typeof hoursToAdd === 'number' && hoursToAdd !== 0) {
      task.hoursWorked = Math.max(
        0,
        Math.round((task.hoursWorked + hoursToAdd) * 2) / 2
      );
    }
    const now = new Date().toISOString();
    task.updatedAt = now;
    const actor = this.findAccountById(actorId);
    const remaining = Math.max(0, Math.round((task.estimatedHours - task.hoursWorked) * 2) / 2);
    task.history.push({
      id: `TH-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      status: task.status,
      actorId,
      actorName: actor?.name ?? actorId,
      note: `Logged ${hoursToAdd > 0 ? `+${hoursToAdd}h` : `${hoursToAdd}h`} work time (${task.hoursWorked}h used, ${remaining}h remaining).`,
      timestamp: now,
    });
    this.addAudit(actorId, 'Task', `Logged work hours on ${task.code} (${task.hoursWorked}h / ${task.estimatedHours}h)`, task.id);
    this.saveState();
    return { ok: true, task };
  }

  public updateTaskStatus(
    actorId: string,
    actorRole: RoleLevel,
    taskId: string,
    nextStatus: TaskStatus,
    note?: string,
    evidenceSummary?: string,
    evidenceArtifact?: string
  ): { ok: true; task: Task } | { ok: false; error: string } {
    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, error: 'Task not found.' };

    // Strict verification governance: regular employees cannot jump directly to Verified or Completed
    if (
      (nextStatus === 'Verified' || nextStatus === 'Completed') &&
      actorRole === 'EMPLOYEE'
    ) {
      return {
        ok: false,
        error: 'Employees must submit evidence for Team Leader / PM verification before a task can be marked Verified or Completed.',
      };
    }

    if (nextStatus === 'Submitted' && !evidenceSummary && !task.evidenceSummary) {
      return {
        ok: false,
        error: 'Please attach a brief deliverable/evidence summary when submitting work.',
      };
    }

    const actor = this.findAccountById(actorId);
    const now = new Date().toISOString();
    task.status = nextStatus;
    task.updatedAt = now;
    if (evidenceSummary) task.evidenceSummary = evidenceSummary;
    if (evidenceArtifact) task.evidenceArtifact = evidenceArtifact;
    if (nextStatus === 'Verified' || nextStatus === 'Completed') {
      task.verifiedById = actorId;
      if (note) task.reviewerNote = note;
    }
    if (nextStatus === 'Rejected / Rework Required' && note) {
      task.reviewerNote = note;
    }

    task.history.push({
      id: `TH-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      status: nextStatus,
      actorId,
      actorName: actor?.name ?? actorId,
      note: note || `Moved status to ${nextStatus}`,
      timestamp: now,
    });

    this.addAudit(actorId, 'Task', `Updated ${task.code} to ${nextStatus}`, task.id);
    this.saveState();
    return { ok: true, task };
  }

  public ensureDirectConversation(userAId: string, userBId: string): Conversation {
    const existing = this.state.conversations.find(
      (c) =>
        c.type === 'DIRECT' &&
        c.memberIds.length === 2 &&
        c.memberIds.includes(userAId) &&
        c.memberIds.includes(userBId)
    );
    if (existing) return existing;

    const other = this.findAccountById(userBId);
    const conv: Conversation = {
      id: `CONV-DM-${[userAId, userBId].sort().join('-')}`,
      name: other?.name ?? userBId,
      type: 'DIRECT',
      memberIds: [userAId, userBId],
      description: other ? `${other.title} (${other.id})` : 'Direct message',
    };
    this.state.conversations.push(conv);
    this.saveState();
    return conv;
  }

  public createPrivateGroup(actorId: string, name: string, memberIds: string[]): Conversation {
    const unique = Array.from(new Set([actorId, ...memberIds]));
    const conv: Conversation = {
      id: `CONV-GRP-${Date.now()}`,
      name: name.trim(),
      type: 'PRIVATE_GROUP',
      memberIds: unique,
      description: `Private workspace group (${unique.length} members)`,
    };
    this.state.conversations.push(conv);
    this.addAudit(actorId, 'Account', `Created private chat group "${conv.name}"`, conv.id);
    this.saveState();
    return conv;
  }

  public addMessage(input: {
    conversationId: string;
    senderId: string;
    content: string;
    attachmentName?: string;
    linkedTaskId?: string;
  }): ChatMessage {
    const sender = this.findAccountById(input.senderId);
    const msg: ChatMessage = {
      id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      conversationId: input.conversationId,
      senderId: input.senderId,
      senderName: sender?.name ?? input.senderId,
      senderTitle: sender?.title ?? 'Member',
      content: input.content.trim(),
      attachmentName: input.attachmentName,
      linkedTaskId: input.linkedTaskId,
      createdAt: new Date().toISOString(),
      readByIds: [input.senderId],
    };
    this.state.messages.push(msg);
    if (this.state.messages.length > 600) {
      this.state.messages = this.state.messages.slice(-600);
    }
    this.saveState();
    return msg;
  }

  public createApproval(input: {
    title: string;
    category: ApprovalRequest['category'];
    requestedById: string;
    description: string;
    impactScope: string;
    linkedTaskId?: string;
  }): ApprovalRequest {
    const reqBy = this.findAccountById(input.requestedById);
    const approval: ApprovalRequest = {
      id: `APR-${String(this.state.approvals.length + 1).padStart(2, '0')}`,
      title: input.title,
      category: input.category,
      requestedById: input.requestedById,
      requestedByName: reqBy?.name ?? input.requestedById,
      description: input.description,
      impactScope: input.impactScope,
      status: 'Pending',
      linkedTaskId: input.linkedTaskId,
      createdAt: new Date().toISOString(),
    };
    this.state.approvals.unshift(approval);
    this.addAudit(input.requestedById, 'Approval', `Submitted approval request: ${approval.title}`, approval.id);
    this.saveState();
    return approval;
  }

  public resolveApproval(
    actorId: string,
    approvalId: string,
    decision: 'Approved' | 'Rejected',
    ownerNote?: string
  ): ApprovalRequest | null {
    const apr = this.state.approvals.find((a) => a.id === approvalId);
    if (!apr) return null;
    apr.status = decision;
    apr.ownerNote = ownerNote?.trim() || (decision === 'Approved' ? 'Authorized by Company Owner.' : 'Declined by Company Owner.');
    apr.resolvedAt = new Date().toISOString();

    if (apr.linkedTaskId) {
      const task = this.state.tasks.find((t) => t.id === apr.linkedTaskId);
      if (task) {
        task.status = decision === 'Approved' ? 'In Progress' : 'Rejected / Rework Required';
        task.updatedAt = new Date().toISOString();
        task.history.push({
          id: `TH-${Date.now()}`,
          status: task.status,
          actorId,
          actorName: this.findAccountById(actorId)?.name ?? 'Owner',
          note: `Owner ${decision.toLowerCase()} ${apr.id}: ${apr.ownerNote}`,
          timestamp: new Date().toISOString(),
        });
      }
    }

    // Update any waiting automation run if approved
    for (const run of this.state.automationRuns) {
      if (run.status === 'Waiting Approval' && run.evidenceLog.includes(apr.id)) {
        run.status = decision === 'Approved' ? 'Completed' : 'Stopped by Owner';
        run.endedAt = new Date().toISOString();
        run.evidenceLog =
          decision === 'Approved'
            ? `Owner approved ${apr.id}. Executed authorized connector and archived verified report.`
            : `Owner declined ${apr.id}. Action cancelled with zero external calls.`;
      }
    }

    this.addAudit(actorId, 'Approval', `${decision} request "${apr.title}"`, apr.id);
    this.saveState();
    return apr;
  }

  public recordCommandRun(run: CommandRun): void {
    this.state.commandRuns.unshift(run);
    if (this.state.commandRuns.length > 50) {
      this.state.commandRuns = this.state.commandRuns.slice(0, 50);
    }
    this.addAudit(run.issuedById, 'AI Command', `Issued directive to ${run.targetName}: "${run.instruction.slice(0, 72)}"`, run.id);
    this.saveState();
  }

  public toggleAutomationPolicy(actorId: string, appName: string, allowed: boolean, requiresApproval: boolean): void {
    const policy = this.state.automationPolicies.find((p) => p.appName === appName);
    if (!policy) return;
    policy.allowed = allowed;
    policy.requiresApproval = requiresApproval;
    this.addAudit(
      actorId,
      'Automation',
      `Updated desktop policy for ${appName} (allowed=${allowed}, approval=${requiresApproval})`,
      appName
    );
    this.saveState();
  }

  public triggerEmergencyStop(actorId: string, stop: boolean): void {
    this.state.automationEmergencyStopped = stop;
    if (stop) {
      const now = new Date().toISOString();
      for (const run of this.state.automationRuns) {
        if (run.status === 'Running' || run.status === 'Waiting Approval') {
          run.status = 'Stopped by Owner';
          run.endedAt = now;
          run.evidenceLog = `${run.evidenceLog} [HALTED BY OWNER EMERGENCY STOP]`;
        }
      }
    }
    this.addAudit(
      actorId,
      'Automation',
      stop ? 'ACTIVATED Emergency Stop across all Desktop Automations' : 'Cleared Desktop Automation Emergency Stop',
      'Desktop Agent'
    );
    this.saveState();
  }

  // --- Continuous LinkedIn Data Extraction Jobs ---
  public createLinkedInJob(
    actorId: string,
    input: {
      title: string;
      assignedToId: string;
      dataType: LinkedInDataType;
      targetQuery: string;
      location: string;
      industry: string;
      durationMinutes: number;
      excelColumns: string[];
      templateFileName?: string;
    }
  ): { ok: true; job: LinkedInExtractionJob } | { ok: false; error: string } {
    const assignee = this.findAccountById(input.assignedToId);
    if (!assignee) {
      return { ok: false, error: 'Selected employee was not found.' };
    }
    if (assignee.accountDisabled) {
      return { ok: false, error: `${assignee.name}'s account is currently disabled.` };
    }
    if (assignee.onLeave) {
      return { ok: false, error: `${assignee.name} is currently on leave. Pick an active employee.` };
    }

    const durationMinutes = Math.max(1, Math.min(480, Math.round(input.durationMinutes || 5)));
    const durationMs = durationMinutes * 60_000;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const endsAtIso = new Date(nowMs + durationMs).toISOString();

    const cleanedCols = Array.from(
      new Set(
        input.excelColumns
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );
    const excelColumns =
      cleanedCols.length > 0
        ? cleanedCols
        : [
            'Full Name',
            'Role / Headline',
            'Company',
            'Location',
            'Industry',
            'LinkedIn URL',
            'Website',
            'Public Email / Contact',
            'Summary / Experience',
            'Data Type',
            'Source URL',
          ];

    const jobNum = (this.state.linkedinJobs?.length ?? 0) + 1;
    const jobId = `LI-${String(jobNum).padStart(2, '0')}-${String(nowMs).slice(-4)}`;

    // Create linked Task so progress & hours reflect everywhere (Dashboard, Tasks, 3D Office, Drawer)
    const linkedTask = this.createTask(actorId, {
      title: input.title.trim() || `LinkedIn ${input.dataType} Extraction: ${input.targetQuery.trim()}`,
      description: `Continuous ${durationMinutes}-minute LinkedIn ${input.dataType} data extraction for "${input.targetQuery.trim()}" (${input.location || 'Global'}). Exports directly to custom Excel format (${excelColumns.length} columns).`,
      assignedToId: assignee.id,
      projectId: this.state.projects[0]?.id ?? null,
      priority: 'High',
      deadline: new Date(nowMs + Math.max(durationMs, 86_400_000)).toISOString().slice(0, 10),
      estimatedHours: Math.max(0.25, Math.round((durationMinutes / 60) * 100) / 100),
      status: 'In Progress',
      evidenceArtifact: `${jobId.toLowerCase()}-linkedin-data.xlsx`,
    });

    // Update employee's live 3D workstation screen header & presence
    assignee.presence = 'ONLINE';
    assignee.activeComputerApp = `LinkedIn Extractor · ${input.targetQuery.trim().slice(0, 28)}`;

    const job: LinkedInExtractionJob = {
      id: jobId,
      title: input.title.trim() || `LinkedIn ${input.dataType}: ${input.targetQuery.trim()}`,
      assignedToId: assignee.id,
      assignedToName: assignee.name,
      assignedById: actorId,
      linkedTaskId: linkedTask.id,
      dataType: input.dataType,
      targetQuery: input.targetQuery.trim(),
      location: input.location.trim() || 'Global',
      industry: input.industry.trim() || 'All Industries',
      durationMinutes,
      remainingMs: durationMs,
      startedAt: nowIso,
      endsAt: endsAtIso,
      lastBatchAt: null,
      completedAt: null,
      status: 'Running',
      batchesCompleted: 0,
      excelColumns,
      templateFileName: input.templateFileName?.trim() || undefined,
      providerUsed: process.env.SERPER_API_KEY
        ? 'Gemini 4 Hydrogen + Google Search Grounding + Serper API'
        : 'Gemini 4 Hydrogen + Google Search Grounding',
      records: [],
      logs: [
        {
          id: `LILOG-${nowMs}`,
          timestamp: nowIso,
          message: `Assigned ${durationMinutes} min continuous LinkedIn (${input.dataType}) extraction to ${assignee.name}. Starting Batch #1...`,
          level: 'info',
        },
      ],
    };

    if (!Array.isArray(this.state.linkedinJobs)) {
      this.state.linkedinJobs = [];
    }
    this.state.linkedinJobs.unshift(job);
    this.addAudit(
      actorId,
      'Task',
      `Assigned continuous ${durationMinutes}m LinkedIn extraction (${job.id}) to ${assignee.name}`,
      job.id
    );
    this.saveState();
    return { ok: true, job };
  }

  public getLinkedInJob(jobId: string): LinkedInExtractionJob | undefined {
    return (this.state.linkedinJobs || []).find((j) => j.id === jobId);
  }

  public appendLinkedInBatch(
    jobId: string,
    payload: {
      records: LinkedInRecord[];
      batchSummary: string;
      providerUsed: string;
      elapsedBatchHours: number;
    }
  ): { added: number; total: number } | null {
    const job = this.getLinkedInJob(jobId);
    if (!job) return null;

    const existingKeys = new Set<string>();
    for (const r of job.records) {
      if (r.linkedinUrl) existingKeys.add(r.linkedinUrl.toLowerCase());
      const firstTwo = Object.values(r.fields)
        .slice(0, 2)
        .join('|')
        .toLowerCase();
      if (firstTwo) existingKeys.add(firstTwo);
    }

    let added = 0;
    for (const rec of payload.records) {
      const urlKey = rec.linkedinUrl?.toLowerCase();
      const valKey = Object.values(rec.fields)
        .slice(0, 2)
        .join('|')
        .toLowerCase();
      if ((urlKey && existingKeys.has(urlKey)) || (valKey && existingKeys.has(valKey))) {
        continue;
      }
      if (urlKey) existingKeys.add(urlKey);
      if (valKey) existingKeys.add(valKey);
      job.records.push(rec);
      added += 1;
    }

    const now = new Date().toISOString();
    job.batchesCompleted += 1;
    job.lastBatchAt = now;
    job.providerUsed = payload.providerUsed;
    job.remainingMs =
      job.status === 'Running'
        ? Math.max(0, new Date(job.endsAt).getTime() - Date.now())
        : job.remainingMs;

    job.logs.unshift({
      id: `LILOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now,
      message: `Batch #${job.batchesCompleted}: +${added} unique rows (${job.records.length} total). ${payload.batchSummary}`,
      addedCount: added,
      level: added > 0 ? 'success' : 'info',
    });
    if (job.logs.length > 60) {
      job.logs = job.logs.slice(0, 60);
    }

    // Increment linked task worked hours smoothly
    const task = this.state.tasks.find((t) => t.id === job.linkedTaskId);
    if (task) {
      task.hoursWorked = Math.min(
        task.estimatedHours,
        Math.round(((task.hoursWorked ?? 0) + payload.elapsedBatchHours) * 100) / 100
      );
      task.updatedAt = now;
      task.evidenceSummary = `Collected ${job.records.length} verified LinkedIn records across ${job.batchesCompleted} batch(es). Ready for Excel (.xlsx) download.`;
    }

    this.saveState();
    return { added, total: job.records.length };
  }

  public logLinkedInJobEvent(
    jobId: string,
    message: string,
    level: LinkedInJobLog['level'] = 'info'
  ): void {
    const job = this.getLinkedInJob(jobId);
    if (!job) return;
    job.logs.unshift({
      id: `LILOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      message,
      level,
    });
    if (job.logs.length > 60) job.logs = job.logs.slice(0, 60);
    this.saveState();
  }

  public setLinkedInJobStatus(
    actorId: string,
    jobId: string,
    nextStatus: LinkedInExtractionJob['status'],
    reason?: string
  ): LinkedInExtractionJob | null {
    const job = this.getLinkedInJob(jobId);
    if (!job) return null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (nextStatus === 'Paused' && job.status === 'Running') {
      job.remainingMs = Math.max(0, new Date(job.endsAt).getTime() - nowMs);
      job.status = 'Paused';
    } else if (nextStatus === 'Running' && job.status === 'Paused') {
      const rem = job.remainingMs > 15_000 ? job.remainingMs : 60_000;
      job.endsAt = new Date(nowMs + rem).toISOString();
      job.remainingMs = rem;
      job.status = 'Running';
    } else if (nextStatus === 'Completed' || nextStatus === 'Stopped') {
      job.status = nextStatus;
      job.remainingMs = 0;
      job.completedAt = nowIso;

      // Mark linked task submitted/completed with Excel deliverable & publish to Team Chamber files
      const task = this.state.tasks.find((t) => t.id === job.linkedTaskId);
      if (task) {
        if (nextStatus === 'Completed') {
          task.hoursWorked = task.estimatedHours;
          task.status = 'Submitted';
        }
        task.updatedAt = nowIso;
        task.evidenceSummary = `Completed ${job.batchesCompleted} extraction batches with ${job.records.length} LinkedIn records exported in custom Excel format (${job.excelColumns.length} columns).`;
      }

      const team = this.state.teams[0];
      if (team && job.records.length > 0) {
        const fileName = `${job.id.toLowerCase()}-linkedin-data.xlsx`;
        const exists = team.sharedFiles.some((f) => f.name === fileName);
        if (!exists) {
          team.sharedFiles.unshift({
            id: `FILE-${nowMs}`,
            name: fileName,
            fileType: 'Excel',
            uploadedById: job.assignedToId,
            uploadedByName: job.assignedToName,
            createdAt: nowIso,
            summary: `${job.records.length} LinkedIn (${job.dataType}) records for "${job.targetQuery}" (${job.location}) collected over ${job.durationMinutes} min.`,
          });
        }
      }
    }

    job.logs.unshift({
      id: `LILOG-${nowMs}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      message: reason || `Job status changed to ${nextStatus}.`,
      level: nextStatus === 'Completed' ? 'success' : nextStatus === 'Stopped' ? 'warning' : 'info',
    });

    this.addAudit(actorId, 'Task', `LinkedIn job ${job.id} marked ${nextStatus}`, job.id);
    this.saveState();
    return job;
  }

  public deleteLinkedInJob(actorId: string, jobId: string): boolean {
    if (!Array.isArray(this.state.linkedinJobs)) return false;
    const idx = this.state.linkedinJobs.findIndex((j) => j.id === jobId);
    if (idx === -1) return false;
    const [removed] = this.state.linkedinJobs.splice(idx, 1);
    this.addAudit(actorId, 'Task', `Deleted LinkedIn extraction job "${removed.title}"`, removed.id);
    this.saveState();
    return true;
  }
}

export const titanStore = new TitanStore();
