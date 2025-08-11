import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { insertHabitSchema, updateHabitSchema, insertHabitCompletionSchema, insertDailyNotesSchema, insertPodSchema, insertPodMemberSchema, insertQuarterlyGoalsSchema, insertYearlyGoalsSchema, insertPodTimerSessionSchema, insertWeeklyAttendanceSchema, insertWeeklyNotesSchema } from "@shared/schema";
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

  // Get user's pods
  app.get("/api/pods", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const pods = await storage.getUserPods(userId);
      res.json(pods);
    } catch (error) {
      console.error("Error fetching pods:", error);
      res.status(500).json({ message: "Failed to fetch pods" });
    }
  });

  // Get pod members
  app.get("/api/pods/:podId/members", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const userId = req.user.claims.sub;
      
      // Verify user is member of this pod
      const member = await storage.getCurrentPodMember(userId, podId);
      if (!member) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const members = await storage.getPodMembers(podId);
      res.json(members);
    } catch (error) {
      console.error("Error fetching pod members:", error);
      res.status(500).json({ message: "Failed to fetch pod members" });
    }
  });

  // Get habits for a pod member for a specific week
  app.get("/api/pods/:podId/members/:memberId/habits", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const memberId = req.params.memberId;
      const userId = req.user.claims.sub;
      const { weekStartDate, autoTemplate } = req.query; // weekStartDate required, autoTemplate optional
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (!weekStartDate) {
        return res.status(400).json({ message: "weekStartDate is required" });
      }
      
      // Choose between auto-template copying or regular fetch based on query param
      const habits = autoTemplate === 'true' 
        ? await storage.getHabitsForWeekWithAutoTemplate(memberId, weekStartDate as string)
        : await storage.getHabitsForWeek(memberId, weekStartDate as string);
      
      res.json(habits);
    } catch (error) {
      console.error("Error fetching habits:", error);
      res.status(500).json({ message: "Failed to fetch habits" });
    }
  });

  // Create new habit for a specific week
  app.post("/api/pods/:podId/members/:memberId/habits", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const memberId = req.params.memberId;
      const userId = req.user.claims.sub;
      const { weekStartDate } = req.body;
      
      // Verify user is member of this pod and can modify this member's habits
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember || userMember.id !== memberId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (!weekStartDate) {
        return res.status(400).json({ message: "weekStartDate is required" });
      }
      
      const habitData = insertHabitSchema.parse({
        ...req.body,
        podMemberId: memberId
      });
      
      const newHabit = await storage.createHabitForWeek(habitData, weekStartDate);
      res.json(newHabit);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Error creating habit:", error);
      res.status(500).json({ message: "Failed to create habit" });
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
      console.error("Error updating habit:", error);
      res.status(500).json({ message: "Failed to update habit" });
    }
  });

  // Reorder habits for a specific week
  app.patch("/api/pods/:podId/members/:memberId/habits/reorder", isAuthenticated, async (req: any, res) => {
    try {
      const { podId, memberId } = req.params;
      const userId = req.user.claims.sub;
      const { weeklyHabitIds, weekStartDate } = req.body;
      
      if (!Array.isArray(weeklyHabitIds)) {
        return res.status(400).json({ message: "weeklyHabitIds must be an array" });
      }
      
      if (!weekStartDate) {
        return res.status(400).json({ message: "weekStartDate is required" });
      }
      
      // Verify user is member of this pod and can modify this member's habits
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // For now, users can only reorder their own habits
      if (userMember.id !== memberId) {
        return res.status(403).json({ message: "Can only reorder your own habits" });
      }
      
      await storage.reorderHabitsForWeek(memberId, weekStartDate, weeklyHabitIds);
      res.json({ message: "Habits reordered successfully" });
    } catch (error) {
      console.error("Error reordering habits:", error);
      res.status(500).json({ message: "Failed to reorder habits" });
    }
  });

  // Delete habit from a specific week
  app.delete("/api/pods/:podId/members/:memberId/habits/:habitId", isAuthenticated, async (req: any, res) => {
    try {
      const { podId, memberId, habitId } = req.params;
      const { weekStartDate } = req.query;
      const userId = req.user.claims.sub;
      
      if (!weekStartDate) {
        return res.status(400).json({ message: "weekStartDate is required" });
      }
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember || userMember.id !== memberId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const deleted = await storage.deleteHabitFromWeek(parseInt(habitId), memberId, weekStartDate as string);
      
      if (!deleted) {
        return res.status(404).json({ message: "Habit not found in this week" });
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting habit from week:", error);
      res.status(500).json({ message: "Failed to delete habit from week" });
    }
  });

  // Get habit completions for a week
  app.get("/api/pods/:podId/members/:memberId/habit-completions", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const memberId = req.params.memberId;
      const userId = req.user.claims.sub;
      const { startDate, endDate } = req.query;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      
      // For habit completions, we need all habits regardless of week, so we'll fetch from current week
      // TODO: This may need to be refactored to handle completions across multiple weeks
      const currentWeekStart = new Date(startDate as string).toISOString().split('T')[0];
      const habits = await storage.getHabitsForWeek(memberId, currentWeekStart);
      const habitIds = habits.map((h: any) => h.id);
      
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
      console.error("Error toggling habit completion:", error);
      res.status(500).json({ message: "Failed to toggle habit completion" });
    }
  });

  // Get daily notes for a week
  app.get("/api/pods/:podId/members/:memberId/daily-notes", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const memberId = req.params.memberId;
      const userId = req.user.claims.sub;
      const { startDate, endDate } = req.query;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "startDate and endDate are required" });
      }
      
      const notes = await storage.getDailyNotesForWeek(
        memberId,
        startDate as string, 
        endDate as string
      );
      
      res.json(notes);
    } catch (error) {
      console.error("Error fetching daily notes:", error);
      res.status(500).json({ message: "Failed to fetch daily notes" });
    }
  });

  // Update daily notes
  app.post("/api/daily-notes", isAuthenticated, async (req: any, res) => {
    try {
      const notesData = insertDailyNotesSchema.parse(req.body);
      const notes = await storage.upsertDailyNotes(notesData);
      res.json(notes);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Error updating daily notes:", error);
      res.status(500).json({ message: "Failed to update daily notes" });
    }
  });

  // Get weekly notes
  app.get("/api/pods/:podId/members/:memberId/weekly-notes/:weekStartDate", isAuthenticated, async (req: any, res) => {
    try {
      const { podId, memberId, weekStartDate } = req.params;
      const userId = req.user.claims.sub;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const weeklyNotes = await storage.getWeeklyNotes(memberId, weekStartDate);
      res.json(weeklyNotes || {
        lastWeeksCommitments: "",
        nextWeeksCommitments: "",
        struggledHabits: "",
        workedHabits: ""
      });
    } catch (error) {
      console.error("Error fetching weekly notes:", error);
      res.status(500).json({ message: "Failed to fetch weekly notes" });
    }
  });

  // Update weekly notes
  app.post("/api/weekly-notes", isAuthenticated, async (req: any, res) => {
    try {
      const weeklyNotesData = insertWeeklyNotesSchema.parse(req.body);
      const weeklyNotes = await storage.upsertWeeklyNotes(weeklyNotesData);
      res.json(weeklyNotes);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Error updating weekly notes:", error);
      res.status(500).json({ message: "Failed to update weekly notes" });
    }
  });

  // Export data for ChatGPT analysis
  app.get("/api/export", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { startDate, endDate, podId, memberId } = req.query;
      
      if (!startDate || !endDate || !podId || !memberId) {
        return res.status(400).json({ message: "startDate, endDate, podId, and memberId are required" });
      }
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId as string);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Get habits and completions for export (for current week)
      const currentWeekStart = new Date(startDate as string).toISOString().split('T')[0];
      const habits = await storage.getHabitsForWeek(memberId as string, currentWeekStart);
      const habitIds = habits.map((h: any) => h.id);
      const completions = await storage.getHabitCompletionsForWeek(
        habitIds, 
        startDate as string, 
        endDate as string
      );
      const notes = await storage.getDailyNotesForWeek(
        memberId as string,
        startDate as string, 
        endDate as string
      );
      
      // Calculate date range for week display
      const startDateObj = new Date(startDate as string);
      const endDateObj = new Date(endDate as string);
      const weekTitle = `${startDateObj.toLocaleDateString()} - ${endDateObj.toLocaleDateString()}`;
      
      // Calculate total possible completions (7 days * number of habits)
      const daysInRange = Math.ceil((endDateObj.getTime() - startDateObj.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      const totalPossible = habits.length * daysInRange;
      
      // Calculate summary statistics using same method as main weekly progress
      const totalCompletions = completions.filter(c => c.completed).length;
      const totalTarget = habits.reduce((sum: number, habit: any) => sum + (habit.weeklyTarget || 7), 0);
      const overallCompletionRate = totalTarget > 0 ? Math.min(100, Math.round((totalCompletions / totalTarget) * 100)) : 0;
      
      const exportData = {
        week: weekTitle,
        dateRange: { start: startDate, end: endDate },
        habits: habits.map((habit: any) => {
          const habitCompletions = completions.filter(c => c.habitId === habit.id && c.completed).length;
          const completionRate = daysInRange > 0 ? Math.min(100, Math.round((habitCompletions / daysInRange) * 100)) : 0;
          return {
            name: habit.name,
            weeklyTarget: habit.weeklyTarget || 7,
            completions: habitCompletions,
            completedDays: habitCompletions,
            totalDays: daysInRange,
            completionRate: completionRate
          };
        }),
        completions,
        dailyNotes: notes,
        summary: {
          totalHabits: habits.length,
          totalCompletions,
          totalTarget, // This is the correct max count (sum of weekly targets)
          overallCompletionRate
        }
      };
      
      res.json(exportData);
    } catch (error) {
      console.error("Error exporting data:", error);
      res.status(500).json({ message: "Failed to export data" });
    }
  });

  // Quarterly goals routes
  app.get("/api/pods/:podId/members/:memberId/goals/:quarter", isAuthenticated, async (req: any, res) => {
    try {
      const { podId, memberId, quarter } = req.params;
      const userId = req.user.claims.sub;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const goals = await storage.getQuarterlyGoals(memberId, quarter);
      res.json(goals || { goals: "" });
    } catch (error) {
      console.error("Error fetching quarterly goals:", error);
      res.status(500).json({ message: "Failed to fetch quarterly goals" });
    }
  });

  app.post("/api/quarterly-goals", isAuthenticated, async (req: any, res) => {
    try {
      const goalsData = insertQuarterlyGoalsSchema.parse(req.body);
      const goals = await storage.upsertQuarterlyGoals(goalsData);
      res.json(goals);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Error updating quarterly goals:", error);
      res.status(500).json({ message: "Failed to update quarterly goals" });
    }
  });

  // Yearly goals routes
  app.get("/api/pods/:podId/members/:memberId/yearly-goals/:year", isAuthenticated, async (req: any, res) => {
    try {
      const { podId, memberId, year } = req.params;
      const userId = req.user.claims.sub;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const goals = await storage.getYearlyGoals(memberId, year);
      res.json(goals || { goals: "" });
    } catch (error) {
      console.error("Error fetching yearly goals:", error);
      res.status(500).json({ message: "Failed to fetch yearly goals" });
    }
  });

  app.post("/api/yearly-goals", isAuthenticated, async (req: any, res) => {
    try {
      const goalsData = insertYearlyGoalsSchema.parse(req.body);
      const goals = await storage.upsertYearlyGoals(goalsData);
      res.json(goals);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: "Invalid request data", errors: error.errors });
      }
      console.error("Error updating yearly goals:", error);
      res.status(500).json({ message: "Failed to update yearly goals" });
    }
  });

  // Pod timer routes
  app.get("/api/pods/:podId/timer", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const userId = req.user.claims.sub;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const timerSession = await storage.getPodTimerSession(podId);
      res.json(timerSession);
    } catch (error) {
      console.error("Error fetching pod timer:", error);
      res.status(500).json({ message: "Failed to fetch pod timer" });
    }
  });

  app.post("/api/pods/:podId/timer/start", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const userId = req.user.claims.sub;
      const { durationMinutes } = req.body;
      
      // Validate duration (default to 60 if not provided)
      const totalDuration = durationMinutes && durationMinutes >= 5 && durationMinutes <= 300 ? durationMinutes : 60;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Get pod members to calculate time per member
      const podMembers = await storage.getPodMembers(podId);
      const timePerMember = Math.floor(totalDuration / podMembers.length);
      
      // Create or update timer session
      let timerSession = await storage.getPodTimerSession(podId);
      const startTime = new Date();
      
      if (timerSession) {
        // If resuming from pause, use remaining seconds; if new start, use full time
        const remainingSeconds = timerSession.status === 'paused' 
          ? timerSession.remainingSeconds 
          : timePerMember * 60;
          
        timerSession = await storage.updatePodTimerSession(podId, {
          currentMemberId: userMember.id, // Use current user as default
          timePerMemberMinutes: timePerMember,
          remainingSeconds,
          status: 'running',
          startedAt: startTime,
        });
      } else {
        timerSession = await storage.createPodTimerSession({
          podId,
          currentMemberId: userMember.id, // Use current user as default
          totalDurationMinutes: totalDuration,
          timePerMemberMinutes: timePerMember,
          remainingSeconds: timePerMember * 60,
          status: 'running',
          startedAt: startTime,
        });
      }
      
      res.json(timerSession);
    } catch (error) {
      console.error("Error starting pod timer:", error);
      res.status(500).json({ message: "Failed to start pod timer" });
    }
  });

  app.post("/api/pods/:podId/timer/pause", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const userId = req.user.claims.sub;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Get current timer to calculate remaining time
      const currentTimer = await storage.getPodTimerSession(podId);
      let remainingSeconds = 0;
      
      if (currentTimer && currentTimer.status === 'running' && currentTimer.startedAt) {
        const now = new Date();
        const elapsedSeconds = Math.floor((now.getTime() - currentTimer.startedAt.getTime()) / 1000);
        const totalTimeSeconds = currentTimer.timePerMemberMinutes * 60;
        remainingSeconds = Math.max(0, totalTimeSeconds - elapsedSeconds);
      }
      
      const timerSession = await storage.updatePodTimerSession(podId, {
        status: 'paused',
        remainingSeconds,
      });
      
      res.json(timerSession);
    } catch (error) {
      console.error("Error pausing pod timer:", error);
      res.status(500).json({ message: "Failed to pause pod timer" });
    }
  });

  app.post("/api/pods/:podId/timer/stop", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const userId = req.user.claims.sub;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const timerSession = await storage.updatePodTimerSession(podId, {
        status: 'stopped',
        remainingSeconds: 0,
      });
      
      res.json(timerSession);
    } catch (error) {
      console.error("Error stopping pod timer:", error);
      res.status(500).json({ message: "Failed to stop pod timer" });
    }
  });

  // Weekly attendance routes
  
  // Get weekly attendance for pod members
  app.get("/api/pods/:podId/attendance", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const userId = req.user.claims.sub;
      const { startDate, endDate } = req.query;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Get all pod members
      const podMembers = await storage.getPodMembers(podId);
      const memberIds = podMembers.map(m => m.id);
      
      // Get attendance for the date range
      const attendance = await storage.getWeeklyAttendanceForRange(
        memberIds, 
        startDate as string, 
        endDate as string
      );
      
      res.json(attendance);
    } catch (error) {
      console.error("Error fetching weekly attendance:", error);
      res.status(500).json({ message: "Failed to fetch weekly attendance" });
    }
  });
  
  // Update weekly attendance for a pod member
  app.post("/api/pods/:podId/members/:memberId/attendance", isAuthenticated, async (req: any, res) => {
    try {
      const podId = req.params.podId;
      const memberId = req.params.memberId;
      const userId = req.user.claims.sub;
      
      // Verify user is member of this pod
      const userMember = await storage.getCurrentPodMember(userId, podId);
      if (!userMember) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Validate request body
      const attendanceData = insertWeeklyAttendanceSchema.parse(req.body);
      
      // Ensure the member ID matches the route parameter
      if (attendanceData.podMemberId !== memberId) {
        return res.status(400).json({ message: "Member ID mismatch" });
      }
      
      const attendance = await storage.upsertWeeklyAttendance(attendanceData);
      res.json(attendance);
    } catch (error) {
      console.error("Error updating weekly attendance:", error);
      res.status(500).json({ message: "Failed to update weekly attendance" });
    }
  });

  // Admin routes
  app.get("/api/admin/pods", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Check if user is admin
      const isAdmin = await storage.isUserAdmin(userId);
      if (!isAdmin) {
        return res.status(403).json({ message: "Admin access required" });
      }
      
      const allPods = await storage.getAllPods();
      res.json(allPods);
    } catch (error) {
      console.error("Error fetching all pods for admin:", error);
      res.status(500).json({ message: "Failed to fetch all pods" });
    }
  });

  // Get all users (admin only)
  app.get("/api/admin/users", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Check if user is admin
      const isAdmin = await storage.isUserAdmin(userId);
      if (!isAdmin) {
        return res.status(403).json({ message: "Admin access required" });
      }
      
      const allUsers = await storage.getAllUsers();
      res.json(allUsers);
    } catch (error) {
      console.error("Error fetching all users for admin:", error);
      res.status(500).json({ message: "Failed to fetch all users" });
    }
  });

  // Create new user (admin only)
  app.post("/api/admin/users", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      
      // Check if user is admin
      const isAdmin = await storage.isUserAdmin(userId);
      if (!isAdmin) {
        return res.status(403).json({ message: "Admin access required" });
      }
      
      const { email, firstName, lastName, displayName } = req.body;
      
      if (!email || !firstName || !lastName || !displayName) {
        return res.status(400).json({ message: "All fields are required: email, firstName, lastName, displayName" });
      }
      
      // Check if user with this email already exists
      const existingUser = await storage.getUserByEmail(email);
      if (existingUser) {
        return res.status(400).json({ message: "User with this email already exists" });
      }
      
      // Create new user with a generated ID
      const newUser = await storage.createUser({
        email,
        firstName,
        lastName,
      });
      
      // Add user to their default pod with the specified display name
      await storage.updateDefaultPodDisplayName(newUser.id, displayName);
      
      res.json(newUser);
    } catch (error) {
      console.error("Error creating new user:", error);
      res.status(500).json({ message: "Failed to create new user" });
    }
  });

  // Get pod members (admin or pod owner only)
  app.get("/api/admin/pods/:podId/members", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const podId = req.params.podId;
      
      // Check if user can modify this pod (admin or pod owner)
      const canModify = await storage.canUserModifyPod(userId, podId);
      if (!canModify) {
        return res.status(403).json({ message: "Only pod owners and admins can view members" });
      }
      
      const members = await storage.getPodMembersWithUserInfo(podId);
      res.json(members);
    } catch (error) {
      console.error("Error fetching pod members:", error);
      res.status(500).json({ message: "Failed to fetch pod members" });
    }
  });

  // Add user to pod (admin or pod owner only)
  app.post("/api/admin/pods/:podId/members", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const podId = req.params.podId;
      
      // Check if user can modify this pod (admin or pod owner)
      const canModify = await storage.canUserModifyPod(userId, podId);
      if (!canModify) {
        return res.status(403).json({ message: "Only pod owners and admins can add members" });
      }
      
      const { userIdToAdd, displayName } = req.body;
      
      if (!userIdToAdd || !displayName) {
        return res.status(400).json({ message: "User ID and display name are required" });
      }
      
      // Check if user is already in pod
      const existingMember = await storage.getCurrentPodMember(userIdToAdd, podId);
      if (existingMember) {
        return res.status(400).json({ message: "User is already a member of this pod" });
      }
      
      // Check pod member limit (5 members max)
      const currentMembers = await storage.getPodMembers(podId);
      if (currentMembers.length >= 5) {
        return res.status(400).json({ message: "Pod is at maximum capacity (5 members)" });
      }
      
      const newMember = await storage.addUserToPod(podId, userIdToAdd, displayName);
      res.json(newMember);
    } catch (error) {
      console.error("Error adding user to pod:", error);
      res.status(500).json({ message: "Failed to add user to pod" });
    }
  });

  // Remove user from pod (admin or pod owner only)
  app.delete("/api/admin/pods/:podId/members/:memberId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const podId = req.params.podId;
      const memberId = req.params.memberId;
      
      // Check if user can modify this pod (admin or pod owner)
      const canModify = await storage.canUserModifyPod(userId, podId);
      if (!canModify) {
        return res.status(403).json({ message: "Only pod owners and admins can remove members" });
      }
      
      await storage.removeUserFromPod(memberId);
      res.json({ message: "User removed from pod successfully" });
    } catch (error) {
      console.error("Error removing user from pod:", error);
      res.status(500).json({ message: "Failed to remove user from pod" });
    }
  });

  // Update pod name (admin or pod owner only)
  app.patch("/api/admin/pods/:podId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const podId = req.params.podId;
      const { name } = req.body;
      
      if (!name || !name.trim()) {
        return res.status(400).json({ message: "Pod name is required" });
      }
      
      // Check if user can modify this pod (admin or pod owner)
      const canModify = await storage.canUserModifyPod(userId, podId);
      if (!canModify) {
        return res.status(403).json({ message: "Only pod owners and admins can update pod names" });
      }
      
      const updatedPod = await storage.updatePodName(podId, name.trim());
      res.json(updatedPod);
    } catch (error) {
      console.error("Error updating pod name:", error);
      res.status(500).json({ message: "Failed to update pod name" });
    }
  });

  // Delete pod (admin or pod owner only)
  app.delete("/api/admin/pods/:podId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const podId = req.params.podId;
      
      // Check if user can modify this pod (admin or pod owner)
      const canModify = await storage.canUserModifyPod(userId, podId);
      if (!canModify) {
        return res.status(403).json({ message: "Only pod owners and admins can delete pods" });
      }
      
      await storage.deletePod(podId);
      res.json({ message: "Pod deleted successfully" });
    } catch (error) {
      console.error("Error deleting pod:", error);
      res.status(500).json({ message: "Failed to delete pod" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}