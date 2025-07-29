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

export type InsertPod = typeof pods.$inferInsert;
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

export type InsertPodMember = typeof podMembers.$inferInsert;
export type PodMember = typeof podMembers.$inferSelect;

export const habits = pgTable("habits", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  podMemberId: varchar("pod_member_id").notNull().references(() => podMembers.id, { onDelete: 'cascade' }),
  order: integer("order").notNull().default(0),
  weeklyTarget: integer("weekly_target").notNull().default(7),
});

export const habitCompletions = pgTable("habit_completions", {
  id: serial("id").primaryKey(),
  habitId: integer("habit_id").notNull(),
  date: date("date").notNull(),
  completed: boolean("completed").notNull().default(false),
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

export type InsertPod = z.infer<typeof insertPodSchema>;
export type InsertPodMember = z.infer<typeof insertPodMemberSchema>;
export type InsertHabit = z.infer<typeof insertHabitSchema>;
export type UpdateHabit = z.infer<typeof updateHabitSchema>;
export type Habit = typeof habits.$inferSelect;
export type InsertHabitCompletion = z.infer<typeof insertHabitCompletionSchema>;
export type HabitCompletion = typeof habitCompletions.$inferSelect;
export type InsertDailyNotes = z.infer<typeof insertDailyNotesSchema>;
export type DailyNotes = typeof dailyNotes.$inferSelect;
