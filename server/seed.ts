import crypto from 'crypto';
import type {
  ApprovalRequest,
  AuditLog,
  AutomationAppPolicy,
  AutomationRun,
  ChatMessage,
  CommandRun,
  Conversation,
  Department,
  EmployeeRecord,
  LinkedInExtractionJob,
  LoginLog,
  MonthlyExpense,
  OfficeHoliday,
  OfficeSchedulePolicy,
  Project,
  RoleLevel,
  Task,
  Team,
} from '../src/types';

export const COMPACT_SCHEMA_VERSION = 'compact-1-1-1-5-v2';

export interface DatabaseState {
  schemaVersion: string;
  companyName: string;
  owner: EmployeeRecord;
  departments: Department[];
  teams: Team[];
  employees: EmployeeRecord[];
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

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 32).toString('hex');
  return { hash, salt: actualSalt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(hash, 'hex'));
}

const isoAgo = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

function makeEmployee(opts: {
  id: string;
  name: string;
  title: string;
  roleLevel: RoleLevel;
  departmentId: string | null;
  teamId: string | null;
  managerId: string | null;
  skills: string[];
  agentPersona: string;
  workerKind?: 'AI' | 'HUMAN';
  avatarUrl?: string;
  presence?: 'ONLINE' | 'OFFLINE' | 'NEVER_LOGGED_IN';
  lastLoginAgoMin?: number;
  lastDevice?: string;
  performanceScore?: number;
  onLeave?: boolean;
  leaveReason?: string;
  password?: string;
  monthlySalary: number;
  bonusThisMonth?: number;
  salaryStatus?: 'Paid' | 'Scheduled';
  workingDaysPerMonth?: number;
  daysWorkedThisMonth?: number;
  holidaysTakenThisMonth?: number;
  weeklyOffDays?: string;
  workShift?: string;
  activeComputerApp: string;
  computerScreenMode: EmployeeRecord['computerScreenMode'];
}): EmployeeRecord {
  const username = opts.name.toLowerCase().replace(/[^a-z0-9]+/g, '.');
  const { hash, salt } = hashPassword(opts.password ?? 'titan123');
  const presence = opts.presence ?? 'OFFLINE';
  const lastLoginAt =
    presence === 'NEVER_LOGGED_IN' ? null : isoAgo(opts.lastLoginAgoMin ?? 30);
  const lastLogoutAt =
    presence === 'OFFLINE' && lastLoginAt
      ? isoAgo(Math.max(5, (opts.lastLoginAgoMin ?? 30) - 15))
      : null;

  return {
    id: opts.id,
    username,
    name: opts.name,
    title: opts.title,
    roleLevel: opts.roleLevel,
    workerKind: opts.workerKind ?? 'AI',
    departmentId: opts.departmentId,
    teamId: opts.teamId,
    managerId: opts.managerId,
    avatarUrl: opts.avatarUrl,
    skills: opts.skills,
    agentModel: opts.workerKind === 'HUMAN' ? 'Human Account' : 'gemini-4-hydrogen',
    agentPersona: opts.agentPersona,
    agentPaused: false,
    accountDisabled: false,
    onLeave: opts.onLeave ?? false,
    leaveReason: opts.leaveReason,
    presence,
    lastLoginAt,
    lastLogoutAt,
    lastDevice: presence === 'NEVER_LOGGED_IN' ? null : (opts.lastDevice ?? 'Chrome 134 · Windows 11'),
    performanceScore: opts.performanceScore ?? 93,
    monthlySalary: opts.monthlySalary,
    bonusThisMonth: opts.bonusThisMonth ?? 0,
    salaryStatus: opts.salaryStatus ?? 'Paid',
    workingDaysPerMonth: opts.workingDaysPerMonth ?? 22,
    daysWorkedThisMonth: opts.daysWorkedThisMonth ?? 18,
    holidaysTakenThisMonth: opts.holidaysTakenThisMonth ?? 1,
    weeklyOffDays: opts.weeklyOffDays ?? 'Sat & Sun',
    workShift: opts.workShift ?? '09:30 AM – 06:30 PM',
    activeComputerApp: opts.activeComputerApp,
    computerScreenMode: opts.computerScreenMode,
    passwordHash: hash,
    passwordSalt: salt,
  };
}

export function createInitialDatabase(): DatabaseState {
  const ownerCreds = hashPassword('owner123');
  const owner: EmployeeRecord = {
    id: 'OWNER',
    username: 'owner',
    name: 'Ajay Sharma',
    title: 'Boss & Company Founder',
    roleLevel: 'OWNER',
    workerKind: 'HUMAN',
    departmentId: null,
    teamId: null,
    managerId: null,
    avatarUrl: '/src/assets/images/avatar_company_owner_1796365209533.jpg',
    skills: ['Company Strategy', 'Final Approvals', 'Payroll & Budget Governance'],
    agentModel: 'Human Boss',
    agentPersona: 'Company Boss & Owner with full administrative authority over Manager, Project Manager, and all 5 Employees.',
    agentPaused: false,
    accountDisabled: false,
    onLeave: false,
    presence: 'ONLINE',
    lastLoginAt: isoAgo(2),
    lastLogoutAt: null,
    lastDevice: 'Chrome 134 · Windows 11',
    performanceScore: 100,
    monthlySalary: 14500,
    bonusThisMonth: 1500,
    salaryStatus: 'Paid',
    workingDaysPerMonth: 22,
    daysWorkedThisMonth: 20,
    holidaysTakenThisMonth: 0,
    weeklyOffDays: 'Sat & Sun',
    workShift: '09:00 AM – 06:00 PM',
    activeComputerApp: 'Executive Finance, Payroll & Revenue Board',
    computerScreenMode: 'EXECUTIVE_FINANCE',
    passwordHash: ownerCreds.hash,
    passwordSalt: ownerCreds.salt,
  };

  const departments: Department[] = [
    {
      id: 'DEPT-CORE',
      name: 'Core Product & Operations',
      managerId: 'E001',
      description: 'Unified company division managed directly by the Operations Manager and led day-to-day by the Project Manager.',
    },
  ];

  const teams: Team[] = [
    {
      id: 'TEAM-01',
      name: 'Core Delivery Squad',
      departmentId: 'DEPT-CORE',
      leaderId: 'E002',
      pmId: 'E002',
      onHoliday: false,
      aiAgentName: 'Core Delivery Coordinator',
      sharedFiles: [
        {
          id: 'F-101',
          name: 'Company_Portal_Architecture_v1.pdf',
          fileType: 'PDF',
          uploadedById: 'E002',
          uploadedByName: 'Sarah Johnson',
          createdAt: isoAgo(180),
          summary: 'Complete sprint roadmap, API contracts, and UI milestones for the 5-member delivery squad.',
        },
        {
          id: 'F-102',
          name: 'QA_Verification_Checklist_20Cases.xlsx',
          fileType: 'Excel',
          uploadedById: 'E006',
          uploadedByName: 'Nora Collins',
          createdAt: isoAgo(65),
          summary: '20 end-to-end verification test cases with pass/fail evidence across auth, tasks, and reporting.',
        },
      ],
    },
  ];

  // Exact structure requested:
  // 1 Boss (OWNER) + 1 Manager (E001) + 1 Project Manager (E002) + 5 Employees (E003–E007)
  const employees: EmployeeRecord[] = [
    // 1 Manager
    makeEmployee({
      id: 'E001',
      name: 'David Wilson',
      title: 'Company Manager',
      roleLevel: 'MANAGER',
      departmentId: 'DEPT-CORE',
      teamId: null,
      managerId: 'OWNER',
      avatarUrl: '/src/assets/images/avatar_tech_david_wilson_1796365206689.jpg',
      skills: ['Executive Delegation', 'Resource Planning', 'Delivery Oversight', 'Daily Reporting'],
      agentPersona: 'Company Manager reporting directly to the Boss. Translates Boss directives into structured goals for the Project Manager and verifies final company deliverables.',
      presence: 'ONLINE',
      lastLoginAgoMin: 6,
      performanceScore: 97,
      monthlySalary: 9200,
      bonusThisMonth: 800,
      salaryStatus: 'Paid',
      workingDaysPerMonth: 22,
      daysWorkedThisMonth: 19,
      holidaysTakenThisMonth: 1,
      weeklyOffDays: 'Sat & Sun',
      workShift: '09:00 AM – 06:00 PM',
      activeComputerApp: 'Operations Control & Team Capacity Monitor',
      computerScreenMode: 'MANAGER_OPS',
    }),

    // 1 Project Manager
    makeEmployee({
      id: 'E002',
      name: 'Sarah Johnson',
      title: 'Project Manager',
      roleLevel: 'PROJECT_MANAGER',
      departmentId: 'DEPT-CORE',
      teamId: 'TEAM-01',
      managerId: 'E001',
      avatarUrl: '/src/assets/images/avatar_sales_sarah_johnson_1796365210188.jpg',
      skills: ['Sprint Planning', 'Task Allocation', 'QA Sign-off', 'Timeline Tracking'],
      agentPersona: 'Project Manager reporting to the Company Manager. Leads the 5-employee delivery squad, assigns daily tasks, tracks hours used vs remaining, and verifies evidence before completion.',
      presence: 'ONLINE',
      lastLoginAgoMin: 10,
      performanceScore: 96,
      monthlySalary: 7400,
      bonusThisMonth: 500,
      salaryStatus: 'Paid',
      workingDaysPerMonth: 22,
      daysWorkedThisMonth: 19,
      holidaysTakenThisMonth: 0,
      weeklyOffDays: 'Sat & Sun',
      workShift: '09:30 AM – 06:30 PM',
      activeComputerApp: 'Sprint 4 Kanban & Milestone Tracker',
      computerScreenMode: 'PM_KANBAN',
    }),

    // 5 Employees
    makeEmployee({
      id: 'E003',
      name: 'Ethan Scott',
      title: 'Frontend Developer',
      roleLevel: 'EMPLOYEE',
      departmentId: 'DEPT-CORE',
      teamId: 'TEAM-01',
      managerId: 'E002',
      skills: ['React', 'TypeScript', 'Tailwind CSS', 'Dashboard UI'],
      agentPersona: 'Frontend Developer building interactive dashboards, organization hierarchy views, and responsive forms under Project Manager Sarah Johnson.',
      presence: 'ONLINE',
      lastLoginAgoMin: 14,
      performanceScore: 94,
      monthlySalary: 5600,
      bonusThisMonth: 300,
      salaryStatus: 'Paid',
      workingDaysPerMonth: 22,
      daysWorkedThisMonth: 18,
      holidaysTakenThisMonth: 1,
      weeklyOffDays: 'Sat & Sun',
      workShift: '10:00 AM – 07:00 PM',
      activeComputerApp: 'VS Code · React + Three.js Build Preview',
      computerScreenMode: 'FRONTEND_CODE',
    }),
    makeEmployee({
      id: 'E004',
      name: 'Ryan Walker',
      title: 'Backend Developer',
      roleLevel: 'EMPLOYEE',
      departmentId: 'DEPT-CORE',
      teamId: 'TEAM-01',
      managerId: 'E002',
      skills: ['Node.js', 'REST APIs', 'Authentication', 'Database Design'],
      agentPersona: 'Backend Developer maintaining secure authentication, role governance APIs, and persistent project/task storage.',
      presence: 'ONLINE',
      lastLoginAgoMin: 18,
      performanceScore: 95,
      monthlySalary: 5800,
      bonusThisMonth: 350,
      salaryStatus: 'Paid',
      workingDaysPerMonth: 22,
      daysWorkedThisMonth: 19,
      holidaysTakenThisMonth: 0,
      weeklyOffDays: 'Sat & Sun',
      workShift: '10:00 AM – 07:00 PM',
      activeComputerApp: 'Express API Server & Live Telemetry Logs',
      computerScreenMode: 'BACKEND_API',
    }),
    makeEmployee({
      id: 'E005',
      name: 'Aria Green',
      title: 'AI & Automation Engineer',
      roleLevel: 'EMPLOYEE',
      departmentId: 'DEPT-CORE',
      teamId: 'TEAM-01',
      managerId: 'E002',
      skills: ['Multi-Agent Flows', 'Workflow Automation', 'Prompt Engineering'],
      agentPersona: 'AI & Automation Engineer building Boss-to-Employee delegation workflows and safety approval gates.',
      presence: 'ONLINE',
      lastLoginAgoMin: 22,
      performanceScore: 95,
      monthlySalary: 6100,
      bonusThisMonth: 400,
      salaryStatus: 'Paid',
      workingDaysPerMonth: 22,
      daysWorkedThisMonth: 18,
      holidaysTakenThisMonth: 1,
      weeklyOffDays: 'Sat & Sun',
      workShift: '09:30 AM – 06:30 PM',
      activeComputerApp: 'AI Agent Pipeline & Approval Orchestrator',
      computerScreenMode: 'AI_PIPELINE',
    }),
    makeEmployee({
      id: 'E006',
      name: 'Nora Collins',
      title: 'QA & Testing Engineer',
      roleLevel: 'EMPLOYEE',
      departmentId: 'DEPT-CORE',
      teamId: 'TEAM-01',
      managerId: 'E002',
      workerKind: 'HUMAN',
      skills: ['Functional Testing', 'Regression Suites', 'Evidence Audits'],
      agentPersona: 'QA & Testing Engineer verifying deliverables against acceptance criteria and attaching test reports before PM sign-off.',
      presence: 'ONLINE',
      lastLoginAgoMin: 12,
      performanceScore: 94,
      monthlySalary: 4900,
      bonusThisMonth: 250,
      salaryStatus: 'Scheduled',
      workingDaysPerMonth: 22,
      daysWorkedThisMonth: 17,
      holidaysTakenThisMonth: 2,
      weeklyOffDays: 'Sat & Sun',
      workShift: '09:30 AM – 06:30 PM',
      activeComputerApp: 'Automated QA Suite · 20 Regression Tests',
      computerScreenMode: 'QA_RUNNER',
    }),
    makeEmployee({
      id: 'E007',
      name: 'Leo Bennett',
      title: 'UI/UX & Product Designer',
      roleLevel: 'EMPLOYEE',
      departmentId: 'DEPT-CORE',
      teamId: 'TEAM-01',
      managerId: 'E002',
      skills: ['UI Systems', 'Wireframing', 'Usability Audits', 'Prototyping'],
      agentPersona: 'UI/UX & Product Designer crafting clean workspace flows, hierarchy layouts, and component clarity.',
      presence: 'OFFLINE',
      lastLoginAgoMin: 85,
      performanceScore: 92,
      monthlySalary: 5100,
      bonusThisMonth: 200,
      salaryStatus: 'Scheduled',
      workingDaysPerMonth: 22,
      daysWorkedThisMonth: 16,
      holidaysTakenThisMonth: 2,
      weeklyOffDays: 'Sat & Sun',
      workShift: '10:00 AM – 07:00 PM',
      activeComputerApp: 'Design Studio · 3D Office & Dashboard Specs',
      computerScreenMode: 'DESIGN_STUDIO',
    }),
  ];

  const projects: Project[] = [
    {
      id: 'PRJ-01',
      code: 'PORTAL-2026',
      name: 'Enterprise Client & Operations Portal',
      description: 'Core full-stack workspace with hierarchy management, time tracking, live AI command delegation, and QA verification.',
      departmentId: 'DEPT-CORE',
      pmId: 'E002',
      teamIds: ['TEAM-01'],
      status: 'Active',
      deadline: '2026-12-22',
      progress: 72,
      createdAt: isoAgo(3200),
    },
    {
      id: 'PRJ-02',
      code: 'AUTO-OPS-V1',
      name: 'Automated Reporting & Approval Bridge',
      description: 'Governed Excel/PDF export automation with Boss approval gates and real-time audit trails.',
      departmentId: 'DEPT-CORE',
      pmId: 'E002',
      teamIds: ['TEAM-01'],
      status: 'Active',
      deadline: '2026-12-28',
      progress: 48,
      createdAt: isoAgo(1900),
    },
  ];

  const tasks: Task[] = [
    {
      id: 'TSK-101',
      code: 'TITAN-101',
      title: 'Weekly Executive Delivery & Budget Governance Review',
      description: 'Review sprint milestones across all 5 employees, validate delivery timelines with PM Sarah Johnson, and brief the Boss.',
      projectId: 'PRJ-01',
      assignedById: 'OWNER',
      assignedToId: 'E001',
      teamId: null,
      priority: 'High',
      status: 'In Progress',
      deadline: '2026-12-12',
      estimatedHours: 10,
      hoursWorked: 7,
      evidenceSummary: 'Sprint velocity at 72%; resource allocation balanced across all 5 employees.',
      createdAt: isoAgo(520),
      updatedAt: isoAgo(40),
      history: [
        {
          id: 'TH-101-1',
          status: 'Assigned',
          actorId: 'OWNER',
          actorName: 'Ajay Sharma',
          note: 'Assigned weekly delivery oversight to Manager David Wilson.',
          timestamp: isoAgo(520),
        },
        {
          id: 'TH-101-2',
          status: 'In Progress',
          actorId: 'E001',
          actorName: 'David Wilson',
          note: 'Conducting daily sync with Project Manager Sarah Johnson.',
          timestamp: isoAgo(40),
        },
      ],
    },
    {
      id: 'TSK-102',
      code: 'TITAN-102',
      title: 'Coordinate Sprint 4 Milestones & Evidence Verification',
      description: 'Track daily work hours across the 5-employee team, review submitted deliverables, and unblock dependencies.',
      projectId: 'PRJ-01',
      assignedById: 'E001',
      assignedToId: 'E002',
      teamId: 'TEAM-01',
      priority: 'High',
      status: 'Under Review',
      deadline: '2026-12-13',
      estimatedHours: 14,
      hoursWorked: 11,
      evidenceSummary: '4 of 5 team deliverables on schedule; QA regression suite currently in review.',
      evidenceArtifact: 'Sprint4_Milestone_Tracker.xlsx',
      createdAt: isoAgo(480),
      updatedAt: isoAgo(30),
      history: [
        {
          id: 'TH-102-1',
          status: 'Assigned',
          actorId: 'E001',
          actorName: 'David Wilson',
          note: 'Delegated Sprint 4 coordination to Project Manager Sarah Johnson.',
          timestamp: isoAgo(480),
        },
        {
          id: 'TH-102-2',
          status: 'Under Review',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          note: 'Uploaded milestone tracker for Manager audit.',
          timestamp: isoAgo(30),
        },
      ],
    },
    {
      id: 'TSK-103',
      code: 'TITAN-103',
      title: 'Build Interactive Hierarchy & Member Workload Dashboard',
      description: 'Implement responsive 4-tier hierarchy cards showing each member’s project, tasks, used hours, and remaining hours.',
      projectId: 'PRJ-01',
      assignedById: 'E002',
      assignedToId: 'E003',
      teamId: 'TEAM-01',
      priority: 'High',
      status: 'Under Review',
      deadline: '2026-12-11',
      estimatedHours: 16,
      hoursWorked: 13.5,
      evidenceSummary: 'UI components complete with live hour logging and editable member drawer.',
      evidenceArtifact: 'Hierarchy_Dashboard_PR18.diff',
      createdAt: isoAgo(440),
      updatedAt: isoAgo(35),
      history: [
        {
          id: 'TH-103-1',
          status: 'Assigned',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          note: 'Assigned to Frontend Developer Ethan Scott.',
          timestamp: isoAgo(440),
        },
        {
          id: 'TH-103-2',
          status: 'Submitted',
          actorId: 'E003',
          actorName: 'Ethan Scott',
          note: 'Submitted responsive React + TypeScript build for PM review.',
          timestamp: isoAgo(60),
        },
        {
          id: 'TH-103-3',
          status: 'Under Review',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          note: 'Reviewing layout polish and mobile responsiveness.',
          timestamp: isoAgo(35),
        },
      ],
    },
    {
      id: 'TSK-104',
      code: 'TITAN-104',
      title: 'Implement Role Governance, Auth & Time-Tracking APIs',
      description: 'Expose persisted Express routes for editing Boss/Manager/PM/Employee profiles, task hours, and session monitoring.',
      projectId: 'PRJ-01',
      assignedById: 'E002',
      assignedToId: 'E004',
      teamId: 'TEAM-01',
      priority: 'Critical',
      status: 'In Progress',
      deadline: '2026-12-12',
      estimatedHours: 16,
      hoursWorked: 12,
      evidenceSummary: 'Salted scrypt auth, profile update routes, and atomic JSON persistence live.',
      evidenceArtifact: 'API_Role_Governance_Spec.json',
      createdAt: isoAgo(420),
      updatedAt: isoAgo(25),
      history: [
        {
          id: 'TH-104-1',
          status: 'Assigned',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          note: 'Assigned to Backend Developer Ryan Walker.',
          timestamp: isoAgo(420),
        },
        {
          id: 'TH-104-2',
          status: 'In Progress',
          actorId: 'E004',
          actorName: 'Ryan Walker',
          note: 'Completed role update endpoints; adding final audit trail validations.',
          timestamp: isoAgo(25),
        },
      ],
    },
    {
      id: 'TSK-105',
      code: 'TITAN-105',
      title: 'Configure Boss-to-Employee AI Delegation & Approval Gate',
      description: 'Wire Gemini command orchestration through Manager and Project Manager with mandatory Boss approval for sensitive external actions.',
      projectId: 'PRJ-02',
      assignedById: 'E002',
      assignedToId: 'E005',
      teamId: 'TEAM-01',
      priority: 'High',
      status: 'Waiting for Approval',
      deadline: '2026-12-14',
      estimatedHours: 14,
      hoursWorked: 10,
      evidenceSummary: 'Command routing active; awaiting Boss authorization to enable external CRM/Email export connector.',
      evidenceArtifact: 'AI_Delegation_Policy_Guard.pdf',
      createdAt: isoAgo(390),
      updatedAt: isoAgo(20),
      history: [
        {
          id: 'TH-105-1',
          status: 'Assigned',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          note: 'Assigned to AI & Automation Engineer Aria Green.',
          timestamp: isoAgo(390),
        },
        {
          id: 'TH-105-2',
          status: 'Waiting for Approval',
          actorId: 'E005',
          actorName: 'Aria Green',
          note: 'Raised Boss approval request before activating external connector.',
          timestamp: isoAgo(20),
        },
      ],
    },
    {
      id: 'TSK-106',
      code: 'TITAN-106',
      title: 'Execute 20 End-to-End Portal & Role Verification Tests',
      description: 'Validate Boss, Manager, Project Manager, and 5 Employee login flows, task verification gates, and work-hour math.',
      projectId: 'PRJ-01',
      assignedById: 'E002',
      assignedToId: 'E006',
      teamId: 'TEAM-01',
      priority: 'High',
      status: 'Submitted',
      deadline: '2026-12-11',
      estimatedHours: 12,
      hoursWorked: 9.5,
      evidenceSummary: '19/20 test cases passed; 1 minor filter reset edge case logged and verified.',
      evidenceArtifact: 'QA_Verification_Checklist_20Cases.xlsx',
      createdAt: isoAgo(350),
      updatedAt: isoAgo(18),
      history: [
        {
          id: 'TH-106-1',
          status: 'Assigned',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          note: 'Assigned full QA regression pass to Nora Collins.',
          timestamp: isoAgo(350),
        },
        {
          id: 'TH-106-2',
          status: 'Submitted',
          actorId: 'E006',
          actorName: 'Nora Collins',
          note: 'Uploaded 20-case verification sheet for PM sign-off.',
          timestamp: isoAgo(18),
        },
      ],
    },
    {
      id: 'TSK-107',
      code: 'TITAN-107',
      title: 'Design Clean 4-Tier Hierarchy & Role Editor UX Specs',
      description: 'Create crisp typography, hairline surface layouts, and inline profile editor wireframes for the 8-member workspace.',
      projectId: 'PRJ-01',
      assignedById: 'E002',
      assignedToId: 'E007',
      teamId: 'TEAM-01',
      priority: 'Medium',
      status: 'Verified',
      deadline: '2026-12-09',
      estimatedHours: 10,
      hoursWorked: 10,
      evidenceSummary: 'Wireframes and design tokens delivered and verified by Project Manager Sarah Johnson.',
      evidenceArtifact: 'Hierarchy_UX_Design_Specs.pdf',
      verifiedById: 'E002',
      reviewerNote: 'Clean spacing and clear visual separation across all 4 tiers.',
      createdAt: isoAgo(640),
      updatedAt: isoAgo(95),
      history: [
        {
          id: 'TH-107-1',
          status: 'Assigned',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          note: 'Assigned UX architecture to Leo Bennett.',
          timestamp: isoAgo(640),
        },
        {
          id: 'TH-107-2',
          status: 'Verified',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          note: 'Design system verified and handed off to Frontend.',
          timestamp: isoAgo(95),
        },
      ],
    },
  ];

  const allEmployeeIds = employees.map((e) => e.id);
  const conversations: Conversation[] = [
    {
      id: 'CONV-MAIN',
      name: 'All Hands — Company Main',
      type: 'MAIN_COMPANY',
      memberIds: ['OWNER', ...allEmployeeIds],
      description: 'Boss, Manager, Project Manager, and all 5 Employees',
    },
    {
      id: 'CONV-MGMT',
      name: 'Leadership Desk (Boss · Manager · PM)',
      type: 'MANAGEMENT',
      memberIds: ['OWNER', 'E001', 'E002'],
      description: 'Executive alignment between Boss, Company Manager, and Project Manager',
    },
    {
      id: 'CONV-TEAM-01',
      name: 'Core Delivery Squad Chamber',
      type: 'TEAM_CHAMBER',
      teamId: 'TEAM-01',
      memberIds: ['OWNER', 'E001', 'E002', 'E003', 'E004', 'E005', 'E006', 'E007'],
      description: 'Daily execution channel for Project Manager Sarah Johnson and the 5-member squad',
    },
    {
      id: 'CONV-DM-E001',
      name: 'David Wilson',
      type: 'DIRECT',
      memberIds: ['OWNER', 'E001'],
      description: 'Company Manager (E001)',
    },
    {
      id: 'CONV-DM-E002',
      name: 'Sarah Johnson',
      type: 'DIRECT',
      memberIds: ['OWNER', 'E002'],
      description: 'Project Manager (E002)',
    },
  ];

  const messages: ChatMessage[] = [
    {
      id: 'MSG-1',
      conversationId: 'CONV-DM-E001',
      senderId: 'E001',
      senderName: 'David Wilson',
      senderTitle: 'Company Manager',
      content: 'Good morning Boss. All 5 employees under PM Sarah Johnson are aligned on Enterprise Client Portal (72% complete). Ready for your next directive whenever you want to assign work.',
      createdAt: isoAgo(55),
      readByIds: ['OWNER', 'E001'],
    },
    {
      id: 'MSG-2',
      conversationId: 'CONV-DM-E002',
      senderId: 'E002',
      senderName: 'Sarah Johnson',
      senderTitle: 'Project Manager',
      content: 'Hi Boss — Leo’s UX specs (TITAN-107) are verified, Ethan & Nora have submitted their work for review, and Aria is waiting on your approval for the external export connector.',
      createdAt: isoAgo(32),
      readByIds: ['OWNER', 'E002'],
    },
    {
      id: 'MSG-3',
      conversationId: 'CONV-TEAM-01',
      senderId: 'E002',
      senderName: 'Sarah Johnson',
      senderTitle: 'Project Manager',
      content: 'Team check-in: please log your updated work hours before 6 PM so the Boss dashboard reflects exact remaining time for Sprint 4.',
      createdAt: isoAgo(48),
      readByIds: ['OWNER', 'E002', 'E003', 'E004', 'E005', 'E006'],
    },
    {
      id: 'MSG-4',
      conversationId: 'CONV-TEAM-01',
      senderId: 'E003',
      senderName: 'Ethan Scott',
      senderTitle: 'Frontend Developer',
      content: 'Logged 13.5h out of 16h on TITAN-103. Hierarchy cards and member workload drawer are ready for final PM review.',
      attachmentName: 'Hierarchy_Dashboard_PR18.diff',
      linkedTaskId: 'TSK-103',
      createdAt: isoAgo(36),
      readByIds: ['OWNER', 'E002', 'E003'],
    },
    {
      id: 'MSG-5',
      conversationId: 'CONV-MAIN',
      senderId: 'E001',
      senderName: 'David Wilson',
      senderTitle: 'Company Manager',
      content: 'Company structure is active: 1 Boss, 1 Manager, 1 Project Manager, and 5 Employees. Every role, task, and work-hour balance is tracked live.',
      createdAt: isoAgo(90),
      readByIds: ['OWNER', 'E001'],
    },
  ];

  const approvals: ApprovalRequest[] = [
    {
      id: 'APR-01',
      title: 'Authorize Official Client Email & Report Export Connector',
      category: 'Integration Credentials',
      requestedById: 'E005',
      requestedByName: 'Aria Green',
      description: 'Allow the Automated Reporting Bridge (PRJ-02) to export verified weekly status PDFs via official OAuth integration. No raw passwords stored.',
      impactScope: 'Read/Export verified sprint summaries for Boss sign-off',
      status: 'Pending',
      linkedTaskId: 'TSK-105',
      createdAt: isoAgo(24),
    },
    {
      id: 'APR-02',
      title: 'Approve Production Release Window for Client Portal v1.0',
      category: 'External Release',
      requestedById: 'E002',
      requestedByName: 'Sarah Johnson',
      description: 'Deploy Enterprise Client & Operations Portal after QA Engineer Nora Collins completes final verification on test case #20.',
      impactScope: 'Production web deployment (Core Delivery Squad)',
      status: 'Pending',
      linkedTaskId: 'TSK-106',
      createdAt: isoAgo(65),
    },
  ];

  const commandRuns: CommandRun[] = [
    {
      id: 'CMD-01',
      issuedById: 'OWNER',
      issuedByName: 'Ajay Sharma',
      targetId: 'E001',
      targetName: 'David Wilson (Company Manager)',
      instruction: 'Enterprise Client Portal ka Sprint 4 complete karo, QA verification evidence attach karo aur har employee ka time tracking update rakho.',
      deadline: '2026-12-22',
      executiveSummary: 'Manager David Wilson delegated Sprint 4 to Project Manager Sarah Johnson, who distributed frontend, backend, AI, QA, and UX tasks across all 5 employees with live work-hour tracking.',
      stages: [
        {
          stageOrder: 1,
          level: 'Department Manager',
          actorId: 'E001',
          actorName: 'David Wilson',
          actorTitle: 'Company Manager',
          actionSummary: 'Received Boss directive, set sprint deadline for Dec 22, and routed execution plan to Project Manager.',
          status: 'Completed',
        },
        {
          stageOrder: 2,
          level: 'Project Manager',
          actorId: 'E002',
          actorName: 'Sarah Johnson',
          actorTitle: 'Project Manager',
          actionSummary: 'Allocated 5 scoped deliverables across Ethan, Ryan, Aria, Nora, and Leo with explicit hour budgets.',
          status: 'Completed',
          deliverable: 'Sprint4_Milestone_Tracker.xlsx',
        },
        {
          stageOrder: 3,
          level: 'Team Execution',
          actorId: 'E003',
          actorName: 'Ethan Scott',
          actorTitle: 'Frontend Developer',
          actionSummary: 'Built responsive 4-tier hierarchy and member detail drawer (13.5h worked, 2.5h remaining).',
          status: 'In Progress',
          deliverable: 'Hierarchy_Dashboard_PR18.diff',
        },
        {
          stageOrder: 4,
          level: 'Verification',
          actorId: 'E006',
          actorName: 'Nora Collins',
          actorTitle: 'QA & Testing Engineer',
          actionSummary: 'Executed 19/20 verification test cases and submitted evidence report for PM sign-off.',
          status: 'Verified',
          deliverable: 'QA_Verification_Checklist_20Cases.xlsx',
        },
      ],
      createdTaskIds: ['TSK-103', 'TSK-104', 'TSK-106'],
      createdApprovalId: 'APR-01',
      createdAt: isoAgo(180),
    },
  ];

  const automationPolicies: AutomationAppPolicy[] = [
    {
      appName: 'Google Chrome (Verified Research)',
      category: 'Browser',
      allowed: true,
      requiresApproval: false,
      permittedActions: 'Read approved docs and dashboards; external submissions require Boss approval',
    },
    {
      appName: 'Microsoft Excel / CSV Export',
      category: 'Office',
      allowed: true,
      requiresApproval: false,
      permittedActions: 'Generate structured sprint trackers and QA verification reports',
    },
    {
      appName: 'VS Code / Build Runner',
      category: 'IDE',
      allowed: true,
      requiresApproval: false,
      permittedActions: 'Run TypeScript checks, unit tests, and workspace builds',
    },
    {
      appName: 'External Email & Client Release',
      category: 'System',
      allowed: false,
      requiresApproval: true,
      permittedActions: 'Strictly locked behind explicit Boss approval before execution',
    },
  ];

  const automationRuns: AutomationRun[] = [
    {
      id: 'AUTO-01',
      employeeId: 'E006',
      employeeName: 'Nora Collins',
      appName: 'Microsoft Excel / CSV Export',
      actionTitle: 'Export 20-Case QA Verification Sheet',
      status: 'Completed',
      evidenceLog: 'Generated QA_Verification_Checklist_20Cases.xlsx with 19 passed and 1 verified fix.',
      outputFile: 'QA_Verification_Checklist_20Cases.xlsx',
      startedAt: isoAgo(75),
      endedAt: isoAgo(65),
    },
    {
      id: 'AUTO-02',
      employeeId: 'E005',
      employeeName: 'Aria Green',
      appName: 'External Email & Client Release',
      actionTitle: 'Sync Weekly Status Export Connector',
      status: 'Waiting Approval',
      evidenceLog: 'Paused awaiting Boss decision on APR-01 before external sync.',
      startedAt: isoAgo(24),
    },
  ];

  const loginLogs: LoginLog[] = [
    {
      id: 'LOG-1',
      employeeId: 'OWNER',
      username: 'owner',
      name: 'Ajay Sharma',
      event: 'LOGIN_SUCCESS',
      device: 'Chrome 134 · Windows 11',
      timestamp: isoAgo(2),
    },
    {
      id: 'LOG-2',
      employeeId: 'E001',
      username: 'david.wilson',
      name: 'David Wilson',
      event: 'LOGIN_SUCCESS',
      device: 'Chrome 134 · Windows 11',
      timestamp: isoAgo(6),
    },
    {
      id: 'LOG-3',
      employeeId: 'E002',
      username: 'sarah.johnson',
      name: 'Sarah Johnson',
      event: 'LOGIN_SUCCESS',
      device: 'Chrome 134 · macOS',
      timestamp: isoAgo(10),
    },
    {
      id: 'LOG-4',
      employeeId: 'E006',
      username: 'nora.collins',
      name: 'Nora Collins',
      event: 'LOGIN_SUCCESS',
      device: 'Edge 133 · Windows 11',
      timestamp: isoAgo(12),
    },
    {
      id: 'LOG-5',
      employeeId: 'E007',
      username: 'leo.bennett',
      name: 'Leo Bennett',
      event: 'LOGOUT',
      device: 'Chrome 134 · macOS',
      timestamp: isoAgo(70),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'AUD-1',
      actorId: 'OWNER',
      actorName: 'Ajay Sharma',
      category: 'Account',
      action: 'Initialized 1 Boss · 1 Manager · 1 Project Manager · 5 Employees workspace',
      target: 'TITAN OS',
      timestamp: isoAgo(200),
    },
    {
      id: 'AUD-2',
      actorId: 'E002',
      actorName: 'Sarah Johnson',
      category: 'Task',
      action: 'Verified TITAN-107 UX design specs submitted by Leo Bennett',
      target: 'TSK-107',
      timestamp: isoAgo(95),
    },
    {
      id: 'AUD-3',
      actorId: 'E005',
      actorName: 'Aria Green',
      category: 'Approval',
      action: 'Submitted APR-01 for Boss authorization on external report connector',
      target: 'APR-01',
      timestamp: isoAgo(24),
    },
    {
      id: 'AUD-4',
      actorId: 'E006',
      actorName: 'Nora Collins',
      category: 'Task',
      action: 'Submitted 20-case QA verification checklist for PM review',
      target: 'TSK-106',
      timestamp: isoAgo(18),
    },
  ];

  const officePolicy: OfficeSchedulePolicy = {
    monthLabel: 'December 2026',
    currency: '$',
    monthlyBudget: 82000,
    workingDaysSchedule: 'Monday – Friday (5-Day Week)',
    officeHours: '09:30 AM – 06:30 PM',
    totalWorkingDaysInMonth: 22,
    totalHolidaysInMonth: 3,
  };

  const holidays: OfficeHoliday[] = [
    {
      id: 'HOL-01',
      date: '2026-12-18',
      title: 'Studio Team Recharge Day',
      type: 'Company Holiday',
      notes: 'Paid studio-wide break after Sprint 4 production handoff.',
    },
    {
      id: 'HOL-02',
      date: '2026-12-25',
      title: 'Christmas Day',
      type: 'Public Holiday',
      notes: 'Office closed for all 8 members (paid public holiday).',
    },
    {
      id: 'HOL-03',
      date: '2026-12-31',
      title: 'New Year Eve Early Close',
      type: 'Optional Leave',
      notes: 'Half-day shift (09:30 AM – 01:30 PM) or optional paid leave.',
    },
  ];

  const monthlyExpenses: MonthlyExpense[] = [
    {
      id: 'EXP-01',
      title: 'Studio Office Lease & Co-Working Floor',
      category: 'Office Rent',
      vendor: 'Skyline Commercial Towers',
      amount: 4800,
      dueDate: '2026-12-01',
      status: 'Paid',
      notes: 'Monthly lease for 8-desk main floor, meeting zone & lounge.',
    },
    {
      id: 'EXP-02',
      title: 'Cloud Hosting, GPU & Gemini AI API Usage',
      category: 'Cloud & AI APIs',
      vendor: 'Google Cloud Platform',
      amount: 1650,
      dueDate: '2026-12-10',
      status: 'Paid',
      notes: 'Production Cloud Run, staging servers, and Gemini orchestration calls.',
    },
    {
      id: 'EXP-03',
      title: 'Team SaaS & Design Licenses (8 Seats)',
      category: 'Software & Tools',
      vendor: 'GitHub · Figma · Workspace',
      amount: 720,
      dueDate: '2026-12-08',
      status: 'Paid',
      notes: 'Seat licenses for Boss, Manager, PM, and 5 Employees.',
    },
    {
      id: 'EXP-04',
      title: 'Fiber Gigabit Internet & Electricity',
      category: 'Utilities & Internet',
      vendor: 'Metro Fiber & Power Co.',
      amount: 540,
      dueDate: '2026-12-15',
      status: 'Scheduled',
      notes: 'Dual redundant fiber lines and studio climate control.',
    },
    {
      id: 'EXP-05',
      title: 'Workstation Upgrades & Office Pantry',
      category: 'Hardware & Pantry',
      vendor: 'Studio Supply Hub',
      amount: 890,
      dueDate: '2026-12-20',
      status: 'Scheduled',
      notes: 'Dual-monitor arms, coffee bar restock, and ergonomic accessories.',
    },
  ];

  return {
    schemaVersion: COMPACT_SCHEMA_VERSION,
    companyName: 'TITAN Studio',
    owner,
    departments,
    teams,
    employees,
    projects,
    tasks,
    conversations,
    messages,
    approvals,
    commandRuns,
    automationPolicies,
    automationRuns,
    automationEmergencyStopped: false,
    officePolicy,
    holidays,
    monthlyExpenses,
    linkedinJobs: [],
    loginLogs,
    auditLogs,
  };
}

export function ensureAllMembersHaveProjectTasks(state: DatabaseState): boolean {
  let mutated = false;
  const primaryProject = state.projects[0];
  if (!primaryProject) return false;

  for (const task of state.tasks) {
    if (typeof task.estimatedHours !== 'number' || task.estimatedHours <= 0) {
      task.estimatedHours = 12;
      mutated = true;
    }
    if (typeof task.hoursWorked !== 'number' || task.hoursWorked < 0) {
      task.hoursWorked = task.status === 'Completed' ? task.estimatedHours : 4;
      mutated = true;
    }
  }

  for (const emp of state.employees) {
    const hasTask = state.tasks.some((t) => t.assignedToId === emp.id);
    if (!hasTask) {
      const nextNum = 100 + state.tasks.length + 1;
      const now = new Date().toISOString();
      state.tasks.push({
        id: `TSK-${nextNum}`,
        code: `TITAN-${nextNum}`,
        title: `${emp.title} — ${primaryProject.name} Deliverable`,
        description: `Core sprint deliverable assigned to ${emp.name} (${emp.title}) under ${primaryProject.name}.`,
        projectId: primaryProject.id,
        assignedById: emp.managerId ?? 'OWNER',
        assignedToId: emp.id,
        teamId: emp.teamId,
        priority: 'Medium',
        status: 'In Progress',
        deadline: primaryProject.deadline,
        estimatedHours: 12,
        hoursWorked: 5,
        createdAt: now,
        updatedAt: now,
        history: [
          {
            id: `TH-AUTO-${emp.id}`,
            status: 'In Progress',
            actorId: emp.id,
            actorName: emp.name,
            note: `Assigned active sprint task on ${primaryProject.code}.`,
            timestamp: now,
          },
        ],
      });
      mutated = true;
    }
  }

  return mutated;
}
