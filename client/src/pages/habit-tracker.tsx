import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Check, ChevronLeft, ChevronRight, Download, LogOut } from "lucide-react";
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
import type { Habit, HabitCompletion, DailyNotes, User } from "@shared/schema";

export default function HabitTracker() {
  const [currentDate, setCurrentDate] = useState(new Date());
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
  
  // Fetch habits
  const { data: habits = [], isLoading: habitsLoading } = useQuery<Habit[]>({
    queryKey: ["/api/habits"],
    enabled: isAuthenticated,
  });

  // Fetch habit completions for current week
  const { data: completions = [], isLoading: completionsLoading } = useQuery<HabitCompletion[]>({
    queryKey: ["/api/habit-completions", weekRange.start, weekRange.end],
    queryFn: async () => {
      const response = await fetch(`/api/habit-completions?startDate=${weekRange.start}&endDate=${weekRange.end}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch completions");
      return response.json();
    },
    enabled: isAuthenticated,
  });

  // Fetch daily notes for current week
  const { data: notes = [], isLoading: notesLoading } = useQuery<DailyNotes[]>({
    queryKey: ["/api/daily-notes", weekRange.start, weekRange.end],
    queryFn: async () => {
      const response = await fetch(`/api/daily-notes?startDate=${weekRange.start}&endDate=${weekRange.end}`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch notes");
      return response.json();
    },
    enabled: isAuthenticated,
  });

  // Update habit name mutation
  const updateHabitMutation = useMutation({
    mutationFn: async ({ id, name }: { id: number; name: string }) => {
      const response = await apiRequest("PATCH", `/api/habits/${id}`, { name });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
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
        description: "Failed to update habit name",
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
      await queryClient.cancelQueries({ queryKey: ["/api/habit-completions", weekRange.start, weekRange.end] });
      
      // Snapshot the previous value
      const previousCompletions = queryClient.getQueryData(["/api/habit-completions", weekRange.start, weekRange.end]);
      
      // Optimistically update to the new value
      queryClient.setQueryData(["/api/habit-completions", weekRange.start, weekRange.end], (old: HabitCompletion[] = []) => {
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
      if (context?.previousCompletions) {
        queryClient.setQueryData(["/api/habit-completions", weekRange.start, weekRange.end], context.previousCompletions);
      }
      toast({
        title: "Error",
        description: "Failed to update habit completion",
        variant: "destructive",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habit-completions", weekRange.start, weekRange.end] });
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
      queryClient.invalidateQueries({ queryKey: ["/api/daily-notes", weekRange.start, weekRange.end] });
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
      const response = await fetch(`/api/export?startDate=${weekRange.start}&endDate=${weekRange.end}`, {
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
    updateHabitMutation.mutate({ id: habitId, name });
  }, [updateHabitMutation]);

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
    const totalPossible = habits.length * 7;
    const totalCompleted = completions.filter(c => c.completed).length;
    const completionRate = totalPossible > 0 ? Math.round((totalCompleted / totalPossible) * 100) : 0;
    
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
    
    return { totalCompleted, completionRate, streak };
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
                  {(user as User).profileImageUrl && (
                    <img 
                      src={(user as User).profileImageUrl!} 
                      alt="Profile" 
                      className="w-8 h-8 rounded-full object-cover"
                    />
                  )}
                  <span className="text-sm text-slate-600">
                    {(user as User).firstName || (user as User).email}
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

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Week Navigation */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-6">
              <Button
                variant="ghost"
                onClick={handlePreviousWeek}
                className="flex items-center space-x-2 text-slate-600 hover:text-slate-900"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </Button>
              
              <h2 className="text-lg font-semibold text-slate-900">
                {formatWeekTitle(currentDate)}
              </h2>
              
              <Button
                variant="ghost"
                onClick={handleNextWeek}
                className="flex items-center space-x-2 text-slate-600 hover:text-slate-900"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Habit Tracker Grid */}
        <Card className="overflow-hidden mb-8">
          {/* Header Row */}
          <div className="bg-slate-50 border-b border-slate-200">
            <div className="grid grid-cols-8 gap-0">
              <div className="p-4 font-medium text-slate-700 border-r border-slate-200">
                Habits
              </div>
              {weekDates.map((date, index) => (
                <div key={index} className="p-4 text-center border-r border-slate-200 last:border-r-0">
                  <div className="font-medium text-slate-700 text-sm">
                    {getShortDayName(date)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {getDateNumber(date)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Habit Rows */}
          {habits.map((habit) => (
            <div key={habit.id} className="border-b border-slate-200 last:border-b-0">
              <div className="grid grid-cols-8 gap-0">
                <div className="p-4 border-r border-slate-200 flex items-center">
                  <Input
                    value={habit.name}
                    onChange={(e) => handleHabitNameChange(habit.id, e.target.value)}
                    className="w-full bg-transparent border-none outline-none font-medium text-slate-900 hover:bg-slate-50 rounded px-2 py-1 transition-colors shadow-none focus-visible:ring-0"
                  />
                </div>
                
                {weekDates.map((date, dayIndex) => {
                  const dateStr = formatDate(date);
                  const isCompleted = isHabitCompleted(habit.id, dateStr);
                  
                  return (
                    <div key={dayIndex} className="p-4 flex items-center justify-center border-r border-slate-200 last:border-r-0">
                      <button
                        onClick={() => handleToggleHabit(habit.id, dateStr)}
                        className="cursor-pointer"
                      >
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                          isCompleted 
                            ? 'bg-emerald-500 hover:bg-emerald-600' 
                            : 'border-2 border-slate-300 hover:border-indigo-600'
                        }`}>
                          {isCompleted && <Check className="text-white w-3 h-3" />}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </Card>

        {/* Daily Notes */}
        <div className="mb-8">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Daily Notes</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {weekDates.map((date, index) => {
              const dateStr = formatDate(date);
              const noteText = getNotesForDate(dateStr);
              
              return (
                <Card key={index}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-medium text-slate-900">
                        {getDayName(date)}
                      </h4>
                      <span className="text-xs text-slate-500">
                        {getDateNumber(date)}
                      </span>
                    </div>
                    
                    <Textarea
                      placeholder="Add your notes for today..."
                      value={noteText}
                      onChange={(e) => handleNotesChange(dateStr, e.target.value)}
                      className="w-full h-24 text-sm text-slate-700 placeholder-slate-400 border border-slate-200 rounded-lg resize-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent"
                    />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Weekly Stats */}
        <Card>
          <CardContent className="p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">Weekly Summary</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="text-center">
                <div className="text-2xl font-bold text-emerald-500">
                  {stats.totalCompleted}
                </div>
                <div className="text-sm text-slate-600">Habits Completed</div>
              </div>
              
              <div className="text-center">
                <div className="text-2xl font-bold text-indigo-600">
                  {stats.completionRate}%
                </div>
                <div className="text-sm text-slate-600">Completion Rate</div>
              </div>
              
              <div className="text-center">
                <div className="text-2xl font-bold text-slate-900">
                  {stats.streak}
                </div>
                <div className="text-sm text-slate-600">Day Streak</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
