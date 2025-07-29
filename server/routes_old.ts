import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { insertHabitSchema, updateHabitSchema, insertHabitCompletionSchema, insertDailyNotesSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Get habits for user
  app.get("/api/habits", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Get existing habits or create default ones
      let habits = await storage.getHabits(userId);
      if (habits.length === 0) {
        // Create default habits for new user
        const defaultHabits = [
          "Morning Exercise",
          "Read 30 Minutes", 
          "Drink 8 Glasses Water",
          "Meditate 10 Minutes",
          "No Social Media"
        ];
        
        for (let i = 0; i < defaultHabits.length; i++) {
          await storage.createHabit({
            name: defaultHabits[i],
            userId: userId,
            order: i,
            weeklyTarget: 7
          });
        }
        
        habits = await storage.getHabits(userId);
      }
      
      res.json(habits);
    } catch (error) {
      console.error("Error fetching habits:", error);
      res.status(500).json({ message: "Failed to fetch habits" });
    }
  });

  // Update habit
  app.patch("/api/habits/:id", isAuthenticated, async (req: any, res) => {
    try {
      const id = parseInt(req.params.id);
      const updateData = updateHabitSchema.parse(req.body);
      
      const updatedHabit = await storage.updateHabit(id, updateData);
      if (!updatedHabit) {
        return res.status(404).json({ message: "Habit not found" });
      }
      
      res.json(updatedHabit);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update habit" });
    }
  });

  // Add new habit
  app.post("/api/habits", isAuthenticated, async (req: any, res) => {
    try {
      const { name, weeklyTarget = 7 } = req.body;
      
      if (!name || typeof name !== "string") {
        return res.status(400).json({ message: "Name is required" });
      }

      const userId = req.user.claims.sub;
      const existingHabits = await storage.getHabits(userId);
      const order = existingHabits.length;

      const habit = await storage.createHabit({
        name,
        userId,
        order,
        weeklyTarget,
      });
      
      res.json(habit);
    } catch (error) {
      console.error("Error creating habit:", error);
      res.status(500).json({ message: "Failed to create habit" });
    }
  });

  // Delete habit
  app.delete("/api/habits/:id", isAuthenticated, async (req: any, res) => {
    try {
      const habitId = parseInt(req.params.id);
      const userId = req.user.claims.sub;
      
      const success = await storage.deleteHabit(habitId, userId);
      if (!success) {
        return res.status(404).json({ message: "Habit not found" });
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting habit:", error);
      res.status(500).json({ message: "Failed to delete habit" });
    }
  });

  // Get habit completions for a week
  app.get("/api/habit-completions", isAuthenticated, async (req: any, res) => {
    try {
      const { startDate, endDate } = req.query;
      const userId = req.user.claims.sub;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      
      const habits = await storage.getHabits(userId);
      const habitIds = habits.map(h => h.id);
      
      const completions = await storage.getHabitCompletionsForWeek(
        habitIds, 
        startDate as string, 
        endDate as string
      );
      
      res.json(completions);
    } catch (error) {
      console.error("Error fetching habit completions:", error);
      res.status(500).json({ message: "Failed to fetch habit completions" });
    }
  });

  // Toggle habit completion
  app.post("/api/habit-completions", isAuthenticated, async (req: any, res) => {
    try {
      const completionData = insertHabitCompletionSchema.parse(req.body);
      const completion = await storage.upsertHabitCompletion(completionData);
      res.json(completion);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Error saving habit completion:", error);
      res.status(500).json({ message: "Failed to save habit completion" });
    }
  });

  // Get daily notes for a week
  app.get("/api/daily-notes", isAuthenticated, async (req: any, res) => {
    try {
      const { startDate, endDate } = req.query;
      const userId = req.user.claims.sub;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      
      const notes = await storage.getDailyNotesForWeek(
        userId,
        startDate as string,
        endDate as string
      );
      
      res.json(notes);
    } catch (error) {
      console.error("Error fetching daily notes:", error);
      res.status(500).json({ message: "Failed to fetch daily notes" });
    }
  });

  // Save daily notes
  app.post("/api/daily-notes", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const notesData = insertDailyNotesSchema.parse({
        ...req.body,
        userId: userId
      });
      
      const notes = await storage.upsertDailyNotes(notesData);
      res.json(notes);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Error saving daily notes:", error);
      res.status(500).json({ message: "Failed to save daily notes" });
    }
  });

  // Export data for ChatGPT
  app.get("/api/export", isAuthenticated, async (req: any, res) => {
    try {
      const { startDate, endDate } = req.query;
      const userId = req.user.claims.sub;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      
      const habits = await storage.getHabits(userId);
      const habitIds = habits.map(h => h.id);
      
      const completions = await storage.getHabitCompletionsForWeek(
        habitIds,
        startDate as string,
        endDate as string
      );
      
      const notes = await storage.getDailyNotesForWeek(
        userId,
        startDate as string,
        endDate as string
      );
      
      // Create export data structure
      const exportData = {
        week: `${startDate} to ${endDate}`,
        habits: habits.map(habit => {
          const habitCompletions = completions.filter(c => c.habitId === habit.id);
          const completedDays = habitCompletions.filter(c => c.completed).length;
          const totalDays = 7;
          
          return {
            name: habit.name,
            completedDays,
            totalDays,
            completionRate: Math.round((completedDays / totalDays) * 100)
          };
        }),
        dailyNotes: notes.map(note => ({
          date: note.date,
          notes: note.notes
        })),
        summary: {
          totalHabits: habits.length,
          totalCompletions: completions.filter(c => c.completed).length,
          totalPossible: habits.length * 7,
          overallCompletionRate: Math.round((completions.filter(c => c.completed).length / (habits.length * 7)) * 100)
        }
      };
      
      res.json(exportData);
    } catch (error) {
      console.error("Error exporting data:", error);
      res.status(500).json({ message: "Failed to export data" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
