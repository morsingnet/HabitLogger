import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Check, ChevronLeft, ChevronRight, Download, LogOut, Plus, X, Users, Target, Clock, Play, Pause, Square, TrendingUp, UserCheck, Minus, ChevronDown, ChevronUp, Crown, GripVertical } from "lucide-react";
import {
  DndContext,
  closestCenter,
  rectIntersection,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';

import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { isUnauthorizedError } from "@/lib/authUtils";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { formatDate, getWeekDates, getWeekRange, formatWeekTitle, getDayName, getShortDayName, getDateNumber } from "@/lib/utils";
import type { Habit, HabitCompletion, DailyNotes, User, UpdateHabit, Pod, PodMember, QuarterlyGoals, YearlyGoals, PodTimerSession, WeeklyAttendance, WeeklyNotes } from "@shared/schema";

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

function getYearFromDate(date: Date): string {
  return date.getFullYear().toString();
}

// Sortable habit item component for desktop view
function SortableHabitRow({ 
  habit, 
  habitStat, 
  weekDates, 
  editingHabitNames, 
  onHabitNameChange, 
  onHabitNameSave, 
  onDeleteHabit, 
  onWeeklyTargetChange, 
  onToggleHabit, 
  getHabitState 
}: {
  habit: Habit;
  habitStat: any;
  weekDates: Date[];
  editingHabitNames: Record<number, string>;
  onHabitNameChange: (id: number, name: string) => void;
  onHabitNameSave: (id: number) => void;
  onDeleteHabit: (id: number) => void;
  onWeeklyTargetChange: (id: number, target: number) => void;
  onToggleHabit: (id: number, date: string) => void;
  getHabitState: (id: number, date: string) => string;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: habit.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <>
      {/* Habit Name Cell */}
      <div 
        ref={setNodeRef} 
        style={style}
        {...attributes}
        className="flex items-center space-x-2 p-2 bg-slate-50 rounded min-h-[3rem]"
        data-habit-id={habit.id}
      >
        <div
          {...listeners}
          className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-slate-600"
        >
          <GripVertical className="w-4 h-4" />
        </div>
        <Input
          value={editingHabitNames[habit.id] ?? habit.name}
          onChange={(e) => onHabitNameChange(habit.id, e.target.value)}
          className="border-none shadow-none p-1 font-medium text-slate-800 bg-transparent focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-0 min-w-0"
          onKeyPress={(e) => {
            if (e.key === 'Enter') {
              onHabitNameSave(habit.id);
              e.currentTarget.blur();
            }
          }}
          onBlur={() => {
            onHabitNameSave(habit.id);
          }}
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDeleteHabit(habit.id)}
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
          onChange={(e) => onWeeklyTargetChange(habit.id, parseInt(e.target.value) || 7)}
          className="w-12 h-8 text-center text-sm border-slate-300 focus-visible:ring-2 focus-visible:ring-indigo-500"
          min="1"
          max="7"
        />
      </div>

      {/* Day Checkboxes */}
      {weekDates.map((date) => {
        const dateStr = formatDate(date);
        const habitState = getHabitState(habit.id, dateStr);
        
        let buttonStyle = '';
        let icon = null;
        let tooltipText = '';
        
        if (habitState === 'completed') {
          buttonStyle = 'bg-emerald-500 border-emerald-500 text-white';
          icon = <Check className="w-3 h-3" />;
          tooltipText = 'Completed - Click to mark as missed';
        } else if (habitState === 'missed') {
          buttonStyle = 'bg-red-500 border-red-500 text-white line-through';
          icon = <X className="w-3 h-3" />;
          tooltipText = 'Missed - Click to clear';
        } else {
          buttonStyle = 'bg-white border-slate-300 hover:border-emerald-400';
          tooltipText = 'Not marked - Click to mark as completed';
        }
        
        return (
          <div key={date.toISOString()} className="flex justify-center p-2">
            <button
              onClick={() => onToggleHabit(habit.id, dateStr)}
              className={`w-6 h-6 rounded border-2 flex items-center justify-center transition-all duration-200 hover:scale-110 ${buttonStyle}`}
              title={tooltipText}
            >
              {icon}
            </button>
          </div>
        );
      })}

      {/* Progress Cell */}
      <div className="flex items-center justify-center space-x-2 p-2 bg-slate-50 rounded">
        <div className="text-sm font-medium text-slate-700">
          {habitStat?.completed || 0}/{habitStat?.target || 7}
        </div>
        <div className="text-xs text-slate-500">
          ({habitStat?.percentage || 0}%)
        </div>
      </div>
    </>
  );
}

// Sortable habit card component for mobile view
function SortableHabitCard({ 
  habit, 
  habitStat, 
  weekDates, 
  editingHabitNames, 
  onHabitNameChange, 
  onHabitNameSave, 
  onDeleteHabit, 
  onToggleHabit, 
  getHabitState, 
  updateHabitMutation 
}: {
  habit: Habit;
  habitStat: any;
  weekDates: Date[];
  editingHabitNames: Record<number, string>;
  onHabitNameChange: (id: number, name: string) => void;
  onHabitNameSave: (id: number) => void;
  onDeleteHabit: (id: number) => void;
  onToggleHabit: (id: number, date: string) => void;
  getHabitState: (id: number, date: string) => string;
  updateHabitMutation: any;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: habit.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <Card ref={setNodeRef} style={style} className="bg-slate-50/80 border border-slate-200">
      <CardContent className="p-4">
        {/* Habit Name and Controls */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2 flex-1 mr-3">
            <div
              {...attributes}
              {...listeners}
              className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-slate-600"
            >
              <GripVertical className="w-4 h-4" />
            </div>
            <Input
              value={editingHabitNames[habit.id] ?? habit.name}
              onChange={(e) => onHabitNameChange(habit.id, e.target.value)}
              className="border-none shadow-none p-1 font-semibold text-slate-800 bg-transparent focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-0 text-base flex-1"
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  onHabitNameSave(habit.id);
                  e.currentTarget.blur();
                }
              }}
              onBlur={() => {
                onHabitNameSave(habit.id);
              }}
            />
          </div>
          <div className="flex items-center space-x-2">
            <div className="text-sm text-slate-600">
              {habitStat?.completed || 0}/{habitStat?.target || 7}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDeleteHabit(habit.id)}
              className="h-8 w-8 p-0 text-slate-400 hover:text-red-500"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
        
        {/* Weekly Target */}
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm text-slate-600">Weekly Target:</span>
          <div className="flex items-center space-x-2">
            <Input
              type="number"
              min="1"
              max="7"
              value={habit.weeklyTarget}
              onChange={(e) => {
                const target = parseInt(e.target.value) || 1;
                updateHabitMutation.mutate({ 
                  id: habit.id, 
                  updates: { weeklyTarget: Math.max(1, Math.min(7, target)) }
                });
              }}
              className="w-16 h-8 text-center text-sm border-slate-300 focus-visible:ring-2 focus-visible:ring-indigo-500"
            />
            <span className="text-sm text-slate-600">times</span>
          </div>
        </div>

        {/* Daily Habit Grid */}
        <div className="grid grid-cols-7 gap-2">
          {weekDates.map((date) => {
            const dateStr = formatDate(date);
            const habitState = getHabitState(habit.id, dateStr);
            
            let buttonStyle = '';
            let icon = null;
            let tooltipText = '';
            
            if (habitState === 'completed') {
              buttonStyle = 'bg-emerald-500 border-emerald-500 text-white';
              icon = <Check className="w-4 h-4" />;
              tooltipText = 'Completed - Tap to mark as missed';
            } else if (habitState === 'missed') {
              buttonStyle = 'bg-red-500 border-red-500 text-white line-through';
              icon = <X className="w-4 h-4" />;
              tooltipText = 'Missed - Tap to clear';
            } else {
              buttonStyle = 'bg-white border-slate-300 hover:border-emerald-400 active:border-emerald-400';
              tooltipText = 'Not marked - Tap to mark as completed';
            }
            
            return (
              <div key={date.toISOString()} className="flex flex-col items-center space-y-1">
                <div className="text-xs text-slate-500 font-medium">
                  {getShortDayName(date)}
                </div>
                <button
                  onClick={() => onToggleHabit(habit.id, dateStr)}
                  className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all duration-200 active:scale-95 ${buttonStyle}`}
                  title={tooltipText}
                >
                  {icon}
                </button>
                <div className="text-xs text-slate-600 font-semibold">
                  {getDateNumber(date)}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

// Helper component for Goals Section
function GoalsCard({ 
  title, 
  value, 
  onChange, 
  onSave,
  placeholder, 
  isPending, 
  iconColor = "text-indigo-600" 
}: {
  title: string;
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  placeholder: string;
  isPending: boolean;
  iconColor?: string;
}) {
  return (
    <Card className="bg-white/80 backdrop-blur-sm">
      <CardContent className="p-4">
        <div className="flex items-center space-x-2 mb-3">
          <Target className={`w-5 h-5 ${iconColor}`} />
          <h3 className="font-semibold text-slate-900">{title}</h3>
        </div>
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-20 text-sm"
          disabled={isPending}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onSave();
            }
          }}
          onBlur={onSave}
        />
        {isPending && (
          <div className="text-xs text-slate-500 mt-1">Saving...</div>
        )}
        <div className="text-xs text-slate-400 mt-1">Press Enter to save or click elsewhere</div>
      </CardContent>
    </Card>
  );
}

// Helper component for Member Selection
function MemberSelector({
  members,
  selectedMembers,
  onSelectionChange,
  label = "Show:"
}: {
  members: Array<{ id: string; displayName: string; [key: string]: any }>;
  selectedMembers: string[];
  onSelectionChange: (memberIds: string[]) => void;
  label?: string;
}) {
  const memberColors = ['#4f46e5', '#059669', '#dc2626', '#9333ea', '#ea580c'];
  
  return (
    <div className="flex items-center space-x-2">
      <span className="text-xs text-slate-600">{label}</span>
      <div className="flex items-center space-x-1">
        {members.map((member) => {
          const isSelected = selectedMembers.includes(member.id);
          const colorIndex = members.findIndex(m => m.id === member.id);
          return (
            <button
              key={member.id}
              onClick={() => {
                if (isSelected) {
                  onSelectionChange(selectedMembers.filter(id => id !== member.id));
                } else {
                  onSelectionChange([...selectedMembers, member.id]);
                }
              }}
              className={`px-2 py-1 text-xs rounded border transition-all ${
                isSelected 
                  ? 'text-white border-transparent shadow-sm' 
                  : 'text-slate-600 border-slate-300 hover:border-slate-400'
              }`}
              style={isSelected ? { backgroundColor: memberColors[colorIndex] } : {}}
            >
              {member.displayName}
            </button>
          );
        })}
      </div>
    </div>
  );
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
  
  // Get all Monday dates for the quarter, including partial weeks
  const weeks: Date[] = [];
  
  // Find the Monday of the week that contains the first day of the quarter
  const firstWeekMonday = new Date(quarterStart);
  const dayOfWeek = firstWeekMonday.getDay();
  const daysToSubtract = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Sunday = 0, Monday = 1
  firstWeekMonday.setDate(firstWeekMonday.getDate() - daysToSubtract);
  
  // Collect all Mondays from first week through quarter end
  const current = new Date(firstWeekMonday);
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
  const [selectedAttendanceMembers, setSelectedAttendanceMembers] = useState<string[]>([]);
  const [selectedProgressMembers, setSelectedProgressMembers] = useState<string[]>([]);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [isTimerSticky, setIsTimerSticky] = useState(false);
  const [timerDuration, setTimerDuration] = useState(60); // Timer duration in minutes
  const [editingHabitNames, setEditingHabitNames] = useState<Record<number, string>>({});
  const [editingQuarterlyGoals, setEditingQuarterlyGoals] = useState<string>("");
  const [editingYearlyGoals, setEditingYearlyGoals] = useState<string>("");
  const [editingWeeklyNotes, setEditingWeeklyNotes] = useState({
    lastWeeksCommitments: "",
    nextWeeksCommitments: "",
    struggledHabits: "",
    workedHabits: ""
  });
  const [editingDailyNotes, setEditingDailyNotes] = useState<Record<string, string>>({});
  const [isDailyNotesCollapsed, setIsDailyNotesCollapsed] = useState(true); // Start minimized
  const habitNameTimersRef = useRef<Record<number, NodeJS.Timeout>>({});
  const { toast } = useToast();
  const { user, isAuthenticated, isLoading } = useAuth();
  
  // Local countdown state for real-time display
  const [localCountdown, setLocalCountdown] = useState<number | null>(null);

  // Drag and drop sensors with more permissive activation
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 1, // Very small distance to activate drag easily
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );



  // Mouse position tracking for sidebar
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const screenWidth = window.innerWidth;
      const rightEdgeThreshold = 50; // Show sidebar when mouse is within 50px of right edge
      
      if (e.clientX >= screenWidth - rightEdgeThreshold) {
        setShowSidebar(true);
      } else if (e.clientX < screenWidth - 320) { // Hide when mouse is away from sidebar area (320px is sidebar width)
        setShowSidebar(false);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  // Sticky timer functionality
  useEffect(() => {
    const handleScroll = () => {
      const timerSection = document.getElementById('timer-section');
      if (timerSection) {
        const rect = timerSection.getBoundingClientRect();
        setIsTimerSticky(rect.bottom < 0);
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Remove this - will add it after timerSession is defined
  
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

  // Memoize expensive calculations
  const weekDates = useMemo(() => getWeekDates(currentDate), [currentDate]);
  const weekRange = useMemo(() => getWeekRange(currentDate), [currentDate]);
  const currentQuarter = useMemo(() => getQuarterFromWeek(weekDates), [weekDates]);
  const currentYear = useMemo(() => getYearFromDate(currentDate), [currentDate]);
  
  const currentWeekStart = useMemo(() => {
    const d = new Date(currentDate);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return formatDate(new Date(d.setDate(diff)));
  }, [currentDate]);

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

  // Fetch habits for selected member (week-scoped)
  const { data: habits = [], isLoading: habitsLoading } = useQuery<(Habit & { weeklyHabitId: number; order: number })[]>({
    queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits", weekRange.start],
    queryFn: async () => {
      // Pass the start date of the current week to get habits for this specific week
      const weekStartDate = weekRange.start; // Use start date of the week being viewed
      const response = await fetch(`/api/pods/${selectedPodId}/members/${selectedMemberId}/habits?weekStartDate=${weekStartDate}`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId && !!selectedMemberId && !!weekRange?.start,
  });

  // Memoize quarter calculations
  const { quarterWeeks, quarterStart, quarterEnd } = useMemo(() => {
    const weeks = getQuarterWeeks(currentQuarter);
    const start = weeks.length > 0 ? weeks[0] : new Date();
    const end = weeks.length > 0 ? 
      new Date(weeks[weeks.length - 1].getTime() + 6 * 24 * 60 * 60 * 1000) : new Date();
    return { quarterWeeks: weeks, quarterStart: start, quarterEnd: end };
  }, [currentQuarter]);
  
  // Initialize chart member selections only if they're empty and we have a selected member
  const currentProgressMembers = useMemo(() => {
    return selectedProgressMembers.length > 0 ? selectedProgressMembers : (selectedMemberId ? [selectedMemberId] : []);
  }, [selectedProgressMembers, selectedMemberId]);
  
  const currentAttendanceMembers = useMemo(() => {
    return selectedAttendanceMembers.length > 0 ? selectedAttendanceMembers : (selectedMemberId ? [selectedMemberId] : []);
  }, [selectedAttendanceMembers, selectedMemberId]);
  
  // Fetch habit completions for selected chart members for the entire quarter (for progress chart)
  const { data: allMembersQuarterData = [], isLoading: quarterCompletionsLoading } = useQuery<any[]>({
    queryKey: ["/api/pods", selectedPodId, "quarter-progress", currentQuarter, currentProgressMembers],
    queryFn: async () => {
      if (!podMembers.length || currentProgressMembers.length === 0) return [];
      
      const startDate = quarterStart.toISOString().split('T')[0];
      const endDate = quarterEnd.toISOString().split('T')[0];
      

      
      // Fetch data only for selected progress members
      const selectedMembers = podMembers.filter(member => currentProgressMembers.includes(member.id));
      const memberDataPromises = selectedMembers.map(async (member) => {
        // For quarterly data, we'll get all habits from the quarter by getting habits from each week
        // For simplicity, let's use the current week's habits as a baseline
        const currentWeekStart = weekRange.start;
        
        const [habitsResponse, completionsResponse] = await Promise.all([
          fetch(`/api/pods/${selectedPodId}/members/${member.id}/habits?weekStartDate=${currentWeekStart}`, {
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
    enabled: isAuthenticated && !!selectedPodId && podMembers.length > 0 && currentProgressMembers.length > 0,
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

  // Fetch yearly goals for the selected member
  const { data: yearlyGoals } = useQuery<YearlyGoals>({
    queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "yearly-goals", currentYear],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/members/${selectedMemberId}/yearly-goals/${currentYear}`, {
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
    refetchInterval: 1000, // Check every 1 second for server sync
  });

  // Real-time countdown timer effect
  useEffect(() => {
    if (!timerSession) {
      setLocalCountdown(null);
      return;
    }

    // Initialize local countdown with server data
    setLocalCountdown(timerSession.remainingSeconds);

    if (timerSession.status === 'running') {
      const interval = setInterval(() => {
        setLocalCountdown(prev => {
          if (prev === null || prev <= 0) {
            return 0;
          }
          return prev - 1;
        });
      }, 1000); // Update every second for smooth countdown

      return () => clearInterval(interval);
    }
  }, [timerSession]);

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

  // Fetch weekly notes for the week
  const { data: weeklyNotes = {}, isLoading: weeklyNotesLoading } = useQuery<WeeklyNotes>({
    queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "weekly-notes", currentWeekStart],
    queryFn: async () => {
      const response = await fetch(`/api/pods/${selectedPodId}/members/${selectedMemberId}/weekly-notes/${currentWeekStart}`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error(`${response.status}: ${response.statusText}`);
      }
      return response.json();
    },
    enabled: isAuthenticated && !!selectedPodId && !!selectedMemberId,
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
      setSelectedProgressMembers([]);
      setSelectedAttendanceMembers([]);
    }
  }, [selectedPodId]);

  // Auto-select member when pod members load
  useEffect(() => {
    if (podMembers.length > 0 && !selectedMemberId && user?.id) {
      const currentUserMember = podMembers.find(member => member.userId === user.id);
      const selectedId = currentUserMember?.id || podMembers[0].id;
      setSelectedMemberId(selectedId);
    }
  }, [podMembers, selectedMemberId, user?.id]);

  // Set editing state when weekly notes load or selectedMemberId changes
  useEffect(() => {
    // Always reset the editing state when weeklyNotes changes (even if empty) or when member changes
    setEditingWeeklyNotes({
      lastWeeksCommitments: (weeklyNotes as any)?.lastWeeksCommitments || "",
      nextWeeksCommitments: (weeklyNotes as any)?.nextWeeksCommitments || "",
      struggledHabits: (weeklyNotes as any)?.struggledHabits || "",
      workedHabits: (weeklyNotes as any)?.workedHabits || ""
    });
  }, [(weeklyNotes as any)?.id, selectedMemberId]);

  // Set editing state when daily notes load or selectedMemberId changes
  useEffect(() => {
    // Always reset the editing state when notes change (even if empty) or when member changes
    const notesByDate: Record<string, string> = {};
    notes.forEach(note => {
      notesByDate[note.date] = note.notes || '';
    });
    setEditingDailyNotes(notesByDate);
  }, [notes.length, selectedMemberId]);

  // Update habit mutation
  const updateHabitMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: UpdateHabit }) => {
      const response = await apiRequest("PATCH", `/api/habits/${id}`, updates);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits", weekRange.start] });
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
      const response = await apiRequest("POST", `/api/pods/${selectedPodId}/members/${selectedMemberId}/habits`, { 
        name, 
        weeklyTarget, 
        weekStartDate: weekRange.start 
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits", weekRange.start] });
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
      const response = await apiRequest("DELETE", `/api/pods/${selectedPodId}/members/${selectedMemberId}/habits/${id}?weekStartDate=${weekRange.start}`, {});
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits", weekRange.start] });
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

  // Reorder habits mutation
  const reorderHabitsMutation = useMutation({
    mutationFn: async (weeklyHabitIds: number[]) => {
      const response = await apiRequest("PATCH", `/api/pods/${selectedPodId}/members/${selectedMemberId}/habits/reorder`, { 
        weeklyHabitIds, 
        weekStartDate: weekRange.start 
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "habits", weekRange.start] });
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
        description: "Failed to reorder habits",
        variant: "destructive",
      });
    },
  });

  // State for optimistic drag updates
  const [draggedItems, setDraggedItems] = useState<(Habit & { weeklyHabitId: number; order: number })[] | null>(null);

  // Get the current habit order (either the optimistic update or the actual data)
  const currentHabits = draggedItems || habits;

  // Drag end handler for reordering habits
  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    
    // Reset cursor
    document.body.style.cursor = '';
    
    if (over && active.id !== over.id) {
      const oldIndex = currentHabits.findIndex((habit) => habit.id === active.id);
      const newIndex = currentHabits.findIndex((habit) => habit.id === over.id);

      if (oldIndex !== -1 && newIndex !== -1) {
        const newOrder = arrayMove(currentHabits, oldIndex, newIndex);
        
        // Optimistically update the UI
        setDraggedItems(newOrder);
        
        // Send to backend
        const weeklyHabitIds = newOrder.map(habit => habit.weeklyHabitId);
        reorderHabitsMutation.mutate(weeklyHabitIds, {
          onSuccess: () => {
            // Clear optimistic update when successful
            setDraggedItems(null);
          },
          onError: () => {
            // Revert optimistic update on error
            setDraggedItems(null);
            toast({
              title: "Error",
              description: "Failed to reorder habits",
              variant: "destructive"
            });
          }
        });
      }
    } else {
      // Clear optimistic update if drag was cancelled
      setDraggedItems(null);
    }
  }, [currentHabits, reorderHabitsMutation, toast]);

  // Toggle habit completion mutation
  const toggleHabitMutation = useMutation({
    mutationFn: async ({ habitId, date, completed, missed }: { habitId: number; date: string; completed: boolean; missed: boolean }) => {
      const response = await apiRequest("POST", "/api/habit-completions", {
        habitId,
        date,
        completed,
        missed,
      });
      return response.json();
    },
    onMutate: async ({ habitId, date, completed, missed }) => {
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
          updated[existingIndex] = { ...updated[existingIndex], completed, missed };
          return updated;
        } else {
          // Add new completion
          return [...old, { id: Date.now(), habitId, date, completed, missed }];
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
    mutationFn: async ({ date, notes, podMemberId }: { date: string; notes: string; podMemberId: string }) => {
      const response = await apiRequest("POST", "/api/daily-notes", {
        date,
        notes,
        podMemberId: selectedMemberId,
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

  // Save weekly notes mutation
  const saveWeeklyNotesMutation = useMutation({
    mutationFn: async (notesData: typeof editingWeeklyNotes) => {
      return apiRequest("POST", '/api/weekly-notes', {
        podMemberId: selectedMemberId,
        weekStartDate: currentWeekStart,
        ...notesData
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "weekly-notes"]
      });
      toast({
        title: "Success",
        description: "Weekly notes saved successfully",
      });
    },
    onError: (error: any) => {
      console.error('Error saving weekly notes:', error);
      toast({
        title: "Error",
        description: isUnauthorizedError(error) ? "Session expired. Please log in again." : "Failed to save weekly notes",
        variant: "destructive"
      });
    }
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
• Total Completions: ${data.summary.totalCompletions}/${data.summary.totalTarget}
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

  // Update yearly goals mutation
  const updateYearlyGoalsMutation = useMutation({
    mutationFn: async (goals: string) => {
      const response = await apiRequest("POST", "/api/yearly-goals", {
        podMemberId: selectedMemberId,
        year: currentYear,
        goals,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pods", selectedPodId, "members", selectedMemberId, "yearly-goals", currentYear] });
      toast({
        title: "Success",
        description: "Yearly goals updated successfully",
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
        description: "Failed to update yearly goals",
        variant: "destructive",
      });
    },
  });

  // Timer mutations
  const startTimerMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/pods/${selectedPodId}/timer/start`, {
        durationMinutes: timerDuration
      });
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
    // Update local state immediately for responsive UI
    setEditingHabitNames(prev => ({ ...prev, [habitId]: name }));
  }, []);
  
  const handleHabitNameSave = useCallback((habitId: number) => {
    const name = editingHabitNames[habitId];
    if (name !== undefined) {
      updateHabitMutation.mutate({ id: habitId, updates: { name } });
      // Clear from editing state after save
      setEditingHabitNames(prev => {
        const { [habitId]: _, ...rest } = prev;
        return rest;
      });
    }
  }, [editingHabitNames, updateHabitMutation]);
  
  const handleQuarterlyGoalsSave = useCallback(() => {
    const currentValue = editingQuarterlyGoals || quarterlyGoals?.goals || '';
    const originalValue = quarterlyGoals?.goals || '';
    if (editingQuarterlyGoals !== "" && currentValue !== originalValue) {
      updateGoalsMutation.mutate(editingQuarterlyGoals);
      setEditingQuarterlyGoals("");
    }
  }, [editingQuarterlyGoals, quarterlyGoals?.goals, updateGoalsMutation]);
  
  const handleYearlyGoalsSave = useCallback(() => {
    const currentValue = editingYearlyGoals || yearlyGoals?.goals || '';
    const originalValue = yearlyGoals?.goals || '';
    if (editingYearlyGoals !== "" && currentValue !== originalValue) {
      updateYearlyGoalsMutation.mutate(editingYearlyGoals);
      setEditingYearlyGoals("");
    }
  }, [editingYearlyGoals, yearlyGoals?.goals, updateYearlyGoalsMutation]);

  const handleSaveWeeklyNotes = useCallback(() => {
    if (!selectedMemberId) return;
    saveWeeklyNotesMutation.mutate(editingWeeklyNotes);
  }, [editingWeeklyNotes, selectedMemberId, saveWeeklyNotesMutation]);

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
    
    // Three-state cycle: unmarked → completed → missed → unmarked
    let newCompleted = false;
    let newMissed = false;
    
    if (!existingCompletion || (!existingCompletion.completed && !existingCompletion.missed)) {
      // Currently unmarked → set to completed
      newCompleted = true;
      newMissed = false;
    } else if (existingCompletion.completed) {
      // Currently completed → set to missed
      newCompleted = false;
      newMissed = true;
    } else if (existingCompletion.missed) {
      // Currently missed → set to unmarked
      newCompleted = false;
      newMissed = false;
    }
    
    toggleHabitMutation.mutate({
      habitId,
      date,
      completed: newCompleted,
      missed: newMissed,
    });
  };

  const handleNotesChange = useCallback((date: string, notes: string) => {
    setEditingDailyNotes(prev => ({ ...prev, [date]: notes }));
  }, []);

  const handleSaveDailyNote = useCallback((date: string) => {
    const notes = editingDailyNotes[date];
    if (notes !== undefined) {
      saveNotesMutation.mutate({ date, notes, podMemberId: selectedMemberId });
    }
  }, [editingDailyNotes, saveNotesMutation, selectedMemberId]);

  const getHabitState = (habitId: number, date: string): 'completed' | 'missed' | 'unmarked' => {
    const completion = completions.find(
      c => c.habitId === habitId && c.date === date
    );
    if (completion?.completed) return 'completed';
    if (completion?.missed) return 'missed';
    return 'unmarked';
  };

  const isHabitCompleted = (habitId: number, date: string): boolean => {
    return getHabitState(habitId, date) === 'completed';
  };

  const getNotesForDate = (date: string): string => {
    // Return editing state if it exists, otherwise return saved notes
    if (editingDailyNotes[date] !== undefined) {
      return editingDailyNotes[date];
    }
    const note = notes.find(n => n.date === date);
    return note?.notes || "";
  };

  const calculateStats = () => {
    const habitStats = habits.map(habit => {
      const habitCompletions = completions.filter(c => c.habitId === habit.id && c.completed);
      const completed = habitCompletions.length;
      const target = habit.weeklyTarget || 7;
      const percentage = target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : 0;
      return {
        id: habit.id,
        name: habit.name,
        completed,
        target,
        percentage
      };
    });

    const totalCompleted = completions.filter(c => c.completed).length;
    // Calculate total target based on actual days with completion data and number of habits
    const daysWithData = new Set(completions.map(c => c.date)).size;
    const totalTarget = habits.length * daysWithData;
    const overallPercentage = totalTarget > 0 ? Math.min(100, Math.round((totalCompleted / totalTarget) * 100)) : 0;
    

    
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

  // Memoize expensive stats calculation
  const stats = useMemo(() => {
    const result = calculateStats();
    // Calculation complete
    return result;
  }, [habits, completions, weekDates, weekRange, selectedMemberId]);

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
              
              {user?.isAdmin && (
                <Button 
                  onClick={() => window.location.href = '/admin'}
                  variant="outline"
                  className="text-sm flex items-center space-x-2 border-yellow-300 text-yellow-700 hover:bg-yellow-50"
                >
                  <Crown className="w-4 h-4" />
                  <span>Admin</span>
                </Button>
              )}
              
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

      {/* Main Layout with Sidebar */}
      {selectedMemberId && (
        <div className="flex min-h-screen bg-slate-50">
          {/* Main Content Area */}
          <div className="flex-1"> {/* Remove right padding since sidebar is now overlay */}
            {/* Goals and Timer Section */}
            <div className="bg-gradient-to-r from-indigo-50 to-blue-50 border-b border-slate-200">
              <div className="max-w-4xl mx-auto px-4 py-4 space-y-4">
                {/* Yearly Goals - Full Width */}
                <GoalsCard
                  title={`${currentYear} Yearly Goals - ${podMembers.find(m => m.id === selectedMemberId)?.displayName}`}
                  value={editingYearlyGoals || yearlyGoals?.goals || ''}
                  onChange={(value) => setEditingYearlyGoals(value)}
                  onSave={handleYearlyGoalsSave}
                  placeholder="Enter your yearly goals and vision..."
                  isPending={updateYearlyGoalsMutation.isPending}
                  iconColor="text-purple-600"
                />

                {/* Quarterly Goals and Timer Row */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Quarterly Goals */}
                  <Card className="bg-white/80 backdrop-blur-sm">
                    <CardContent className="p-4">
                      <div className="flex items-center space-x-2 mb-3">
                        <Target className="w-5 h-5 text-indigo-600" />
                        <h3 className="font-semibold text-slate-900">
                          {currentQuarter} Goals - {podMembers.find(m => m.id === selectedMemberId)?.displayName}
                        </h3>
                      </div>
                      <Textarea
                        value={editingQuarterlyGoals || quarterlyGoals?.goals || ''}
                        onChange={(e) => setEditingQuarterlyGoals(e.target.value)}
                        placeholder="Enter your quarterly goals and aspirations..."
                        className="min-h-20 text-sm"
                        disabled={updateGoalsMutation.isPending}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleQuarterlyGoalsSave();
                          }
                        }}
                        onBlur={handleQuarterlyGoalsSave}
                      />
                      {updateGoalsMutation.isPending && (
                        <div className="text-xs text-slate-500 mt-1">Saving...</div>
                      )}
                      <div className="text-xs text-slate-400 mt-1">Press Enter to save or click elsewhere</div>
                      
                      {/* Weekly Progress Chart - Selected Pod Members */}
                      <div className="mt-4 border-t pt-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center space-x-2">
                            <TrendingUp className="w-4 h-4 text-green-600" />
                            <h4 className="text-sm font-medium text-slate-700">Weekly Score for {currentQuarter}</h4>
                          </div>
                          
                          {/* Member Selection for Chart */}
                          <MemberSelector
                            members={podMembers}
                            selectedMembers={currentProgressMembers}
                            onSelectionChange={setSelectedProgressMembers}
                            label="Show:"
                          />
                        </div>
                        
                        <div className="h-40">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart
                              data={(() => {
                                // Create chart data for all quarterly weeks
                                
                                const chartData = quarterWeeks.map((weekStart, index) => {
                                  const weekEnd = new Date(weekStart);
                                  weekEnd.setDate(weekEnd.getDate() + 6);
                                  
                                  const weekData: any = {
                                    week: `W${index + 1}`,
                                    date: weekStart.toISOString().split('T')[0],
                                    isCurrentWeek: false
                                  };
                                  
                                  // Calculate progress for each pod member using same method as main weekly progress
                                  allMembersQuarterData.forEach((memberData) => {
                                    const { member, habits: memberHabits, completions: memberCompletions } = memberData;
                                    
                                    // Filter completions for this week
                                    const weekCompletions = memberCompletions.filter((completion: any) => {
                                      const completionDate = new Date(completion.date);
                                      return completionDate >= weekStart && 
                                             completionDate <= weekEnd && 
                                             completion.completed;
                                    });
                                    
                                    // Calculate based on actual days in week and number of habits
                                    const totalCompleted = weekCompletions.length;
                                    // Count actual days in this week that have completions data
                                    const weekDaysWithData = new Set();
                                    memberCompletions.forEach((completion: any) => {
                                      const completionDate = new Date(completion.date);
                                      if (completionDate >= weekStart && completionDate <= weekEnd) {
                                        weekDaysWithData.add(completion.date);
                                      }
                                    });
                                    const numDaysWithData = weekDaysWithData.size;
                                    const totalTarget = memberHabits.length * numDaysWithData;
                                    const overallCompletionRate = totalTarget > 0 ? Math.min(100, Math.round((totalCompleted / totalTarget) * 100)) : 0;
                                    
    
                                    
                                    weekData[member.displayName] = overallCompletionRate;
                                  });
                                  
                                  return weekData;
                                });
                                
                                // Check if current selected week is already in quarterly weeks
                                const currentWeekStart = new Date(weekRange.start);
                                const currentWeekEnd = new Date(weekRange.end);
                                
                                let currentWeekIndex = -1;
                                const isCurrentWeekInChart = quarterWeeks.some((qWeek, index) => {
                                  const qWeekEnd = new Date(qWeek);
                                  qWeekEnd.setDate(qWeekEnd.getDate() + 6);
                                  const isMatch = Math.abs(qWeek.getTime() - currentWeekStart.getTime()) < 24 * 60 * 60 * 1000;
                                  if (isMatch) {
                                    currentWeekIndex = index;
                                  }
                                  return isMatch;
                                });
                                

                                
                                // If current week is not in chart, add it
                                if (!isCurrentWeekInChart && selectedMemberId && allMembersQuarterData.length > 0 && stats) {
                                  const currentWeekData: any = {
                                    week: 'Current',
                                    date: weekRange.start,
                                    isCurrentWeek: true
                                  };
                                  
                                  // Calculate current week using same method as chart for consistency
                                  const currentMember = podMembers.find(m => m.id === selectedMemberId);
                                  if (currentMember) {
                                    // Find member data for current member
                                    const currentMemberData = allMembersQuarterData.find(md => md.member.id === selectedMemberId);
                                    if (currentMemberData) {
                                      const { habits: memberHabits, completions: memberCompletions } = currentMemberData;
                                      
                                      // Filter completions for current week using same logic as chart
                                      const weekCompletions = memberCompletions.filter((completion: any) => {
                                        const completionDate = new Date(completion.date);
                                        return completionDate >= currentWeekStart && 
                                               completionDate <= currentWeekEnd && 
                                               completion.completed;
                                      });
                                      
                                      const totalCompleted = weekCompletions.length;
                                      // Count actual days in this week that have completions data
                                      const weekDaysWithData = new Set();
                                      memberCompletions.forEach((completion: any) => {
                                        const completionDate = new Date(completion.date);
                                        if (completionDate >= currentWeekStart && completionDate <= currentWeekEnd) {
                                          weekDaysWithData.add(completion.date);
                                        }
                                      });
                                      const numDaysWithData = weekDaysWithData.size;
                                      const totalTarget = memberHabits.length * numDaysWithData;
                                      const overallCompletionRate = totalTarget > 0 ? Math.min(100, Math.round((totalCompleted / totalTarget) * 100)) : 0;
                                      
                                      currentWeekData[currentMember.displayName] = overallCompletionRate;
                                    }
                                  }
                                  
                                  // Also add other selected members if they exist in quarter data
                                  allMembersQuarterData.forEach((memberData) => {
                                    const { member, habits: memberHabits, completions: memberCompletions } = memberData;
                                    if (member.id !== selectedMemberId) { // Skip current member as we already added them
                                      // Filter completions for current week
                                      const weekCompletions = memberCompletions.filter((completion: any) => {
                                        const completionDate = new Date(completion.date);
                                        return completionDate >= currentWeekStart && 
                                               completionDate <= currentWeekEnd && 
                                               completion.completed;
                                      });
                                      
                                      const totalCompleted = weekCompletions.length;
                                      // Count actual days in this week that have completions data  
                                      const weekDaysWithData = new Set();
                                      memberCompletions.forEach((completion: any) => {
                                        const completionDate = new Date(completion.date);
                                        if (completionDate >= currentWeekStart && completionDate <= currentWeekEnd) {
                                          weekDaysWithData.add(completion.date);
                                        }
                                      });
                                      const numDaysWithData = weekDaysWithData.size;
                                      const totalTarget = memberHabits.length * numDaysWithData;
                                      const overallCompletionRate = totalTarget > 0 ? Math.min(100, Math.round((totalCompleted / totalTarget) * 100)) : 0;
                                      
                                      currentWeekData[member.displayName] = overallCompletionRate;
                                    }
                                  });
                                  
                                  // Insert current week at appropriate position based on date
                                  let insertIndex = chartData.length;
                                  for (let i = 0; i < chartData.length; i++) {
                                    if (new Date(chartData[i].date) > currentWeekStart) {
                                      insertIndex = i;
                                      break;
                                    }
                                  }
                                  chartData.splice(insertIndex, 0, currentWeekData);
                                }
                                
                                
                                return chartData;
                              })()}
                              margin={{ top: 5, right: 10, left: 10, bottom: 5 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                              <XAxis 
                                dataKey="week" 
                                tick={(props) => {
                                  const { x, y, payload } = props;
                                  const data = payload.value;
                                  const isCurrentWeek = payload.payload?.isCurrentWeek;
                                  return (
                                    <text 
                                      x={x} 
                                      y={y} 
                                      textAnchor="middle" 
                                      fontSize={11} 
                                      fill={isCurrentWeek ? '#1d4ed8' : '#64748b'}
                                      fontWeight={isCurrentWeek ? 'bold' : 'normal'}
                                    >
                                      {data}
                                    </text>
                                  );
                                }}
                                stroke="#94a3b8"
                              />
                              <YAxis 
                                domain={[0, 100]}
                                tick={{ fontSize: 11, fill: '#64748b' }}
                                stroke="#94a3b8"
                              />
                              <Tooltip 
                                content={({ active, payload, label }) => {
                                  if (active && payload && payload.length) {
                                    const data = payload[0].payload;
                                    return (
                                      <div className={`p-3 border rounded shadow-lg text-xs ${
                                        data.isCurrentWeek ? 'bg-blue-50 border-blue-200' : 'bg-white'
                                      }`}>
                                        <p className={`font-medium mb-1 ${
                                          data.isCurrentWeek ? 'text-blue-700' : ''
                                        }`}>
                                          {label}{data.isCurrentWeek ? ' (Your Current Week)' : ''}
                                        </p>
                                        <p className="text-slate-500 mb-2">{new Date(data.date).toLocaleDateString()}</p>
                                        {allMembersQuarterData.map((memberData, index) => {
                                          const memberName = memberData.member.displayName;
                                          const memberColors = ['#4f46e5', '#059669', '#dc2626', '#9333ea', '#ea580c'];
                                          // Find the color index based on the original pod member order
                                          const originalIndex = podMembers.findIndex(m => m.id === memberData.member.id);
                                          return (
                                            <p key={memberName} style={{ color: memberColors[originalIndex] }} className={data.isCurrentWeek ? 'font-medium' : ''}>
                                              {memberName}: {data[memberName]}%
                                            </p>
                                          );
                                        })}
                                      </div>
                                    );
                                  }
                                  return null;
                                }}
                              />
                              {/* Render a line for each selected pod member */}
                              {allMembersQuarterData.map((memberData, index) => {
                                const memberColors = ['#4f46e5', '#059669', '#dc2626', '#9333ea', '#ea580c'];
                                const memberName = memberData.member.displayName;
                                // Find the color index based on the original pod member order
                                const originalIndex = podMembers.findIndex(m => m.id === memberData.member.id);
                                return (
                                  <Line 
                                    key={memberName}
                                    type="monotone" 
                                    dataKey={memberName}
                                    stroke={memberColors[originalIndex]}
                                    strokeWidth={2}
                                    dot={{ r: 3, fill: memberColors[originalIndex] }}
                                    activeDot={{ r: 4, fill: memberColors[originalIndex] }}
                                  />
                                );
                              })}
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                        
                        {/* Legend */}
                        <div className="flex flex-wrap gap-3 mt-2">
                          {allMembersQuarterData.map((memberData, index) => {
                            const memberColors = ['#4f46e5', '#059669', '#dc2626', '#9333ea', '#ea580c'];
                            const memberName = memberData.member.displayName;
                            // Find the color index based on the original pod member order
                            const originalIndex = podMembers.findIndex(m => m.id === memberData.member.id);
                            return (
                              <div key={memberName} className="flex items-center space-x-1">
                                <div 
                                  className="w-3 h-3 rounded"
                                  style={{ backgroundColor: memberColors[originalIndex] }}
                                />
                                <span className="text-xs text-slate-600">{memberName}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Pod Timer */}
                  <Card id="timer-section" className="bg-white/80 backdrop-blur-sm">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          <Clock className="w-5 h-5 text-orange-600" />
                          <h3 className="font-semibold text-slate-900">Pod Timer</h3>
                        </div>
                        {timerSession && (
                          <div className="text-lg font-mono font-bold text-slate-900">
                            {formatTime(localCountdown || timerSession.remainingSeconds || 0)}
                            <div className="text-xs text-slate-500">
                              Status: {timerSession.status} | Remaining: {localCountdown || timerSession.remainingSeconds}s
                            </div>
                          </div>
                        )}
                      </div>
                      
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3 text-sm text-slate-600">
                          {podMembers.length > 0 && (
                            <span>{Math.floor(timerDuration / podMembers.length)} min per person</span>
                          )}
                          <div className="flex items-center space-x-2">
                            <label htmlFor="timer-duration" className="text-xs text-slate-500">Duration:</label>
                            <input
                              id="timer-duration"
                              type="number"
                              min="5"
                              max="300"
                              value={timerDuration}
                              onChange={(e) => setTimerDuration(Number(e.target.value))}
                              className="w-16 px-2 py-1 text-xs border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                              disabled={timerSession?.status === 'running' || timerSession?.status === 'paused'}
                            />
                            <span className="text-xs text-slate-500">min</span>
                          </div>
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
                </div>
              </div>
            </div>
          </div>

          {/* Right Sidebar - Attendance Features */}
          <div className={`fixed top-0 right-0 w-80 h-full bg-white border-l border-slate-200 shadow-lg overflow-y-auto transform transition-transform duration-300 ease-in-out z-50 ${
            showSidebar ? 'translate-x-0' : 'translate-x-full'
          }`}>
            <div className="p-4 space-y-4">
              {/* Weekly Attendance Tracking */}
              <Card className="bg-white">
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

              {/* Weekly Attendance Chart */}
              <Card className="bg-white">
                <CardContent className="p-4">
                  <div className="flex items-center space-x-2 mb-3">
                    <UserCheck className="w-5 h-5 text-blue-600" />
                    <h3 className="font-semibold text-slate-900">
                      Weekly Attendance - {currentQuarter}
                    </h3>
                  </div>
                  
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={quarterWeeks.map((weekStart, index) => {
                          const weekStartStr = weekStart.toISOString().split('T')[0];
                          
                          const weekData: any = {
                            week: `W${index + 1}`,
                            date: weekStartStr
                          };
                          
                          // Calculate attendance rate for each selected pod member
                          currentAttendanceMembers.forEach((memberId) => {
                            const member = podMembers.find(m => m.id === memberId);
                            if (member) {
                              const memberAttendance = quarterlyAttendanceData.find(
                                a => a.podMemberId === memberId && a.weekStartDate === weekStartStr
                              );
                              // Attendance is binary: 1 if attended, 0 if not
                              weekData[member.displayName] = memberAttendance?.attended ? 1 : 0;
                            }
                          });
                          
                          return weekData;
                        })}
                        margin={{ top: 5, right: 10, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis 
                          dataKey="week" 
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          stroke="#94a3b8"
                        />
                        <YAxis 
                          domain={[0, 1]}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          stroke="#94a3b8"
                          tickFormatter={(value) => value === 1 ? 'Present' : value === 0 ? 'Absent' : ''}
                        />
                        <Tooltip 
                          content={({ active, payload, label }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              return (
                                <div className="bg-white p-3 border rounded shadow-lg text-xs">
                                  <p className="font-medium mb-1">{label}</p>
                                  <p className="text-slate-500 mb-2">{new Date(data.date).toLocaleDateString()}</p>
                                  {currentAttendanceMembers.map((memberId) => {
                                    const member = podMembers.find(m => m.id === memberId);
                                    if (!member) return null;
                                    const memberColors = ['#4f46e5', '#059669', '#dc2626', '#9333ea', '#ea580c'];
                                    const originalIndex = podMembers.findIndex(m => m.id === memberId);
                                    const memberName = member.displayName;
                                    return (
                                      <p key={memberName} style={{ color: memberColors[originalIndex] }}>
                                        {memberName}: {data[memberName] === 1 ? 'Present' : 'Absent'}
                                      </p>
                                    );
                                  })}
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        {/* Render a bar for each selected pod member */}
                        {currentAttendanceMembers.map((memberId) => {
                          const member = podMembers.find(m => m.id === memberId);
                          if (!member) return null;
                          const memberColors = ['#4f46e5', '#059669', '#dc2626', '#9333ea', '#ea580c'];
                          const memberName = member.displayName;
                          const originalIndex = podMembers.findIndex(m => m.id === memberId);
                          return (
                            <Bar 
                              key={memberName}
                              dataKey={memberName}
                              fill={memberColors[originalIndex]}
                              opacity={0.8}
                            />
                          );
                        })}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  
                  {/* Attendance Legend */}
                  <div className="flex flex-wrap gap-2 mt-2">
                    {currentAttendanceMembers.map((memberId) => {
                      const member = podMembers.find(m => m.id === memberId);
                      if (!member) return null;
                      const memberColors = ['#4f46e5', '#059669', '#dc2626', '#9333ea', '#ea580c'];
                      const memberName = member.displayName;
                      const originalIndex = podMembers.findIndex(m => m.id === memberId);
                      return (
                        <div key={memberName} className="flex items-center space-x-1">
                          <div 
                            className="w-3 h-3 rounded"
                            style={{ backgroundColor: memberColors[originalIndex] }}
                          />
                          <span className="text-xs text-slate-600">{memberName}</span>
                        </div>
                      );
                    })}
                  </div>
                  
                  {/* Member selector for attendance chart */}
                  <div className="flex flex-col space-y-2 mt-3 pt-3 border-t border-slate-200">
                    <span className="text-xs text-slate-600 font-medium">Show members in chart:</span>
                    <div className="flex flex-wrap gap-1">
                      {podMembers.map((member) => {
                        const isSelected = currentAttendanceMembers.includes(member.id);
                        const memberColors = ['#4f46e5', '#059669', '#dc2626', '#9333ea', '#ea580c'];
                        const colorIndex = podMembers.findIndex(m => m.id === member.id);
                        return (
                          <button
                            key={member.id}
                            onClick={() => {
                              if (isSelected) {
                                setSelectedAttendanceMembers(prev => prev.filter(id => id !== member.id));
                              } else {
                                setSelectedAttendanceMembers(prev => [...prev, member.id]);
                              }
                            }}
                            className={`px-2 py-1 text-xs rounded border transition-all ${
                              isSelected 
                                ? 'text-white border-transparent shadow-sm' 
                                : 'text-slate-600 border-slate-300 hover:border-slate-400'
                            }`}
                            style={isSelected ? { backgroundColor: memberColors[colorIndex] } : {}}
                          >
                            {member.displayName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Timer Bar */}
      {isTimerSticky && selectedMemberId && (
        <div className="fixed top-0 left-0 right-0 bg-white/95 backdrop-blur-sm border-b border-slate-200 shadow-lg z-30">
          <div className="max-w-6xl mx-auto px-4 py-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Clock className="w-4 h-4 text-orange-600" />
                <span className="font-medium text-slate-900 text-sm">Pod Timer</span>
                {timerSession && (
                  <div className="text-sm font-mono font-bold text-slate-900">
                    {formatTime(timerSession.remainingSeconds || 0)}
                  </div>
                )}
              </div>
              
              <div className="flex items-center space-x-2">
                <div className="flex items-center space-x-2 text-xs text-slate-600">
                  {podMembers.length > 0 && <span>{Math.floor(timerDuration / podMembers.length)} min/person</span>}
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min="5"
                      max="300"
                      value={timerDuration}
                      onChange={(e) => setTimerDuration(Number(e.target.value))}
                      className="w-12 px-1 py-0.5 text-xs border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                      disabled={timerSession?.status === 'running' || timerSession?.status === 'paused'}
                    />
                    <span>min</span>
                  </div>
                </div>
                
                {(!timerSession || timerSession.status === 'stopped') && (
                  <Button
                    size="sm"
                    onClick={() => startTimerMutation.mutate()}
                    disabled={startTimerMutation.isPending}
                    className="h-7 px-3 text-xs"
                  >
                    <Play className="w-3 h-3 mr-1" />
                    Start
                  </Button>
                )}
                
                {timerSession?.status === 'running' && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => pauseTimerMutation.mutate()}
                      disabled={pauseTimerMutation.isPending}
                      className="h-7 px-2"
                    >
                      <Pause className="w-3 h-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => stopTimerMutation.mutate()}
                      disabled={stopTimerMutation.isPending}
                      className="h-7 px-2"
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
                      className="h-7 px-2"
                    >
                      <Play className="w-3 h-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => stopTimerMutation.mutate()}
                      disabled={stopTimerMutation.isPending}
                      className="h-7 px-2"
                    >
                      <Square className="w-3 h-3" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <main className={`max-w-6xl mx-auto px-4 py-6 ${isTimerSticky ? 'pt-16' : ''}`}>
        {/* Week Navigation */}
        <Card className="mb-4">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-4">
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

        {/* Weekly Summary */}
        <Card className="mb-4">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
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

        {/* Habit Tracker Grid - Mobile Optimized */}
        <Card className="overflow-hidden mb-4">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold text-slate-900">Habit Tracker</h3>
              <Button
                onClick={handleAddHabit}
                size="sm"
                className="flex items-center space-x-2"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Add Habit</span>
                <span className="sm:hidden">Add</span>
              </Button>
            </div>
            
            {/* Mobile Week Header */}
            <div className="md:hidden mb-4 text-center bg-slate-50 p-3 rounded-lg">
              <h4 className="text-lg font-semibold text-slate-800 mb-1">
                {formatWeekTitle(currentDate)}
              </h4>
              <p className="text-sm text-slate-600">Tap to cycle: Empty → ✓ → ✗ → Empty</p>
            </div>
            
            {/* Desktop Grid */}
            <div className="hidden md:block overflow-x-auto">
              <DndContext
                sensors={sensors}
                collisionDetection={rectIntersection}
                onDragEnd={handleDragEnd}
                onDragStart={(event) => {
                  document.body.style.cursor = 'grabbing';
                }}
                onDragCancel={() => {
                  document.body.style.cursor = '';
                  setDraggedItems(null); // Clear optimistic updates
                }}
              >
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

                  {/* Desktop Habit Rows */}
                  <SortableContext items={currentHabits.map(h => h.id)} strategy={verticalListSortingStrategy}>
                    {currentHabits.map((habit) => {
                      const habitStat = stats.habitStats?.find(s => s.id === habit.id);
                      return (
                        <SortableHabitRow
                          key={habit.id}
                          habit={habit}
                          habitStat={habitStat}
                          weekDates={weekDates}
                          editingHabitNames={editingHabitNames}
                          onHabitNameChange={handleHabitNameChange}
                          onHabitNameSave={handleHabitNameSave}
                          onDeleteHabit={handleDeleteHabit}
                          onWeeklyTargetChange={handleWeeklyTargetChange}
                          onToggleHabit={handleToggleHabit}
                          getHabitState={getHabitState}
                        />
                      );
                    })}
                  </SortableContext>
                </div>
              </DndContext>
            </div>
            
            {/* Mobile Habit Layout */}
            <div className="md:hidden space-y-4">
              <DndContext
                sensors={sensors}
                collisionDetection={rectIntersection}
                onDragEnd={handleDragEnd}
                onDragStart={() => {
                  document.body.style.cursor = 'grabbing';
                }}
                onDragCancel={() => {
                  document.body.style.cursor = '';
                }}
              >
                <SortableContext items={currentHabits.map(h => h.id)} strategy={verticalListSortingStrategy}>
                  {currentHabits.map((habit) => {
                    const habitStat = stats.habitStats?.find(s => s.id === habit.id);
                    return (
                      <SortableHabitCard
                        key={habit.id}
                        habit={habit}
                        habitStat={habitStat}
                        weekDates={weekDates}
                        editingHabitNames={editingHabitNames}
                        onHabitNameChange={handleHabitNameChange}
                        onHabitNameSave={handleHabitNameSave}
                        onDeleteHabit={handleDeleteHabit}
                        onToggleHabit={handleToggleHabit}
                        getHabitState={getHabitState}
                        updateHabitMutation={updateHabitMutation}
                      />
                    );
                  })}
                </SortableContext>
              </DndContext>
            </div>
          </CardContent>
        </Card>

        {/* Daily Notes */}
        <div className="mb-4">
          <div 
            className="flex items-center justify-between cursor-pointer py-2 hover:bg-slate-50 rounded transition-colors"
            onClick={() => setIsDailyNotesCollapsed(!isDailyNotesCollapsed)}
          >
            <h3 className="text-lg font-semibold text-slate-900">Daily Notes</h3>
            {isDailyNotesCollapsed ? (
              <ChevronDown className="w-5 h-5 text-slate-600" />
            ) : (
              <ChevronUp className="w-5 h-5 text-slate-600" />
            )}
          </div>
          
          {!isDailyNotesCollapsed && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mt-4">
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
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleSaveDailyNote(dateStr);
                          }
                        }}
                        className="w-full h-24 text-sm text-slate-700 placeholder-slate-400 border border-slate-200 rounded-lg resize-none focus:ring-2 focus:ring-indigo-600 focus:border-transparent"
                      />
                      <div className="text-xs text-slate-400 mt-1">Press Enter to save</div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Weekly Notes Section */}
        <div className="mb-4">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">
            Weekly Notes - {podMembers.find(m => m.id === selectedMemberId)?.displayName}
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardContent className="p-4">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Last Week's Commitments
                </label>
                <Textarea
                  value={editingWeeklyNotes.lastWeeksCommitments}
                  onChange={(e) => setEditingWeeklyNotes(prev => ({ ...prev, lastWeeksCommitments: e.target.value }))}
                  placeholder="What did you commit to last week?"
                  className="min-h-20 text-sm"
                  disabled={saveWeeklyNotesMutation.isPending}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSaveWeeklyNotes();
                    }
                  }}
                />
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Next Week's Commitments
                </label>
                <Textarea
                  value={editingWeeklyNotes.nextWeeksCommitments}
                  onChange={(e) => setEditingWeeklyNotes(prev => ({ ...prev, nextWeeksCommitments: e.target.value }))}
                  placeholder="What will you commit to next week?"
                  className="min-h-20 text-sm"
                  disabled={saveWeeklyNotesMutation.isPending}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSaveWeeklyNotes();
                    }
                  }}
                />
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Habits I Struggled With This Week
                </label>
                <Textarea
                  value={editingWeeklyNotes.struggledHabits}
                  onChange={(e) => setEditingWeeklyNotes(prev => ({ ...prev, struggledHabits: e.target.value }))}
                  placeholder="Which habits were challenging this week?"
                  className="min-h-20 text-sm"
                  disabled={saveWeeklyNotesMutation.isPending}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSaveWeeklyNotes();
                    }
                  }}
                />
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Habits That Worked This Week
                </label>
                <Textarea
                  value={editingWeeklyNotes.workedHabits}
                  onChange={(e) => setEditingWeeklyNotes(prev => ({ ...prev, workedHabits: e.target.value }))}
                  placeholder="Which habits went well this week?"
                  className="min-h-20 text-sm"
                  disabled={saveWeeklyNotesMutation.isPending}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSaveWeeklyNotes();
                    }
                  }}
                />
              </CardContent>
            </Card>
          </div>
          
          {saveWeeklyNotesMutation.isPending && (
            <div className="text-xs text-slate-500 mt-2">Saving...</div>
          )}
          <div className="text-xs text-slate-400 mt-2">Press Enter to save</div>
        </div>

        {/* Habit Details */}
        <Card>
          <CardContent className="p-4">
            <h3 className="text-lg font-semibold text-slate-900 mb-3">Habit Details</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {stats.habitStats?.map((habitStat) => (
                <div key={habitStat.id} className="bg-slate-50 rounded-lg p-4">
                  <div className="font-medium text-slate-900 mb-2">{habitStat.name}</div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-slate-600">Progress</span>
                    <span className="text-sm font-medium">
                      {habitStat.completed}/{habitStat.target} ({habitStat.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div 
                      className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${habitStat.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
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
