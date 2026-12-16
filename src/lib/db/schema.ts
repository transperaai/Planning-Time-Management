import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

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
    /** How long it really took, entered when ticked done. Null if skipped. */
    actualMinutes: integer("actual_minutes"),
    doneAt: timestamp("done_at", { withTimezone: true }),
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

/** Where a Task sits on the calendar. One block per Task. */
export const scheduledBlock = pgTable(
  "scheduled_block",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    taskId: text("task_id")
      .notNull()
      .unique()
      .references(() => task.id, { onDelete: "cascade" }),
    start: timestamp("start", { withTimezone: true }).notNull(),
    end: timestamp("end", { withTimezone: true }).notNull(),
    /** The event on the Planned calendar. The app only ever changes events listed here. */
    calendarEventId: text("calendar_event_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scheduled_block_owner_start_idx").on(t.ownerId, t.start)],
);

export const overrideKind = ["weekday-wall", "weekend", "play-faith"] as const;

/** A deliberate placement through a Wall, with the typed reason. Shown in the weekly review. */
export const override = pgTable(
  "override",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    taskId: text("task_id").references(() => task.id, { onDelete: "set null" }),
    taskTitle: text("task_title").notNull(),
    kind: text("kind", { enum: overrideKind }).notNull(),
    wallLabel: text("wall_label").notNull(),
    reason: text("reason").notNull(),
    start: timestamp("start", { withTimezone: true }).notNull(),
    end: timestamp("end", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("override_owner_start_idx").on(t.ownerId, t.start)],
);

/** Per-owner calendar wiring. */
export const calendarSettings = pgTable("calendar_settings", {
  ownerId: text("owner_id").primaryKey(),
  plannedCalendarId: text("planned_calendar_id"),
  /** Google's incremental sync token for the Planned calendar. Null means "do a full list next time". */
  plannedSyncToken: text("planned_sync_token"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Demo mode's pretend Google calendar, kept between requests so changes made
 * "in Google" (the demo-only buttons) survive until the next sync.
 */
export const demoCalendar = pgTable("demo_calendar", {
  ownerId: text("owner_id").primaryKey(),
  state: jsonb("state").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const syncNoticeKind = ["removed", "moved-into-wall"] as const;

/** Something that changed in Google that the person should know about, or answer. */
export const syncNotice = pgTable(
  "sync_notice",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    taskId: text("task_id").references(() => task.id, { onDelete: "cascade" }),
    taskTitle: text("task_title").notNull(),
    kind: text("kind", { enum: syncNoticeKind }).notNull(),
    /** For moved-into-wall: which Wall, and what kind of Override it needs. */
    wallLabel: text("wall_label"),
    overrideKind: text("override_kind", { enum: overrideKind }),
    start: timestamp("start", { withTimezone: true }),
    end: timestamp("end", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("sync_notice_owner_idx").on(t.ownerId, t.resolvedAt)],
);

/** Buffer, Focus hours and weekly buffer. See planning-engine/capacity. */
export const capacitySettings = pgTable("capacity_settings", {
  ownerId: text("owner_id").primaryKey(),
  bufferPercent: integer("buffer_percent").notNull().default(150),
  focusMinutesPerDay: integer("focus_minutes_per_day").notNull().default(300),
  weeklyBufferPercent: integer("weekly_buffer_percent").notNull().default(10),
  /** How many Outcomes can be active at once. */
  maxActiveOutcomes: integer("max_active_outcomes").notNull().default(3),
  /** Weekly minimums, in minutes. */
  playMinimumMinutes: integer("play_minimum_minutes").notNull().default(180),
  faithMinimumMinutes: integer("faith_minimum_minutes").notNull().default(90),
  /** Friday Ritual nudge: ISO weekday (5 = Friday) and local "HH:mm". */
  /** The Buffer suggestion you last said no to, so it stays quiet until the numbers move. */
  bufferSuggestionIgnored: integer("buffer_suggestion_ignored"),
  ritualWeekday: integer("ritual_weekday").notNull().default(5),
  ritualTime: text("ritual_time").notNull().default("16:30"),
  /** The next nudge, booked on the Planned calendar. */
  ritualEventId: text("ritual_event_id"),
  ritualEventStart: timestamp("ritual_event_start", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const capacityDecisionKind = ["drop", "push", "shrink"] as const;

/** What was given up when a Task didn't fit before its due date. Shown in the weekly review. */
export const capacityDecision = pgTable(
  "capacity_decision",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    taskId: text("task_id").references(() => task.id, { onDelete: "set null" }),
    taskTitle: text("task_title").notNull(),
    kind: text("kind", { enum: capacityDecisionKind }).notNull(),
    needMinutes: integer("need_minutes").notNull(),
    freeMinutes: integer("free_minutes").notNull(),
    /** In plain words, e.g. "Dropped Newsletter redesign (3h) to Someday". */
    detail: text("detail").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("capacity_decision_owner_idx").on(t.ownerId, t.createdAt)],
);

export const protectedKind = ["play", "faith"] as const;

/** A Play or "Time with Jesus" block on the Planned calendar. A Wall for work. */
export const protectedBlock = pgTable(
  "protected_block",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    kind: text("kind", { enum: protectedKind }).notNull(),
    start: timestamp("start", { withTimezone: true }).notNull(),
    end: timestamp("end", { withTimezone: true }).notNull(),
    calendarEventId: text("calendar_event_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("protected_block_owner_start_idx").on(t.ownerId, t.start)],
);

export const ritualStep = ["inbox", "review", "protect", "plan"] as const;

/** One Friday Ritual per planned week: where you got to, and when you finished. */
export const ritual = pgTable(
  "ritual",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    /** Monday 00:00 local of the week being planned. */
    weekStart: timestamp("week_start", { withTimezone: true }).notNull(),
    step: text("step", { enum: ritualStep }).notNull().default("inbox"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("ritual_owner_week_idx").on(t.ownerId, t.weekStart)],
);
