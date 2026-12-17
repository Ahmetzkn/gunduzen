import { getDatabase, seedTemplatesForProfile } from '@/db/database';
import {
  AnalyticsSummary,
  BackupPayload,
  DailyLog,
  DailyTrendPoint,
  DayMood,
  DayScoreSummary,
  EnergyLevel,
  OnboardingProfile,
  PinnedChip,
  PostponedTaskStat,
  ReasonStat,
  ReasonTag,
  ReminderSetting,
  Task,
  TemplateItem,
  TemplateWithItems,
  ThemeMode,
  TimeSlot,
  TimeSlotFailureStat,
  WeeklyFreezeStatus,
} from '@/types/models';
import {
  addDays,
  getDateRangeEndingAt,
  getShortWeekday,
  getTodayStr,
  getWeekdayIndex,
  parseDateStr,
  TIME_SLOT_LIST,
  TIME_SLOT_META,
  toDateStr,
} from '@/utils/date';

const STREAK_TARGET_PERCENT = 70;

export const XP_REWARDS = {
  completedNormal: 20,
  completedHigh: 30,
  completedLow: 15,
  partial: 10,
  honestFail: 10, // Öz-Farkındalık Puanı!
  deepWorkBonus: 15,
} as const;

interface RawTemplateRow {
  id: number;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  weekdays: string | null;
  auto_apply: number | null;
  created_at: string;
}

function parseWeekdaysCsv(csv: string | null | undefined): number[] {
  if (!csv) return [];
  return csv
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
}

function serializeWeekdaysCsv(days: number[]): string {
  const unique = Array.from(
    new Set(days.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))
  );
  return unique.join(',');
}

/** Returns YYYY-MM-DD for Monday of the ISO week containing dateStr */
function getWeekStartMonday(dateStr: string): string {
  const d = parseDateStr(dateStr);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return toDateStr(d);
}

export function computeDayScore(tasks: Task[]): DayScoreSummary {
  let completed = 0;
  let partial = 0;
  let failed = 0;
  let postponed = 0;
  let pending = 0;
  let totalFocusMin = 0;
  let deepWorkBonusMin = 0;
  let dayXp = 0;

  for (const t of tasks) {
    if (t.status === 'completed') completed++;
    else if (t.status === 'partial') partial++;
    else if (t.status === 'failed') failed++;
    else if (t.status === 'postponed') postponed++;
    else pending++;

    totalFocusMin += t.actual_focus_min || 0;
    deepWorkBonusMin += t.deep_work_bonus || 0;
    dayXp += t.xp_earned || 0;
  }

  const activeTotal = completed + partial + failed + pending;
  const weightedCompleted = completed + partial * 0.5;
  const rate = activeTotal > 0 ? Math.round((weightedCompleted / activeTotal) * 100) : 0;

  return {
    total: tasks.length,
    completed,
    partial,
    failed,
    postponed,
    pending,
    rate,
    totalFocusMin,
    deepWorkBonusMin,
    dayXp,
  };
}

// ---------------- APP SETTINGS (THEME & QUOTA) ----------------

export async function getThemeMode(): Promise<ThemeMode> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'theme_mode'`
  );
  return row?.value === 'paper' ? 'paper' : 'obsidian';
}

export async function setThemeMode(mode: ThemeMode): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('theme_mode', ?)`,
    [mode]
  );
}

export async function getDailyFocusQuota(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'daily_focus_quota_min'`
  );
  const parsed = Number(row?.value);
  return Number.isFinite(parsed) && parsed >= 30 ? parsed : 120;
}

export async function setDailyFocusQuota(minutes: number): Promise<void> {
  const db = await getDatabase();
  const clamped = Math.max(30, Math.min(480, Math.round(minutes)));
  await db.runAsync(
    `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('daily_focus_quota_min', ?)`,
    [String(clamped)]
  );
}

// ---------------- ONBOARDING ----------------

export async function isOnboardingDone(): Promise<boolean> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'onboarding_done'`
  );
  return row?.value === '1';
}

export async function completeOnboarding(input: {
  profile: OnboardingProfile;
  closeHour: number;
  closeMinute: number;
  replaceTemplates: boolean;
}): Promise<void> {
  const db = await getDatabase();

  if (input.replaceTemplates) {
    await seedTemplatesForProfile(db, input.profile, true);
  }

  const eveningRem = await db.getFirstAsync<ReminderSetting>(
    `SELECT * FROM reminders WHERE title LIKE '%Kapat%' ORDER BY id ASC LIMIT 1`
  );
  if (eveningRem) {
    await db.runAsync(
      `UPDATE reminders SET hour = ?, minute = ?, enabled = 1 WHERE id = ?`,
      [input.closeHour, input.closeMinute, eveningRem.id]
    );
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('onboarding_done', '1')`
  );
}

// ---------------- TASKS ----------------

export async function getTasksForDate(date: string): Promise<Task[]> {
  const db = await getDatabase();
  // Pure flow-based priority order so user can reorder freely without clock handcuffs
  return db.getAllAsync<Task>(
    `SELECT * FROM tasks WHERE date = ? ORDER BY sort_order ASC, id ASC`,
    [date]
  );
}

export async function moveTaskOrder(
  date: string,
  taskId: number,
  direction: 'up' | 'down'
): Promise<void> {
  const db = await getDatabase();
  const tasks = await getTasksForDate(date);
  const idx = tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return;

  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= tasks.length) return;

  const reordered = [...tasks];
  const [moved] = reordered.splice(idx, 1);
  reordered.splice(swapIdx, 0, moved);

  await db.withTransactionAsync(async () => {
    for (let i = 0; i < reordered.length; i++) {
      await db.runAsync(`UPDATE tasks SET sort_order = ? WHERE id = ?`, [
        i,
        reordered[i].id,
      ]);
    }
  });
}

export async function addTask(input: {
  title: string;
  date: string;
  time_slot?: TimeSlot;
  time_label?: string | null;
  duration_min?: number;
  energy_level?: EnergyLevel;
  template_id?: number | null;
  postpone_count?: number;
}): Promise<Task> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const slot: TimeSlot = input.time_slot ?? 'esnek';
  const cleanTitle = input.title.trim();
  const cleanTimeLabel = input.time_label?.trim() || null;
  const durationMin = Math.max(5, Math.min(300, input.duration_min ?? 30));
  const energyLevel: EnergyLevel = input.energy_level ?? 'normal';

  const maxRow = await db.getFirstAsync<{ maxOrder: number | null }>(
    `SELECT MAX(sort_order) as maxOrder FROM tasks WHERE date = ?`,
    [input.date]
  );
  const nextOrder = (maxRow?.maxOrder ?? -1) + 1;

  const res = await db.runAsync(
    `INSERT INTO tasks
      (title, date, time_slot, time_label, status, fail_reason_tag, fail_reason_note, postpone_count, template_id, sort_order, duration_min, actual_focus_min, deep_work_bonus, energy_level, xp_earned, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'pending', NULL, NULL, ?, ?, ?, ?, 0, 0, ?, 0, ?, ?)`,
    [
      cleanTitle,
      input.date,
      slot,
      cleanTimeLabel,
      input.postpone_count ?? 0,
      input.template_id ?? null,
      nextOrder,
      durationMin,
      energyLevel,
      now,
      now,
    ]
  );

  const created = await db.getFirstAsync<Task>(`SELECT * FROM tasks WHERE id = ?`, [
    res.lastInsertRowId,
  ]);
  if (!created) {
    throw new Error('Görev kaydedilemedi.');
  }
  return created;
}

export async function updateTaskDetails(
  id: number,
  updates: {
    title: string;
    time_slot: TimeSlot;
    time_label: string | null;
    duration_min?: number;
    energy_level?: EnergyLevel;
  }
): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const current = await db.getFirstAsync<Task>(`SELECT * FROM tasks WHERE id = ?`, [id]);
  if (!current) return;

  await db.runAsync(
    `UPDATE tasks
     SET title = ?, time_slot = ?, time_label = ?, duration_min = ?, energy_level = ?, updated_at = ?
     WHERE id = ?`,
    [
      updates.title.trim(),
      updates.time_slot,
      updates.time_label?.trim() || null,
      updates.duration_min ?? current.duration_min ?? 30,
      updates.energy_level ?? current.energy_level ?? 'normal',
      now,
      id,
    ]
  );
}

export async function deleteTask(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM tasks WHERE id = ?`, [id]);
}

function xpForCompletion(energy: EnergyLevel, deepWorkBonus: number): number {
  const base =
    energy === 'high'
      ? XP_REWARDS.completedHigh
      : energy === 'low'
        ? XP_REWARDS.completedLow
        : XP_REWARDS.completedNormal;
  return base + (deepWorkBonus > 0 ? XP_REWARDS.deepWorkBonus : 0);
}

export async function markTaskCompleted(id: number): Promise<{ xpEarned: number }> {
  const db = await getDatabase();
  const task = await db.getFirstAsync<Task>(`SELECT * FROM tasks WHERE id = ?`, [id]);
  const energy: EnergyLevel = task?.energy_level ?? 'normal';
  const xpEarned = xpForCompletion(energy, task?.deep_work_bonus ?? 0);
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE tasks
     SET status = 'completed', fail_reason_tag = NULL, fail_reason_note = NULL, xp_earned = ?, updated_at = ?
     WHERE id = ?`,
    [xpEarned, now, id]
  );
  return { xpEarned };
}

export async function completeTaskFocusSession(
  id: number,
  focusedMinutes: number,
  extraMinutes: number
): Promise<{
  xpEarned: number;
  deepWorkBonus: number;
  totalFocusedToday: number;
  quotaMinutes: number;
  quotaExceeded: boolean;
  suggestedDeferTask: Task | null;
}> {
  const db = await getDatabase();
  const task = await db.getFirstAsync<Task>(`SELECT * FROM tasks WHERE id = ?`, [id]);
  if (!task) {
    throw new Error('Görev bulunamadı.');
  }

  const safeFocused = Math.max(1, Math.round(focusedMinutes));
  const safeExtra = Math.max(0, Math.round(extraMinutes));
  const xpEarned = xpForCompletion(task.energy_level, safeExtra);
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE tasks
     SET status = 'completed',
         actual_focus_min = ?,
         deep_work_bonus = ?,
         fail_reason_tag = NULL,
         fail_reason_note = NULL,
         xp_earned = ?,
         updated_at = ?
     WHERE id = ?`,
    [safeFocused, safeExtra, xpEarned, now, id]
  );

  const [todayTasks, quotaMinutes] = await Promise.all([
    getTasksForDate(task.date),
    getDailyFocusQuota(),
  ]);
  const score = computeDayScore(todayTasks);
  const quotaExceeded = score.totalFocusMin >= quotaMinutes;

  // Smart rebalancing: if Deep Work bonus happened OR daily quota met, suggest moving 1 pending low/normal task to tomorrow guilt-free
  let suggestedDeferTask: Task | null = null;
  if (safeExtra > 0 || quotaExceeded) {
    const remainingPending = todayTasks.filter(
      (t) => t.id !== id && t.status === 'pending'
    );
    if (remainingPending.length > 0) {
      // Prefer deferring low/normal energy or latest time-slot pending task
      suggestedDeferTask =
        remainingPending.find((t) => t.energy_level === 'low') ??
        remainingPending[remainingPending.length - 1];
    }
  }

  return {
    xpEarned,
    deepWorkBonus: safeExtra,
    totalFocusedToday: score.totalFocusMin,
    quotaMinutes,
    quotaExceeded,
    suggestedDeferTask,
  };
}

export async function markTaskPartial(
  id: number,
  note?: string | null
): Promise<{ xpEarned: number }> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks
     SET status = 'partial', fail_reason_tag = NULL, fail_reason_note = ?, xp_earned = ?, updated_at = ?
     WHERE id = ?`,
    [note?.trim() || null, XP_REWARDS.partial, now, id]
  );
  return { xpEarned: XP_REWARDS.partial };
}

export async function markTaskFailed(
  id: number,
  reasonTag: string,
  reasonNote?: string | null
): Promise<{ awarenessXp: number }> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks
     SET status = 'failed', fail_reason_tag = ?, fail_reason_note = ?, xp_earned = ?, updated_at = ?
     WHERE id = ?`,
    [reasonTag.trim(), reasonNote?.trim() || null, XP_REWARDS.honestFail, now, id]
  );
  return { awarenessXp: XP_REWARDS.honestFail };
}

export async function resetTaskToPending(id: number): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks
     SET status = 'pending', fail_reason_tag = NULL, fail_reason_note = NULL, xp_earned = 0, updated_at = ?
     WHERE id = ?`,
    [now, id]
  );
}

export async function postponeTaskToTomorrow(
  id: number,
  guiltFree = false
): Promise<{ nextDate: string; newPostponeCount: number }> {
  const db = await getDatabase();
  const task = await db.getFirstAsync<Task>(`SELECT * FROM tasks WHERE id = ?`, [id]);
  if (!task) {
    throw new Error('Görev bulunamadı.');
  }

  const nextDate = addDays(task.date, 1);
  // Guilt-free rebalance shifts don't penalize postpone_count!
  const newPostponeCount = guiltFree ? task.postpone_count : task.postpone_count + 1;
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE tasks SET status = 'postponed', updated_at = ? WHERE id = ?`,
    [now, id]
  );

  const existing = await db.getFirstAsync<Task>(
    `SELECT * FROM tasks WHERE date = ? AND LOWER(title) = LOWER(?) AND status = 'pending'`,
    [nextDate, task.title]
  );

  if (existing) {
    await db.runAsync(
      `UPDATE tasks SET postpone_count = ?, updated_at = ? WHERE id = ?`,
      [Math.max(existing.postpone_count, newPostponeCount), now, existing.id]
    );
  } else {
    await addTask({
      title: task.title,
      date: nextDate,
      time_slot: task.time_slot,
      time_label: task.time_label,
      duration_min: task.duration_min,
      energy_level: task.energy_level,
      template_id: task.template_id,
      postpone_count: newPostponeCount,
    });
  }

  return { nextDate, newPostponeCount };
}

// ---------------- PINNED MICRO-CHIPS (USER CUSTOMIZABLE) ----------------

export async function getPinnedChips(): Promise<PinnedChip[]> {
  const db = await getDatabase();
  return db.getAllAsync<PinnedChip>(
    `SELECT * FROM pinned_chips ORDER BY sort_order ASC, id ASC`
  );
}

export async function addPinnedChip(input: {
  title: string;
  duration_min?: number;
  energy_level?: EnergyLevel;
  time_slot?: TimeSlot;
}): Promise<void> {
  const db = await getDatabase();
  const maxRow = await db.getFirstAsync<{ maxOrder: number | null }>(
    `SELECT MAX(sort_order) as maxOrder FROM pinned_chips`
  );
  const nextOrder = (maxRow?.maxOrder ?? -1) + 1;
  await db.runAsync(
    `INSERT OR REPLACE INTO pinned_chips (title, duration_min, energy_level, time_slot, sort_order)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.title.trim(),
      Math.max(5, Math.min(300, input.duration_min ?? 30)),
      input.energy_level ?? 'normal',
      input.time_slot ?? 'esnek',
      nextOrder,
    ]
  );
}

export async function deletePinnedChip(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM pinned_chips WHERE id = ?`, [id]);
}

// ---------------- STREAK FREEZE (1 PER WEEK) ----------------

export async function getWeeklyFreezeStatus(): Promise<WeeklyFreezeStatus> {
  const db = await getDatabase();
  const today = getTodayStr();
  const yesterday = addDays(today, -1);
  const weekStart = getWeekStartMonday(today);
  const weekEnd = addDays(weekStart, 6);

  const usedRow = await db.getFirstAsync<{ date: string }>(
    `SELECT date FROM streak_freezes WHERE date >= ? AND date <= ? LIMIT 1`,
    [weekStart, weekEnd]
  );

  // Check if yesterday missed >= 70% target
  const yesterdayTasks = await getTasksForDate(yesterday);
  const yScore = computeDayScore(yesterdayTasks);
  const yActive = yScore.completed + yScore.partial + yScore.failed + yScore.pending;
  const yesterdayHit = yActive > 0 && yScore.rate >= STREAK_TARGET_PERCENT;

  const alreadyFrozenYesterday = await db.getFirstAsync<{ date: string }>(
    `SELECT date FROM streak_freezes WHERE date = ?`,
    [yesterday]
  );

  return {
    usedThisWeek: Boolean(usedRow),
    frozenDateThisWeek: usedRow?.date ?? null,
    canFreezeYesterday: !usedRow && !yesterdayHit && !alreadyFrozenYesterday,
    yesterdayDate: yesterday,
  };
}

export async function useStreakFreeze(date: string): Promise<void> {
  const db = await getDatabase();
  const status = await getWeeklyFreezeStatus();
  if (status.usedThisWeek) {
    throw new Error('Bu haftaki 1 zincir dondurma hakkını zaten kullandın.');
  }
  await db.runAsync(
    `INSERT OR REPLACE INTO streak_freezes (date, created_at) VALUES (?, ?)`,
    [date, new Date().toISOString()]
  );
}

// ---------------- DAILY LOGS (GÜNÜ KAPAT) ----------------

export async function getDailyLog(date: string): Promise<DailyLog | null> {
  const db = await getDatabase();
  return db.getFirstAsync<DailyLog>(`SELECT * FROM daily_logs WHERE date = ?`, [date]);
}

export async function closeDay(
  date: string,
  mood: DayMood,
  summaryNote?: string | null
): Promise<DailyLog> {
  const db = await getDatabase();
  const tasks = await getTasksForDate(date);
  const score = computeDayScore(tasks);
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO daily_logs
      (date, mood, summary_note, completion_rate, completed_count, partial_count, failed_count, total_count, is_closed, closed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
     ON CONFLICT(date) DO UPDATE SET
      mood = excluded.mood,
      summary_note = excluded.summary_note,
      completion_rate = excluded.completion_rate,
      completed_count = excluded.completed_count,
      partial_count = excluded.partial_count,
      failed_count = excluded.failed_count,
      total_count = excluded.total_count,
      is_closed = 1,
      closed_at = excluded.closed_at`,
    [
      date,
      mood,
      summaryNote?.trim() || null,
      score.rate,
      score.completed,
      score.partial,
      score.failed,
      score.total,
      now,
    ]
  );

  const saved = await getDailyLog(date);
  if (!saved) {
    throw new Error('Gün kapanışı kaydedilemedi.');
  }
  return saved;
}

export async function reopenDay(date: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE daily_logs SET is_closed = 0 WHERE date = ?`, [date]);
}

// ---------------- TEMPLATES ----------------

export async function getTemplatesWithItems(): Promise<TemplateWithItems[]> {
  const db = await getDatabase();
  const rawTemplates = await db.getAllAsync<RawTemplateRow>(
    `SELECT * FROM templates ORDER BY id ASC`
  );
  const items = await db.getAllAsync<TemplateItem>(
    `SELECT * FROM template_items ORDER BY sort_order ASC, id ASC`
  );

  const itemsByTpl = new Map<number, TemplateItem[]>();
  for (const item of items) {
    const list = itemsByTpl.get(item.template_id) ?? [];
    list.push({
      ...item,
      duration_min: item.duration_min ?? 30,
      energy_level: item.energy_level ?? 'normal',
    });
    itemsByTpl.set(item.template_id, list);
  }

  return rawTemplates.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    color: t.color,
    icon: t.icon,
    weekdays: parseWeekdaysCsv(t.weekdays),
    auto_apply: t.auto_apply ?? 0,
    created_at: t.created_at,
    items: (itemsByTpl.get(t.id) ?? []).sort((a, b) => {
      const slotDiff =
        (TIME_SLOT_META[a.time_slot]?.order ?? 99) -
        (TIME_SLOT_META[b.time_slot]?.order ?? 99);
      if (slotDiff !== 0) return slotDiff;
      return a.sort_order - b.sort_order;
    }),
  }));
}

export async function updateTemplateAutoApply(
  templateId: number,
  enabled: boolean
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE templates SET auto_apply = ? WHERE id = ?`, [
    enabled ? 1 : 0,
    templateId,
  ]);
}

/**
 * Automatically loads templates marked `auto_apply = 1` for today's weekday
 * ONCE per calendar day (even if user deletes a task later, it won't re-add).
 */
export async function autoApplyTemplatesIfNeeded(
  date: string
): Promise<{ appliedNames: string[]; addedCount: number }> {
  if (date !== getTodayStr()) {
    return { appliedNames: [], addedCount: 0 };
  }

  const db = await getDatabase();
  const metaKey = `auto_applied_${date}`;
  const already = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = ?`,
    [metaKey]
  );
  if (already?.value === '1') {
    return { appliedNames: [], addedCount: 0 };
  }

  const templates = await getTemplatesWithItems();
  const weekday = getWeekdayIndex(date);
  const eligible = templates.filter(
    (t) => t.auto_apply === 1 && t.weekdays.includes(weekday) && t.items.length > 0
  );

  if (eligible.length === 0) {
    return { appliedNames: [], addedCount: 0 };
  }

  let totalAdded = 0;
  const appliedNames: string[] = [];
  for (const tpl of eligible) {
    const res = await applyTemplateToDate(tpl.id, date);
    if (res.addedCount > 0) {
      totalAdded += res.addedCount;
      appliedNames.push(tpl.name);
    }
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, '1')`,
    [metaKey]
  );

  return { appliedNames, addedCount: totalAdded };
}

export async function getSuggestedTemplatesForDate(
  date: string,
  allTemplates?: TemplateWithItems[],
  existingTasks?: Task[]
): Promise<TemplateWithItems[]> {
  const weekday = getWeekdayIndex(date);
  const templates = allTemplates ?? (await getTemplatesWithItems());
  const tasks = existingTasks ?? (await getTasksForDate(date));
  const existingTitles = new Set(tasks.map((t) => t.title.trim().toLowerCase()));

  return templates.filter((tpl) => {
    if (!tpl.weekdays.includes(weekday) || tpl.items.length === 0) return false;
    return tpl.items.some((item) => !existingTitles.has(item.title.trim().toLowerCase()));
  });
}

export async function createTemplate(input: {
  name: string;
  description?: string | null;
  color?: string;
  icon?: string;
  weekdays?: number[];
}): Promise<number> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const res = await db.runAsync(
    `INSERT INTO templates (name, description, color, icon, weekdays, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.name.trim(),
      input.description?.trim() || null,
      input.color ?? '#6366F1',
      input.icon ?? 'layers-outline',
      serializeWeekdaysCsv(input.weekdays ?? []),
      now,
    ]
  );
  return res.lastInsertRowId;
}

export async function updateTemplateWeekdays(
  templateId: number,
  weekdays: number[]
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`UPDATE templates SET weekdays = ? WHERE id = ?`, [
    serializeWeekdaysCsv(weekdays),
    templateId,
  ]);
}

export async function deleteTemplate(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM templates WHERE id = ?`, [id]);
}

export async function addTemplateItem(input: {
  template_id: number;
  title: string;
  time_slot: TimeSlot;
  time_label?: string | null;
  duration_min?: number;
  energy_level?: EnergyLevel;
}): Promise<void> {
  const db = await getDatabase();
  const maxRow = await db.getFirstAsync<{ maxOrder: number | null }>(
    `SELECT MAX(sort_order) as maxOrder FROM template_items WHERE template_id = ?`,
    [input.template_id]
  );
  const nextOrder = (maxRow?.maxOrder ?? -1) + 1;

  await db.runAsync(
    `INSERT INTO template_items (template_id, title, time_slot, time_label, duration_min, energy_level, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.template_id,
      input.title.trim(),
      input.time_slot,
      input.time_label?.trim() || null,
      input.duration_min ?? 30,
      input.energy_level ?? 'normal',
      nextOrder,
    ]
  );
}

export async function deleteTemplateItem(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM template_items WHERE id = ?`, [id]);
}

export async function applyTemplateToDate(
  templateId: number,
  date: string
): Promise<{ addedCount: number; skippedCount: number }> {
  const db = await getDatabase();
  const items = await db.getAllAsync<TemplateItem>(
    `SELECT * FROM template_items WHERE template_id = ? ORDER BY sort_order ASC, id ASC`,
    [templateId]
  );
  const existingTasks = await getTasksForDate(date);
  const existingTitles = new Set(existingTasks.map((t) => t.title.trim().toLowerCase()));

  let addedCount = 0;
  let skippedCount = 0;

  for (const item of items) {
    const key = item.title.trim().toLowerCase();
    if (existingTitles.has(key)) {
      skippedCount++;
      continue;
    }
    await addTask({
      title: item.title,
      date,
      time_slot: item.time_slot,
      time_label: item.time_label,
      duration_min: item.duration_min ?? 30,
      energy_level: item.energy_level ?? 'normal',
      template_id: templateId,
    });
    existingTitles.add(key);
    addedCount++;
  }

  return { addedCount, skippedCount };
}

export async function exportSingleTemplateJson(templateId: number): Promise<string> {
  const all = await getTemplatesWithItems();
  const tpl = all.find((t) => t.id === templateId);
  if (!tpl) {
    throw new Error('Şablon bulunamadı.');
  }
  return JSON.stringify(
    {
      type: 'gunduzen_template',
      version: 1,
      name: tpl.name,
      description: tpl.description,
      color: tpl.color,
      weekdays: tpl.weekdays,
      auto_apply: tpl.auto_apply === 1,
      items: tpl.items.map((item) => ({
        title: item.title,
        time_slot: item.time_slot,
        time_label: item.time_label,
        duration_min: item.duration_min,
        energy_level: item.energy_level,
      })),
    },
    null,
    2
  );
}

export async function importSingleTemplateJson(rawJson: string): Promise<{
  templateId: number;
  name: string;
  itemCount: number;
}> {
  let parsed: {
    type?: string;
    name?: string;
    description?: string | null;
    color?: string;
    weekdays?: number[];
    auto_apply?: boolean;
    items?: Array<{
      title?: string;
      time_slot?: TimeSlot;
      time_label?: string | null;
      duration_min?: number;
      energy_level?: EnergyLevel;
    }>;
  };

  try {
    parsed = JSON.parse(rawJson.trim());
  } catch {
    throw new Error('Geçersiz JSON metni. Şablon kodunun tamamını kopyaladığından emin ol.');
  }

  if (!parsed.name || !Array.isArray(parsed.items)) {
    throw new Error('Bu metin geçerli bir GünDüzen şablonu değil.');
  }

  const templateId = await createTemplate({
    name: parsed.name,
    description: parsed.description ?? null,
    color: parsed.color ?? '#6366F1',
    weekdays: Array.isArray(parsed.weekdays) ? parsed.weekdays : [],
  });

  if (parsed.auto_apply) {
    await updateTemplateAutoApply(templateId, true);
  }

  let itemCount = 0;
  for (const item of parsed.items) {
    if (!item.title?.trim()) continue;
    await addTemplateItem({
      template_id: templateId,
      title: item.title.trim(),
      time_slot: item.time_slot ?? 'esnek',
      time_label: item.time_label ?? null,
      duration_min: item.duration_min ?? 30,
      energy_level: item.energy_level ?? 'normal',
    });
    itemCount++;
  }

  return { templateId, name: parsed.name.trim(), itemCount };
}

// ---------------- REASON TAGS ----------------

export async function getReasonTags(): Promise<ReasonTag[]> {
  const db = await getDatabase();
  return db.getAllAsync<ReasonTag>(
    `SELECT * FROM reason_tags ORDER BY is_default DESC, id ASC`
  );
}

export async function addReasonTag(label: string, color = '#F43F5E'): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR IGNORE INTO reason_tags (label, color, is_default) VALUES (?, ?, 0)`,
    [label.trim(), color]
  );
}

export async function deleteReasonTag(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM reason_tags WHERE id = ?`, [id]);
}

// ---------------- REMINDERS ----------------

export async function getReminders(): Promise<ReminderSetting[]> {
  const db = await getDatabase();
  return db.getAllAsync<ReminderSetting>(
    `SELECT * FROM reminders ORDER BY hour ASC, minute ASC, id ASC`
  );
}

export async function updateReminder(
  id: number,
  updates: Partial<
    Pick<ReminderSetting, 'title' | 'body' | 'hour' | 'minute' | 'enabled' | 'notification_id'>
  >
): Promise<void> {
  const db = await getDatabase();
  const current = await db.getFirstAsync<ReminderSetting>(
    `SELECT * FROM reminders WHERE id = ?`,
    [id]
  );
  if (!current) return;

  await db.runAsync(
    `UPDATE reminders
     SET title = ?, body = ?, hour = ?, minute = ?, enabled = ?, notification_id = ?
     WHERE id = ?`,
    [
      updates.title !== undefined ? updates.title.trim() : current.title,
      updates.body !== undefined ? updates.body.trim() : current.body,
      updates.hour !== undefined ? updates.hour : current.hour,
      updates.minute !== undefined ? updates.minute : current.minute,
      updates.enabled !== undefined ? updates.enabled : current.enabled,
      updates.notification_id !== undefined
        ? updates.notification_id
        : current.notification_id,
      id,
    ]
  );
}

export async function addReminder(input: {
  title: string;
  body: string;
  hour: number;
  minute: number;
}): Promise<number> {
  const db = await getDatabase();
  const res = await db.runAsync(
    `INSERT INTO reminders (title, body, hour, minute, enabled, notification_id)
     VALUES (?, ?, ?, ?, 1, NULL)`,
    [input.title.trim(), input.body.trim(), input.hour, input.minute]
  );
  return res.lastInsertRowId;
}

export async function deleteReminder(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM reminders WHERE id = ?`, [id]);
}

// ---------------- JSON & CSV BACKUP / RESTORE ----------------

export async function exportBackupJson(): Promise<string> {
  const db = await getDatabase();
  const [tasks, templates, templateItems, dailyLogs, reasonTags, reminders, freezes, chips] =
    await Promise.all([
      db.getAllAsync<Task>(`SELECT * FROM tasks ORDER BY id ASC`),
      db.getAllAsync<RawTemplateRow>(`SELECT * FROM templates ORDER BY id ASC`),
      db.getAllAsync<TemplateItem>(`SELECT * FROM template_items ORDER BY id ASC`),
      db.getAllAsync<DailyLog>(`SELECT * FROM daily_logs ORDER BY date ASC`),
      db.getAllAsync<ReasonTag>(`SELECT * FROM reason_tags ORDER BY id ASC`),
      db.getAllAsync<ReminderSetting>(`SELECT * FROM reminders ORDER BY id ASC`),
      db.getAllAsync<{ date: string; created_at: string }>(
        `SELECT * FROM streak_freezes ORDER BY date ASC`
      ),
      db.getAllAsync<PinnedChip>(`SELECT * FROM pinned_chips ORDER BY sort_order ASC, id ASC`),
    ]);

  const payload: BackupPayload = {
    app: 'gunduzen',
    version: 2,
    exportedAt: new Date().toISOString(),
    tasks,
    templates: templates.map((t) => ({
      ...t,
      weekdays: t.weekdays ?? '',
      auto_apply: t.auto_apply ?? 0,
    })),
    template_items: templateItems,
    daily_logs: dailyLogs,
    reason_tags: reasonTags,
    reminders,
    streak_freezes: freezes,
    pinned_chips: chips,
  };

  return JSON.stringify(payload, null, 2);
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function exportTasksCsv(): Promise<string> {
  const db = await getDatabase();
  const tasks = await db.getAllAsync<Task>(
    `SELECT * FROM tasks ORDER BY date DESC, sort_order ASC`
  );
  const header = [
    'Tarih',
    'Görev',
    'Zaman Dilimi',
    'Saat',
    'Durum',
    'Efor',
    'Planlanan (dk)',
    'Odaklanılan (dk)',
    'Derin Odak Bonusu (dk)',
    'XP',
    'Sebep Etiketi',
    'Not',
    'Erteleme Sayısı',
  ].join(',');

  const lines = tasks.map((t) =>
    [
      t.date,
      t.title,
      TIME_SLOT_META[t.time_slot]?.label ?? t.time_slot,
      t.time_label ?? '',
      t.status,
      t.energy_level,
      t.duration_min,
      t.actual_focus_min,
      t.deep_work_bonus,
      t.xp_earned,
      t.fail_reason_tag ?? '',
      t.fail_reason_note ?? '',
      t.postpone_count,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [header, ...lines].join('\n');
}

export async function importBackupJson(
  rawJson: string
): Promise<{ tasks: number; templates: number; logs: number }> {
  let parsed: Partial<BackupPayload>;
  try {
    parsed = JSON.parse(rawJson.trim()) as Partial<BackupPayload>;
  } catch {
    throw new Error('Geçersiz JSON formatı. Yedek metninin tamamını yapıştırdığından emin ol.');
  }

  if (parsed.app !== 'gunduzen' || !Array.isArray(parsed.tasks)) {
    throw new Error('Bu metin geçerli bir GünDüzen yedeği değil.');
  }

  const db = await getDatabase();

  const tasks = parsed.tasks ?? [];
  const templates = Array.isArray(parsed.templates) ? parsed.templates : [];
  const templateItems = Array.isArray(parsed.template_items) ? parsed.template_items : [];
  const dailyLogs = Array.isArray(parsed.daily_logs) ? parsed.daily_logs : [];
  const reasonTags = Array.isArray(parsed.reason_tags) ? parsed.reason_tags : [];
  const reminders = Array.isArray(parsed.reminders) ? parsed.reminders : [];
  const freezes = Array.isArray(parsed.streak_freezes) ? parsed.streak_freezes : [];

  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM template_items`);
    await db.runAsync(`DELETE FROM templates`);
    await db.runAsync(`DELETE FROM tasks`);
    await db.runAsync(`DELETE FROM daily_logs`);
    await db.runAsync(`DELETE FROM streak_freezes`);
    if (reasonTags.length > 0) {
      await db.runAsync(`DELETE FROM reason_tags`);
    }
    if (reminders.length > 0) {
      await db.runAsync(`DELETE FROM reminders`);
    }

    for (const tpl of templates) {
      await db.runAsync(
        `INSERT INTO templates (id, name, description, color, icon, weekdays, auto_apply, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tpl.id,
          tpl.name,
          tpl.description ?? null,
          tpl.color ?? '#6366F1',
          tpl.icon ?? 'layers-outline',
          tpl.weekdays ?? '',
          tpl.auto_apply ?? 0,
          tpl.created_at ?? new Date().toISOString(),
        ]
      );
    }

    for (const item of templateItems) {
      await db.runAsync(
        `INSERT INTO template_items (id, template_id, title, time_slot, time_label, duration_min, energy_level, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.template_id,
          item.title,
          item.time_slot ?? 'esnek',
          item.time_label ?? null,
          item.duration_min ?? 30,
          item.energy_level ?? 'normal',
          item.sort_order ?? 0,
        ]
      );
    }

    for (const t of tasks) {
      await db.runAsync(
        `INSERT INTO tasks
          (id, title, date, time_slot, time_label, status, fail_reason_tag, fail_reason_note, postpone_count, template_id, sort_order, duration_min, actual_focus_min, deep_work_bonus, energy_level, xp_earned, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.id,
          t.title,
          t.date,
          t.time_slot ?? 'esnek',
          t.time_label ?? null,
          t.status ?? 'pending',
          t.fail_reason_tag ?? null,
          t.fail_reason_note ?? null,
          t.postpone_count ?? 0,
          t.template_id ?? null,
          t.sort_order ?? 0,
          t.duration_min ?? 30,
          t.actual_focus_min ?? 0,
          t.deep_work_bonus ?? 0,
          t.energy_level ?? 'normal',
          t.xp_earned ?? 0,
          t.created_at ?? new Date().toISOString(),
          t.updated_at ?? new Date().toISOString(),
        ]
      );
    }

    for (const log of dailyLogs) {
      await db.runAsync(
        `INSERT INTO daily_logs
          (date, mood, summary_note, completion_rate, completed_count, partial_count, failed_count, total_count, is_closed, closed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          log.date,
          log.mood ?? 'verimli',
          log.summary_note ?? null,
          log.completion_rate ?? 0,
          log.completed_count ?? 0,
          log.partial_count ?? 0,
          log.failed_count ?? 0,
          log.total_count ?? 0,
          log.is_closed ?? 1,
          log.closed_at ?? null,
        ]
      );
    }

    for (const tag of reasonTags) {
      await db.runAsync(
        `INSERT OR IGNORE INTO reason_tags (label, color, is_default) VALUES (?, ?, ?)`,
        [tag.label, tag.color ?? '#EF4444', tag.is_default ?? 0]
      );
    }

    for (const rem of reminders) {
      await db.runAsync(
        `INSERT INTO reminders (title, body, hour, minute, enabled, notification_id)
         VALUES (?, ?, ?, ?, ?, NULL)`,
        [rem.title, rem.body, rem.hour, rem.minute, rem.enabled ?? 1]
      );
    }

    for (const fr of freezes) {
      await db.runAsync(
        `INSERT OR REPLACE INTO streak_freezes (date, created_at) VALUES (?, ?)`,
        [fr.date, fr.created_at ?? new Date().toISOString()]
      );
    }

    await db.runAsync(
      `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('onboarding_done', '1')`
    );
  });

  return {
    tasks: tasks.length,
    templates: templates.length,
    logs: dailyLogs.length,
  };
}

// ---------------- STREAK & ANALYTICS ----------------

export async function getCurrentStreak(): Promise<{ current: number; best: number }> {
  const db = await getDatabase();
  const [allTasks, freezeRows] = await Promise.all([
    db.getAllAsync<Task>(`SELECT * FROM tasks ORDER BY date ASC`),
    db.getAllAsync<{ date: string }>(`SELECT date FROM streak_freezes`),
  ]);

  const frozenSet = new Set(freezeRows.map((f) => f.date));
  if (allTasks.length === 0 && frozenSet.size === 0) {
    return { current: 0, best: 0 };
  }

  const byDate = new Map<string, Task[]>();
  for (const t of allTasks) {
    const arr = byDate.get(t.date) ?? [];
    arr.push(t);
    byDate.set(t.date, arr);
  }

  const qualifyingDates = new Set<string>(frozenSet);
  for (const [date, tasks] of byDate.entries()) {
    const score = computeDayScore(tasks);
    const active = score.completed + score.partial + score.failed + score.pending;
    if (active > 0 && score.rate >= STREAK_TARGET_PERCENT) {
      qualifyingDates.add(date);
    }
  }

  const sortedDates = Array.from(qualifyingDates).sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < sortedDates.length; i++) {
    if (i === 0) {
      run = 1;
    } else if (addDays(sortedDates[i - 1], 1) === sortedDates[i]) {
      run++;
    } else {
      run = 1;
    }
    if (run > best) best = run;
  }

  const today = getTodayStr();
  let cursor = qualifyingDates.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (qualifyingDates.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }

  return { current, best };
}

export async function getAnalytics(periodDays: 7 | 30): Promise<AnalyticsSummary> {
  const db = await getDatabase();
  const today = getTodayStr();
  const range30 = getDateRangeEndingAt(today, 30);
  const start30 = range30[0];
  const dateRange = periodDays === 30 ? range30 : range30.slice(-7);
  const startDate = dateRange[0];

  const [tasks30, logs30, tags, streak, freezeRows, freezeStatus] = await Promise.all([
    db.getAllAsync<Task>(
      `SELECT * FROM tasks WHERE date >= ? AND date <= ? ORDER BY date ASC`,
      [start30, today]
    ),
    db.getAllAsync<DailyLog>(
      `SELECT * FROM daily_logs WHERE date >= ? AND date <= ? AND is_closed = 1 ORDER BY date DESC`,
      [start30, today]
    ),
    getReasonTags(),
    getCurrentStreak(),
    db.getAllAsync<{ date: string }>(
      `SELECT date FROM streak_freezes WHERE date >= ? AND date <= ?`,
      [start30, today]
    ),
    getWeeklyFreezeStatus(),
  ]);

  const tagColorMap = new Map<string, string>([
    ['Enerjim Bitti', '#F59E0B'],
    ['Zaman Yetmedi', '#8B5CF6'],
    ['Odaklanamadım', '#EF4444'],
    ['Acil Durum', '#3B82F6'],
  ]);
  for (const tag of tags) {
    tagColorMap.set(tag.label, tag.color);
  }

  const closedSet30 = new Set(logs30.map((l) => l.date));
  const frozenSet30 = new Set(freezeRows.map((f) => f.date));
  const tasksByDate30 = new Map<string, Task[]>();
  for (const t of tasks30) {
    const arr = tasksByDate30.get(t.date) ?? [];
    arr.push(t);
    tasksByDate30.set(t.date, arr);
  }

  const heatmap30: DailyTrendPoint[] = range30.map((d) => {
    const dayTasks = tasksByDate30.get(d) ?? [];
    const score = computeDayScore(dayTasks);
    const active = score.completed + score.partial + score.failed + score.pending;
    const isFrozen = frozenSet30.has(d);
    return {
      date: d,
      shortLabel: getShortWeekday(d),
      rate: score.rate,
      total: active,
      isClosed: closedSet30.has(d),
      isFrozen,
      hitTarget: (active > 0 && score.rate >= STREAK_TARGET_PERCENT) || isFrozen,
    };
  });

  const heatmapHitDays = heatmap30.filter((p) => p.hitTarget).length;
  const dailyTrend = periodDays === 30 ? heatmap30 : heatmap30.slice(-7);

  const tasks = tasks30.filter((t) => t.date >= startDate);
  const logs = logs30.filter((l) => l.date >= startDate);
  const overall = computeDayScore(tasks);

  // XP & Focus metrics
  let disciplineXp = 0;
  let awarenessXp = 0;
  let totalFocusMinutes = 0;
  let deepWorkMinutes = 0;
  let deepWorkSessions = 0;

  for (const t of tasks) {
    if (t.status === 'failed') {
      awarenessXp += t.xp_earned || 0;
    } else {
      disciplineXp += t.xp_earned || 0;
    }
    totalFocusMinutes += t.actual_focus_min || 0;
    if ((t.deep_work_bonus || 0) > 0) {
      deepWorkMinutes += t.deep_work_bonus;
      deepWorkSessions++;
    }
  }
  const totalXp = disciplineXp + awarenessXp;

  // Reason breakdown
  const reasonCountMap = new Map<string, number>();
  for (const t of tasks) {
    if (t.status === 'failed') {
      const label = t.fail_reason_tag || 'Sebep Belirtilmedi';
      reasonCountMap.set(label, (reasonCountMap.get(label) ?? 0) + 1);
    }
  }

  const totalFailed = overall.failed;
  const reasonBreakdown: ReasonStat[] = Array.from(reasonCountMap.entries())
    .map(([tag, count]) => ({
      tag,
      count,
      percentage: totalFailed > 0 ? Math.round((count / totalFailed) * 100) : 0,
      color: tagColorMap.get(tag) ?? '#EF4444',
    }))
    .sort((a, b) => b.count - a.count);

  // Time slot success & failure breakdown
  const slotMap = new Map<TimeSlot, { completed: number; failed: number; total: number }>();
  for (const slot of TIME_SLOT_LIST) {
    slotMap.set(slot, { completed: 0, failed: 0, total: 0 });
  }
  for (const t of tasks) {
    const entry = slotMap.get(t.time_slot) ?? { completed: 0, failed: 0, total: 0 };
    if (t.status !== 'postponed') entry.total++;
    if (t.status === 'completed' || t.status === 'partial') entry.completed++;
    if (t.status === 'failed') entry.failed++;
    slotMap.set(t.time_slot, entry);
  }

  const timeSlotFailures: TimeSlotFailureStat[] = TIME_SLOT_LIST.map((slot) => {
    const entry = slotMap.get(slot)!;
    return {
      slot,
      label: TIME_SLOT_META[slot].label,
      failedCount: entry.failed,
      totalCount: entry.total,
    };
  })
    .filter((s) => s.failedCount > 0)
    .sort((a, b) => b.failedCount - a.failedCount);

  let bestSlot: { label: string; score: number } | null = null;
  for (const slot of TIME_SLOT_LIST) {
    const e = slotMap.get(slot)!;
    if (e.completed > 0) {
      const ratio = e.completed / Math.max(1, e.total);
      const weighted = e.completed * ratio;
      if (!bestSlot || weighted > bestSlot.score) {
        bestSlot = { label: TIME_SLOT_META[slot].label, score: weighted };
      }
    }
  }

  const postponedMap = new Map<string, PostponedTaskStat>();
  for (const t of tasks) {
    if (t.postpone_count >= 2) {
      const key = t.title.trim().toLowerCase();
      const prev = postponedMap.get(key);
      if (!prev || t.postpone_count > prev.maxPostponeCount) {
        postponedMap.set(key, {
          title: t.title,
          maxPostponeCount: t.postpone_count,
          latestDate: t.date,
        });
      }
    }
  }
  const chronicPostponed = Array.from(postponedMap.values()).sort(
    (a, b) => b.maxPostponeCount - a.maxPostponeCount
  );

  const mirrorMessage = buildMirrorMessage({
    periodDays,
    overall,
    reasonBreakdown,
    timeSlotFailures,
    chronicPostponed,
    totalFocusMinutes,
    deepWorkSessions,
  });

  return {
    periodDays,
    totalTasks: overall.total,
    completedCount: overall.completed,
    partialCount: overall.partial,
    failedCount: overall.failed,
    postponedCount: overall.postponed,
    pendingCount: overall.pending,
    overallRate: overall.rate,
    currentStreak: streak.current,
    bestStreak: streak.best,
    totalXp,
    disciplineXp,
    awarenessXp,
    totalFocusMinutes,
    deepWorkMinutes,
    deepWorkSessions,
    bestTimeSlotLabel: bestSlot?.label ?? null,
    freezeStatus,
    dailyTrend,
    heatmap30,
    heatmapHitDays,
    reasonBreakdown,
    timeSlotFailures,
    chronicPostponed,
    recentLogs: logs.slice(0, 7),
    mirrorMessage,
  };
}

function buildMirrorMessage(params: {
  periodDays: 7 | 30;
  overall: DayScoreSummary;
  reasonBreakdown: ReasonStat[];
  timeSlotFailures: TimeSlotFailureStat[];
  chronicPostponed: PostponedTaskStat[];
  totalFocusMinutes: number;
  deepWorkSessions: number;
}): string {
  const {
    periodDays,
    overall,
    reasonBreakdown,
    timeSlotFailures,
    chronicPostponed,
    totalFocusMinutes,
    deepWorkSessions,
  } = params;
  const active = overall.completed + overall.partial + overall.failed + overall.pending;

  if (active === 0) {
    return `Son ${periodDays} günde henüz kayıtlı görev yok. Bugün ekranındaki Hızlı Ekle çubuğuyla 2 saniyede ilk hedefini başlatabilirsin.`;
  }

  const parts: string[] = [];
  parts.push(
    `Son ${periodDays} günde ${active} hedeften ${overall.completed}'ini tam, ${overall.partial}'ini kısmen tamamladın (%${overall.rate}).`
  );

  if (totalFocusMinutes > 0) {
    const hrs = (totalFocusMinutes / 60).toFixed(1).replace('.0', '');
    parts.push(
      `Toplam ${hrs} saat odaklandın${deepWorkSessions > 0 ? ` (${deepWorkSessions} Derin Odak bonusu!)` : ''}.`
    );
  }

  if (overall.failed > 0 && reasonBreakdown.length > 0) {
    const top = reasonBreakdown[0];
    parts.push(
      `Aksayan ${overall.failed} görevde en sık neden "${top.tag}" (%${top.percentage}) oldu.`
    );
  }

  if (timeSlotFailures.length > 0) {
    const hardestSlot = timeSlotFailures[0];
    parts.push(
      `Aksamalar en çok ${hardestSlot.label} diliminde yoğunlaşıyor (${hardestSlot.failedCount} görev).`
    );
  }

  if (chronicPostponed.length > 0) {
    parts.push(
      `"${chronicPostponed[0].title}" görevini ${chronicPostponed[0].maxPostponeCount}× erteledin; daha küçük bir adıma bölmeyi dene.`
    );
  }

  return parts.join(' ');
}
