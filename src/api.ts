import type {
  AuthUser,
  CommandRun,
  CompanySnapshot,
  Conversation,
  LinkedInDataType,
  LinkedInExtractionJob,
  MonthlyExpense,
  OfficeHoliday,
  OfficeSchedulePolicy,
  RoleLevel,
  TaskPriority,
  TaskStatus,
} from './types';

const TOKEN_KEY = 'titan_os_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors inside restricted frames
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['x-titan-token'] = token;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface AccountsPreviewResponse {
  companyName?: string;
  totalEmployees: number;
  totalTeams: number;
  sampleAccounts: Array<{
    id: string;
    username: string;
    name: string;
    title: string;
    roleLevel: RoleLevel;
    hint: string;
  }>;
}

export const api = {
  getAccountsPreview: () => request<AccountsPreviewResponse>('/api/auth/accounts-preview'),

  login: async (username: string, password: string) => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const browser = ua.includes('Edg')
      ? 'Edge'
      : ua.includes('Firefox')
        ? 'Firefox'
        : ua.includes('Safari') && !ua.includes('Chrome')
          ? 'Safari'
          : 'Chrome';
    const os = ua.includes('Windows')
      ? 'Windows'
      : ua.includes('Mac')
        ? 'macOS'
        : ua.includes('Linux')
          ? 'Linux'
          : 'Desktop';
    const res = await request<{ token: string; user: AuthUser; snapshot: CompanySnapshot }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ username, password, device: `${browser} · ${os}` }),
      }
    );
    setStoredToken(res.token);
    return res;
  },

  logout: async () => {
    try {
      await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },

  getSnapshot: () => request<CompanySnapshot>('/api/snapshot'),

  updateOwner: (patch: {
    name?: string;
    title?: string;
    companyName?: string;
    monthlySalary?: number;
    bonusThisMonth?: number;
    salaryStatus?: 'Paid' | 'Scheduled';
    workingDaysPerMonth?: number;
    daysWorkedThisMonth?: number;
    holidaysTakenThisMonth?: number;
    weeklyOffDays?: string;
    workShift?: string;
    activeComputerApp?: string;
  }) =>
    request<{ snapshot: CompanySnapshot }>('/api/owner', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  updateOfficePolicy: (patch: Partial<OfficeSchedulePolicy>) =>
    request<{ snapshot: CompanySnapshot }>('/api/office/policy', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  addMonthlyExpense: (payload: {
    title: string;
    category: MonthlyExpense['category'];
    vendor: string;
    amount: number;
    dueDate: string;
    status?: 'Paid' | 'Scheduled';
    notes?: string;
  }) =>
    request<{ expense: MonthlyExpense; snapshot: CompanySnapshot }>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleMonthlyExpenseStatus: (expenseId: string) =>
    request<{ expense: MonthlyExpense; snapshot: CompanySnapshot }>(
      `/api/expenses/${expenseId}/toggle`,
      { method: 'PATCH' }
    ),

  deleteMonthlyExpense: (expenseId: string) =>
    request<{ ok: boolean; snapshot: CompanySnapshot }>(`/api/expenses/${expenseId}`, {
      method: 'DELETE',
    }),

  addHoliday: (payload: {
    date: string;
    title: string;
    type: OfficeHoliday['type'];
    notes: string;
  }) =>
    request<{ holiday: OfficeHoliday; snapshot: CompanySnapshot }>('/api/holidays', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteHoliday: (holidayId: string) =>
    request<{ ok: boolean; snapshot: CompanySnapshot }>(`/api/holidays/${holidayId}`, {
      method: 'DELETE',
    }),

  addEmployee: (payload: {
    name: string;
    title: string;
    roleLevel: RoleLevel;
    teamId: string;
    workerKind: 'AI' | 'HUMAN';
    skills: string[];
  }) =>
    request<{ employee: CompanySnapshot['employees'][number]; tempPassword: string; snapshot: CompanySnapshot }>(
      '/api/employees',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateEmployee: (employeeId: string, patch: Record<string, unknown>) =>
    request<{ snapshot: CompanySnapshot }>(`/api/employees/${employeeId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  transferEmployee: (employeeId: string, targetTeamId: string) =>
    request<{ snapshot: CompanySnapshot }>(`/api/employees/${employeeId}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ targetTeamId }),
    }),

  resetPassword: (employeeId: string) =>
    request<{ tempPassword: string; snapshot: CompanySnapshot }>(
      `/api/employees/${employeeId}/reset-password`,
      { method: 'POST' }
    ),

  toggleTeamHoliday: (teamId: string, onHoliday: boolean, reason?: string) =>
    request<{ snapshot: CompanySnapshot }>(`/api/teams/${teamId}/holiday`, {
      method: 'POST',
      body: JSON.stringify({ onHoliday, reason }),
    }),

  createProject: (payload: {
    name: string;
    description: string;
    departmentId: string;
    pmId: string;
    teamIds: string[];
    deadline: string;
  }) =>
    request<{ snapshot: CompanySnapshot }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProjectStatus: (projectId: string, status: 'Active' | 'Paused' | 'Completed') =>
    request<{ snapshot: CompanySnapshot }>(`/api/projects/${projectId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  createTask: (payload: {
    title: string;
    description: string;
    assignedToId: string;
    projectId?: string | null;
    priority?: TaskPriority;
    deadline?: string;
    estimatedHours?: number;
  }) =>
    request<{ snapshot: CompanySnapshot }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logTaskHours: (taskId: string, hoursToAdd: number, estimatedHours?: number) =>
    request<{ snapshot: CompanySnapshot }>(`/api/tasks/${taskId}/hours`, {
      method: 'PATCH',
      body: JSON.stringify({ hoursToAdd, estimatedHours }),
    }),

  updateTaskStatus: (
    taskId: string,
    payload: {
      status: TaskStatus;
      note?: string;
      evidenceSummary?: string;
      evidenceArtifact?: string;
    }
  ) =>
    request<{ snapshot: CompanySnapshot }>(`/api/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  ensureDirectChat: (targetEmployeeId: string) =>
    request<{ conversation: Conversation; snapshot: CompanySnapshot }>('/api/chat/direct', {
      method: 'POST',
      body: JSON.stringify({ targetEmployeeId }),
    }),

  createPrivateGroup: (name: string, memberIds: string[]) =>
    request<{ conversation: Conversation; snapshot: CompanySnapshot }>('/api/chat/groups', {
      method: 'POST',
      body: JSON.stringify({ name, memberIds }),
    }),

  sendMessage: (
    conversationId: string,
    content: string,
    attachmentName?: string,
    triggerAiReply = true
  ) =>
    request<{ aiReplyError?: string; snapshot: CompanySnapshot }>(
      `/api/chat/${conversationId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ content, attachmentName, triggerAiReply }),
      }
    ),

  runAiCommand: (payload: { instruction: string; targetId: string; deadline?: string }) =>
    request<{ commandRun: CommandRun; snapshot: CompanySnapshot }>('/api/ai/command', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateBossReport: () =>
    request<{ report: string; generatedAt: string }>('/api/ai/boss-report', {
      method: 'POST',
    }),

  resolveApproval: (approvalId: string, decision: 'Approved' | 'Rejected', ownerNote?: string) =>
    request<{ snapshot: CompanySnapshot }>(`/api/approvals/${approvalId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ decision, ownerNote }),
    }),

  updateAutomationPolicy: (appName: string, allowed: boolean, requiresApproval: boolean) =>
    request<{ snapshot: CompanySnapshot }>('/api/automation/policy', {
      method: 'PATCH',
      body: JSON.stringify({ appName, allowed, requiresApproval }),
    }),

  setEmergencyStop: (stop: boolean) =>
    request<{ snapshot: CompanySnapshot }>('/api/automation/emergency-stop', {
      method: 'POST',
      body: JSON.stringify({ stop }),
    }),

  createLinkedInJob: (payload: {
    title?: string;
    assignedToId: string;
    dataType: LinkedInDataType;
    targetQuery: string;
    location?: string;
    industry?: string;
    durationMinutes: number;
    excelColumns: string[];
    templateFileName?: string;
  }) =>
    request<{ job: LinkedInExtractionJob; snapshot: CompanySnapshot }>('/api/linkedin-jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  pauseLinkedInJob: (jobId: string) =>
    request<{ job: LinkedInExtractionJob; snapshot: CompanySnapshot }>(
      `/api/linkedin-jobs/${jobId}/pause`,
      { method: 'POST' }
    ),

  resumeLinkedInJob: (jobId: string) =>
    request<{ job: LinkedInExtractionJob; snapshot: CompanySnapshot }>(
      `/api/linkedin-jobs/${jobId}/resume`,
      { method: 'POST' }
    ),

  stopLinkedInJob: (jobId: string) =>
    request<{ job: LinkedInExtractionJob; snapshot: CompanySnapshot }>(
      `/api/linkedin-jobs/${jobId}/stop`,
      { method: 'POST' }
    ),

  runLinkedInBatchNow: (jobId: string) =>
    request<{ ok: boolean; snapshot: CompanySnapshot }>(
      `/api/linkedin-jobs/${jobId}/run-batch`,
      { method: 'POST' }
    ),

  deleteLinkedInJob: (jobId: string) =>
    request<{ ok: boolean; snapshot: CompanySnapshot }>(`/api/linkedin-jobs/${jobId}`, {
      method: 'DELETE',
    }),

  downloadLinkedInExport: async (jobId: string, format: 'xlsx' | 'csv') => {
    const token = getStoredToken();
    const headers: Record<string, string> = {};
    if (token) headers['x-titan-token'] = token;

    const res = await fetch(`/api/linkedin-jobs/${jobId}/export?format=${format}`, { headers });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error((errData as { error?: string }).error || 'Failed to download Excel file.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${jobId.toLowerCase()}-linkedin-data.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
};

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Never';
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatTimeShort(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
