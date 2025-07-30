import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Check, ChevronLeft, ChevronRight, Download, LogOut, Plus, X, Users, Target, Clock, Play, Pause, Square, TrendingUp, UserCheck, CalendarDays, FileText } from "lucide-react";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { isUnauthorizedError } from "@/lib/authUtils";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { 
  formatDate, 
  getWeekDates, 
  getWeekRange, 
  formatWeekTitle, 
  getDayName, 
  getShortDayName, 
  getDateNumber 
} from "@/lib/utils";
import type { Habit, HabitCompletion, DailyNotes, User, UpdateHabit, Pod, PodMember, QuarterlyGoals, PodTimerSession, WeeklyAttendance } from "@shared/schema";

function getQuarterFromDate(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // getMonth() is 0-indexed
  const quarter = Math.ceil(month / 3);
  return `${year}-Q${quarter}`;
}

function getQuarterFromWeek(weekDates: Date[]): string {
  // Take the first date of the week to determine the quarter
  // This handles cases where a week spans two quarters
  return getQuarterFromDate(weekDates[0]);
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function getQuarterWeeks(quarter: string): Date[] {
  const [year, q] = quarter.split('-Q');
  const quarterNum = parseInt(q);
  const startMonth = (quarterNum - 1) * 3;
  
  const quarterStart = new Date(parseInt(year), startMonth, 1);
  const quarterEnd = new Date(parseInt(year), startMonth + 3, 0);
  
  // Get all Monday dates for the quarter
  const weeks: Date[] = [];
  const current = new Date(quarterStart);
  
  // Find first Monday of the quarter
  current.setDate(1);
  while (current.getDay() !== 1) {
    current.setDate(current.getDate() + 1);
  }
  
  // Collect all Mondays until quarter end
  while (current <= quarterEnd) {
    weeks.push(new Date(current));
    current.setDate(current.getDate() + 7);
  }
  
  return weeks;
}

export default function HabitTracker() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedPodId, setSelectedPodId] = useState<string>("");
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [selectedChartMembers, setSelectedChartMembers] = useState<string[]>([]);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const { toast } = useToast();
  const { user, isAuthenticated, isLoading } = useAuth();
  
  // Redirect to login if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      toast({
        title: "Unauthorized",
        description: "You are logged out. Logging in again...",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/api/login";
      }, 500);
      return;
    }
  }, [isAuthenticated, isLoading, toast]);

  const weekDates = getWeekDates(currentDate);
  const weekRange = getWeekRange(currentDate);
  const currentQuarter = getQuarterFromWeek(weekDates);
  
  // Get Monday of current week for attendance tracking
  const getMonday = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  };
  
  const currentWeekStart = formatDate(getMonday(currentDate));

  // Fetch user's pods
  const { data: pods = [], isLoading: podsLoading } = useQuery<Pod[]>({
    queryKey: ["/api/pods"],
    enabled: isAuthenticated,
  });

  // Fetch pod members for selected pod
  const { data: podMembers = [], isLoading: membersLoading } = useQuery<PodMember[]>({
    queryKey: ["/api/pods", selectedPodId, "members"],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/members`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId,
  });

  // Fetch habits for selected member
  const { data: habits = [], isLoading: habitsLoading } = useQuery<Habit[]>({
    queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits"],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/members/${selectedMemberId}/habits`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId && !!selectedMemberId,
  });

  // Get quarter date range for fetching completions
  const quarterWeeks = getQuarterWeeks(currentQuarter);
  const quarterStart = quarterWeeks.length > 0 ? quarterWeeks[0] : new Date();
  const quarterEnd = quarterWeeks.length > 0 ? 
    new Date(quarterWeeks[quarterWeeks.length - 1].getTime() + 6 * 24 * 60 * 60 * 1000) : new Date();
  
  // Fetch habit completions for selected chart members for the entire quarter (for progress chart)
  const { data: allMembersQuarterData = [], isLoading: quarterCompletionsLoading } = useQuery<any[]>({
    queryKey: ["/api/pods", selectedPodId, "quarter-progress", currentQuarter, selectedChartMembers],
    queryFn: async () => {
      if (!podMembers.length || selectedChartMembers.length === 0) return [];
      
      const startDate = quarterStart.toISOString().split('T')[0];
      const endDate = quarterEnd.toISOString().split('T')[0];
      
      // Fetch data only for selected chart members
      const selectedMembers = podMembers.filter(member => selectedChartMembers.includes(member.id));
      const memberDataPromises = selectedMembers.map(async (member) => {
        const [habitsResponse, completionsResponse] = await Promise.all([
          fetch(`/api/pods/${selectedPodId}/members/${member.id}/habits`, {
            credentials: 'include'
          }),
          fetch(`/api/pods/${selectedPodId}/members/${member.id}/habit-completions?startDate=${startDate}&endDate=${endDate}`, {
            credentials: 'include'
          })
        ]);
        
        if (!habitsResponse.ok || !completionsResponse.ok) {
          throw new Error('Failed to fetch member data');
        }
        
        const habits = await habitsResponse.json();
        const completions = await completionsResponse.json();
        
        return {
          member,
          habits,
          completions
        };
      });
      
      return await Promise.all(memberDataPromises);
    },
    enabled: isAuthenticated && !!selectedPodId && podMembers.length > 0 && selectedChartMembers.length > 0,
  });

  // Fetch habit completions for the current week (for weekly view)
  const { data: completions = [], isLoading: completionsLoading } = useQuery<HabitCompletion[]>({
    queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habit-completions", weekRange.start, weekRange.end],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/members/${selectedMemberId}/habit-completions?startDate=${weekRange.start}&endDate=${weekRange.end}`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId && !!selectedMemberId,
  });

  // Fetch daily notes for the week
  const { data: notes = [], isLoading: notesLoading } = useQuery<DailyNotes[]>({
    queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "daily-notes", weekRange.start, weekRange.end],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/members/${selectedMemberId}/daily-notes?startDate=${weekRange.start}&endDate=${weekRange.end}`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId && !!selectedMemberId,
  });

  // Fetch quarterly goals for the selected member
  const { data: quarterlyGoals } = useQuery<QuarterlyGoals>({
    queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "goals", currentQuarter],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/members/${selectedMemberId}/goals/${currentQuarter}`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId && !!selectedMemberId,
  });

  // Fetch pod timer session
  const { data: timerSession } = useQuery<PodTimerSession>({
    queryKey: ["/api/pods", selectedPodId, "timer"],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/timer`, {
        credentials: 'include'
      });
      if (!response.ok) {
        if (response.status === 404) return null; // No timer session yet
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId,
    refetchInterval: 1000, // Always poll every second to show live countdown
  });

  // Fetch weekly attendance for pod members (current week only)
  const { data: weeklyAttendance = [], isLoading: attendanceLoading } = useQuery<WeeklyAttendance[]>({
    queryKey: ["/api/pods", selectedPodId, "attendance", currentWeekStart],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/attendance?startDate=${currentWeekStart}&endDate=${currentWeekStart}`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId,
  });

  // Fetch quarterly attendance data for the chart
  const { data: quarterlyAttendanceData = [], isLoading: quarterlyAttendanceLoading } = useQuery<WeeklyAttendance[]>({
    queryKey: ["/api/pods", selectedPodId, "quarterly-attendance", currentQuarter],
    queryFn: async () => {
      if (!podMembers.length) return [];
      
      const startDate = quarterStart.toISOString().split('T')[0];
      const endDate = quarterEnd.toISOString().split('T')[0];
      
      const response = await fetch(`/api/pods/${selectedPodId}/attendance?startDate=${startDate}&endDate=${endDate}`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId && podMembers.length > 0,
  });

  // Auto-select first pod and current user as default member
  useEffect(() => {
    if (pods.length > 0 && !selectedPodId) {
      setSelectedPodId(pods[0].id);
    }
  }, [pods, selectedPodId]);

  // Reset member selection when pod changes
  useEffect(() => {
    if (selectedPodId) {
      setSelectedMemberId("");
    }
  }, [selectedPodId]);

  useEffect(() => {
    if (podMembers.length > 0 && !selectedMemberId && user) {
      // Find current user in pod members or select first member
      const currentUserMember = podMembers.find(member => member.userId === user.id);
      const selectedId = currentUserMember?.id || podMembers[0].id;
      setSelectedMemberId(selectedId);
      
      // Default chart to show only current user
      if (selectedChartMembers.length === 0) {
        setSelectedChartMembers([selectedId]);
      }
    }
  }, [podMembers, selectedMemberId, user, selectedChartMembers.length]);

  // Update habit mutation
  const updateHabitMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: UpdateHabit }) => {
      const response = await apiRequest("PATCH", `/api/habits/${id}`, updates);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits"] });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to update habit",
        variant: "destructive",
      });
    },
  });

  // Create habit mutation
  const createHabitMutation = useMutation({
    mutationFn: async ({ name, weeklyTarget }: { name: string; weeklyTarget: number }) => {
      const response = await apiRequest("POST", `/api/pods/${selectedPodId}/members/${selectedMemberId}/habits`, { name, weeklyTarget });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits"] });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to create habit",
        variant: "destructive",
      });
    },
  });

  // Delete habit mutation
  const deleteHabitMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await apiRequest("DELETE", `/api/habits/${id}`, {});
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits"] });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to delete habit",
        variant: "destructive",
      });
    },
  });

  // Toggle habit completion mutation
  const toggleHabitMutation = useMutation({
    mutationFn: async ({ habitId, date, completed }: { habitId: number; date: string; completed: boolean }) => {
      const response = await apiRequest("POST", "/api/habit-completions", {
        habitId,
        date,
        completed,
      });
      return response.json();
    },
    onMutate: async ({ habitId, date, completed }) => {
      // Cancel outgoing refetches
      const queryKey = ["/api/pods", selectedPodId, "members", selectedMemberId, "habit-completions", weekRange.start, weekRange.end];
      await queryClient.cancelQueries({ queryKey });
      
      // Snapshot the previous value
      const previousCompletions = queryClient.getQueryData(queryKey);
      
      // Optimistically update to the new value
      queryClient.setQueryData(queryKey, (old: HabitCompletion[] = []) => {
        const existingIndex = old.findIndex(c => c.habitId === habitId && c.date === date);
        if (existingIndex >= 0) {
          // Update existing completion
          const updated = [...old];
          updated[existingIndex] = { ...updated[existingIndex], completed };
          return updated;
        } else {
          // Add new completion
          return [...old, { id: Date.now(), habitId, date, completed }];
        }
      });
      
      return { previousCompletions };
    },
    onError: (err, variables, context) => {
      // If the mutation fails, use the context returned from onMutate to roll back
      const queryKey = ["/api/pods", selectedPodId, "members", selectedMemberId, "habit-completions", weekRange.start, weekRange.end];
      if (context?.previousCompletions) {
        queryClient.setQueryData(queryKey, context.previousCompletions);
      }
      toast({
        title: "Error",
        description: "Failed to update habit completion",
        variant: "destructive",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habit-completions", weekRange.start, weekRange.end] });
    },
  });

  // Save daily notes mutation
  const saveNotesMutation = useMutation({
    mutationFn: async ({ date, notes }: { date: string; notes: string }) => {
      const response = await apiRequest("POST", "/api/daily-notes", {
        date,
        notes,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "daily-notes", weekRange.start, weekRange.end] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save notes",
        variant: "destructive",
      });
    },
  });

  // Export data mutation
  const exportDataMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/export?startDate=${weekRange.start}&endDate=${weekRange.end}&podId=${selectedPodId}&memberId=${selectedMemberId}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Export failed");
      return response.json();
    },
    onSuccess: (data) => {
      const exportText = `
HABIT TRACKER WEEKLY REPORT
Week: ${data.week}

HABIT COMPLETION SUMMARY:
${data.habits.map((habit: any) => 
  `• ${habit.name}: ${habit.completedDays}/${habit.totalDays} days (${habit.completionRate}%)`
).join('\n')}

DAILY NOTES:
${data.dailyNotes.map((note: any) => 
  note.notes ? `${note.date}: ${note.notes}` : ''
).filter(Boolean).join('\n')}

WEEKLY SUMMARY:
• Total Habits: ${data.summary.totalHabits}
• Total Completions: ${data.summary.totalCompletions}/${data.summary.totalPossible}
• Overall Completion Rate: ${data.summary.overallCompletionRate}%

This data is ready for analysis by ChatGPT to provide insights on habit patterns, consistency, and recommendations for improvement.
      `.trim();
      
      // Copy to clipboard
      navigator.clipboard.writeText(exportText).then(() => {
        toast({
          title: "Export Successful",
          description: "Habit data copied to clipboard! You can now paste it into ChatGPT for analysis.",
        });
      }).catch(() => {
        // Fallback: download as file
        const blob = new Blob([exportText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `habit-tracker-${weekRange.start}-to-${weekRange.end}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        
        toast({
          title: "Export Successful",
          description: "Habit data downloaded as file for ChatGPT analysis.",
        });
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to export data",
        variant: "destructive",
      });
    },
  });

  // Update quarterly goals mutation
  const updateGoalsMutation = useMutation({
    mutationFn: async (goals: string) => {
      const response = await apiRequest("POST", "/api/quarterly-goals", {
        podMemberId: selectedMemberId,
        quarter: currentQuarter,
        goals,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "goals", currentQuarter] });
      toast({
        title: "Success",
        description: "Quarterly goals updated successfully",
      });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to update quarterly goals",
        variant: "destructive",
      });
    },
  });

  // Timer mutations
  const startTimerMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/pods/${selectedPodId}/timer/start`, {});
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "timer"] });
      toast({ title: "Timer started successfully" });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized", 
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to start timer",
        variant: "destructive",
      });
    },
  });

  const pauseTimerMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/pods/${selectedPodId}/timer/pause`, {});
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "timer"] });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to pause timer",
        variant: "destructive",
      });
    },
  });

  const stopTimerMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/pods/${selectedPodId}/timer/stop`, {});
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "timer"] });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to stop timer",
        variant: "destructive",
      });
    },
  });

  // Mutation for updating attendance
  const updateAttendanceMutation = useMutation({
    mutationFn: async ({ podMemberId, attended }: { podMemberId: string; attended: boolean }) => {
      const response = await apiRequest("POST", `/api/pods/${selectedPodId}/members/${podMemberId}/attendance`, {
        podMemberId,
        weekStartDate: currentWeekStart,
        attended,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "attendance", currentWeekStart] });
      toast({
        title: "Attendance updated",
        description: "Member attendance has been updated for this week.",
      });
    },
    onError: (error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      console.error("Error updating attendance:", error);
      toast({
        title: "Error updating attendance",
        description: "Failed to update attendance",
        variant: "destructive",
      });
    },
  });

  const handlePreviousWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() - 7);
    setCurrentDate(newDate);
  };

  const handleNextWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + 7);
    setCurrentDate(newDate);
  };

  const handleHabitNameChange = useCallback((habitId: number, name: string) => {
    updateHabitMutation.mutate({ id: habitId, updates: { name } });
  }, [updateHabitMutation]);

  const handleWeeklyTargetChange = useCallback((habitId: number, weeklyTarget: number) => {
    updateHabitMutation.mutate({ id: habitId, updates: { weeklyTarget } });
  }, [updateHabitMutation]);

  const handleAddHabit = () => {
    const name = prompt("Enter habit name:");
    if (name) {
      createHabitMutation.mutate({ name, weeklyTarget: 7 });
    }
  };

  const handleDeleteHabit = (habitId: number) => {
    if (confirm("Are you sure you want to delete this habit?")) {
      deleteHabitMutation.mutate(habitId);
    }
  };

  const handleToggleHabit = (habitId: number, date: string) => {
    const existingCompletion = completions.find(
      c => c.habitId === habitId && c.date === date
    );
    const newCompleted = !existingCompletion?.completed;
    
    toggleHabitMutation.mutate({
      habitId,
      date,
      completed: newCompleted,
    });
  };

  const handleNotesChange = useCallback((date: string, notes: string) => {
    saveNotesMutation.mutate({ date, notes });
  }, [saveNotesMutation]);

  const isHabitCompleted = (habitId: number, date: string): boolean => {
    const completion = completions.find(
      c => c.habitId === habitId && c.date === date
    );
    return completion?.completed || false;
  };

  const getNotesForDate = (date: string): string => {
    const note = notes.find(n => n.date === date);
    return note?.notes || "";
  };

  const calculateStats = () => {
    const habitStats = habits.map(habit => {
      const habitCompletions = completions.filter(c => c.habitId === habit.id && c.completed);
      const completed = habitCompletions.length;
      const target = habit.weeklyTarget || 7;
      const percentage = target > 0 ? Math.round((completed / target) * 100) : 0;
      return {
        id: habit.id,
        name: habit.name,
        completed,
        target,
        percentage
      };
    });

    const totalCompleted = completions.filter(c => c.completed).length;
    const totalTarget = habits.reduce((sum, habit) => sum + (habit.weeklyTarget || 7), 0);
    const overallPercentage = totalTarget > 0 ? Math.round((totalCompleted / totalTarget) * 100) : 0;
    
    // Calculate streak (simplified - consecutive days with at least one habit completed)
    let streak = 0;
    for (let i = weekDates.length - 1; i >= 0; i--) {
      const date = formatDate(weekDates[i]);
      const dayCompletions = completions.filter(c => c.date === date && c.completed);
      if (dayCompletions.length > 0) {
        streak++;
      } else {
        break;
      }
    }
    
    return {
      habitStats,
      totalCompleted,
      totalTarget,
      overallPercentage,
      streak
    };
  };

  const stats = calculateStats();

  if (habitsLoading || completionsLoading || notesLoading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="max-w-6xl mx-auto p-4">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded mb-4"></div>
            <div className="h-64 bg-gray-200 rounded mb-4"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {[...Array(7)].map((_, i) => (
                <div key={i} className="h-32 bg-gray-200 rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                <Check className="text-white w-4 h-4" />
              </div>
              <h1 className="text-xl font-semibold text-slate-900">HabitFlow</h1>
            </div>
            
            <div className="flex items-center space-x-4">
              {user && (
                <div className="flex items-center space-x-3">
                  {user.profileImageUrl && (
                    <img 
                      src={user.profileImageUrl} 
                      alt="Profile" 
                      className="w-8 h-8 rounded-full object-cover"
                    />
                  )}
                  <span className="text-sm text-slate-600">
                    {user.firstName || user.email}
                  </span>
                </div>
              )}
              
              <Button 
                onClick={() => exportDataMutation.mutate()}
                disabled={exportDataMutation.isPending}
                variant="outline"
                className="text-sm flex items-center space-x-2"
              >
                <Download className="w-4 h-4" />
                <span>Export for ChatGPT</span>
              </Button>
              
              <Button 
                onClick={() => window.location.href = '/api/logout'}
                variant="ghost"
                size="sm"
                className="text-slate-600 hover:text-slate-900"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Pod and Member Selection */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center space-x-6">
            <div className="flex items-center space-x-2">
              <Users className="w-4 h-4 text-slate-600" />
              <span className="text-sm font-medium text-slate-700">Pod:</span>
              <select 
                value={selectedPodId} 
                onChange={(e) => setSelectedPodId(e.target.value)}
                className="text-sm bg-white border border-slate-300 rounded px-2 py-1"
              >
                {pods.map(pod => (
                  <option key={pod.id} value={pod.id}>{pod.name}</option>
                ))}
              </select>
            </div>
            
            {podMembers.length > 0 && (
              <div className="flex items-center space-x-2">
                <span className="text-sm font-medium text-slate-700">User:</span>
                <select 
                  value={selectedMemberId} 
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="text-sm bg-white border border-slate-300 rounded px-2 py-1"
                >
                  {podMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.userId === user?.id ? "You" : member.displayName || `User ${member.id.slice(-4)}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content wrapper to fix adjacent JSX elements */}
      <>
        {/* Pod Timer and Attendance Section */}
        {selectedMemberId && (
        <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 py-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Pod Timer */}
              <Card className="bg-white/80 backdrop-blur-sm">
                <CardContent className="p-4">
                  <div className="flex items-center space-x-2 mb-3">
                    <Clock className="w-5 h-5 text-blue-600" />
                    <h3 className="font-semibold text-slate-900">
                      Pod Timer
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 mb-3">60 minutes split among {podMembers.length} members</p>
                  
                  <div className="space-y-3">
                    <div className="text-center">
                      {timerSession && timerSession.status !== 'stopped' ? (
                        <div className="space-y-2">
                          <div className="text-lg font-mono font-bold text-slate-900">
                            {formatTime(timerSession.currentMemberRemainingTime)}
                          </div>
                          <div className="text-sm text-slate-600">
                            Current: {podMembers.find(m => m.id === timerSession.currentMemberId)?.displayName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {Math.floor(timerSession.timePerMember / 60)} min per member
                          </div>
                        </div>
                      ) : (
                        <div className="text-lg font-mono font-bold text-slate-400">
                          {formatTime(Math.floor(3600 / podMembers.length))}
                        </div>
                      )}
                    </div>
                    
                    {(!timerSession || timerSession.status === 'stopped') && (
                      <div className="space-y-2">
                        <label className="text-xs text-slate-600 block">Start with member:</label>
                        <select 
                          value={timerSession?.currentMemberId || podMembers[0]?.id || ''} 
                          onChange={(e) => {
                            // This will be used when starting the timer
                          }}
                          className="w-full text-sm bg-white border border-slate-300 rounded px-2 py-1"
                        >
                          {podMembers.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.displayName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                      
                      <div className="flex items-center space-x-2">
                        {(!timerSession || timerSession.status === 'stopped') && (
                          <Button
                            size="sm"
                            onClick={() => startTimerMutation.mutate()}
                            disabled={startTimerMutation.isPending}
                            className="flex items-center space-x-1"
                          >
                            <Play className="w-3 h-3" />
                            <span>Start Timer</span>
                          </Button>
                        )}
                        
                        {timerSession?.status === 'running' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => pauseTimerMutation.mutate()}
                              disabled={pauseTimerMutation.isPending}
                            >
                              <Pause className="w-3 h-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => stopTimerMutation.mutate()}
                              disabled={stopTimerMutation.isPending}
                            >
                              <Square className="w-3 h-3" />
                            </Button>
                          </>
                        )}
                        
                        {timerSession?.status === 'paused' && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => startTimerMutation.mutate()}
                              disabled={startTimerMutation.isPending}
                            >
                              <Play className="w-3 h-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => stopTimerMutation.mutate()}
                              disabled={stopTimerMutation.isPending}
                            >
                              <Square className="w-3 h-3" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Weekly Attendance */}
                <Card className="bg-white/80 backdrop-blur-sm">
                  <CardContent className="p-4">
                    <div className="flex items-center space-x-2 mb-3">
                      <UserCheck className="w-5 h-5 text-blue-600" />
                      <h3 className="font-semibold text-slate-900">
                        Weekly Attendance
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 mb-3">Mark sync meeting attendance</p>
                    
                    <div className="space-y-2">
                      {podMembers.map((member) => {
                        const memberAttendance = weeklyAttendance.find(
                          a => a.podMemberId === member.id && a.weekStartDate === currentWeekStart
                        );
                        const isAttended = memberAttendance?.attended || false;
                        
                        return (
                          <div key={member.id} className="flex items-center justify-between p-2 border border-slate-200 rounded text-sm">
                            <div className="flex items-center space-x-2">
                              <div className="w-6 h-6 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center text-white text-xs font-medium">
                                {member.displayName.charAt(0).toUpperCase()}
                              </div>
                              <span className="font-medium text-slate-900 truncate">
                                {member.displayName}
                              </span>
                            </div>
                            
                            <Button
                              size="sm"
                              variant={isAttended ? "default" : "outline"}
                              onClick={() => updateAttendanceMutation.mutate({
                                podMemberId: member.id,
                                attended: !isAttended
                              })}
                              disabled={updateAttendanceMutation.isPending}
                              className={`h-6 px-2 text-xs ${isAttended ? 'bg-green-600 hover:bg-green-700' : ''}`}
                            >
                              {isAttended ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <span>✓</span>
                              )}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                    
                    {weeklyAttendance.length > 0 && (
                      <div className="mt-3 p-2 bg-slate-50 rounded text-xs text-slate-600">
                        {weeklyAttendance.filter(a => a.attended).length}/{podMembers.length} present
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>
        )}

        <main className="max-w-6xl mx-auto px-4 py-8">
          {/* Week Navigation */}
          <div className="mb-4">
          <div className="flex items-center justify-between py-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={handlePreviousWeek}
              className="flex items-center space-x-1 text-slate-600 hover:text-slate-900"
            >
              <ChevronLeft className="w-3 h-3" />
              <span className="text-xs">Previous</span>
            </Button>
            
            <h2 className="text-md font-semibold text-slate-900">
              {formatWeekTitle(currentDate)}
            </h2>
            
            <Button
              variant="ghost"
              size="sm"
              onClick={handleNextWeek}
              className="flex items-center space-x-1 text-slate-600 hover:text-slate-900"
            >
              <span className="text-xs">Next</span>
              <ChevronRight className="w-3 h-3" />
            </Button>
          </div>
        </div>

        {/* Quarterly Goals Section */}
        {selectedMemberId && (
          <Card className="mb-4">
            <CardContent className="p-4">
              <div className="flex items-center space-x-2 mb-3">
                <Target className="w-4 h-4 text-indigo-600" />
                <h3 className="font-semibold text-slate-900 text-sm">
                  {currentQuarter} Goals - {podMembers.find(m => m.id === selectedMemberId)?.displayName}
                </h3>
              </div>
              <Textarea
                value={quarterlyGoals?.goals || ''}
                onChange={(e) => updateGoalsMutation.mutate(e.target.value)}
                placeholder="Enter your quarterly goals and aspirations..."
                className="min-h-16 text-sm"
                disabled={updateGoalsMutation.isPending}
              />
              {updateGoalsMutation.isPending && (
                <div className="text-xs text-slate-500 mt-1">Saving...</div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Weekly Summary */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-900">Weekly Progress</h3>
              <div className="text-sm text-slate-600">
                {stats.totalCompleted}/{stats.totalTarget} completed ({stats.overallPercentage}%)
              </div>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-3">
              <div 
                className="bg-gradient-to-r from-emerald-500 to-green-600 h-3 rounded-full transition-all duration-300"
                style={{ width: `${stats.overallPercentage}%` }}
              />
            </div>
          </CardContent>
        </Card>

        {/* Habit Tracker Grid */}
        <Card className="overflow-hidden mb-8">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-900">Habit Tracker</h3>
              <Button
                onClick={handleAddHabit}
                size="sm"
                className="flex items-center space-x-2"
              >
                <Plus className="w-4 h-4" />
                <span>Add Habit</span>
              </Button>
            </div>
            
            <div className="overflow-x-auto">
              <div className="grid gap-2 min-w-[900px]" style={{ gridTemplateColumns: "2fr 80px repeat(7, 1fr) 120px" }}>
                {/* Header Row */}
                <div className="font-medium text-slate-700 text-sm p-2">Habit</div>
                <div className="font-medium text-slate-700 text-sm text-center p-2">Target</div>
                {weekDates.map((date) => (
                  <div key={date.toISOString()} className="text-center p-2">
                    <div className="text-xs text-slate-500 font-medium">
                      {getShortDayName(date)}
                    </div>
                    <div className="text-sm font-semibold text-slate-700">
                      {getDateNumber(date)}
                    </div>
                  </div>
                ))}
                <div className="font-medium text-slate-700 text-sm text-center p-2">Progress</div>

                {/* Habit Rows */}
                {habits.map((habit) => {
                  const habitStat = stats.habitStats?.find(s => s.id === habit.id);
                  return (
                    <div key={habit.id} className="contents">
                      {/* Habit Name Cell */}
                      <div className="flex items-center space-x-2 p-2 bg-slate-50 rounded">
                        <Input
                          value={habit.name}
                          onChange={(e) => handleHabitNameChange(habit.id, e.target.value)}
                          className="border-none shadow-none p-1 font-medium text-slate-800 bg-transparent focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-0 min-w-0"
                          onKeyPress={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            }
                          }}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteHabit(habit.id)}
                          className="h-6 w-6 p-0 text-slate-400 hover:text-red-500"
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>

                      {/* Weekly Target Cell */}
                      <div className="flex justify-center p-2 bg-slate-50 rounded">
                        <Input
                          type="number"
                          value={habit.weeklyTarget || 7}
                          onChange={(e) => handleHabitTargetChange(habit.id, parseInt(e.target.value) || 7)}
                          className="border-none shadow-none p-1 text-center w-12 bg-transparent text-slate-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-0"
                          min="1"
                          max="7"
                        />
                      </div>

                      {/* Completion Cells for Each Day */}
                      {weekDates.map((date) => {
                        const dateStr = formatDate(date);
                        const completion = completions.find(c => c.habitId === habit.id && c.date === dateStr);
                        const isCompleted = completion?.completed || false;
                        
                        return (
                          <div key={`${habit.id}-${dateStr}`} className="flex justify-center p-2">
                            <Button
                              variant={isCompleted ? "default" : "outline"}
                              size="sm"
                              onClick={() => handleToggleCompletion(habit.id, date)}
                              className={`h-8 w-8 p-0 rounded ${
                                isCompleted 
                                  ? 'bg-green-600 hover:bg-green-700 text-white' 
                                  : 'border-slate-300 hover:border-green-500 hover:bg-green-50'
                              }`}
                            >
                              {isCompleted && <Check className="w-4 h-4" />}
                            </Button>
                          </div>
                        );
                      })}

                      {/* Progress Cell */}
                      <div className="flex justify-center p-2 bg-slate-50 rounded">
                        <div className="text-center">
                          <div className="text-sm font-medium text-slate-900">
                            {habitStat?.completed || 0}/{habitStat?.target || 7}
                          </div>
                          <div className="text-xs text-slate-500">
                            {habitStat?.percentage || 0}%
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            
            <div className="mt-6 pt-4 border-t border-slate-200">
              <div className="text-center">
                <div className="text-2xl font-bold text-emerald-500 mb-1">
                  {stats.overallPercentage}%
                </div>
                <div className="text-sm text-slate-600">
                  Overall Weekly Progress ({stats.totalCompleted}/{stats.totalTarget})
                </div>
              </div>
            </div>
          </CardContent>
          </Card>
        </main>
      </>
    </div>
  );
}
