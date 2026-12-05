import { DEMO_USER_ID } from "./mode";

export type Row = Record<string, unknown> & { id: string };
export type DemoDb = Record<string, Row[]>;

const U = DEMO_USER_ID;
let counter = 0;
/** Stable, valid UUIDs so the shared action validator accepts demo IDs. */
const uid = () => `00000000-0000-4000-8000-${(++counter).toString(16).padStart(12, "0")}`;
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const monthStart = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
};
const ts = (days: number) => new Date(Date.now() + days * 864e5).toISOString();

/** Sample data for a fictional MSc student. Every visitor starts from this. */
export function seedDemoDb(): DemoDb {
  counter = 0;
  const goalDissertation = uid();
  const goalLifeOS = uid();
  const goalRun = uid();

  return {
    tasks: [
      { id: uid(), user_id: U, title: "Finish coursework report", description: "Write up the evaluation section", category: "Education", priority: "high", due_date: iso(0), completed: false, created_at: ts(-1) },
      { id: uid(), user_id: U, title: "Prepare seminar presentation", description: null, category: "Education", priority: "medium", due_date: iso(2), completed: false, created_at: ts(-3) },
      { id: uid(), user_id: U, title: "Apply to two graduate schemes", description: "Tailor the CV for each", category: "Work", priority: "high", due_date: iso(1), completed: false, created_at: ts(-2) },
      { id: uid(), user_id: U, title: "Weekly grocery shop", description: null, category: "Personal", priority: "low", due_date: iso(1), completed: false, created_at: ts(-3) },
      { id: uid(), user_id: U, title: "Book dentist appointment", description: null, category: "Health", priority: "medium", due_date: iso(-1), completed: false, created_at: ts(-5) },
      { id: uid(), user_id: U, title: "Morning run", description: null, category: "Health", priority: "low", due_date: iso(0), completed: true, created_at: ts(-1) },
      { id: uid(), user_id: U, title: "Read chapter 4 for the module", description: null, category: "Education", priority: "low", due_date: null, completed: true, created_at: ts(-6) },
    ],
    planner_events: [
      { id: uid(), user_id: U, title: "Lecture: Machine Learning", description: "Room TBC", category: "Education", event_date: iso(0), start_time: "10:00", end_time: "12:00", all_day: false, created_at: ts(-7) },
      { id: uid(), user_id: U, title: "Library study block", description: null, category: "Education", event_date: iso(0), start_time: "14:00", end_time: "16:00", all_day: false, created_at: ts(-7) },
      { id: uid(), user_id: U, title: "Group project meeting", description: null, category: "Projects", event_date: iso(1), start_time: "13:00", end_time: "14:00", all_day: false, created_at: ts(-7) },
      { id: uid(), user_id: U, title: "Gym", description: null, category: "Health", event_date: iso(2), start_time: "18:00", end_time: "19:00", all_day: false, created_at: ts(-7) },
      { id: uid(), user_id: U, title: "Careers fair", description: null, category: "Work", event_date: iso(5), start_time: null, end_time: null, all_day: true, created_at: ts(-7) },
    ],
    lifeos_goals: [
      { id: goalDissertation, user_id: U, title: "Complete my dissertation", description: "Research, build and write up", category: "Education", target_date: iso(120), status: "active", progress: 35, created_at: ts(-30) },
      { id: goalLifeOS, user_id: U, title: "Launch my side project", description: "Ship v1 and get 50 users", category: "Projects", target_date: iso(45), status: "active", progress: 60, created_at: ts(-30) },
      { id: goalRun, user_id: U, title: "Run a 10K", description: null, category: "Health", target_date: iso(70), status: "active", progress: 20, created_at: ts(-20) },
    ],
    goal_milestones: [
      { id: uid(), goal_id: goalLifeOS, user_id: U, title: "Finish the core features", due_date: iso(-10), completed: true, created_at: ts(-30) },
      { id: uid(), goal_id: goalLifeOS, user_id: U, title: "Deploy online", due_date: iso(-2), completed: true, created_at: ts(-30) },
      { id: uid(), goal_id: goalLifeOS, user_id: U, title: "Share with 50 people", due_date: iso(10), completed: false, created_at: ts(-30) },
      { id: uid(), goal_id: goalDissertation, user_id: U, title: "Literature review draft", due_date: iso(20), completed: false, created_at: ts(-30) },
      { id: uid(), goal_id: goalRun, user_id: U, title: "Run 5K without stopping", due_date: iso(14), completed: false, created_at: ts(-20) },
    ],
    finance_transactions: [
      { id: uid(), user_id: U, title: "Part-time job", description: null, transaction_type: "income", category: "Salary", amount: 640, transaction_date: iso(-4), created_at: ts(-4) },
      { id: uid(), user_id: U, title: "Rent", description: null, transaction_type: "expense", category: "Housing", amount: 420, transaction_date: iso(-5), created_at: ts(-5) },
      { id: uid(), user_id: U, title: "Groceries", description: null, transaction_type: "expense", category: "Food", amount: 46.8, transaction_date: iso(-2), created_at: ts(-2) },
      { id: uid(), user_id: U, title: "Bus pass", description: null, transaction_type: "expense", category: "Transport", amount: 32, transaction_date: iso(-3), created_at: ts(-3) },
      { id: uid(), user_id: U, title: "Textbook", description: null, transaction_type: "expense", category: "Education", amount: 28.99, transaction_date: iso(-1), created_at: ts(-1) },
      { id: uid(), user_id: U, title: "Coffee with friends", description: null, transaction_type: "expense", category: "Entertainment", amount: 9.5, transaction_date: iso(0), created_at: ts(0) },
      { id: uid(), user_id: U, title: "Part-time job", description: null, transaction_type: "income", category: "Salary", amount: 610, transaction_date: iso(-34), created_at: ts(-34) },
      { id: uid(), user_id: U, title: "Rent", description: null, transaction_type: "expense", category: "Housing", amount: 420, transaction_date: iso(-36), created_at: ts(-36) },
      { id: uid(), user_id: U, title: "Groceries", description: null, transaction_type: "expense", category: "Food", amount: 158, transaction_date: iso(-40), created_at: ts(-40) },
    ],
    finance_budgets: [
      { id: uid(), user_id: U, category: "Food", month_start: monthStart(), limit_amount: 180 },
      { id: uid(), user_id: U, category: "Transport", month_start: monthStart(), limit_amount: 60 },
      { id: uid(), user_id: U, category: "Entertainment", month_start: monthStart(), limit_amount: 50 },
      { id: uid(), user_id: U, category: "Housing", month_start: monthStart(), limit_amount: 450 },
    ],
    lifeos_documents: [
      { id: uid(), user_id: U, name: "Module handbook.pdf", description: "Course handbook (sample)", category: "Education", file_path: "demo", file_size: 2411724, mime_type: "application/pdf", created_at: ts(-12) },
      { id: uid(), user_id: U, name: "Tenancy agreement.pdf", description: "Sample file", category: "Personal", file_path: "demo", file_size: 890112, mime_type: "application/pdf", created_at: ts(-40) },
    ],
    lifeos_ai_messages: [],
    career_applications: [
      { id: uid(), user_id: U, company: "Example Bank", role: "Software Engineer Intern", status: "Interview", location: "London", link: null, deadline: iso(9), notes: "Second-stage technical interview next week.", created_at: ts(-3) },
      { id: uid(), user_id: U, company: "Northern Tech Ltd", role: "Graduate Developer", status: "Applied", location: "Newcastle", link: null, deadline: iso(14), notes: null, created_at: ts(-6) },
      { id: uid(), user_id: U, company: "City Media Group", role: "Junior Full-Stack Engineer", status: "Saved", location: "Manchester / Hybrid", link: null, deadline: iso(4), notes: "Ask the careers service for a CV review first.", created_at: ts(-1) },
    ],
  };
}
