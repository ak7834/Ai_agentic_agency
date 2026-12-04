export type RoleLevel =
  | 'OWNER'
  | 'CEO'
  | 'MANAGER'
  | 'PROJECT_MANAGER'
  | 'TEAM_LEADER'
  | 'EMPLOYEE';

export type WorkerKind = 'AI' | 'HUMAN';

export type PresenceStatus = 'ONLINE' | 'OFFLINE' | 'NEVER_LOGGED_IN';

export type TaskStatus =
  | 'Assigned'
  | 'Accepted'
  | 'In Progress'
  | 'Waiting for Approval'
  | 'Submitted'
  | 'Under Review'
  | 'Rejected / Rework Required'
  | 'Verified'
  | 'Completed';

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface Department {
  id: string;
  name: string;
  managerId: string;
  description: string;
}

export interface Team {
  id: string;
  name: string;
  departmentId: string;
  leaderId: string;
  pmId: string;
  onHoliday: boolean;
  holidayReason?: string;
  aiAgentName: string;
  sharedFiles: TeamFile[];
}

export interface TeamFile {
  id: string;
  name: string;
  fileType: 'Excel' | 'PDF' | 'Word' | 'Code' | 'Screenshot' | 'Report';
  uploadedById: string;
  uploadedByName: string;
  createdAt: string;
  summary: string;
}

export interface EmployeePublic {
  id: string;
  username: string;
  name: string;
  title: string;
  roleLevel: RoleLevel;
  workerKind: WorkerKind;
  departmentId: string | null;
  teamId: string | null;
  managerId: string | null;
  avatarUrl?: string;
  skills: string[];
  agentModel: string;
  agentPersona: string;
  agentPaused: boolean;
  accountDisabled: boolean;
  onLeave: boolean;
  leaveReason?: string;
  presence: PresenceStatus;
  lastLoginAt: string | null;
  lastLogoutAt: string | null;
  lastDevice: string | null;
  performanceScore: number;
  monthlySalary: number;
  bonusThisMonth: number;
  salaryStatus: 'Paid' | 'Scheduled';
  workingDaysPerMonth: number;
  daysWorkedThisMonth: number;
  holidaysTakenThisMonth: number;
  weeklyOffDays: string;
  workShift: string;
  activeComputerApp: string;
  computerScreenMode:
    | 'EXECUTIVE_FINANCE'
    | 'MANAGER_OPS'
    | 'PM_KANBAN'
    | 'FRONTEND_CODE'
    | 'BACKEND_API'
    | 'AI_PIPELINE'
    | 'QA_RUNNER'
    | 'DESIGN_STUDIO';
}

export interface OfficeHoliday {
  id: string;
  date: string;
  title: string;
  type: 'Public Holiday' | 'Company Holiday' | 'Optional Leave';
  notes: string;
}

export interface MonthlyExpense {
  id: string;
  title: string;
  category:
    | 'Office Rent'
    | 'Cloud & AI APIs'
    | 'Software & Tools'
    | 'Utilities & Internet'
    | 'Hardware & Pantry'
    | 'Other';
  vendor: string;
  amount: number;
  dueDate: string;
  status: 'Paid' | 'Scheduled';
  notes?: string;
}

export interface OfficeSchedulePolicy {
  monthLabel: string;
  currency: string;
  monthlyBudget: number;
  workingDaysSchedule: string;
  officeHours: string;
  totalWorkingDaysInMonth: number;
  totalHolidaysInMonth: number;
}

export type LinkedInDataType =
  | 'PEOPLE'
  | 'COMPANIES'
  | 'JOBS'
  | 'POSTS'
  | 'ALL';

export type LinkedInJobStatus =
  | 'Running'
  | 'Paused'
  | 'Completed'
  | 'Stopped';

export interface LinkedInRecord {
  id: string;
  dataType: Exclude<LinkedInDataType, 'ALL'>;
  fields: Record<string, string>;
  linkedinUrl?: string;
  sourceUrl?: string;
  collectedAt: string;
}

export interface LinkedInJobLog {
  id: string;
  timestamp: string;
  message: string;
  addedCount?: number;
  level: 'info' | 'success' | 'warning' | 'error';
}

export interface LinkedInExtractionJob {
  id: string;
  title: string;
  assignedToId: string;
  assignedToName: string;
  assignedById: string;
  linkedTaskId: string;
  dataType: LinkedInDataType;
  targetQuery: string;
  location: string;
  industry: string;
  durationMinutes: number;
  remainingMs: number;
  startedAt: string;
  endsAt: string;
  lastBatchAt: string | null;
  completedAt: string | null;
  status: LinkedInJobStatus;
  batchesCompleted: number;
  excelColumns: string[];
  templateFileName?: string;
  providerUsed: string;
  records: LinkedInRecord[];
  logs: LinkedInJobLog[];
}

export interface EmployeeRecord extends EmployeePublic {
  passwordHash: string;
  passwordSalt: string;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string;
  departmentId: string;
  pmId: string;
  teamIds: string[];
  status: 'Active' | 'Paused' | 'Completed';
  deadline: string;
  progress: number;
  createdAt: string;
}

export interface TaskHistoryEntry {
  id: string;
  status: TaskStatus;
  actorId: string;
  actorName: string;
  note: string;
  timestamp: string;
}

export interface Task {
  id: string;
  code: string;
  title: string;
  description: string;
  projectId: string | null;
  assignedById: string;
  assignedToId: string;
  teamId: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string;
  estimatedHours: number;
  hoursWorked: number;
  evidenceSummary?: string;
  evidenceArtifact?: string;
  reviewerNote?: string;
  verifiedById?: string;
  createdAt: string;
  updatedAt: string;
  history: TaskHistoryEntry[];
}

export type ConversationType =
  | 'MAIN_COMPANY'
  | 'MANAGEMENT'
  | 'PROJECT_MANAGERS'
  | 'TEAM_CHAMBER'
  | 'PRIVATE_GROUP'
  | 'DIRECT';

export interface Conversation {
  id: string;
  name: string;
  type: ConversationType;
  teamId?: string;
  memberIds: string[];
  description?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderTitle: string;
  content: string;
  attachmentName?: string;
  linkedTaskId?: string;
  createdAt: string;
  readByIds: string[];
}

export interface ApprovalRequest {
  id: string;
  title: string;
  category: 'Integration Credentials' | 'Desktop Automation' | 'Budget & Finance' | 'Team Transfer' | 'External Release';
  requestedById: string;
  requestedByName: string;
  description: string;
  impactScope: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  ownerNote?: string;
  linkedTaskId?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface CommandStage {
  stageOrder: number;
  level: 'CEO / Boss AI' | 'Department Manager' | 'Project Manager' | 'Team Leader' | 'Team Execution' | 'Verification' | 'Executive Report';
  actorId: string;
  actorName: string;
  actorTitle: string;
  actionSummary: string;
  status: 'Completed' | 'Waiting for Approval' | 'In Progress' | 'Verified';
  deliverable?: string;
}

export interface CommandRun {
  id: string;
  issuedById: string;
  issuedByName: string;
  targetId: string;
  targetName: string;
  instruction: string;
  deadline?: string;
  executiveSummary: string;
  stages: CommandStage[];
  createdTaskIds: string[];
  createdApprovalId?: string;
  createdAt: string;
}

export interface AutomationAppPolicy {
  appName: string;
  category: 'Browser' | 'Office' | 'IDE' | 'Database' | 'System';
  allowed: boolean;
  requiresApproval: boolean;
  permittedActions: string;
}

export interface AutomationRun {
  id: string;
  employeeId: string;
  employeeName: string;
  appName: string;
  actionTitle: string;
  status: 'Running' | 'Waiting Approval' | 'Completed' | 'Stopped by Owner';
  evidenceLog: string;
  outputFile?: string;
  startedAt: string;
  endedAt?: string;
}

export interface LoginLog {
  id: string;
  employeeId: string;
  username: string;
  name: string;
  event: 'LOGIN_SUCCESS' | 'LOGIN_FAILED' | 'LOGOUT';
  device: string;
  timestamp: string;
  reason?: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  category: 'Auth' | 'Transfer' | 'Leave' | 'Task' | 'AI Command' | 'Approval' | 'Automation' | 'Account';
  action: string;
  target: string;
  timestamp: string;
}

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  title: string;
  roleLevel: RoleLevel;
  avatarUrl?: string;
  teamId: string | null;
  departmentId: string | null;
}

export interface CompanySnapshot {
  companyName: string;
  owner: EmployeePublic;
  currentUser: AuthUser;
  departments: Department[];
  teams: Team[];
  employees: EmployeePublic[];
  projects: Project[];
  tasks: Task[];
  conversations: Conversation[];
  messages: ChatMessage[];
  approvals: ApprovalRequest[];
  commandRuns: CommandRun[];
  automationPolicies: AutomationAppPolicy[];
  automationRuns: AutomationRun[];
  automationEmergencyStopped: boolean;
  officePolicy: OfficeSchedulePolicy;
  holidays: OfficeHoliday[];
  monthlyExpenses: MonthlyExpense[];
  linkedinJobs: LinkedInExtractionJob[];
  loginLogs: LoginLog[];
  auditLogs: AuditLog[];
}
