import {
  users,
  pods,
  podMembers,
  habits,
  weeklyHabits,
  habitCompletions,
  dailyNotes,
  quarterlyGoals,
  yearlyGoals,
  podTimerSessions,
  weeklyAttendance,
  weeklyNotes,
  type User,
  type UpsertUser,
  type Pod,
  type InsertPod,
  type PodMember,
  type InsertPodMember,
  type Habit,
  type InsertHabit,
  type UpdateHabit,
  type WeeklyHabit,
  type InsertWeeklyHabit,
  type HabitCompletion,
  type InsertHabitCompletion,
  type DailyNotes,
  type InsertDailyNotes,
  type QuarterlyGoals,
  type InsertQuarterlyGoals,
  type YearlyGoals,
  type InsertYearlyGoals,
  type PodTimerSession,
  type InsertPodTimerSession,
  type WeeklyAttendance,
  type InsertWeeklyAttendance,
  type WeeklyNotes,
  type InsertWeeklyNotes
} from "@shared/schema";
import { db } from "./db";
import { eq, and, gte, lte, inArray, sql, desc } from "drizzle-orm";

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
  getHabitsForWeek(podMemberId: string, weekStartDate: string): Promise<(Habit & { weeklyHabitId: number; order: number })[]>;
  getHabitsForWeekWithAutoTemplate(podMemberId: string, weekStartDate: string): Promise<(Habit & { weeklyHabitId: number; order: number })[]>;
  findMostRecentWeekWithHabits(podMemberId: string, beforeWeek: string): Promise<string | null>;
  createHabitForWeek(habit: InsertHabit, weekStartDate: string): Promise<Habit>;
  updateHabit(id: number, updates: UpdateHabit): Promise<Habit | undefined>;
  deleteHabitFromWeek(habitId: number, podMemberId: string, weekStartDate: string): Promise<boolean>;
  addExistingHabitToWeek(habitId: number, podMemberId: string, weekStartDate: string, order: number): Promise<WeeklyHabit>;
  copyHabitsToWeek(podMemberId: string, fromWeekStart: string, toWeekStart: string): Promise<WeeklyHabit[]>;
  
  // Habit completion operations
  getHabitCompletions(habitId: number, date: string): Promise<HabitCompletion | undefined>;
  getHabitCompletionsForWeek(habitIds: number[], startDate: string, endDate: string): Promise<HabitCompletion[]>;
  upsertHabitCompletion(completion: InsertHabitCompletion): Promise<HabitCompletion>;
  
  // Daily notes operations
  getDailyNotes(podMemberId: string, date: string): Promise<DailyNotes | undefined>;
  getDailyNotesForWeek(podMemberId: string, startDate: string, endDate: string): Promise<DailyNotes[]>;
  upsertDailyNotes(notes: InsertDailyNotes): Promise<DailyNotes>;
  
  // Quarterly goals operations
  getQuarterlyGoals(podMemberId: string, quarter: string): Promise<QuarterlyGoals | undefined>;
  upsertQuarterlyGoals(goals: InsertQuarterlyGoals): Promise<QuarterlyGoals>;
  
  // Yearly goals operations
  getYearlyGoals(podMemberId: string, year: string): Promise<YearlyGoals | undefined>;
  upsertYearlyGoals(goals: InsertYearlyGoals): Promise<YearlyGoals>;
  
  // Pod timer operations
  getPodTimerSession(podId: string): Promise<PodTimerSession | undefined>;
  createPodTimerSession(session: InsertPodTimerSession): Promise<PodTimerSession>;
  updatePodTimerSession(podId: string, updates: Partial<InsertPodTimerSession>): Promise<PodTimerSession | undefined>;
  
  // Weekly attendance operations
  getWeeklyAttendance(podMemberId: string, weekStartDate: string): Promise<WeeklyAttendance | undefined>;
  getWeeklyAttendanceForRange(podMemberIds: string[], startDate: string, endDate: string): Promise<WeeklyAttendance[]>;
  upsertWeeklyAttendance(attendance: InsertWeeklyAttendance): Promise<WeeklyAttendance>;
  
  // Weekly notes operations
  getWeeklyNotes(podMemberId: string, weekStartDate: string): Promise<WeeklyNotes | undefined>;
  upsertWeeklyNotes(notes: InsertWeeklyNotes): Promise<WeeklyNotes>;
  
  // Admin operations
  getAllPods(): Promise<(Pod & { owner: User, memberCount: number })[]>;
  getAllUsers(): Promise<User[]>;
  isUserAdmin(userId: string): Promise<boolean>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(userData: { email: string; firstName: string; lastName: string }): Promise<User>;
  updateDefaultPodDisplayName(userId: string, displayName: string): Promise<void>;
  updatePodName(podId: string, name: string): Promise<Pod>;
  reorderHabitsForWeek(memberId: string, weekStartDate: string, weeklyHabitIds: number[]): Promise<void>;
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

    // Auto-create a default pod for new users
    await this.ensureUserHasDefaultPod(user.id);
    
    return user;
  }

  private async ensureUserHasDefaultPod(userId: string): Promise<void> {
    // Check if user already has a pod
    const existingPods = await db
      .select()
      .from(pods)
      .where(eq(pods.ownerId, userId))
      .limit(1);

    if (existingPods.length === 0) {
      // Create default pod
      const [newPod] = await db
        .insert(pods)
        .values({
          name: "My Habits",
          ownerId: userId,
        })
        .returning();

      // Add user as first member
      const user = await this.getUser(userId);
      await db
        .insert(podMembers)
        .values({
          podId: newPod.id,
          userId: userId,
          displayName: user?.firstName || user?.email || "Me",
        });
    }
  }

  // Pod operations
  async getUserPods(userId: string): Promise<Pod[]> {
    const results = await db
      .select({ 
        id: pods.id,
        name: pods.name,
        ownerId: pods.ownerId,
        createdAt: pods.createdAt,
        updatedAt: pods.updatedAt
      })
      .from(pods)
      .innerJoin(podMembers, eq(podMembers.podId, pods.id))
      .where(eq(podMembers.userId, userId));
    return results;
  }

  async createPod(pod: InsertPod): Promise<Pod> {
    const [newPod] = await db.insert(pods).values(pod).returning();
    return newPod;
  }

  async getPodMembers(podId: string): Promise<(PodMember & { user: User })[]> {
    const results = await db
      .select({
        id: podMembers.id,
        podId: podMembers.podId,
        userId: podMembers.userId,
        displayName: podMembers.displayName,
        joinedAt: podMembers.joinedAt,
        user: {
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          profileImageUrl: users.profileImageUrl,
          isAdmin: users.isAdmin,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        }
      })
      .from(podMembers)
      .innerJoin(users, eq(users.id, podMembers.userId))
      .where(eq(podMembers.podId, podId));
    return results;
  }

  async addPodMember(member: InsertPodMember): Promise<PodMember> {
    const [newMember] = await db.insert(podMembers).values(member).returning();
    return newMember;
  }

  async getCurrentPodMember(userId: string, podId: string): Promise<PodMember | undefined> {
    const [member] = await db
      .select()
      .from(podMembers)
      .where(and(eq(podMembers.userId, userId), eq(podMembers.podId, podId)));
    return member;
  }

  // Habit operations
  async getHabitsForWeek(podMemberId: string, weekStartDate: string): Promise<(Habit & { weeklyHabitId: number; order: number })[]> {
    const results = await db
      .select({
        id: habits.id,
        name: habits.name,
        podMemberId: habits.podMemberId,
        weeklyTarget: habits.weeklyTarget,
        createdDate: habits.createdDate,
        weeklyHabitId: weeklyHabits.id,
        order: weeklyHabits.order,
      })
      .from(weeklyHabits)
      .innerJoin(habits, eq(habits.id, weeklyHabits.habitId))
      .where(
        and(
          eq(weeklyHabits.podMemberId, podMemberId),
          eq(weeklyHabits.weekStartDate, weekStartDate)
        )
      )
      .orderBy(weeklyHabits.order, habits.id);
    return results;
  }

  async createHabitForWeek(habit: InsertHabit, weekStartDate: string): Promise<Habit> {
    // Create the habit record
    const [newHabit] = await db.insert(habits).values(habit).returning();
    
    // Create the weekly habit record
    await db.insert(weeklyHabits).values({
      habitId: newHabit.id,
      podMemberId: habit.podMemberId,
      weekStartDate,
      order: habit.order || 0,
    });
    
    return newHabit;
  }

  async updateHabit(id: number, updates: UpdateHabit): Promise<Habit | undefined> {
    const [updatedHabit] = await db
      .update(habits)
      .set(updates)
      .where(eq(habits.id, id))
      .returning();
    return updatedHabit;
  }

  async deleteHabitFromWeek(habitId: number, podMemberId: string, weekStartDate: string): Promise<boolean> {
    const result = await db
      .delete(weeklyHabits)
      .where(
        and(
          eq(weeklyHabits.habitId, habitId),
          eq(weeklyHabits.podMemberId, podMemberId),
          eq(weeklyHabits.weekStartDate, weekStartDate)
        )
      )
      .returning();
    return result.length > 0;
  }

  async addExistingHabitToWeek(habitId: number, podMemberId: string, weekStartDate: string, order: number): Promise<WeeklyHabit> {
    const [weeklyHabit] = await db
      .insert(weeklyHabits)
      .values({
        habitId,
        podMemberId,
        weekStartDate,
        order,
      })
      .returning();
    return weeklyHabit;
  }

  async copyHabitsToWeek(podMemberId: string, fromWeekStart: string, toWeekStart: string): Promise<WeeklyHabit[]> {
    // Get habits from the source week
    const sourceHabits = await this.getHabitsForWeek(podMemberId, fromWeekStart);
    
    // Create weekly habit records for the target week
    const newWeeklyHabits: InsertWeeklyHabit[] = sourceHabits.map(habit => ({
      habitId: habit.id,
      podMemberId,
      weekStartDate: toWeekStart,
      order: habit.order,
    }));
    
    if (newWeeklyHabits.length === 0) return [];
    
    const result = await db
      .insert(weeklyHabits)
      .values(newWeeklyHabits)
      .onConflictDoNothing() // In case habits already exist for this week
      .returning();
    
    return result;
  }

  async findMostRecentWeekWithHabits(podMemberId: string, beforeWeek: string): Promise<string | null> {
    const result = await db
      .select({ weekStartDate: weeklyHabits.weekStartDate })
      .from(weeklyHabits)
      .where(
        and(
          eq(weeklyHabits.podMemberId, podMemberId),
          sql`${weeklyHabits.weekStartDate} < ${beforeWeek}`
        )
      )
      .orderBy(desc(weeklyHabits.weekStartDate))
      .limit(1);
    
    return result.length > 0 ? result[0].weekStartDate : null;
  }

  async getHabitsForWeekWithAutoTemplate(podMemberId: string, weekStartDate: string): Promise<(Habit & { weeklyHabitId: number; order: number })[]> {
    // First try to get habits for the requested week
    const existingHabits = await this.getHabitsForWeek(podMemberId, weekStartDate);
    
    if (existingHabits.length > 0) {
      return existingHabits;
    }
    
    // No habits found for this week, so try to copy from the most recent week with habits
    const mostRecentWeek = await this.findMostRecentWeekWithHabits(podMemberId, weekStartDate);
    
    if (mostRecentWeek) {
      console.log(`📋 Auto-copying habit template from ${mostRecentWeek} to ${weekStartDate} for member ${podMemberId}`);
      
      // Copy habits from the most recent week to current week
      await this.copyHabitsToWeek(podMemberId, mostRecentWeek, weekStartDate);
      
      // Now get the newly created habits
      return await this.getHabitsForWeek(podMemberId, weekStartDate);
    }
    
    // No previous habits found, return empty array
    return [];
  }

  // Habit completion operations
  async getHabitCompletions(habitId: number, date: string): Promise<HabitCompletion | undefined> {
    const [completion] = await db
      .select()
      .from(habitCompletions)
      .where(and(eq(habitCompletions.habitId, habitId), eq(habitCompletions.date, date)));
    return completion;
  }

  async getHabitCompletionsForWeek(habitIds: number[], startDate: string, endDate: string): Promise<HabitCompletion[]> {
    if (habitIds.length === 0) return [];
    
    const results = await db
      .select()
      .from(habitCompletions)
      .where(
        and(
          inArray(habitCompletions.habitId, habitIds),
          gte(habitCompletions.date, startDate),
          lte(habitCompletions.date, endDate)
        )
      );
    return results;
  }

  async upsertHabitCompletion(completion: InsertHabitCompletion): Promise<HabitCompletion> {
    const [result] = await db
      .insert(habitCompletions)
      .values(completion)
      .onConflictDoUpdate({
        target: [habitCompletions.habitId, habitCompletions.date],
        set: {
          completed: completion.completed,
          missed: completion.missed,
        },
      })
      .returning();
    return result;
  }

  // Daily notes operations
  async getDailyNotes(podMemberId: string, date: string): Promise<DailyNotes | undefined> {
    const [notes] = await db
      .select()
      .from(dailyNotes)
      .where(and(eq(dailyNotes.podMemberId, podMemberId), eq(dailyNotes.date, date)));
    return notes;
  }

  async getDailyNotesForWeek(podMemberId: string, startDate: string, endDate: string): Promise<DailyNotes[]> {
    const results = await db
      .select()
      .from(dailyNotes)
      .where(
        and(
          eq(dailyNotes.podMemberId, podMemberId),
          gte(dailyNotes.date, startDate),
          lte(dailyNotes.date, endDate)
        )
      );
    return results;
  }

  async upsertDailyNotes(notes: InsertDailyNotes): Promise<DailyNotes> {
    const [result] = await db
      .insert(dailyNotes)
      .values(notes)
      .onConflictDoUpdate({
        target: [dailyNotes.podMemberId, dailyNotes.date],
        set: {
          notes: notes.notes,
        },
      })
      .returning();
    return result;
  }

  // Quarterly goals operations
  async getQuarterlyGoals(podMemberId: string, quarter: string): Promise<QuarterlyGoals | undefined> {
    const [goal] = await db
      .select()
      .from(quarterlyGoals)
      .where(and(
        eq(quarterlyGoals.podMemberId, podMemberId),
        eq(quarterlyGoals.quarter, quarter)
      ));
    return goal;
  }

  async upsertQuarterlyGoals(goalsData: InsertQuarterlyGoals): Promise<QuarterlyGoals> {
    const [goal] = await db
      .insert(quarterlyGoals)
      .values(goalsData)
      .onConflictDoUpdate({
        target: [quarterlyGoals.podMemberId, quarterlyGoals.quarter],
        set: {
          goals: goalsData.goals,
          updatedAt: new Date(),
        },
      })
      .returning();
    return goal;
  }

  // Yearly goals operations
  async getYearlyGoals(podMemberId: string, year: string): Promise<YearlyGoals | undefined> {
    const [goal] = await db
      .select()
      .from(yearlyGoals)
      .where(and(
        eq(yearlyGoals.podMemberId, podMemberId),
        eq(yearlyGoals.year, year)
      ));
    return goal;
  }

  async upsertYearlyGoals(goalsData: InsertYearlyGoals): Promise<YearlyGoals> {
    const [goal] = await db
      .insert(yearlyGoals)
      .values(goalsData)
      .onConflictDoUpdate({
        target: [yearlyGoals.podMemberId, yearlyGoals.year],
        set: {
          goals: goalsData.goals,
          updatedAt: new Date(),
        },
      })
      .returning();
    return goal;
  }

  // Pod timer operations
  async getPodTimerSession(podId: string): Promise<PodTimerSession | undefined> {
    const [session] = await db
      .select()
      .from(podTimerSessions)
      .where(eq(podTimerSessions.podId, podId))
      .orderBy(podTimerSessions.createdAt)
      .limit(1);
    
    // Calculate real-time remaining seconds if timer is running
    if (session && session.status === 'running' && session.startedAt) {
      const now = new Date();
      const elapsedSeconds = Math.floor((now.getTime() - session.startedAt.getTime()) / 1000);
      
      // Use the stored remainingSeconds from when timer started (handles resumed timers)
      const initialRemainingSeconds = session.remainingSeconds;
      const currentRemainingSeconds = Math.max(0, initialRemainingSeconds - elapsedSeconds);
      
      // If time is up, automatically stop the timer
      if (currentRemainingSeconds === 0) {
        await this.updatePodTimerSession(podId, {
          status: 'stopped',
          remainingSeconds: 0,
        });
        return { ...session, status: 'stopped', remainingSeconds: 0 };
      }
      
      return { ...session, remainingSeconds: currentRemainingSeconds };
    }
    
    return session;
  }

  async createPodTimerSession(sessionData: InsertPodTimerSession): Promise<PodTimerSession> {
    const [session] = await db
      .insert(podTimerSessions)
      .values(sessionData)
      .returning();
    return session;
  }

  async updatePodTimerSession(podId: string, updates: Partial<InsertPodTimerSession>): Promise<PodTimerSession | undefined> {
    const [session] = await db
      .update(podTimerSessions)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(podTimerSessions.podId, podId))
      .returning();
    return session;
  }

  // Weekly attendance operations
  async getWeeklyAttendance(podMemberId: string, weekStartDate: string): Promise<WeeklyAttendance | undefined> {
    const [attendance] = await db
      .select()
      .from(weeklyAttendance)
      .where(
        and(
          eq(weeklyAttendance.podMemberId, podMemberId),
          eq(weeklyAttendance.weekStartDate, weekStartDate)
        )
      );
    return attendance;
  }

  async getWeeklyAttendanceForRange(podMemberIds: string[], startDate: string, endDate: string): Promise<WeeklyAttendance[]> {
    if (podMemberIds.length === 0) return [];
    
    return await db
      .select()
      .from(weeklyAttendance)
      .where(
        and(
          inArray(weeklyAttendance.podMemberId, podMemberIds),
          gte(weeklyAttendance.weekStartDate, startDate),
          lte(weeklyAttendance.weekStartDate, endDate)
        )
      );
  }

  async upsertWeeklyAttendance(attendance: InsertWeeklyAttendance): Promise<WeeklyAttendance> {
    const [result] = await db
      .insert(weeklyAttendance)
      .values(attendance)
      .onConflictDoUpdate({
        target: [weeklyAttendance.podMemberId, weeklyAttendance.weekStartDate],
        set: {
          attended: attendance.attended,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }

  // Weekly notes operations
  async getWeeklyNotes(podMemberId: string, weekStartDate: string): Promise<WeeklyNotes | undefined> {
    const [notes] = await db
      .select()
      .from(weeklyNotes)
      .where(
        and(
          eq(weeklyNotes.podMemberId, podMemberId),
          eq(weeklyNotes.weekStartDate, weekStartDate)
        )
      );
    return notes;
  }

  async upsertWeeklyNotes(notesData: InsertWeeklyNotes): Promise<WeeklyNotes> {
    const [result] = await db
      .insert(weeklyNotes)
      .values(notesData)
      .onConflictDoUpdate({
        target: [weeklyNotes.podMemberId, weeklyNotes.weekStartDate],
        set: {
          lastWeeksCommitments: notesData.lastWeeksCommitments,
          nextWeeksCommitments: notesData.nextWeeksCommitments,
          struggledHabits: notesData.struggledHabits,
          workedHabits: notesData.workedHabits,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }

  // Admin operations
  async getAllPods(): Promise<(Pod & { owner: User, memberCount: number })[]> {
    const results = await db
      .select({
        id: pods.id,
        name: pods.name,
        ownerId: pods.ownerId,
        createdAt: pods.createdAt,
        updatedAt: pods.updatedAt,
        owner: {
          id: users.id,
          email: users.email,
          firstName: users.firstName,
          lastName: users.lastName,
          profileImageUrl: users.profileImageUrl,
          isAdmin: users.isAdmin,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        }
      })
      .from(pods)
      .innerJoin(users, eq(users.id, pods.ownerId));

    // Get member counts for each pod
    const podIds = results.map(p => p.id);
    const memberCounts = await db
      .select({
        podId: podMembers.podId,
        count: sql<number>`count(*)::int`
      })
      .from(podMembers)
      .where(inArray(podMembers.podId, podIds))
      .groupBy(podMembers.podId);

    const memberCountMap = memberCounts.reduce((acc, mc) => {
      acc[mc.podId] = mc.count;
      return acc;
    }, {} as Record<string, number>);

    return results.map(pod => ({
      ...pod,
      memberCount: memberCountMap[pod.id] || 0
    }));
  }

  async isUserAdmin(userId: string): Promise<boolean> {
    const user = await this.getUser(userId);
    return user?.isAdmin || false;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(userData: { email: string; firstName: string; lastName: string }): Promise<User> {
    const [newUser] = await db
      .insert(users)
      .values({
        ...userData,
        id: sql`gen_random_uuid()`,
      })
      .returning();

    // Auto-create a default pod for the new user
    await this.ensureUserHasDefaultPod(newUser.id);
    
    return newUser;
  }

  async updateDefaultPodDisplayName(userId: string, displayName: string): Promise<void> {
    // Find the user's default pod (the one they own)
    const [userPod] = await db
      .select({ id: pods.id })
      .from(pods)
      .where(eq(pods.ownerId, userId))
      .limit(1);
    
    if (userPod) {
      // Update the display name in their default pod
      await db
        .update(podMembers)
        .set({ displayName })
        .where(
          and(
            eq(podMembers.podId, userPod.id),
            eq(podMembers.userId, userId)
          )
        );
    }
  }

  async updatePodName(podId: string, name: string): Promise<Pod> {
    const [updatedPod] = await db
      .update(pods)
      .set({ 
        name,
        updatedAt: new Date()
      })
      .where(eq(pods.id, podId))
      .returning();
    
    if (!updatedPod) {
      throw new Error('Pod not found');
    }
    
    return updatedPod;
  }

  async reorderHabitsForWeek(memberId: string, weekStartDate: string, weeklyHabitIds: number[]): Promise<void> {
    // Update the order field for each weekly habit based on its position in the array
    const updatePromises = weeklyHabitIds.map((weeklyHabitId, index) =>
      db
        .update(weeklyHabits)
        .set({ order: index })
        .where(
          and(
            eq(weeklyHabits.id, weeklyHabitId),
            eq(weeklyHabits.podMemberId, memberId),
            eq(weeklyHabits.weekStartDate, weekStartDate)
          )
        )
    );
    
    await Promise.all(updatePromises);
  }

  async getAllUsers(): Promise<User[]> {
    const results = await db
      .select()
      .from(users)
      .orderBy(users.firstName, users.lastName, users.email);
    return results;
  }

  async addUserToPod(podId: string, userId: string, displayName: string): Promise<PodMember> {
    const [member] = await db
      .insert(podMembers)
      .values({
        podId,
        userId,
        displayName,
      })
      .returning();
    return member;
  }

  async removeUserFromPod(memberId: string): Promise<void> {
    await db
      .delete(podMembers)
      .where(eq(podMembers.id, memberId));
  }

  async deletePod(podId: string): Promise<void> {
    // Delete the pod - cascading deletes will handle pod members, habits, etc.
    await db
      .delete(pods)
      .where(eq(pods.id, podId));
  }

  async canUserModifyPod(userId: string, podId: string): Promise<boolean> {
    // Check if user is admin
    const user = await db
      .select({ isAdmin: users.isAdmin })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    
    if (user.length > 0 && user[0].isAdmin) {
      return true;
    }

    // Check if user is the pod owner
    const pod = await db
      .select({ ownerId: pods.ownerId })
      .from(pods)
      .where(eq(pods.id, podId))
      .limit(1);
    
    return pod.length > 0 && pod[0].ownerId === userId;
  }

  async getPodMembersWithUserInfo(podId: string): Promise<Array<PodMember & { user: User }>> {
    const members = await db
      .select({
        id: podMembers.id,
        podId: podMembers.podId,
        userId: podMembers.userId,
        displayName: podMembers.displayName,
        joinedAt: podMembers.joinedAt,
        // User info
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        userProfileImageUrl: users.profileImageUrl,
        userIsAdmin: users.isAdmin,
        userCreatedAt: users.createdAt,
        userUpdatedAt: users.updatedAt,
      })
      .from(podMembers)
      .innerJoin(users, eq(users.id, podMembers.userId))
      .where(eq(podMembers.podId, podId))
      .orderBy(podMembers.joinedAt);

    // Transform the flat structure to nested
    return members.map(member => ({
      id: member.id,
      podId: member.podId,
      userId: member.userId,
      displayName: member.displayName,
      joinedAt: member.joinedAt,
      user: {
        id: member.userId,
        email: member.userEmail,
        firstName: member.userFirstName,
        lastName: member.userLastName,
        profileImageUrl: member.userProfileImageUrl,
        isAdmin: member.userIsAdmin,
        createdAt: member.userCreatedAt,
        updatedAt: member.userUpdatedAt,
      }
    }));
  }
}

export const storage = new DatabaseStorage();