
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Plus,
  Pencil,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
  PiggyBank,
  Receipt,
  CalendarDays,
  Target,
  AlertCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Transaction = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  transaction_type: "income" | "expense";
  category: string;
  amount: number | string;
  transaction_date: string;
  created_at: string;
};

type Budget = {
  id: string;
  user_id: string;
  category: string;
  month_start: string;
  limit_amount: number | string;
};

type TransactionForm = {
  title: string;
  description: string;
  transaction_type: "income" | "expense";
  category: string;
  amount: string;
  transaction_date: string;
};

const expenseCategories = [
  "Rent",
  "Food",
  "Transport",
  "Bills",
  "Education",
  "Health",
  "Shopping",
  "Entertainment",
  "Subscriptions",
  "Other",
];

const incomeCategories = [
  "Salary",
  "Freelance",
  "Allowance",
  "Scholarship",
  "Refund",
  "Other",
];

function localDate(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseLocalDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function monthStartFor(value: string) {
  return `${value.slice(0, 7)}-01`;
}

function money(value: number | string) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(Number(value) || 0);
}

function readableDate(value: string) {
  return parseLocalDate(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const blankTransaction = (date: string): TransactionForm => ({
  title: "",
  description: "",
  transaction_type: "expense",
  category: "Food",
  amount: "",
  transaction_date: date,
});

export default function FinancePanel({
  userId,
  startWith,
}: {
  userId: string;
  startWith?: "expense" | "income";
}) {
  const supabase = useMemo(() => createClient(), []);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [monthStart, setMonthStart] = useState("");
  const [today, setToday] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [transactionModal, setTransactionModal] = useState(false);
  const [budgetModal, setBudgetModal] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<Transaction | null>(null);

  const [form, setForm] = useState<TransactionForm>(
    blankTransaction("")
  );

  const [budgetForm, setBudgetForm] = useState({
    category: "Rent",
    limit_amount: "",
  });

  const [transactionFilter, setTransactionFilter] = useState("all");

  // ------------------------------------------
  // INITIAL DATE
  // ------------------------------------------

  useEffect(() => {
    const now = new Date();
    const date = localDate(now);

    // eslint-disable-next-line react-hooks/set-state-in-effect -- the local date is only known in the browser (avoids a server/client mismatch)
    setToday(date);
    setMonthStart(monthStartFor(date));
    setForm(blankTransaction(date));
  }, []);

  // ------------------------------------------
  // LOAD FINANCE DATA
  // ------------------------------------------

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError("");

    const [transactionResult, budgetResult] = await Promise.all([
      supabase
        .from("finance_transactions")
        .select("*")
        .eq("user_id", userId)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false }),

      supabase
        .from("finance_budgets")
        .select("*")
        .eq("user_id", userId)
        .order("category", { ascending: true }),
    ]);

    if (transactionResult.error) {
      setError(transactionResult.error.message);
      setTransactions([]);
    } else {
      setTransactions(
        (transactionResult.data ?? []) as Transaction[]
      );
    }

    if (budgetResult.error) {
      setError((current) =>
        current
          ? `${current} | ${budgetResult.error.message}`
          : budgetResult.error.message
      );
      setBudgets([]);
    } else {
      setBudgets((budgetResult.data ?? []) as Budget[]);
    }

    setLoading(false);
  }, [supabase, userId]);

  useEffect(() => {
    // Load after the first paint (avoids a synchronous state update inside the effect).
    const id = window.setTimeout(() => void loadFinance(), 0);
    return () => window.clearTimeout(id);
  }, [loadFinance]);

  // ------------------------------------------
  // CURRENT MONTH DATA
  // ------------------------------------------

  const monthTransactions = useMemo(() => {
    if (!monthStart) return [];

    const nextMonth = new Date(
      Number(monthStart.slice(0, 4)),
      Number(monthStart.slice(5, 7)),
      1
    );

    const nextMonthString = localDate(nextMonth);

    return transactions.filter(
      (item) =>
        item.transaction_date >= monthStart &&
        item.transaction_date < nextMonthString
    );
  }, [transactions, monthStart]);

  const monthIncome = monthTransactions
    .filter((item) => item.transaction_type === "income")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const monthExpenses = monthTransactions
    .filter((item) => item.transaction_type === "expense")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const balance = monthIncome - monthExpenses;

  const monthBudgets = budgets.filter(
    (budget) => budget.month_start === monthStart
  );

  const totalBudget = monthBudgets.reduce(
    (sum, budget) => sum + Number(budget.limit_amount),
    0
  );

  const budgetRemaining = totalBudget - monthExpenses;

  // ------------------------------------------
  // EXPENSE BREAKDOWN
  // ------------------------------------------

  const expenseBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};

    monthTransactions
      .filter((item) => item.transaction_type === "expense")
      .forEach((item) => {
        totals[item.category] =
          (totals[item.category] ?? 0) + Number(item.amount);
      });

    return Object.entries(totals)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [monthTransactions]);

  const highestExpense = Math.max(
    1,
    ...expenseBreakdown.map((item) => item.amount)
  );

  // ------------------------------------------
  // MONTH NAVIGATION
  // ------------------------------------------

  const monthDate = monthStart
    ? parseLocalDate(monthStart)
    : null;

  const monthLabel = monthDate
    ? monthDate.toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
      })
    : "Loading...";

  function changeMonth(amount: number) {
    if (!monthDate) return;

    const next = new Date(
      monthDate.getFullYear(),
      monthDate.getMonth() + amount,
      1
    );

    setMonthStart(localDate(next));
    setTransactionFilter("all");
  }

  // ------------------------------------------
  // TRANSACTION MODAL
  // ------------------------------------------


  // Quick actions can open this module straight into its "new" form.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!startWith || loading || autoStarted.current) return;
    autoStarted.current = true;
    const id = window.setTimeout(() => openNewTransaction(startWith === "income" ? "income" : "expense"), 0);
    return () => window.clearTimeout(id);
  }, [startWith, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  function openNewTransaction(
    type: "income" | "expense" = "expense"
  ) {
    setEditingTransaction(null);

    setForm({
      ...blankTransaction(today),
      transaction_type: type,
      category: type === "income" ? "Salary" : "Food",
    });

    setError("");
    setTransactionModal(true);
  }

  function openEditTransaction(item: Transaction) {
    setEditingTransaction(item);

    setForm({
      title: item.title,
      description: item.description ?? "",
      transaction_type: item.transaction_type,
      category: item.category,
      amount: String(item.amount),
      transaction_date: item.transaction_date,
    });

    setError("");
    setTransactionModal(true);
  }

  // ------------------------------------------
  // SAVE TRANSACTION
  // ------------------------------------------

  async function saveTransaction(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const amount = Number(form.amount);

    if (!form.title.trim()) {
      setError("Please enter a transaction title.");
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }

    if (!form.transaction_date) {
      setError("Please select a transaction date.");
      return;
    }

    setSaving(true);
    setError("");

    const payload = {
      user_id: userId,
      title: form.title.trim(),
      description: form.description.trim(),
      transaction_type: form.transaction_type,
      category: form.category,
      amount,
      transaction_date: form.transaction_date,
      updated_at: new Date().toISOString(),
    };

    const result = editingTransaction
      ? await supabase
          .from("finance_transactions")
          .update(payload)
          .eq("id", editingTransaction.id)
          .eq("user_id", userId)
      : await supabase
          .from("finance_transactions")
          .insert(payload);

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    const targetMonth = monthStartFor(form.transaction_date);

    setMonthStart(targetMonth);
    setTransactionModal(false);
    setEditingTransaction(null);

    await loadFinance();
    setSaving(false);
  }

  // ------------------------------------------
  // DELETE TRANSACTION
  // ------------------------------------------

  async function deleteTransaction(id: string) {
    if (!window.confirm("Delete this transaction permanently?")) {
      return;
    }

    const { error: deleteError } = await supabase
      .from("finance_transactions")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setTransactions((current) =>
      current.filter((item) => item.id !== id)
    );
  }

  // ------------------------------------------
  // BUDGET MODAL
  // ------------------------------------------

  function openBudgetEditor(budget?: Budget) {
    setBudgetForm({
      category: budget?.category ?? "Rent",
      limit_amount: budget ? String(budget.limit_amount) : "",
    });

    setError("");
    setBudgetModal(true);
  }

  // ------------------------------------------
  // SAVE MONTHLY BUDGET
  // ------------------------------------------

  async function saveBudget(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const amount = Number(budgetForm.limit_amount);

    if (!monthStart) {
      setError("Please wait for the month to load.");
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a budget greater than zero.");
      return;
    }

    setSaving(true);
    setError("");

    const { error: saveError } = await supabase
      .from("finance_budgets")
      .upsert(
        {
          user_id: userId,
          category: budgetForm.category,
          month_start: monthStart,
          limit_amount: amount,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id,category,month_start",
        }
      );

    if (saveError) {
      setError(saveError.message);
      setSaving(false);
      return;
    }

    setBudgetModal(false);
    await loadFinance();
    setSaving(false);
  }

  // ------------------------------------------
  // DELETE BUDGET
  // ------------------------------------------

  async function deleteBudget(id: string) {
    if (!window.confirm("Delete this monthly budget?")) return;

    const { error: deleteError } = await supabase
      .from("finance_budgets")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setBudgets((current) =>
      current.filter((budget) => budget.id !== id)
    );
  }

  // ------------------------------------------
  // FILTER TRANSACTIONS
  // ------------------------------------------

  const visibleTransactions = monthTransactions.filter((item) => {
    if (transactionFilter === "income") {
      return item.transaction_type === "income";
    }

    if (transactionFilter === "expense") {
      return item.transaction_type === "expense";
    }

    return true;
  });

  // ------------------------------------------
  // RENDER
  // ------------------------------------------

  return (
    <section className="space-y-6 text-white">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-violet-300">
            <Wallet size={18} />
            <span className="text-sm font-medium">LifeOS Finance</span>
          </div>

          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Your finances
          </h1>

          <p className="mt-1 text-sm text-white/70">
            Understand your income, spending and monthly budgets.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openNewTransaction("income")}
            className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-300 hover:bg-emerald-400/15"
          >
            <Plus size={17} />
            Add income
          </button>

          <button
            onClick={() => openNewTransaction("expense")}
            className="flex items-center justify-center gap-2 rounded-xl nova-solid px-4 py-3 text-sm font-semibold hover:brightness-110"
          >
            <Plus size={17} />
            Add expense
          </button>
        </div>
      </div>

      {/* Error */}
      {error && !transactionModal && !budgetModal && (
        <div className="flex items-start gap-2 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Month selector */}
      <div className="flex items-center justify-between rounded-3xl home-card p-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-violet-500/15 p-2.5 text-violet-300">
            <CalendarDays size={20} />
          </div>

          <div>
            <p className="text-xs text-white/65">Financial overview</p>
            <h2 className="font-semibold">{monthLabel}</h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => changeMonth(-1)}
            aria-label="Previous month"
            className="rounded-lg border border-white/10 p-2 hover:bg-white/10"
          >
            <ChevronLeft size={18} />
          </button>

          <button
            onClick={() => {
              if (today) setMonthStart(monthStartFor(today));
            }}
            className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/70 hover:bg-white/10"
          >
            This month
          </button>

          <button
            onClick={() => changeMonth(1)}
            aria-label="Next month"
            className="rounded-lg border border-white/10 p-2 hover:bg-white/10"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total income"
          amount={money(monthIncome)}
          subtitle="Money received this month"
          icon={TrendingUp}
          color="text-emerald-300"
        />

        <SummaryCard
          title="Total expenses"
          amount={money(monthExpenses)}
          subtitle="Money spent this month"
          icon={TrendingDown}
          color="text-red-300"
        />

        <SummaryCard
          title="Net balance"
          amount={money(balance)}
          subtitle="Income minus expenses"
          icon={Wallet}
          color={balance >= 0 ? "text-sky-300" : "text-red-300"}
        />

        <SummaryCard
          title="Budget remaining"
          amount={money(budgetRemaining)}
          subtitle={
            totalBudget > 0
              ? `From ${money(totalBudget)} in category budgets`
              : "Set a monthly budget to get started"
          }
          icon={PiggyBank}
          color={budgetRemaining >= 0 ? "text-violet-300" : "text-red-300"}
        />
      </div>

      {/* Main columns */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_0.85fr]">
        {/* Spending breakdown */}
        <div className="rounded-3xl home-card p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">
                Spending breakdown
              </h2>
              <p className="mt-1 text-xs text-white/65">
                Expenses by category for {monthLabel}
              </p>
            </div>

            <TrendingDown size={20} className="text-red-300" />
          </div>

          {loading ? (
            <PanelLoading />
          ) : expenseBreakdown.length === 0 ? (
            <div className="py-10 text-center">
              <Receipt size={28} className="mx-auto text-white/60" />
              <p className="mt-3 text-sm text-white/60">
                No expenses recorded
              </p>
              <p className="mt-1 text-xs text-white/60">
                Add expenses to see your spending breakdown.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {expenseBreakdown.map((item) => (
                <div key={item.category}>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-sm text-white/75">
                      {item.category}
                    </span>

                    <div className="text-right">
                      <span className="text-sm font-semibold">
                        {money(item.amount)}
                      </span>
                      <span className="ml-2 text-xs text-white/60">
                        {monthExpenses > 0
                          ? `${Math.round(
                              (item.amount / monthExpenses) * 100
                            )}%`
                          : "0%"}
                      </span>
                    </div>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-violet-400 transition-all"
                      style={{
                        width: `${(item.amount / highestExpense) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Budgets */}
        <div className="rounded-3xl home-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Monthly budgets</h2>
              <p className="mt-1 text-xs text-white/65">
                Spending limits by category
              </p>
            </div>

            <button
              onClick={() => openBudgetEditor()}
              className="flex items-center gap-1 rounded-lg bg-violet-500/15 px-3 py-2 text-xs font-medium text-violet-300 hover:bg-violet-500/25"
            >
              <Plus size={14} />
              Set budget
            </button>
          </div>

          {loading ? (
            <PanelLoading />
          ) : monthBudgets.length === 0 ? (
            <div className="py-10 text-center">
              <Target size={28} className="mx-auto text-white/60" />
              <p className="mt-3 text-sm text-white/60">
                No budgets set
              </p>
              <p className="mt-1 text-xs text-white/60">
                Create category limits to monitor your spending.
              </p>
              <button
                onClick={() => openBudgetEditor()}
                className="mt-4 text-sm font-medium text-violet-300"
              >
                + Create a budget
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {monthBudgets.map((budget) => {
                const spent = monthTransactions
                  .filter(
                    (item) =>
                      item.transaction_type === "expense" &&
                      item.category === budget.category
                  )
                  .reduce(
                    (sum, item) => sum + Number(item.amount),
                    0
                  );

                const limit = Number(budget.limit_amount);
                const percentage =
                  limit > 0 ? (spent / limit) * 100 : 0;
                const exceeded = spent > limit;

                return (
                  <div key={budget.id}>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">
                          {budget.category}
                        </p>
                        <p className="mt-1 text-xs text-white/65">
                          {money(spent)} of {money(limit)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            exceeded ? "text-red-300" : "text-white/60"
                          }`}
                        >
                          {Math.round(percentage)}%
                        </span>

                        <button
                          onClick={() => openBudgetEditor(budget)}
                          aria-label="Edit budget"
                          className="rounded-md p-1 text-white/60 hover:bg-white/10 hover:text-white"
                        >
                          <Pencil size={13} />
                        </button>

                        <button
                          onClick={() => void deleteBudget(budget.id)}
                          aria-label="Delete budget"
                          className="rounded-md p-1 text-white/60 hover:bg-red-500/10 hover:text-red-300"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${
                          exceeded ? "bg-red-400" : "bg-violet-400"
                        }`}
                        style={{
                          width: `${Math.min(percentage, 100)}%`,
                        }}
                      />
                    </div>

                    {exceeded && (
                      <p className="mt-1 text-xs text-red-300">
                        Over budget by {money(spent - limit)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Transactions */}
      <div className="rounded-3xl home-card p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold">Transactions</h2>
            <p className="mt-1 text-xs text-white/65">
              Your financial activity for {monthLabel}
            </p>
          </div>

          <select
            value={transactionFilter}
            onChange={(e) => setTransactionFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/60"
          >
            <option value="all">All transactions</option>
            <option value="income">Income only</option>
            <option value="expense">Expenses only</option>
          </select>
        </div>

        <div className="mt-5">
          {loading ? (
            <PanelLoading />
          ) : visibleTransactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 px-4 py-10 text-center">
              <Receipt size={28} className="mx-auto text-white/60" />
              <p className="mt-3 text-sm text-white/60">
                No transactions found
              </p>
              <p className="mt-1 text-xs text-white/60">
                Add your first income or expense.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleTransactions.map((item) => {
                const isIncome = item.transaction_type === "income";

                return (
                  <div
                    key={item.id}
                    className="group flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 transition hover:bg-white/[0.045] sm:p-4"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isIncome
                          ? "bg-emerald-400/10 text-emerald-300"
                          : "bg-red-400/10 text-red-300"
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownRight size={20} />
                      ) : (
                        <ArrowUpRight size={20} />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {item.title}
                      </p>

                      <p className="mt-1 text-xs text-white/65">
                        {item.category} · {readableDate(item.transaction_date)}
                      </p>

                      {item.description && (
                        <p className="mt-1 truncate text-xs text-white/60">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`text-sm font-semibold ${
                          isIncome ? "text-emerald-300" : "text-white"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
                        {money(item.amount)}
                      </p>

                      <p className="mt-1 text-[10px] text-white/60">
                        {isIncome ? "Income" : "Expense"}
                      </p>
                    </div>

                    <div className="flex shrink-0 gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                      <button
                        onClick={() => openEditTransaction(item)}
                        aria-label="Edit transaction"
                        className="rounded-lg p-2 text-white/65 hover:bg-white/10 hover:text-white"
                      >
                        <Pencil size={14} />
                      </button>

                      <button
                        onClick={() => void deleteTransaction(item.id)}
                        aria-label="Delete transaction"
                        className="rounded-lg p-2 text-white/65 hover:bg-red-500/10 hover:text-red-300"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* TRANSACTION MODAL */}
      {transactionModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-lg rounded-3xl nova-glass p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">
                  {editingTransaction
                    ? "Edit transaction"
                    : "Add transaction"}
                </h2>
                <p className="mt-1 text-xs text-white/65">
                  Record money coming in or going out.
                </p>
              </div>

              <button
                onClick={() => setTransactionModal(false)}
                aria-label="Close"
                className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={saveTransaction} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/[0.04] p-1">
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      transaction_type: "income",
                      category: "Salary",
                    })
                  }
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                    form.transaction_type === "income"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-white/70 hover:text-white"
                  }`}
                >
                  Income
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      transaction_type: "expense",
                      category: "Food",
                    })
                  }
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                    form.transaction_type === "expense"
                      ? "bg-red-500/15 text-red-300"
                      : "text-white/70 hover:text-white"
                  }`}
                >
                  Expense
                </button>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-white/60">
                  Title *
                </label>

                <input
                  required
                  maxLength={150}
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder="e.g. Monthly rent"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-white/60">
                  Amount (£) *
                </label>

                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) =>
                    setForm({ ...form, amount: e.target.value })
                  }
                  placeholder="0.00"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-lg font-semibold text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-medium text-white/60">
                    Category
                  </label>

                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                  >
                    {(form.transaction_type === "income"
                      ? incomeCategories
                      : expenseCategories
                    ).map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-medium text-white/60">
                    Date *
                  </label>

                  <input
                    required
                    type="date"
                    value={form.transaction_date}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        transaction_date: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-white/60">
                  Description
                </label>

                <textarea
                  rows={2}
                  maxLength={1000}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Optional notes..."
                  className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-red-400/10 px-3 py-2 text-sm text-red-200">
                  {error}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTransactionModal(false)}
                  className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm text-white/70 hover:bg-white/5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl nova-solid px-4 py-3 text-sm font-semibold hover:brightness-110 disabled:opacity-50"
                >
                  {saving && (
                    <Loader2 size={16} className="animate-spin" />
                  )}
                  {saving
                    ? "Saving..."
                    : editingTransaction
                      ? "Save changes"
                      : "Save transaction"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BUDGET MODAL */}
      {budgetModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-md rounded-3xl nova-glass p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Set monthly budget</h2>
                <p className="mt-1 text-xs text-white/65">
                  {monthLabel}
                </p>
              </div>

              <button
                onClick={() => setBudgetModal(false)}
                aria-label="Close"
                className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={saveBudget} className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-medium text-white/60">
                  Expense category
                </label>

                <select
                  value={budgetForm.category}
                  onChange={(e) =>
                    setBudgetForm({
                      ...budgetForm,
                      category: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
                >
                  {expenseCategories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-white/60">
                  Monthly limit (£)
                </label>

                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={budgetForm.limit_amount}
                  onChange={(e) =>
                    setBudgetForm({
                      ...budgetForm,
                      limit_amount: e.target.value,
                    })
                  }
                  placeholder="e.g. 500"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3 text-lg font-semibold text-white outline-none placeholder:text-white/60 focus:border-cyan-300/60"
                />
              </div>

              <p className="text-xs leading-5 text-white/65">
                Saving an existing category updates its budget for this month.
                Budgets for other months remain unchanged.
              </p>

              {error && (
                <p className="rounded-lg bg-red-400/10 px-3 py-2 text-sm text-red-200">
                  {error}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setBudgetModal(false)}
                  className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm text-white/70 hover:bg-white/5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl nova-solid px-4 py-3 text-sm font-semibold hover:brightness-110 disabled:opacity-50"
                >
                  {saving && (
                    <Loader2 size={16} className="animate-spin" />
                  )}
                  {saving ? "Saving..." : "Save budget"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

// ==========================================
// SUMMARY CARD
// ==========================================

function SummaryCard({
  title,
  amount,
  subtitle,
  icon: Icon,
  color,
}: {
  title: string;
  amount: string;
  subtitle: string;
  icon: typeof Wallet;
  color: string;
}) {
  return (
    <div className="rounded-3xl home-card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-white/70">{title}</p>
        <Icon size={20} className={color} />
      </div>

      <p className="mt-4 break-words text-2xl font-bold tracking-tight">
        {amount}
      </p>

      <p className="mt-1 text-xs text-white/65">{subtitle}</p>
    </div>
  );
}

function PanelLoading() {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-white/65">
      <Loader2 size={18} className="animate-spin" />
      Loading finance data...
    </div>
  );
}
