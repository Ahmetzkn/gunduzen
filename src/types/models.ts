export type TaskStatus = 'pending' | 'completed' | 'partial' | 'failed' | 'postponed';

export type TimeSlot = 'sabah' | 'ogle' | 'aksam' | 'gece' | 'esnek';

export type DayMood = 'harika' | 'verimli' | 'idare' | 'dagildim';

export interface Task {
  id: number;
  title: string;
  date: string; // YYYY-MM-DD
  time_slot: TimeSlot;
  time_label: string | null;
  status: TaskStatus;
  fail_reason_tag: string | null;
  fail_reason_note: string | null;
  postpone_count: number;
  template_id: number | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Template {
  id: number;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  created_at: string;
}

export interface TemplateItem {
  id: number;
  template_id: number;
  title: string;
  time_slot: TimeSlot;
  time_label: string | null;
  sort_order: number;
}

export interface TemplateWithItems extends Template {
  items: TemplateItem[];
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  mood: DayMood;
  summary_note: string | null;
  completion_rate: number; // 0..100
  completed_count: number;
  partial_count: number;
  failed_count: number;
  total_count: number;
  is_closed: number; // 0 or 1
  closed_at: string | null;
}

export interface ReasonTag {
  id: number;
  label: string;
  color: string;
  is_default: number; // 0 or 1
}

export interface ReminderSetting {
  id: number;
  title: string;
  body: string;
  hour: number;
  minute: number;
  enabled: number; // 0 or 1
  notification_id: string | null;
}

export interface DayScoreSummary {
  total: number;
  completed: number;
  partial: number;
  failed: number;
  postponed: number;
  pending: number;
  /** Completion rate (0..100). Completed = 100%, Partial = 50%. Excludes postponed from denominator if desired, or includes active tasks. */
  rate: number;
}

export interface DailyTrendPoint {
  date: string;
  shortLabel: string;
  rate: number;
  total: number;
  isClosed: boolean;
  hitTarget: boolean; // rate >= 70 && total > 0
}

export interface ReasonStat {
  tag: string;
  count: number;
  percentage: number;
  color: string;
}

export interface TimeSlotFailureStat {
  slot: TimeSlot;
  label: string;
  failedCount: number;
  totalCount: number;
}

export interface PostponedTaskStat {
  title: string;
  maxPostponeCount: number;
  latestDate: string;
}

export interface AnalyticsSummary {
  periodDays: 7 | 30;
  totalTasks: number;
  completedCount: number;
  partialCount: number;
  failedCount: number;
  postponedCount: number;
  pendingCount: number;
  overallRate: number;
  currentStreak: number;
  bestStreak: number;
  dailyTrend: DailyTrendPoint[];
  reasonBreakdown: ReasonStat[];
  timeSlotFailures: TimeSlotFailureStat[];
  chronicPostponed: PostponedTaskStat[];
  recentLogs: DailyLog[];
  mirrorMessage: string;
}
