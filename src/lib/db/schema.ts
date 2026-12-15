import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// ── Better Auth tables ──────────────────────────────────────────────────────

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// ── Planning data ───────────────────────────────────────────────────────────
// Every row belongs to an owner: a signed-in user's id, or "demo:<workspace id>"
// for demo mode. Queries must always filter by owner.

export const taskStatus = ["inbox", "ready", "scheduled", "done", "dropped", "someday"] as const;
export type TaskStatus = (typeof taskStatus)[number];

export const outcomeStatus = ["active", "someday"] as const;

export const outcome = pgTable(
  "outcome",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    why: text("why").notNull().default(""),
    status: text("status", { enum: outcomeStatus }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("outcome_owner_idx").on(t.ownerId, t.createdAt)],
);

export const projectStatus = ["active", "someday", "done"] as const;

export const project = pgTable(
  "project",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    why: text("why").notNull().default(""),
    /** Set when the Project serves an Outcome. */
    outcomeId: text("outcome_id").references(() => outcome.id, { onDelete: "restrict" }),
    /** Set when the Project serves no Outcome. Exactly one of outcomeId / lifeAdmin. */
    lifeAdmin: boolean("life_admin").notNull().default(false),
    status: text("status", { enum: projectStatus }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("project_owner_idx").on(t.ownerId, t.createdAt),
    check("project_outcome_xor_life_admin", sql`(${t.outcomeId} is not null) <> ${t.lifeAdmin}`),
  ],
);

/** One Boundaries template per owner. Times are local "HH:MM"; work days are ISO weekdays. */
export const boundaries = pgTable("boundaries", {
  ownerId: text("owner_id").primaryKey(),
  timeZone: text("time_zone").notNull(),
  wake: text("wake").notNull(),
  workStart: text("work_start").notNull(),
  workEnd: text("work_end").notNull(),
  screensOff: text("screens_off").notNull(),
  sleep: text("sleep").notNull(),
  workDays: integer("work_days").array().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const dueKind = ["hard", "soft"] as const;

export const task = pgTable(
  "task",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    status: text("status", { enum: taskStatus }).notNull().default("inbox"),
    why: text("why").notNull().default(""),
    projectId: text("project_id").references(() => project.id, { onDelete: "set null" }),
    estimateMinutes: integer("estimate_minutes"),
    /** Local calendar date, YYYY-MM-DD. */
    dueDate: date("due_date", { mode: "string" }),
    dueKind: text("due_kind", { enum: dueKind }).notNull().default("soft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("task_owner_status_idx").on(t.ownerId, t.status, t.createdAt),
    index("task_project_idx").on(t.projectId),
  ],
);

export const step = pgTable(
  "step",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => task.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: boolean("done").notNull().default(false),
    position: integer("position").notNull(),
  },
  (t) => [index("step_task_idx").on(t.taskId, t.position)],
);
