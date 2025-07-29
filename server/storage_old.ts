import {
  users,
  pods,
  podMembers,
  habits,
  habitCompletions,
  dailyNotes,
  type User,
  type UpsertUser,
  type Pod,
  type InsertPod,
  type PodMember,
  type InsertPodMember,
  type Habit,
  type InsertHabit,
  type UpdateHabit,
  type HabitCompletion,
  type InsertHabitCompletion,
  type DailyNotes,
  type InsertDailyNotes
} from "@shared/schema";
import { db } from "./db";
import { eq, and, gte, lte, inArray } from "drizzle-orm";

// Interface for storage operations
export interface IStorage {
  // User operations
  // (IMPORTANT) these user operations are mandatory for Replit Auth.
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Pod operations
  getUserPods(userId: string): Promise<Pod[]>;
  createPod(pod: InsertPod): Promise<Pod>;
  getPodMembers(podId: string): Promise<(PodMember & { user: User })[]>;
  addPodMember(member: InsertPodMember): Promise<PodMember>;
  getCurrentPodMember(userId: string, podId: string): Promise<PodMember | undefined>;
  
  // Habit operations
  getHabits(podMemberId: string): Promise<Habit[]>;
  createHabit(habit: InsertHabit): Promise<Habit>;
  updateHabit(id: number, updates: UpdateHabit): Promise<Habit | undefined>;
  deleteHabit(id: number, podMemberId: string): Promise<boolean>;
  
  // Habit completion operations
  getHabitCompletions(habitId: number, date: string): Promise<HabitCompletion | undefined>;
  getHabitCompletionsForWeek(habitIds: number[], startDate: string, endDate: string): Promise<HabitCompletion[]>;
  upsertHabitCompletion(completion: InsertHabitCompletion): Promise<HabitCompletion>;
  
  // Daily notes operations
  getDailyNotes(podMemberId: string, date: string): Promise<DailyNotes | undefined>;
  getDailyNotesForWeek(podMemberId: string, startDate: string, endDate: string): Promise<DailyNotes[]>;
  upsertDailyNotes(notes: InsertDailyNotes): Promise<DailyNotes>;
}

export class DatabaseStorage implements IStorage {
  // User operations
  // (IMPORTANT) these user operations are mandatory for Replit Auth.

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Habit operations
  async getHabits(userId: string): Promise<Habit[]> {
    const userHabits = await db
      .select()
      .from(habits)
      .where(eq(habits.userId, userId))
      .orderBy(habits.order);
    return userHabits;
  }

  async createHabit(habit: InsertHabit): Promise<Habit> {
    const [newHabit] = await db
      .insert(habits)
      .values(habit)
      .returning();
    return newHabit;
  }

  async updateHabit(id: number, updates: Partial<InsertHabit>): Promise<Habit | undefined> {
    const [updatedHabit] = await db
      .update(habits)
      .set(updates)
      .where(eq(habits.id, id))
      .returning();
    return updatedHabit;
  }

  async deleteHabit(id: number, userId: string): Promise<boolean> {
    const result = await db
      .delete(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, userId)))
      .returning();
    return result.length > 0;
  }

  // Habit completion operations
  async getHabitCompletions(habitId: number, date: string): Promise<HabitCompletion | undefined> {
    const [completion] = await db
      .select()
      .from(habitCompletions)
      .where(and(
        eq(habitCompletions.habitId, habitId),
        eq(habitCompletions.date, date)
      ));
    return completion;
  }

  async getHabitCompletionsForWeek(habitIds: number[], startDate: string, endDate: string): Promise<HabitCompletion[]> {
    const completions = await db
      .select()
      .from(habitCompletions)
      .where(
        and(
          inArray(habitCompletions.habitId, habitIds),
          gte(habitCompletions.date, startDate),
          lte(habitCompletions.date, endDate)
        )
      );
    return completions;
  }

  async upsertHabitCompletion(completion: InsertHabitCompletion): Promise<HabitCompletion> {
    const [upsertedCompletion] = await db
      .insert(habitCompletions)
      .values(completion)
      .onConflictDoUpdate({
        target: [habitCompletions.habitId, habitCompletions.date],
        set: {
          completed: completion.completed,
        },
      })
      .returning();
    return upsertedCompletion;
  }

  // Daily notes operations
  async getDailyNotes(userId: string, date: string): Promise<DailyNotes | undefined> {
    const [note] = await db
      .select()
      .from(dailyNotes)
      .where(and(
        eq(dailyNotes.userId, userId),
        eq(dailyNotes.date, date)
      ));
    return note;
  }

  async getDailyNotesForWeek(userId: string, startDate: string, endDate: string): Promise<DailyNotes[]> {
    const notes = await db
      .select()
      .from(dailyNotes)
      .where(
        and(
          eq(dailyNotes.userId, userId),
          gte(dailyNotes.date, startDate),
          lte(dailyNotes.date, endDate)
        )
      );
    return notes;
  }

  async upsertDailyNotes(notes: InsertDailyNotes): Promise<DailyNotes> {
    const [upsertedNotes] = await db
      .insert(dailyNotes)
      .values(notes)
      .onConflictDoUpdate({
        target: [dailyNotes.userId, dailyNotes.date],
        set: {
          notes: notes.notes,
        },
      })
      .returning();
    return upsertedNotes;
  }
}

export const storage = new DatabaseStorage();
