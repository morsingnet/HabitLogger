import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertHabitSchema, insertHabitCompletionSchema, insertDailyNotesSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  // Default user ID for this demo (in real app, would use authentication)
  const DEFAULT_USER_ID = 1;

  // Get habits for user
  app.get("/api/habits", async (req, res) => {
    try {
      const habits = await storage.getHabits(DEFAULT_USER_ID);
      res.json(habits);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch habits" });
    }
  });

  // Update habit name
  app.patch("/api/habits/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const updateData = insertHabitSchema.partial().parse(req.body);
      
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

  // Get habit completions for a week
  app.get("/api/habit-completions", async (req, res) => {
    try {
      const { startDate, endDate } = req.query;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      
      const habits = await storage.getHabits(DEFAULT_USER_ID);
      const habitIds = habits.map(h => h.id);
      
      const completions = await storage.getHabitCompletionsForWeek(
        habitIds, 
        startDate as string, 
        endDate as string
      );
      
      res.json(completions);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch habit completions" });
    }
  });

  // Toggle habit completion
  app.post("/api/habit-completions", async (req, res) => {
    try {
      const completionData = insertHabitCompletionSchema.parse(req.body);
      const completion = await storage.upsertHabitCompletion(completionData);
      res.json(completion);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to save habit completion" });
    }
  });

  // Get daily notes for a week
  app.get("/api/daily-notes", async (req, res) => {
    try {
      const { startDate, endDate } = req.query;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      
      const notes = await storage.getDailyNotesForWeek(
        DEFAULT_USER_ID,
        startDate as string,
        endDate as string
      );
      
      res.json(notes);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch daily notes" });
    }
  });

  // Save daily notes
  app.post("/api/daily-notes", async (req, res) => {
    try {
      const notesData = insertDailyNotesSchema.parse({
        ...req.body,
        userId: DEFAULT_USER_ID
      });
      
      const notes = await storage.upsertDailyNotes(notesData);
      res.json(notes);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to save daily notes" });
    }
  });

  // Export data for ChatGPT
  app.get("/api/export", async (req, res) => {
    try {
      const { startDate, endDate } = req.query;
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      
      const habits = await storage.getHabits(DEFAULT_USER_ID);
      const habitIds = habits.map(h => h.id);
      
      const completions = await storage.getHabitCompletionsForWeek(
        habitIds,
        startDate as string,
        endDate as string
      );
      
      const notes = await storage.getDailyNotesForWeek(
        DEFAULT_USER_ID,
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
      res.status(500).json({ message: "Failed to export data" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
