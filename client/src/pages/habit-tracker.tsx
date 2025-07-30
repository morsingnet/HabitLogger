import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import {
  Check,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Target,
  FileText,
  Clock,
  Play,
  Pause,
  Square
} from "lucide-react";

export default function HabitTracker() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  
  // State variables
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedPodId, setSelectedPodId] = useState<string>('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');

  // Get current week dates
  const getWeekDates = (date: Date) => {
    const startOfWeek = new Date(date);
    startOfWeek.setDate(date.getDate() - date.getDay());
    
    const weekDates = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(startOfWeek);
      date.setDate(startOfWeek.getDate() + i);
      weekDates.push(date);
    }
    return weekDates;
  };

  const weekDates = getWeekDates(currentDate);

  // Format date helpers
  const formatDate = (date: Date) => {
    return date.toISOString().split('T')[0];
  };

  const getShortDayName = (date: Date) => {
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  };

  const getDateNumber = (date: Date) => {
    return date.getDate();
  };

  const formatWeekTitle = (date: Date) => {
    const weekStart = getWeekDates(date)[0];
    const weekEnd = getWeekDates(date)[6];
    const startMonth = weekStart.toLocaleDateString('en-US', { month: 'short' });
    const endMonth = weekEnd.toLocaleDateString('en-US', { month: 'short' });
    
    if (startMonth === endMonth) {
      return `${startMonth} ${weekStart.getDate()}-${weekEnd.getDate()}`;
    } else {
      return `${startMonth} ${weekStart.getDate()} - ${endMonth} ${weekEnd.getDate()}`;
    }
  };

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
    queryKey: ['/api/habit-completions', selectedMemberId, weekDates[0], weekDates[6]],
    enabled: !!selectedMemberId,
  });

  const { data: notes = [], isLoading: notesLoading } = useQuery({
    queryKey: ['/api/daily-notes', selectedMemberId, weekDates[0], weekDates[6]],
    enabled: !!selectedMemberId,
  });

  // Set initial pod and member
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
    
    return {
      habitStats,
      totalCompleted,
      totalTarget,
      overallPercentage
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
                  Q1 2025 Goals - {podMembers.find(m => m.id === selectedMemberId)?.displayName}
                </h3>
              </div>
              <Textarea
                placeholder="Enter your quarterly goals and aspirations..."
                className="min-h-16 text-sm"
              />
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