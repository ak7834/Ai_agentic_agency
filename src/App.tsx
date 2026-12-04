/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  Activity,
  Box,
  Building2,
  CheckSquare,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Network,
  Send,
  ShieldCheck,
  Terminal,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api, getStoredToken } from './api';
import { AdminMonitoringView } from './components/AdminMonitoringView';
import { ApprovalsAutomationView } from './components/ApprovalsAutomationView';
import { Avatar } from './components/Avatar';
import { ChatView } from './components/ChatView';
import { CommandCenterView } from './components/CommandCenterView';
import { DashboardView, NavTab } from './components/DashboardView';
import { EmployeeDirectoryView } from './components/EmployeeDirectoryView';
import { EmployeeDrawer } from './components/EmployeeDrawer';
import { FinanceHolidaysView } from './components/FinanceHolidaysView';
import { LinkedInExtractorView } from './components/LinkedInExtractorView';
import { LoginView } from './components/LoginView';
import { Office3DView } from './components/Office3DView';
import { OrgChartView } from './components/OrgChartView';
import { ProjectsTasksView } from './components/ProjectsTasksView';
import { TeamChambersView } from './components/TeamChambersView';
import type { CompanySnapshot } from './types';

interface NavSection {
  group: string;
  items: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
  }>;
}

const NAV_SECTIONS: NavSection[] = [
  {
    group: 'Overview',
    items: [
      { id: 'office3d', label: '3D Office Floor', icon: Box },
      { id: 'dashboard', label: 'Owner Dashboard', icon: LayoutDashboard },
      { id: 'linkedin', label: 'LinkedIn Data & Excel', icon: FileSpreadsheet },
      { id: 'finance', label: 'Payroll, Expenses & Holidays', icon: Wallet },
      { id: 'command', label: 'AI Command Center', icon: Terminal },
    ],
  },
  {
    group: 'Organization',
    items: [
      { id: 'orgchart', label: 'Org Hierarchy', icon: Network },
      { id: 'employees', label: 'Team & Roles', icon: Users },
      { id: 'chambers', label: 'Team Chamber', icon: Building2 },
    ],
  },
  {
    group: 'Operations',
    items: [
      { id: 'chat', label: 'Company Chat', icon: MessageSquare },
      { id: 'tasks', label: 'Projects & Tasks', icon: CheckSquare },
      { id: 'approvals', label: 'Approvals & Desktop', icon: ShieldCheck },
      { id: 'admin', label: 'Login & Audit Logs', icon: Activity },
    ],
  },
];

const TAB_LABELS: Record<NavTab, string> = {
  office3d: '3D Isometric Office Floor',
  dashboard: 'Owner Dashboard',
  linkedin: 'Continuous LinkedIn Data Extractor & Excel Export',
  finance: 'Payroll, Monthly Expenses & Holidays',
  command: 'AI Command Center',
  orgchart: 'Organization Hierarchy',
  employees: 'Team Directory & Role Definitions',
  chambers: 'Team Chamber',
  chat: 'Company Chat',
  tasks: 'Projects & Tasks',
  approvals: 'Approvals & Desktop Governance',
  admin: 'Login Monitoring & Audit Logs',
};

export default function App() {
  const [snapshot, setSnapshot] = useState<CompanySnapshot | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('office3d');
  const [selectedTeamId, setSelectedTeamId] = useState<string | undefined>(undefined);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [drawerEmployeeId, setDrawerEmployeeId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingSession(false);
      return;
    }
    api
      .getSnapshot()
      .then((snap) => setSnapshot(snap))
      .catch(() => {
        // Session expired or invalid; show Login screen
      })
      .finally(() => setCheckingSession(false));
  }, []);

  // Live background sync while any employee is continuously extracting LinkedIn data
  const runningLinkedInCount = (snapshot?.linkedinJobs || []).filter(
    (j) => j.status === 'Running'
  ).length;

  useEffect(() => {
    if (!snapshot || runningLinkedInCount === 0) return;
    let active = true;
    const interval = window.setInterval(() => {
      api
        .getSnapshot()
        .then((next) => {
          if (active) setSnapshot(next);
        })
        .catch(() => {
          // Ignore transient poll errors
        });
    }, 3500);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [Boolean(snapshot), runningLinkedInCount]);

  function handleNavigate(tab: NavTab, context?: { teamId?: string; filter?: string }) {
    if (context?.teamId) {
      setSelectedTeamId(context.teamId);
    }
    setActiveTab(tab);
    setMobileNavOpen(false);
  }

  async function handleOpenDirectChat(employeeId: string) {
    if (!snapshot || employeeId === 'OWNER') return;
    try {
      const res = await api.ensureDirectChat(employeeId);
      setSnapshot(res.snapshot);
      setSelectedConversationId(res.conversation.id);
      setActiveTab('chat');
      setMobileNavOpen(false);
    } catch {
      setActiveTab('chat');
    }
  }

  async function handleSignOut() {
    await api.logout();
    setSnapshot(null);
    setDrawerEmployeeId(null);
    setActiveTab('office3d');
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading TITAN Company OS...</div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <LoginView
        onLoginSuccess={(snap) => {
          setSnapshot(snap);
          setActiveTab('office3d');
        }}
      />
    );
  }

  const pendingApprovalCount = snapshot.approvals.filter((a) => a.status === 'Pending').length;
  const totalHeadcount = 1 + snapshot.employees.length;
  const drawerEmployee = drawerEmployeeId
    ? drawerEmployeeId === 'OWNER'
      ? snapshot.owner
      : snapshot.employees.find((e) => e.id === drawerEmployeeId) ?? null
    : null;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200">
      {/* Brand Lockup */}
      <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-blue-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
            {(snapshot.companyName || 'T').slice(0, 1).toUpperCase()}
          </div>
          <span className="font-display font-semibold text-sm tracking-tight text-white truncate">
            {snapshot.companyName || 'TITAN Company OS'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white"
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {NAV_SECTIONS.map((sec) => (
          <div key={sec.group}>
            <div className="px-3 mb-2 text-[11px] font-medium text-slate-400">{sec.group}</div>
            <div className="space-y-0.5">
              {sec.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full px-3 py-2.5 rounded-md text-sm flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-800 text-white font-medium'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 truncate">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-400'}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'approvals' && pendingApprovalCount > 0 && (
                      <span className="font-mono text-xs text-amber-400 tabular-nums">
                        {pendingApprovalCount}
                      </span>
                    )}
                    {item.id === 'linkedin' && runningLinkedInCount > 0 && (
                      <span className="font-mono text-xs text-emerald-400 tabular-nums">
                        {runningLinkedInCount} live
                      </span>
                    )}
                    {item.id === 'office3d' && (
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {totalHeadcount}
                      </span>
                    )}
                    {item.id === 'employees' && (
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {snapshot.employees.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Signed-in Account Footer */}
      <div className="p-4 border-t border-slate-800">
        <button
          type="button"
          onClick={() => setDrawerEmployeeId(snapshot.currentUser.id)}
          className="w-full flex items-center gap-3 text-left hover:bg-slate-800/70 p-1.5 -m-1.5 rounded-md transition-colors"
        >
          <Avatar
            name={snapshot.currentUser.name}
            avatarUrl={snapshot.currentUser.avatarUrl}
            size="sm"
            tone="blue"
          />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-white truncate">
              {snapshot.currentUser.name}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {snapshot.currentUser.title}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-3 w-full h-9 px-3 rounded-md border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Switch Account / Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Header Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline truncate max-w-[180px]">
                {snapshot.companyName}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {TAB_LABELS[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs font-mono text-slate-500 whitespace-nowrap">
              {snapshot.currentUser.id} · @{snapshot.currentUser.username}
            </span>
            {activeTab !== 'office3d' && (
              <button
                type="button"
                onClick={() => handleNavigate('office3d')}
                className="h-9 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Box className="w-3.5 h-3.5" />
                <span>3D Office</span>
              </button>
            )}
            {activeTab !== 'command' && (
              <button
                type="button"
                onClick={() => handleNavigate('command')}
                className="h-9 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>AI Command</span>
              </button>
            )}
          </div>
        </header>

        {/* Workspace Viewport */}
        {activeTab === 'office3d' ? (
          <main className="flex-1 w-full h-[calc(100vh-4rem)] relative overflow-hidden">
            <Office3DView
              snapshot={snapshot}
              selectedMemberId={drawerEmployeeId}
              onSelectMember={(id) => setDrawerEmployeeId(id)}
              onNavigate={handleNavigate}
            />
          </main>
        ) : (
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            {activeTab === 'dashboard' && (
              <DashboardView
                snapshot={snapshot}
                onNavigate={handleNavigate}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
              />
            )}

            {activeTab === 'linkedin' && (
              <LinkedInExtractorView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
              />
            )}

            {activeTab === 'finance' && (
              <FinanceHolidaysView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
              />
            )}

            {activeTab === 'command' && (
              <CommandCenterView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onNavigate={handleNavigate}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
              />
            )}

            {activeTab === 'orgchart' && (
              <OrgChartView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
                onNavigate={handleNavigate}
              />
            )}

            {activeTab === 'employees' && (
              <EmployeeDirectoryView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
                onOpenDirectChat={handleOpenDirectChat}
              />
            )}

            {activeTab === 'chambers' && (
              <TeamChambersView
                snapshot={snapshot}
                initialTeamId={selectedTeamId}
                onSnapshotUpdate={setSnapshot}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
                onOpenDirectChat={handleOpenDirectChat}
              />
            )}

            {activeTab === 'chat' && (
              <ChatView
                snapshot={snapshot}
                initialConversationId={selectedConversationId}
                onSnapshotUpdate={setSnapshot}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
              />
            )}

            {activeTab === 'tasks' && (
              <ProjectsTasksView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
              />
            )}

            {activeTab === 'approvals' && (
              <ApprovalsAutomationView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
              />
            )}

            {activeTab === 'admin' && (
              <AdminMonitoringView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onSelectEmployee={(id) => setDrawerEmployeeId(id)}
              />
            )}
          </main>
        )}
      </div>

      {/* Member / Boss Profile, Workload & Role Definition Drawer */}
      {drawerEmployee && (
        <EmployeeDrawer
          employee={drawerEmployee}
          snapshot={snapshot}
          onClose={() => setDrawerEmployeeId(null)}
          onSnapshotUpdate={setSnapshot}
          onOpenDirectChat={handleOpenDirectChat}
          onSelectEmployee={(id) => setDrawerEmployeeId(id)}
        />
      )}
    </div>
  );
}
