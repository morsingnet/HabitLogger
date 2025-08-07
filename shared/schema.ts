import { sql } from 'drizzle-orm';
import { pgTable, text, serial, integer, boolean, date, varchar, timestamp, index, jsonb, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Pods table - groups of up to 5 users
export const pods = pgTable("pods", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  ownerId: varchar("owner_id").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type Pod = typeof pods.$inferSelect;

// Pod members table - many-to-many relationship between users and pods
export const podMembers = pgTable("pod_members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  podId: varchar("pod_id").notNull().references(() => pods.id, { onDelete: 'cascade' }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  displayName: varchar("display_name").notNull(), // Custom name for this user in this pod
  joinedAt: timestamp("joined_at").defaultNow(),
}, (table) => [
  index("pod_members_pod_id_idx").on(table.podId),
  index("pod_members_user_id_idx").on(table.userId),
]);

export type PodMember = typeof podMembers.$inferSelect;

export const habits = pgTable("habits", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  podMemberId: varchar("pod_member_id").notNull().references(() => podMembers.id, { onDelete: 'cascade' }),
  order: integer("order").notNull().default(0),
  weeklyTarget: integer("weekly_target").notNull().default(7),
  createdDate: date("created_date").notNull().default(sql`CURRENT_DATE`),
});

// Junction table to track which habits exist in which weeks
export const weeklyHabits = pgTable("weekly_habits", {
  id: serial("id").primaryKey(),
  habitId: integer("habit_id").notNull().references(() => habits.id, { onDelete: 'cascade' }),
  podMemberId: varchar("pod_member_id").notNull().references(() => podMembers.id, { onDelete: 'cascade' }),
  weekStartDate: date("week_start_date").notNull(), // Monday of the week
  order: integer("order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  habitWeekUnique: unique("habit_week_unique").on(table.habitId, table.weekStartDate),
  weeklyHabitsIdx: index("weekly_habits_idx").on(table.podMemberId, table.weekStartDate),
}));

export const habitCompletions = pgTable("habit_completions", {
  id: serial("id").primaryKey(),
  habitId: integer("habit_id").notNull(),
  date: date("date").notNull(),
  completed: boolean("completed").notNull().default(false),
  missed: boolean("missed").notNull().default(false),
}, (table) => ({
  habitDateUnique: unique("habit_date_unique").on(table.habitId, table.date),
}));

export const dailyNotes = pgTable("daily_notes", {
  id: serial("id").primaryKey(),
  date: date("date").notNull(),
  notes: text("notes").default(""),
  podMemberId: varchar("pod_member_id").notNull().references(() => podMembers.id, { onDelete: 'cascade' }),
}, (table) => ({
  podMemberDateUnique: unique("pod_member_date_unique").on(table.podMemberId, table.date),
}));

export const quarterlyGoals = pgTable("quarterly_goals", {
  id: serial("id").primaryKey(),
  podMemberId: varchar("pod_member_id").notNull().references(() => podMembers.id, { onDelete: 'cascade' }),
  quarter: varchar("quarter", { length: 7 }).notNull(), // Format: "2025-Q1"
  goals: text("goals").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  memberQuarterUnique: unique("member_quarter_unique").on(table.podMemberId, table.quarter),
}));

export const yearlyGoals = pgTable("yearly_goals", {
  id: serial("id").primaryKey(),
  podMemberId: varchar("pod_member_id").notNull().references(() => podMembers.id, { onDelete: 'cascade' }),
  year: varchar("year", { length: 4 }).notNull(), // Format: "2025"
  goals: text("goals").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  memberYearUnique: unique("member_year_unique").on(table.podMemberId, table.year),
}));

export const podTimerSessions = pgTable("pod_timer_sessions", {
  id: serial("id").primaryKey(),
  podId: varchar("pod_id").notNull().references(() => pods.id, { onDelete: 'cascade' }),
  currentMemberId: varchar("current_member_id").references(() => podMembers.id, { onDelete: 'set null' }),
  totalDurationMinutes: integer("total_duration_minutes").notNull().default(60),
  timePerMemberMinutes: integer("time_per_member_minutes").notNull(),
  remainingSeconds: integer("remaining_seconds").notNull().default(0),
  status: varchar("status", { length: 20 }).notNull().default('stopped'), // 'running', 'paused', 'stopped'
  startedAt: timestamp("started_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Weekly attendance tracking for pod members
export const weeklyAttendance = pgTable("weekly_attendance", {
  id: serial("id").primaryKey(),
  podMemberId: varchar("pod_member_id").notNull().references(() => podMembers.id, { onDelete: 'cascade' }),
  weekStartDate: date("week_start_date").notNull(), // Monday of the week
  attended: boolean("attended").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  memberWeekUnique: unique("member_week_unique").on(table.podMemberId, table.weekStartDate),
  podMemberWeekIdx: index("pod_member_week_idx").on(table.podMemberId, table.weekStartDate),
}));

// Weekly notes/reflections for pod members
export const weeklyNotes = pgTable("weekly_notes", {
  id: serial("id").primaryKey(),
  podMemberId: varchar("pod_member_id").notNull().references(() => podMembers.id, { onDelete: 'cascade' }),
  weekStartDate: date("week_start_date").notNull(), // Monday of the week
  lastWeeksCommitments: text("last_weeks_commitments").default(""),
  nextWeeksCommitments: text("next_weeks_commitments").default(""),
  struggledHabits: text("struggled_habits").default(""),
  workedHabits: text("worked_habits").default(""),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  memberWeekNotesUnique: unique("member_week_notes_unique").on(table.podMemberId, table.weekStartDate),
  weeklyNotesIdx: index("weekly_notes_idx").on(table.podMemberId, table.weekStartDate),
}));

export const insertPodSchema = createInsertSchema(pods).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertPodMemberSchema = createInsertSchema(podMembers).omit({
  id: true,
  joinedAt: true,
});

export const insertHabitSchema = createInsertSchema(habits).omit({
  id: true,
  createdDate: true,
});

export const insertWeeklyHabitSchema = createInsertSchema(weeklyHabits).omit({
  id: true,
  createdAt: true,
});

export const updateHabitSchema = createInsertSchema(habits).omit({
  id: true,
  podMemberId: true,
}).partial();

export const insertHabitCompletionSchema = createInsertSchema(habitCompletions).omit({
  id: true,
});

export const insertDailyNotesSchema = createInsertSchema(dailyNotes).omit({
  id: true,
});

export const insertQuarterlyGoalsSchema = createInsertSchema(quarterlyGoals).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertYearlyGoalsSchema = createInsertSchema(yearlyGoals).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertPodTimerSessionSchema = createInsertSchema(podTimerSessions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertWeeklyAttendanceSchema = createInsertSchema(weeklyAttendance).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertWeeklyNotesSchema = createInsertSchema(weeklyNotes).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertPod = z.infer<typeof insertPodSchema>;
export type InsertPodMember = z.infer<typeof insertPodMemberSchema>;
export type InsertHabit = z.infer<typeof insertHabitSchema>;
export type UpdateHabit = z.infer<typeof updateHabitSchema>;
export type Habit = typeof habits.$inferSelect;
export type InsertWeeklyHabit = z.infer<typeof insertWeeklyHabitSchema>;
export type WeeklyHabit = typeof weeklyHabits.$inferSelect;
export type InsertHabitCompletion = z.infer<typeof insertHabitCompletionSchema>;
export type HabitCompletion = typeof habitCompletions.$inferSelect;
export type InsertDailyNotes = z.infer<typeof insertDailyNotesSchema>;
export type DailyNotes = typeof dailyNotes.$inferSelect;
export type InsertQuarterlyGoals = z.infer<typeof insertQuarterlyGoalsSchema>;
export type QuarterlyGoals = typeof quarterlyGoals.$inferSelect;
export type InsertYearlyGoals = z.infer<typeof insertYearlyGoalsSchema>;
export type YearlyGoals = typeof yearlyGoals.$inferSelect;
export type InsertPodTimerSession = z.infer<typeof insertPodTimerSessionSchema>;
export type PodTimerSession = typeof podTimerSessions.$inferSelect;
export type InsertWeeklyAttendance = z.infer<typeof insertWeeklyAttendanceSchema>;
export type WeeklyAttendance = typeof weeklyAttendance.$inferSelect;
export type InsertWeeklyNotes = z.infer<typeof insertWeeklyNotesSchema>;
export type WeeklyNotes = typeof weeklyNotes.$inferSelect;
