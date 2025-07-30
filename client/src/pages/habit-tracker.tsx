import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Check, ChevronLeft, ChevronRight, Plus, X, Target, Clock, Play, Pause, Square, TrendingUp, UserCheck, CalendarDays, FileText } from "lucide-react";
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
  const month = date.getMonth() + 1;
  const quarter = Math.ceil(month / 3);
  return `${year}-Q${quarter}`;
}

function getQuarterFromWeek(weekDates: Date[]): string {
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
  
  const weeks: Date[] = [];
  const current = new Date(quarterStart);
  
  current.setDate(1);
  while (current.getDay() !== 1) {
    current.setDate(current.getDate() + 1);
  }
  
  while (current <= quarterEnd) {
    weeks.push(new Date(current));
    current.setDate(current.getDate() + 7);
  }
  
  return weeks;
}

export default function HabitTracker() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedPodId, setSelectedPodId] = useState<string>('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [selectedChartMembers, setSelectedChartMembers] = useState<string[]>([]);

  const weekDates = getWeekDates(currentDate);
  const currentWeekStart = weekDates[0];
  const currentQuarter = getQuarterFromWeek(weekDates);

  // Queries
  const { data: pods = [] } = useQuery({
    queryKey: ['/api/pods'],
  });

  const { data: podMembers = [] } = useQuery({
    queryKey: ['/api/pod-members', selectedPodId],
    enabled: !!selectedPodId,
  });

  const { data: habits = [], isLoading: habitsLoading } = useQuery({
    queryKey: ['/api/habits', selectedMemberId],
    enabled: !!selectedMemberId,
  });

  const { data: completions = [], isLoading: completionsLoading } = useQuery({
    queryKey: ['/api/habit-completions', selectedMemberId, currentWeekStart, weekDates[6]],
    enabled: !!selectedMemberId,
  });

  const { data: notes = [], isLoading: notesLoading } = useQuery({
    queryKey: ['/api/daily-notes', selectedMemberId, currentWeekStart, weekDates[6]],
    enabled: !!selectedMemberId,
  });

  const { data: quarterlyGoals } = useQuery({
    queryKey: ['/api/quarterly-goals', selectedMemberId, currentQuarter],
    enabled: !!selectedMemberId,
  });

  const { data: timerSession } = useQuery({
    queryKey: ['/api/pod-timer', selectedPodId],
    enabled: !!selectedPodId,
    refetchInterval: 1000,
  });

  const { data: weeklyAttendance = [] } = useQuery({
    queryKey: ['/api/weekly-attendance', selectedPodId, currentWeekStart],
    enabled: !!selectedPodId,
  });

  // Set initial selections
  useEffect(() => {
    if (pods.length > 0 && !selectedPodId) {
      setSelectedPodId(pods[0].id);
    }
  }, [pods, selectedPodId]);

  useEffect(() => {
    if (podMembers.length > 0 && !selectedMemberId) {
      setSelectedMemberId(podMembers[0].id);
    }
  }, [podMembers, selectedMemberId]);

  useEffect(() => {
    if (podMembers.length > 0 && selectedChartMembers.length === 0) {
      setSelectedChartMembers(podMembers.map(m => m.id));
    }
  }, [podMembers, selectedChartMembers.length]);

  // Week navigation
  const handlePreviousWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(currentDate.getDate() - 7);
    setCurrentDate(newDate);
  };

  const handleNextWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(currentDate.getDate() + 7);
    setCurrentDate(newDate);
  };

  // Mutations
  const toggleCompletionMutation = useMutation({
    mutationFn: async ({ habitId, date }: { habitId: string; date: Date }) => {
      return apiRequest(`/api/habit-completions`, {
        method: 'POST',
        body: {
          habitId,
          date: formatDate(date),
          memberId: selectedMemberId
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/habit-completions'] });
    },
  });

  const addHabitMutation = useMutation({
    mutationFn: async () => {
      return apiRequest(`/api/habits`, {
        method: 'POST',
        body: {
          name: 'New Habit',
          memberId: selectedMemberId,
          weeklyTarget: 7
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/habits'] });
    },
  });

  const updateHabitMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      return apiRequest(`/api/habits/${id}`, {
        method: 'PATCH',
        body: { name },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/habits'] });
    },
  });

  const updateGoalsMutation = useMutation({
    mutationFn: async (goals: string) => {
      return apiRequest(`/api/quarterly-goals`, {
        method: 'POST',
        body: {
          memberId: selectedMemberId,
          quarter: currentQuarter,
          goals
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/quarterly-goals'] });
    },
  });

  const startTimerMutation = useMutation({
    mutationFn: async () => {
      return apiRequest(`/api/pod-timer/start`, {
        method: 'POST',
        body: { podId: selectedPodId },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/pod-timer'] });
    },
  });

  const pauseTimerMutation = useMutation({
    mutationFn: async () => {
      return apiRequest(`/api/pod-timer/pause`, {
        method: 'POST',
        body: { podId: selectedPodId },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/pod-timer'] });
    },
  });

  const stopTimerMutation = useMutation({
    mutationFn: async () => {
      return apiRequest(`/api/pod-timer/stop`, {
        method: 'POST',
        body: { podId: selectedPodId },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/pod-timer'] });
    },
  });

  const updateAttendanceMutation = useMutation({
    mutationFn: async ({ podMemberId, attended }: { podMemberId: string; attended: boolean }) => {
      return apiRequest(`/api/weekly-attendance`, {
        method: 'POST',
        body: {
          podMemberId,
          weekStart: formatDate(currentWeekStart),
          attended
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/weekly-attendance'] });
    },
  });

  const exportDataMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/export', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      if (!response.ok) {
        throw new Error('Export failed');
      }
      return response.text();
    },
    onSuccess: (data) => {
      const blob = new Blob([data], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `habit-data-${formatDate(new Date())}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: "Export Complete",
        description: "Your habit data has been exported successfully.",
      });
    },
  });

  // Event handlers
  const handleToggleCompletion = (habitId: string, date: Date) => {
    toggleCompletionMutation.mutate({ habitId, date });
  };

  const handleAddHabit = () => {
    addHabitMutation.mutate();
  };

  const handleHabitNameChange = (id: string, name: string) => {
    updateHabitMutation.mutate({ id, name });
  };

  const openChatGPTExport = () => {
    exportDataMutation.mutate();
  };

  // Calculate stats
  const calculateStats = () => {
    const habitStats = habits.map((habit) => {
      const habitCompletions = completions.filter(c => c.habitId === habit.id && c.completed);
      const target = habit.weeklyTarget || 7;
      const completed = habitCompletions.length;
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
                <FileText className="w-4 h-4" />
                <span>Export</span>
              </Button>
              
              <a href="/api/logout" className="text-sm text-slate-600 hover:text-slate-900">
                Logout
              </a>
            </div>
          </div>
          
          {/* Pod and User Selection */}
          <div className="flex items-center justify-between mt-4">
            <div className="flex items-center space-x-4">
              {pods.length > 0 && (
                <div className="flex items-center space-x-2">
                  <span className="text-sm font-medium text-slate-700">Pod:</span>
                  <select 
                    value={selectedPodId} 
                    onChange={(e) => setSelectedPodId(e.target.value)}
                    className="text-sm bg-white border border-slate-300 rounded px-2 py-1"
                  >
                    {pods.map((pod) => (
                      <option key={pod.id} value={pod.id}>
                        {pod.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              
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
      </header>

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
                    <h3 className="font-semibold text-slate-900">Pod Timer</h3>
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
                    <UserCheck className="w-5 h-5 text-green-600" />
                    <h3 className="font-semibold text-slate-900">Weekly Attendance</h3>
                  </div>
                  <p className="text-xs text-slate-600 mb-3">
                    Track attendance for {formatWeekTitle(currentDate)}
                  </p>
                  
                  <div className="space-y-2">
                    {podMembers.map((member) => {
                      const attendance = weeklyAttendance.find(a => a.podMemberId === member.id);
                      const isAttended = attendance?.attended || false;
                      
                      return (
                        <div key={member.id} className="flex items-center justify-between">
                          <span className="text-sm text-slate-700">
                            {member.userId === user?.id ? "You" : member.displayName || `User ${member.id.slice(-4)}`}
                          </span>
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
                          className="h-6 w-6 p-0 text-slate-400 hover:text-red-500"
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>

                      {/* Weekly Target Cell */}
                      <div className="flex justify-center p-2 bg-slate-50 rounded">
                        <span className="text-sm text-slate-700">{habit.weeklyTarget || 7}</span>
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
    </div>
  );
}