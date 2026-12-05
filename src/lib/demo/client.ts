import { DEMO_USER_ID } from "./mode";
import { seedDemoDb, type DemoDb, type Row } from "./seed";

/**
 * An in-browser stand-in for the Supabase client, used only on /demo.
 * It supports the query methods LifeOS uses and saves changes to localStorage,
 * so each visitor gets a private sandbox that survives a reload.
 */

const DB_KEY = "lifeos:demo-db";
const USER_KEY = "lifeos:demo-user";
const MAX_AGE_DAYS = 3; // reseed so sample dates stay relevant

type Stored = { seededAt: number; db: DemoDb };
type Filter = (row: Row) => boolean;
type Result = { data: unknown; error: { message: string } | null; count?: number | null };

let cache: Stored | null = null;

function load(): Stored {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Stored;
      if (parsed?.db && Date.now() - parsed.seededAt < MAX_AGE_DAYS * 864e5) {
        cache = parsed;
        return parsed;
      }
    }
  } catch {
    /* storage unavailable or corrupt: fall through to a fresh seed */
  }
  cache = { seededAt: Date.now(), db: seedDemoDb() };
  persist();
  return cache;
}

function persist() {
  try {
    if (cache) window.localStorage.setItem(DB_KEY, JSON.stringify(cache));
  } catch {
    /* ignore quota or private-mode errors; the demo still works in memory */
  }
}

export function resetDemo() {
  cache = { seededAt: Date.now(), db: seedDemoDb() };
  persist();
  try {
    window.localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
}

/** All demo records, shaped like the context the real Nova route builds. */
export function demoContext() {
  const db = load().db;
  return {
    tasks: db.tasks ?? [],
    planner_events: db.planner_events ?? [],
    finance_transactions: db.finance_transactions ?? [],
    finance_budgets: db.finance_budgets ?? [],
    goals: db.lifeos_goals ?? [],
    milestones: db.goal_milestones ?? [],
    job_applications: (db.career_applications ?? []).map(({ id, company, role, status, location, deadline, notes }) => ({
      id, company, role, status, location, deadline, notes,
    })),
  };
}

export function demoTable(name: string): Row[] {
  const db = load().db;
  if (!db[name]) db[name] = [];
  return db[name];
}

export function saveDemo() {
  persist();
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `00000000-0000-4000-8000-${Math.floor(Math.random() * 1e12).toString(16).padStart(12, "0")}`;

function pick(row: Row, columns: string | undefined) {
  if (!columns || columns.trim() === "*") return { ...row };
  const out: Record<string, unknown> = {};
  for (const c of columns.split(",").map((x) => x.trim()).filter(Boolean)) out[c] = row[c];
  return out;
}

class Query implements PromiseLike<Result> {
  private filters: Filter[] = [];
  private sorts: Array<{ key: string; asc: boolean }> = [];
  private max: number | null = null;
  private from_: number | null = null;
  private to_: number | null = null;
  private columns: string | undefined;
  private mode: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private payload: Record<string, unknown> | Record<string, unknown>[] | null = null;
  private conflict: string[] = [];
  private returning = false;
  private single_: "none" | "single" | "maybe" = "none";
  private countMode = false;

  constructor(private table: string) {}

  select(columns?: string, opts?: { count?: string; head?: boolean }) {
    if (this.mode === "select") this.columns = columns;
    else this.returning = true;
    if (opts?.count) this.countMode = true;
    return this;
  }
  insert(values: Record<string, unknown> | Record<string, unknown>[]) {
    this.mode = "insert";
    this.payload = values;
    return this;
  }
  upsert(values: Record<string, unknown> | Record<string, unknown>[], opts?: { onConflict?: string }) {
    this.mode = "upsert";
    this.payload = values;
    this.conflict = (opts?.onConflict ?? "id").split(",").map((s) => s.trim());
    return this;
  }
  update(values: Record<string, unknown>) {
    this.mode = "update";
    this.payload = values;
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }
  eq(k: string, v: unknown) { this.filters.push((r) => r[k] === v); return this; }
  neq(k: string, v: unknown) { this.filters.push((r) => r[k] !== v); return this; }
  gt(k: string, v: unknown) { this.filters.push((r) => r[k] != null && (r[k] as string) > (v as string)); return this; }
  gte(k: string, v: unknown) { this.filters.push((r) => r[k] != null && (r[k] as string) >= (v as string)); return this; }
  lt(k: string, v: unknown) { this.filters.push((r) => r[k] != null && (r[k] as string) < (v as string)); return this; }
  lte(k: string, v: unknown) { this.filters.push((r) => r[k] != null && (r[k] as string) <= (v as string)); return this; }
  in(k: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[k])); return this; }
  is(k: string, v: unknown) { this.filters.push((r) => (v === null ? r[k] == null : r[k] === v)); return this; }
  not(k: string, op: string, v: unknown) {
    if (op === "is" && v === null) this.filters.push((r) => r[k] != null);
    else if (op === "eq") this.filters.push((r) => r[k] !== v);
    return this;
  }
  match(obj: Record<string, unknown>) { for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this; }
  ilike(k: string, pattern: string) {
    const re = new RegExp("^" + pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*") + "$", "i");
    this.filters.push((r) => re.test(String(r[k] ?? "")));
    return this;
  }
  or() { return this; }
  order(key: string, opts?: { ascending?: boolean }) { this.sorts.push({ key, asc: opts?.ascending !== false }); return this; }
  limit(n: number) { this.max = n; return this; }
  range(a: number, b: number) { this.from_ = a; this.to_ = b; return this; }
  single() { this.single_ = "single"; return this; }
  maybeSingle() { this.single_ = "maybe"; return this; }

  private matches() {
    return demoTable(this.table).filter((r) => this.filters.every((f) => f(r)));
  }

  private run(): Result {
    const rows = demoTable(this.table);
    let affected: Row[] = [];

    if (this.mode === "insert" || this.mode === "upsert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      for (const item of items) {
        const existing =
          this.mode === "upsert" ? rows.find((r) => this.conflict.every((c) => r[c] === item[c])) : undefined;
        if (existing) {
          Object.assign(existing, item);
          affected.push(existing);
        } else {
          const row: Row = { id: newId(), created_at: new Date().toISOString(), user_id: DEMO_USER_ID, ...item } as Row;
          rows.push(row);
          affected.push(row);
        }
      }
      persist();
    } else if (this.mode === "update") {
      affected = this.matches();
      for (const r of affected) Object.assign(r, this.payload);
      persist();
    } else if (this.mode === "delete") {
      affected = this.matches();
      const ids = new Set(affected.map((r) => r.id));
      const keep = rows.filter((r) => !ids.has(r.id));
      rows.splice(0, rows.length, ...keep);
      persist();
    } else {
      affected = this.matches();
    }

    if (this.mode !== "select" && !this.returning && this.single_ === "none") {
      return { data: null, error: null };
    }

    let out = [...affected];
    for (const s of [...this.sorts].reverse()) {
      out.sort((a, b) => {
        const x = a[s.key] ?? "";
        const y = b[s.key] ?? "";
        return (x > y ? 1 : x < y ? -1 : 0) * (s.asc ? 1 : -1);
      });
    }
    if (this.from_ !== null && this.to_ !== null) out = out.slice(this.from_, this.to_ + 1);
    if (this.max !== null) out = out.slice(0, this.max);
    const data = out.map((r) => pick(r, this.columns));

    if (this.single_ !== "none") {
      if (data.length === 0 && this.single_ === "single") return { data: null, error: { message: "Record not found." } };
      return { data: data[0] ?? null, error: null };
    }
    return { data, error: null, count: this.countMode ? affected.length : null };
  }

  then<A = Result, B = never>(
    onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(onfulfilled, onrejected);
  }
}

function demoUser() {
  let username = "Alex";
  try {
    username = window.localStorage.getItem(USER_KEY) || username;
  } catch {
    /* ignore */
  }
  return {
    id: DEMO_USER_ID,
    email: "demo@lifeos.app",
    aud: "authenticated",
    app_metadata: {},
    created_at: new Date().toISOString(),
    user_metadata: { username, display_name: username },
  };
}

const noUploads = { message: "File uploads are turned off in the demo. Create a free account to store your own documents." };

export function createDemoClient() {
  return {
    from: (table: string) => new Query(table),
    auth: {
      getUser: async () => ({ data: { user: demoUser() }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      signOut: async () => ({ error: null }),
      updateUser: async (attrs: { data?: { username?: string } }) => {
        const name = attrs?.data?.username;
        if (name) {
          try {
            window.localStorage.setItem(USER_KEY, name);
          } catch {
            /* ignore */
          }
        }
        return { data: { user: demoUser() }, error: null };
      },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: noUploads }),
        remove: async () => ({ data: [], error: null }),
        createSignedUrl: async () => ({ data: null, error: { message: "Sample files can't be opened in the demo." } }),
      }),
    },
  };
}

export { demoUser };
