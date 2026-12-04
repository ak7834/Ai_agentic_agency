import { FormEvent, useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { AccountsPreviewResponse, api } from '../api';
import type { CompanySnapshot } from '../types';

interface LoginViewProps {
  onLoginSuccess: (snapshot: CompanySnapshot) => void;
}

export function LoginView({ onLoginSuccess }: LoginViewProps) {
  const [username, setUsername] = useState('owner');
  const [password, setPassword] = useState('owner123');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState<AccountsPreviewResponse | null>(null);

  useEffect(() => {
    api
      .getAccountsPreview()
      .then(setPreview)
      .catch(() => {
        // Non-blocking preview list
      });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login(username.trim(), password);
      onLoginSuccess(res.snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  function fillAccount(user: string, pwd: string) {
    setUsername(user);
    setPassword(pwd);
    setError(null);
  }

  const companyName = preview?.companyName || 'TITAN Company OS';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand & Scope Column */}
      <div className="lg:w-[46%] bg-slate-900 text-slate-100 p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-blue-600 text-white font-display font-bold text-lg flex items-center justify-center">
              {companyName.slice(0, 1).toUpperCase()}
            </div>
            <span className="font-display font-semibold text-lg tracking-tight text-white">
              {companyName}
            </span>
          </div>

          <h1 className="mt-12 font-display text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance] max-w-lg">
            1 Boss. 1 Manager. 1 Project Manager. 5 Employees. One Interactive 3D Office.
          </h1>
          <p className="mt-5 text-slate-300 text-base leading-relaxed max-w-md">
            Inspect every workstation inside a live 3D isometric office floor, click any member to
            see their active tasks, hours done vs. remaining, and customize every role from the UI.
          </p>

          <div className="mt-10 grid grid-cols-4 gap-4 pt-8 border-t border-slate-800 max-w-md">
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums">1</div>
              <div className="mt-1 text-xs text-slate-400">Boss</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums">1</div>
              <div className="mt-1 text-xs text-slate-400">Manager</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums">1</div>
              <div className="mt-1 text-xs text-slate-400">Project Mgr</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums">
                {preview ? Math.max(0, preview.totalEmployees - 2) : 5}
              </div>
              <div className="mt-1 text-xs text-slate-400">Employees</div>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 text-xs text-slate-400 space-y-2">
          <div className="flex items-center gap-2 text-slate-300 font-medium">
            <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
            <span>Salted password hashing & live session audit enabled</span>
          </div>
          <p>
            Sign in as Boss to edit company structure, roles, tasks, and approvals, or sign in as
            the Manager, Project Manager, or any of the 5 Employees.
          </p>
        </div>
      </div>

      {/* Right Sign-in + Quick Account Picker */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-xl space-y-8">
          <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900">
                  Sign in to {companyName}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter Boss, Manager, Project Manager, or Employee username (IDs E001–E007).
                </p>
              </div>
              <Lock className="w-5 h-5 text-slate-400 shrink-0" />
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="titan-username"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Username or Member ID
                </label>
                <input
                  id="titan-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. owner, david.wilson, sarah.johnson, E003"
                  className="w-full h-11 px-3.5 rounded-md border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="titan-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <input
                  id="titan-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter account password"
                  className="w-full h-11 px-3.5 rounded-md border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  required
                />
              </div>

              {error && (
                <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-sm text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 px-4 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <span>{submitting ? 'Signing in...' : 'Enter 3D Office & Dashboard'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Quick Demo Credential Selector (All 8 Accounts) */}
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <KeyRound className="w-4 h-4 text-slate-500" />
                <span>Quick Account Switch (All 8 Members)</span>
              </div>
              <span className="text-xs font-mono text-slate-500">
                Staff default: titan123
              </span>
            </div>

            <div className="mt-3 divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {(preview?.sampleAccounts ?? [
                {
                  id: 'OWNER',
                  username: 'owner',
                  name: 'Ajay Sharma',
                  title: 'Company Boss & Founder',
                  roleLevel: 'OWNER' as const,
                  hint: 'owner123',
                },
                {
                  id: 'E001',
                  username: 'david.wilson',
                  name: 'David Wilson',
                  title: 'Operations & Delivery Manager',
                  roleLevel: 'MANAGER' as const,
                  hint: 'titan123',
                },
                {
                  id: 'E002',
                  username: 'sarah.johnson',
                  name: 'Sarah Johnson',
                  title: 'Project Manager',
                  roleLevel: 'PROJECT_MANAGER' as const,
                  hint: 'titan123',
                },
                {
                  id: 'E003',
                  username: 'ethan.scott',
                  name: 'Ethan Scott',
                  title: 'Frontend Developer',
                  roleLevel: 'EMPLOYEE' as const,
                  hint: 'titan123',
                },
                {
                  id: 'E004',
                  username: 'ryan.walker',
                  name: 'Ryan Walker',
                  title: 'Backend Developer',
                  roleLevel: 'EMPLOYEE' as const,
                  hint: 'titan123',
                },
                {
                  id: 'E005',
                  username: 'aria.green',
                  name: 'Aria Green',
                  title: 'AI & Automation Engineer',
                  roleLevel: 'EMPLOYEE' as const,
                  hint: 'titan123',
                },
                {
                  id: 'E006',
                  username: 'nora.collins',
                  name: 'Nora Collins',
                  title: 'QA & Testing Engineer',
                  roleLevel: 'EMPLOYEE' as const,
                  hint: 'titan123',
                },
                {
                  id: 'E007',
                  username: 'leo.bennett',
                  name: 'Leo Bennett',
                  title: 'UI/UX Product Designer',
                  roleLevel: 'EMPLOYEE' as const,
                  hint: 'titan123',
                },
              ]).map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => fillAccount(acc.username, acc.hint)}
                  className="w-full py-2.5 px-2 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {acc.name}{' '}
                      <span className="text-xs font-mono text-slate-400">· {acc.id}</span>
                    </div>
                    <div className="text-xs text-slate-500 truncate">{acc.title}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-slate-600">{acc.username}</span>
                    <span className="text-xs font-medium text-blue-600 inline-flex items-center gap-1 whitespace-nowrap">
                      <UserCheck className="w-3.5 h-3.5" />
                      Fill
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
