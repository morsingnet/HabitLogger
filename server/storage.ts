import { 
  users, habits, habitCompletions, dailyNotes,
  type User, type InsertUser, 
  type Habit, type InsertHabit,
  type HabitCompletion, type InsertHabitCompletion,
  type DailyNotes, type InsertDailyNotes
} from "@shared/schema";

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getHabits(userId: number): Promise<Habit[]>;
  createHabit(habit: InsertHabit): Promise<Habit>;
  updateHabit(id: number, updates: Partial<InsertHabit>): Promise<Habit | undefined>;
  deleteHabit(id: number): Promise<boolean>;
  
  getHabitCompletions(habitId: number, date: string): Promise<HabitCompletion | undefined>;
  getHabitCompletionsForWeek(habitIds: number[], startDate: string, endDate: string): Promise<HabitCompletion[]>;
  upsertHabitCompletion(completion: InsertHabitCompletion): Promise<HabitCompletion>;
  
  getDailyNotes(userId: number, date: string): Promise<DailyNotes | undefined>;
  getDailyNotesForWeek(userId: number, startDate: string, endDate: string): Promise<DailyNotes[]>;
  upsertDailyNotes(notes: InsertDailyNotes): Promise<DailyNotes>;
}

export class MemStorage implements IStorage {
  private users: Map<number, User>;
  private habits: Map<number, Habit>;
  private habitCompletions: Map<string, HabitCompletion>;
  private dailyNotes: Map<string, DailyNotes>;
  private currentUserId: number;
  private currentHabitId: number;
  private currentCompletionId: number;
  private currentNotesId: number;

  constructor() {
    this.users = new Map();
    this.habits = new Map();
    this.habitCompletions = new Map();
    this.dailyNotes = new Map();
    this.currentUserId = 1;
    this.currentHabitId = 1;
    this.currentCompletionId = 1;
    this.currentNotesId = 1;
    
    // Initialize default user and habits
    this.initializeDefaults();
  }

  private async initializeDefaults() {
    // Create default user
    const defaultUser = await this.createUser({ username: "default", password: "password" });
    
    // Create default habits
    const defaultHabits = [
      "Morning Exercise",
      "Read 30 Minutes",
      "Drink 8 Glasses Water",
      "Meditate 10 Minutes",
      "No Social Media"
    ];
    
    for (let i = 0; i < defaultHabits.length; i++) {
      await this.createHabit({
        name: defaultHabits[i],
        userId: defaultUser.id,
        order: i
      });
    }
  }

  async getUser(id: number): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = this.currentUserId++;
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getHabits(userId: number): Promise<Habit[]> {
    return Array.from(this.habits.values())
      .filter(habit => habit.userId === userId)
      .sort((a, b) => a.order - b.order);
  }

  async createHabit(habit: InsertHabit): Promise<Habit> {
    const id = this.currentHabitId++;
    const newHabit: Habit = { ...habit, id };
    this.habits.set(id, newHabit);
    return newHabit;
  }

  async updateHabit(id: number, updates: Partial<InsertHabit>): Promise<Habit | undefined> {
    const habit = this.habits.get(id);
    if (!habit) return undefined;
    
    const updatedHabit = { ...habit, ...updates };
    this.habits.set(id, updatedHabit);
    return updatedHabit;
  }

  async deleteHabit(id: number): Promise<boolean> {
    return this.habits.delete(id);
  }

  async getHabitCompletions(habitId: number, date: string): Promise<HabitCompletion | undefined> {
    const key = `${habitId}-${date}`;
    return this.habitCompletions.get(key);
  }

  async getHabitCompletionsForWeek(habitIds: number[], startDate: string, endDate: string): Promise<HabitCompletion[]> {
    const completions: HabitCompletion[] = [];
    
    for (const [key, completion] of this.habitCompletions.entries()) {
      if (habitIds.includes(completion.habitId) && 
          completion.date >= startDate && 
          completion.date <= endDate) {
        completions.push(completion);
      }
    }
    
    return completions;
  }

  async upsertHabitCompletion(completion: InsertHabitCompletion): Promise<HabitCompletion> {
    const key = `${completion.habitId}-${completion.date}`;
    const existing = this.habitCompletions.get(key);
    
    if (existing) {
      const updated = { ...existing, ...completion };
      this.habitCompletions.set(key, updated);
      return updated;
    } else {
      const id = this.currentCompletionId++;
      const newCompletion: HabitCompletion = { ...completion, id };
      this.habitCompletions.set(key, newCompletion);
      return newCompletion;
    }
  }

  async getDailyNotes(userId: number, date: string): Promise<DailyNotes | undefined> {
    const key = `${userId}-${date}`;
    return this.dailyNotes.get(key);
  }

  async getDailyNotesForWeek(userId: number, startDate: string, endDate: string): Promise<DailyNotes[]> {
    const notes: DailyNotes[] = [];
    
    for (const [key, note] of this.dailyNotes.entries()) {
      if (note.userId === userId && 
          note.date >= startDate && 
          note.date <= endDate) {
        notes.push(note);
      }
    }
    
    return notes;
  }

  async upsertDailyNotes(notes: InsertDailyNotes): Promise<DailyNotes> {
    const key = `${notes.userId}-${notes.date}`;
    const existing = this.dailyNotes.get(key);
    
    if (existing) {
      const updated = { ...existing, ...notes };
      this.dailyNotes.set(key, updated);
      return updated;
    } else {
      const id = this.currentNotesId++;
      const newNotes: DailyNotes = { ...notes, id };
      this.dailyNotes.set(key, newNotes);
      return newNotes;
    }
  }
}

export const storage = new MemStorage();
