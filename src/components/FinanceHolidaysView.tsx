import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Monitor,
  Plus,
  Receipt,
  Save,
  Trash2,
  Wallet,
} from 'lucide-react';
import { api } from '../api';
import type {
  CompanySnapshot,
  EmployeePublic,
  MonthlyExpense,
  OfficeHoliday,
  RoleLevel,
} from '../types';
import { Avatar } from './Avatar';

interface FinanceHolidaysViewProps {
  snapshot: CompanySnapshot;
  onSnapshotUpdate: (next: CompanySnapshot) => void;
  onSelectEmployee: (employeeId: string) => void;
}

const EXPENSE_CATEGORIES: MonthlyExpense['category'][] = [
  'Office Rent',
  'Cloud & AI APIs',
  'Software & Tools',
  'Utilities & Internet',
  'Hardware & Pantry',
  'Other',
];

const HOLIDAY_TYPES: OfficeHoliday['type'][] = [
  'Public Holiday',
  'Company Holiday',
  'Optional Leave',
];

function formatMoney(amount: number, currency = '$'): string {
  return `${currency}${Math.round(amount).toLocaleString()}`;
}

function formatRoleShort(role: RoleLevel): string {
  if (role === 'OWNER') return 'Boss';
  if (role === 'MANAGER' || role === 'CEO') return 'Manager';
  if (role === 'PROJECT_MANAGER') return 'Project Manager';
  return 'Employee';
}

export function FinanceHolidaysView({
  snapshot,
  onSnapshotUpdate,
  onSelectEmployee,
}: FinanceHolidaysViewProps) {
  const canEdit =
    snapshot.currentUser.roleLevel === 'OWNER' ||
    snapshot.currentUser.roleLevel === 'CEO' ||
    snapshot.currentUser.roleLevel === 'MANAGER';
  const isOwner = snapshot.currentUser.roleLevel === 'OWNER';

  const currency = snapshot.officePolicy?.currency || '$';

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add Expense Form
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<MonthlyExpense['category']>('Cloud & AI APIs');
  const [expVendor, setExpVendor] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDueDate, setExpDueDate] = useState('2026-12-20');
  const [expStatus, setExpStatus] = useState<'Paid' | 'Scheduled'>('Scheduled');
  const [expNotes, setExpNotes] = useState('');

  // Add Holiday Form
  const [showAddHoliday, setShowAddHoliday] = useState(false);
  const [holDate, setHolDate] = useState('2026-12-31');
  const [holTitle, setHolTitle] = useState('');
  const [holType, setHolType] = useState<OfficeHoliday['type']>('Company Holiday');
  const [holNotes, setHolNotes] = useState('');

  // Office Schedule & Budget Policy Form
  const [monthLabel, setMonthLabel] = useState(snapshot.officePolicy?.monthLabel || 'December 2026');
  const [monthlyBudget, setMonthlyBudget] = useState(
    String(snapshot.officePolicy?.monthlyBudget ?? 82000)
  );
  const [workingDaysSchedule, setWorkingDaysSchedule] = useState(
    snapshot.officePolicy?.workingDaysSchedule || 'Monday – Friday (5-Day Week)'
  );
  const [officeHours, setOfficeHours] = useState(
    snapshot.officePolicy?.officeHours || '09:30 AM – 06:30 PM'
  );
  const [totalWorkingDaysInMonth, setTotalWorkingDaysInMonth] = useState(
    String(snapshot.officePolicy?.totalWorkingDaysInMonth ?? 22)
  );

  useEffect(() => {
    if (!snapshot.officePolicy) return;
    setMonthLabel(snapshot.officePolicy.monthLabel);
    setMonthlyBudget(String(snapshot.officePolicy.monthlyBudget));
    setWorkingDaysSchedule(snapshot.officePolicy.workingDaysSchedule);
    setOfficeHours(snapshot.officePolicy.officeHours);
    setTotalWorkingDaysInMonth(String(snapshot.officePolicy.totalWorkingDaysInMonth));
  }, [snapshot.officePolicy]);

  const orderedPeople: EmployeePublic[] = useMemo(() => {
    const managers = snapshot.employees.filter(
      (e) => e.roleLevel === 'MANAGER' || e.roleLevel === 'CEO'
    );
    const pms = snapshot.employees.filter((e) => e.roleLevel === 'PROJECT_MANAGER');
    const staff = snapshot.employees.filter(
      (e) =>
        e.roleLevel !== 'MANAGER' &&
        e.roleLevel !== 'CEO' &&
        e.roleLevel !== 'PROJECT_MANAGER'
    );
    return [snapshot.owner, ...managers, ...pms, ...staff];
  }, [snapshot.owner, snapshot.employees]);

  const financials = useMemo(() => {
    const basePayroll = orderedPeople.reduce((s, p) => s + (p.monthlySalary || 0), 0);
    const bonusPayroll = orderedPeople.reduce((s, p) => s + (p.bonusThisMonth || 0), 0);
    const totalPayroll = basePayroll + bonusPayroll;
    const paidMembers = orderedPeople.filter((p) => p.salaryStatus === 'Paid').length;

    const expenses = snapshot.monthlyExpenses || [];
    const totalExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);
    const paidExpenses = expenses
      .filter((e) => e.status === 'Paid')
      .reduce((s, e) => s + (e.amount || 0), 0);

    const grandTotal = totalPayroll + totalExpenses;
    const budget = snapshot.officePolicy?.monthlyBudget ?? 82000;
    const remainingBudget = budget - grandTotal;
    const budgetPct = budget > 0 ? Math.min(100, Math.round((grandTotal / budget) * 100)) : 0;

    return {
      basePayroll,
      bonusPayroll,
      totalPayroll,
      paidMembers,
      totalExpenses,
      paidExpenses,
      grandTotal,
      budget,
      remainingBudget,
      budgetPct,
    };
  }, [orderedPeople, snapshot.monthlyExpenses, snapshot.officePolicy]);

  async function runAction(fn: () => Promise<void>) {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save update.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSalaryStatus(person: EmployeePublic) {
    const nextStatus = person.salaryStatus === 'Paid' ? 'Scheduled' : 'Paid';
    await runAction(async () => {
      if (person.id === 'OWNER') {
        if (!isOwner) return;
        const res = await api.updateOwner({ salaryStatus: nextStatus });
        onSnapshotUpdate(res.snapshot);
      } else {
        const res = await api.updateEmployee(person.id, { salaryStatus: nextStatus });
        onSnapshotUpdate(res.snapshot);
      }
      setFeedback(`Marked ${person.name}'s salary as ${nextStatus}.`);
    });
  }

  async function handleAddExpense(e: FormEvent) {
    e.preventDefault();
    const numericAmount = Number(expAmount);
    if (!expTitle.trim() || Number.isNaN(numericAmount) || numericAmount < 0) return;
    await runAction(async () => {
      const res = await api.addMonthlyExpense({
        title: expTitle.trim(),
        category: expCategory,
        vendor: expVendor.trim() || 'Studio Vendor',
        amount: numericAmount,
        dueDate: expDueDate,
        status: expStatus,
        notes: expNotes.trim() || undefined,
      });
      onSnapshotUpdate(res.snapshot);
      setExpTitle('');
      setExpVendor('');
      setExpAmount('');
      setExpNotes('');
      setShowAddExpense(false);
      setFeedback(`Added monthly expense "${res.expense.title}".`);
    });
  }

  async function handleAddHoliday(e: FormEvent) {
    e.preventDefault();
    if (!holTitle.trim() || !holDate.trim()) return;
    await runAction(async () => {
      const res = await api.addHoliday({
        date: holDate.trim(),
        title: holTitle.trim(),
        type: holType,
        notes: holNotes.trim() || 'Scheduled office holiday',
      });
      onSnapshotUpdate(res.snapshot);
      setHolTitle('');
      setHolNotes('');
      setShowAddHoliday(false);
      setFeedback(`Added holiday "${res.holiday.title}" on ${res.holiday.date}.`);
    });
  }

  async function handleSavePolicy(e: FormEvent) {
    e.preventDefault();
    await runAction(async () => {
      const res = await api.updateOfficePolicy({
        monthLabel: monthLabel.trim(),
        monthlyBudget: Math.max(0, Number(monthlyBudget) || 0),
        workingDaysSchedule: workingDaysSchedule.trim(),
        officeHours: officeHours.trim(),
        totalWorkingDaysInMonth: Math.max(1, Math.min(31, Number(totalWorkingDaysInMonth) || 22)),
      });
      onSnapshotUpdate(res.snapshot);
      setFeedback('Updated office schedule and monthly budget.');
    });
  }

  return (
    <div className="space-y-8">
      {feedback && (
        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-800 flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top 4-Card Monthly Financial & Working Days Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Monthly Payroll ({orderedPeople.length} Members)</span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(financials.totalPayroll, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Base {formatMoney(financials.basePayroll, currency)} · Bonus{' '}
            {formatMoney(financials.bonusPayroll, currency)} · {financials.paidMembers}/
            {orderedPeople.length} Paid
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Office Expenses ({snapshot.officePolicy?.monthLabel})</span>
            <Receipt className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(financials.totalExpenses, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {(snapshot.monthlyExpenses || []).length} items ·{' '}
            {formatMoney(financials.paidExpenses, currency)} paid so far
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Grand Monthly Burn</span>
            <span className="font-mono text-slate-600 tabular-nums">{financials.budgetPct}%</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {formatMoney(financials.grandTotal, currency)}
          </div>
          <div className="mt-2 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                financials.remainingBudget < 0 ? 'bg-rose-600' : 'bg-blue-600'
              }`}
              style={{ width: `${financials.budgetPct}%` }}
            />
          </div>
          <div className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            Budget {formatMoney(financials.budget, currency)} ·{' '}
            <span
              className={
                financials.remainingBudget < 0
                  ? 'text-rose-700 font-semibold'
                  : 'text-emerald-700 font-semibold'
              }
            >
              {financials.remainingBudget >= 0
                ? `${formatMoney(financials.remainingBudget, currency)} left`
                : `${formatMoney(Math.abs(financials.remainingBudget), currency)} over`}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Working Days & Holidays</span>
            <CalendarDays className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {snapshot.officePolicy?.totalWorkingDaysInMonth ?? 22}d{' '}
            <span className="text-sm font-normal text-slate-500">
              · {(snapshot.holidays || []).length} Holidays
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {snapshot.officePolicy?.workingDaysSchedule} · {snapshot.officePolicy?.officeHours}
          </div>
        </div>
      </section>

      {/* Section 1: Complete 8-Member Salary, Working Days, Holidays & Desktop Activity Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Member Salaries, Working Days & Live Desktop Work
            </h2>
            <p className="text-xs text-slate-500">
              Click any member row to edit salary, bonus, days worked, holidays taken, or desktop
              workstation app
            </p>
          </div>
          <div className="text-xs font-mono text-slate-600 tabular-nums">
            Total Payout: <strong className="text-slate-900">{formatMoney(financials.totalPayroll, currency)}</strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Member</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4 text-right">Base Salary</th>
                <th className="py-2.5 px-4 text-right">Bonus</th>
                <th className="py-2.5 px-4 text-right">Total / Mo</th>
                <th className="py-2.5 px-4">Payout</th>
                <th className="py-2.5 px-4">Working Days & Leave</th>
                <th className="py-2.5 px-4">Active Computer Work</th>
                <th className="py-2.5 px-6 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {orderedPeople.map((person) => {
                const totalPay = (person.monthlySalary || 0) + (person.bonusThisMonth || 0);
                const canToggleThis =
                  person.id === 'OWNER' ? isOwner : canEdit;
                return (
                  <tr
                    key={person.id}
                    onClick={() => onSelectEmployee(person.id)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-6">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={person.name}
                          avatarUrl={person.avatarUrl}
                          size="xs"
                          tone={
                            person.roleLevel === 'OWNER' || person.roleLevel === 'MANAGER'
                              ? 'blue'
                              : 'slate'
                          }
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {person.name}{' '}
                            <span className="font-mono text-xs text-slate-400">{person.id}</span>
                          </div>
                          <div className="text-xs text-slate-500 truncate">{person.title}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-slate-700">
                      {formatRoleShort(person.roleLevel)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatMoney(person.monthlySalary || 0, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600">
                      {person.bonusThisMonth ? `+${formatMoney(person.bonusThisMonth, currency)}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {formatMoney(totalPay, currency)}
                    </td>
                    <td
                      className="py-3 px-4 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canToggleThis ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleSalaryStatus(person)}
                          className={`text-xs font-medium inline-flex items-center gap-1 hover:underline ${
                            person.salaryStatus === 'Paid'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {person.salaryStatus === 'Paid' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{person.salaryStatus}</span>
                        </button>
                      ) : (
                        <span
                          className={`text-xs font-medium ${
                            person.salaryStatus === 'Paid'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {person.salaryStatus}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-xs text-slate-800 tabular-nums">
                        {person.daysWorkedThisMonth ?? 16}/{person.workingDaysPerMonth ?? 22}d worked
                        {' · '}
                        <span className="text-slate-500">
                          {person.holidaysTakenThisMonth ?? 0} leave
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Off: {person.weeklyOffDays || 'Sat & Sun'}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-[210px]">
                      <div className="flex items-center gap-1.5 text-xs text-slate-700 truncate">
                        <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{person.activeComputerApp}</span>
                      </div>
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <span className="text-xs font-medium text-blue-600">Edit / View</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: This Month's Office Expenses Ledger */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Monthly Office Expenses — {snapshot.officePolicy?.monthLabel}
            </h2>
            <p className="text-xs text-slate-500">
              Rent, Cloud & Gemini AI APIs, developer software licenses, internet, utilities, and
              workstation supplies
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowAddExpense((v) => !v)}
              className="h-9 px-3.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddExpense ? 'Close Form' : 'Add Expense'}</span>
            </button>
          )}
        </div>

        {showAddExpense && canEdit && (
          <form
            onSubmit={handleAddExpense}
            className="p-5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Expense Title</label>
              <input
                type="text"
                required
                placeholder="e.g., AWS & Cloud Hosting"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as MonthlyExpense['category'])}
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Vendor</label>
              <input
                type="text"
                placeholder="Vendor name"
                value={expVendor}
                onChange={(e) => setExpVendor(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Amount ({currency})
              </label>
              <input
                type="number"
                required
                min={0}
                placeholder="1200"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={expStatus}
                onChange={(e) => setExpStatus(e.target.value as 'Paid' | 'Scheduled')}
                className="h-9 px-2 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
              >
                <option value="Scheduled">Scheduled</option>
                <option value="Paid">Paid</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 h-9 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium whitespace-nowrap"
              >
                Save
              </button>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
              <input
                type="text"
                placeholder="Optional billing details"
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Due Date</label>
              <input
                type="date"
                value={expDueDate}
                onChange={(e) => setExpDueDate(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900"
              />
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Expense</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Vendor</th>
                <th className="py-2.5 px-4">Due Date</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Status</th>
                {canEdit && <th className="py-2.5 px-6 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {(snapshot.monthlyExpenses || []).map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6">
                    <div className="font-medium text-slate-900">{exp.title}</div>
                    {exp.notes && <div className="text-xs text-slate-500">{exp.notes}</div>}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {exp.category}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {exp.vendor}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {exp.dueDate}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatMoney(exp.amount, currency)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {canEdit ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(async () => {
                            const res = await api.toggleMonthlyExpenseStatus(exp.id);
                            onSnapshotUpdate(res.snapshot);
                          })
                        }
                        className={`text-xs font-medium inline-flex items-center gap-1 hover:underline ${
                          exp.status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {exp.status === 'Paid' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{exp.status}</span>
                      </button>
                    ) : (
                      <span
                        className={`text-xs font-medium ${
                          exp.status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {exp.status}
                      </span>
                    )}
                  </td>
                  {canEdit && (
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(async () => {
                            const res = await api.deleteMonthlyExpense(exp.id);
                            onSnapshotUpdate(res.snapshot);
                            setFeedback(`Removed expense "${exp.title}".`);
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                        aria-label={`Delete ${exp.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Office Working Days Policy + Company Holiday Calendar */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Working Days & Office Hours Policy */}
        <form
          onSubmit={handleSavePolicy}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Office Working Days & Budget Policy
            </h2>
            <p className="text-xs text-slate-500">
              Studio operating schedule, working days per month, and monthly spend ceiling
            </p>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Active Month
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={monthLabel}
                  onChange={(e) => setMonthLabel(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white disabled:bg-slate-50 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Monthly Budget ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={monthlyBudget}
                  onChange={(e) => setMonthlyBudget(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white disabled:bg-slate-50 text-sm font-mono text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Working Days Schedule
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={workingDaysSchedule}
                onChange={(e) => setWorkingDaysSchedule(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white disabled:bg-slate-50 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Standard Office Hours
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={officeHours}
                  onChange={(e) => setOfficeHours(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white disabled:bg-slate-50 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Working Days in Month
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  disabled={!canEdit}
                  value={totalWorkingDaysInMonth}
                  onChange={(e) => setTotalWorkingDaysInMonth(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white disabled:bg-slate-50 text-sm font-mono text-slate-900"
                />
              </div>
            </div>
          </div>

          {canEdit && (
            <div className="pt-2">
              <button
                type="submit"
                disabled={busy}
                className="h-9 px-4 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Office Schedule</span>
              </button>
            </div>
          )}
        </form>

        {/* Company Holiday Calendar */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Office Holiday Calendar ({(snapshot.holidays || []).length})
              </h2>
              <p className="text-xs text-slate-500">
                Public holidays, company closed days, and optional leave dates for the entire team
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => setShowAddHoliday((v) => !v)}
                className="h-9 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddHoliday ? 'Close Form' : 'Add Holiday'}</span>
              </button>
            )}
          </div>

          {showAddHoliday && canEdit && (
            <form
              onSubmit={handleAddHoliday}
              className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={holDate}
                  onChange={(e) => setHolDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
                <select
                  value={holType}
                  onChange={(e) => setHolType(e.target.value as OfficeHoliday['type'])}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                >
                  {HOLIDAY_TYPES.map((ht) => (
                    <option key={ht} value={ht}>
                      {ht}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Holiday Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., New Year Eve"
                  value={holTitle}
                  onChange={(e) => setHolTitle(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                />
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                  <input
                    type="text"
                    placeholder="Office closed / half day"
                    value={holNotes}
                    onChange={(e) => setHolNotes(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-9 px-3.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {(snapshot.holidays || []).length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No holidays scheduled for this month.
              </div>
            ) : (
              (snapshot.holidays || []).map((hol) => (
                <div
                  key={hol.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                        {hol.date}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-sm font-medium text-slate-900">{hol.title}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-xs text-slate-500">{hol.type}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">{hol.notes}</div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          const res = await api.deleteHoliday(hol.id);
                          onSnapshotUpdate(res.snapshot);
                          setFeedback(`Removed holiday "${hol.title}".`);
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded shrink-0"
                      aria-label={`Remove ${hol.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
