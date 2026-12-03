import { getDatabase } from '@/db/database';
import {
  AnalyticsSummary,
  DailyLog,
  DailyTrendPoint,
  DayMood,
  DayScoreSummary,
  PostponedTaskStat,
  ReasonStat,
  ReasonTag,
  ReminderSetting,
  Task,
  TemplateItem,
  TemplateWithItems,
  TimeSlot,
  TimeSlotFailureStat,
} from '@/types/models';
import {
  addDays,
  getDateRangeEndingAt,
  getShortWeekday,
  getTodayStr,
  TIME_SLOT_LIST,
  TIME_SLOT_META,
} from '@/utils/date';

const STREAK_TARGET_PERCENT = 70;

export function computeDayScore(tasks: Task[]): DayScoreSummary {
  let completed = 0;
  let partial = 0;
  let failed = 0;
  let postponed = 0;
  let pending = 0;

  for (const t of tasks) {
    if (t.status === 'completed') completed++;
    else if (t.status === 'partial') partial++;
    else if (t.status === 'failed') failed++;
    else if (t.status === 'postponed') postponed++;
    else pending++;
  }

  // Active denominator excludes postponed items so shifting a task doesn't fake failure,
  // unless every single task was postponed.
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
  };
}

// ---------------- TASKS ----------------

export async function getTasksForDate(date: string): Promise<Task[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<Task>(
    `SELECT * FROM tasks WHERE date = ? ORDER BY sort_order ASC, id ASC`,
    [date]
  );

  // Sort gracefully by time slot order then sort_order/id
  return rows.sort((a, b) => {
    const slotDiff =
      (TIME_SLOT_META[a.time_slot]?.order ?? 99) -
      (TIME_SLOT_META[b.time_slot]?.order ?? 99);
    if (slotDiff !== 0) return slotDiff;
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return a.id - b.id;
  });
}

export async function addTask(input: {
  title: string;
  date: string;
  time_slot?: TimeSlot;
  time_label?: string | null;
  template_id?: number | null;
  postpone_count?: number;
}): Promise<Task> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const slot: TimeSlot = input.time_slot ?? 'esnek';
  const cleanTitle = input.title.trim();
  const cleanTimeLabel = input.time_label?.trim() || null;

  const maxRow = await db.getFirstAsync<{ maxOrder: number | null }>(
    `SELECT MAX(sort_order) as maxOrder FROM tasks WHERE date = ?`,
    [input.date]
  );
  const nextOrder = (maxRow?.maxOrder ?? -1) + 1;

  const res = await db.runAsync(
    `INSERT INTO tasks
      (title, date, time_slot, time_label, status, fail_reason_tag, fail_reason_note, postpone_count, template_id, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'pending', NULL, NULL, ?, ?, ?, ?, ?)`,
    [
      cleanTitle,
      input.date,
      slot,
      cleanTimeLabel,
      input.postpone_count ?? 0,
      input.template_id ?? null,
      nextOrder,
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
  updates: { title: string; time_slot: TimeSlot; time_label: string | null }
): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks SET title = ?, time_slot = ?, time_label = ?, updated_at = ? WHERE id = ?`,
    [updates.title.trim(), updates.time_slot, updates.time_label?.trim() || null, now, id]
  );
}

export async function deleteTask(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM tasks WHERE id = ?`, [id]);
}

export async function markTaskCompleted(id: number): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks
     SET status = 'completed', fail_reason_tag = NULL, fail_reason_note = NULL, updated_at = ?
     WHERE id = ?`,
    [now, id]
  );
}

export async function markTaskPartial(id: number, note?: string | null): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks
     SET status = 'partial', fail_reason_tag = NULL, fail_reason_note = ?, updated_at = ?
     WHERE id = ?`,
    [note?.trim() || null, now, id]
  );
}

export async function markTaskFailed(
  id: number,
  reasonTag: string,
  reasonNote?: string | null
): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks
     SET status = 'failed', fail_reason_tag = ?, fail_reason_note = ?, updated_at = ?
     WHERE id = ?`,
    [reasonTag.trim(), reasonNote?.trim() || null, now, id]
  );
}

export async function resetTaskToPending(id: number): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE tasks
     SET status = 'pending', fail_reason_tag = NULL, fail_reason_note = NULL, updated_at = ?
     WHERE id = ?`,
    [now, id]
  );
}

export async function postponeTaskToTomorrow(
  id: number
): Promise<{ nextDate: string; newPostponeCount: number }> {
  const db = await getDatabase();
  const task = await db.getFirstAsync<Task>(`SELECT * FROM tasks WHERE id = ?`, [id]);
  if (!task) {
    throw new Error('Görev bulunamadı.');
  }

  const nextDate = addDays(task.date, 1);
  const newPostponeCount = task.postpone_count + 1;
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE tasks SET status = 'postponed', updated_at = ? WHERE id = ?`,
    [now, id]
  );

  // Avoid duplicate on tomorrow if user taps twice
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
      template_id: task.template_id,
      postpone_count: newPostponeCount,
    });
  }

  return { nextDate, newPostponeCount };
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
  const templates = await db.getAllAsync<TemplateWithItems>(
    `SELECT * FROM templates ORDER BY id ASC`
  );
  const items = await db.getAllAsync<TemplateItem>(
    `SELECT * FROM template_items ORDER BY sort_order ASC, id ASC`
  );

  const itemsByTpl = new Map<number, TemplateItem[]>();
  for (const item of items) {
    const list = itemsByTpl.get(item.template_id) ?? [];
    list.push(item);
    itemsByTpl.set(item.template_id, list);
  }

  return templates.map((t) => ({
    ...t,
    items: (itemsByTpl.get(t.id) ?? []).sort((a, b) => {
      const slotDiff =
        (TIME_SLOT_META[a.time_slot]?.order ?? 99) -
        (TIME_SLOT_META[b.time_slot]?.order ?? 99);
      if (slotDiff !== 0) return slotDiff;
      return a.sort_order - b.sort_order;
    }),
  }));
}

export async function createTemplate(input: {
  name: string;
  description?: string | null;
  color?: string;
  icon?: string;
}): Promise<number> {
  const db = await getDatabase();
  const now = new Date().toISOString();
  const res = await db.runAsync(
    `INSERT INTO templates (name, description, color, icon, created_at) VALUES (?, ?, ?, ?, ?)`,
    [
      input.name.trim(),
      input.description?.trim() || null,
      input.color ?? '#6366F1',
      input.icon ?? 'layers-outline',
      now,
    ]
  );
  return res.lastInsertRowId;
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
}): Promise<void> {
  const db = await getDatabase();
  const maxRow = await db.getFirstAsync<{ maxOrder: number | null }>(
    `SELECT MAX(sort_order) as maxOrder FROM template_items WHERE template_id = ?`,
    [input.template_id]
  );
  const nextOrder = (maxRow?.maxOrder ?? -1) + 1;

  await db.runAsync(
    `INSERT INTO template_items (template_id, title, time_slot, time_label, sort_order)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.template_id,
      input.title.trim(),
      input.time_slot,
      input.time_label?.trim() || null,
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
      template_id: templateId,
    });
    existingTitles.add(key);
    addedCount++;
  }

  return { addedCount, skippedCount };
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
  updates: Partial<Pick<ReminderSetting, 'title' | 'body' | 'hour' | 'minute' | 'enabled' | 'notification_id'>>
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

// ---------------- STREAK & ANALYTICS ----------------

export async function getCurrentStreak(): Promise<{ current: number; best: number }> {
  const db = await getDatabase();
  const allTasks = await db.getAllAsync<Task>(
    `SELECT * FROM tasks ORDER BY date ASC`
  );

  if (allTasks.length === 0) {
    return { current: 0, best: 0 };
  }

  const byDate = new Map<string, Task[]>();
  for (const t of allTasks) {
    const arr = byDate.get(t.date) ?? [];
    arr.push(t);
    byDate.set(t.date, arr);
  }

  const qualifyingDates = new Set<string>();
  for (const [date, tasks] of byDate.entries()) {
    const score = computeDayScore(tasks);
    const active = score.completed + score.partial + score.failed + score.pending;
    if (active > 0 && score.rate >= STREAK_TARGET_PERCENT) {
      qualifyingDates.add(date);
    }
  }

  // Best streak across all recorded dates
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

  // Current streak: counts back from today (or yesterday if today isn't finished yet)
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
  const dateRange = getDateRangeEndingAt(today, periodDays);
  const startDate = dateRange[0];

  const [tasks, logs, tags, streak] = await Promise.all([
    db.getAllAsync<Task>(
      `SELECT * FROM tasks WHERE date >= ? AND date <= ? ORDER BY date ASC`,
      [startDate, today]
    ),
    db.getAllAsync<DailyLog>(
      `SELECT * FROM daily_logs WHERE date >= ? AND date <= ? AND is_closed = 1 ORDER BY date DESC`,
      [startDate, today]
    ),
    getReasonTags(),
    getCurrentStreak(),
  ]);

  const tagColorMap = new Map<string, string>();
  for (const tag of tags) {
    tagColorMap.set(tag.label, tag.color);
  }

  const closedSet = new Set(logs.map((l) => l.date));
  const tasksByDate = new Map<string, Task[]>();
  for (const t of tasks) {
    const arr = tasksByDate.get(t.date) ?? [];
    arr.push(t);
    tasksByDate.set(t.date, arr);
  }

  const dailyTrend: DailyTrendPoint[] = dateRange.map((d) => {
    const dayTasks = tasksByDate.get(d) ?? [];
    const score = computeDayScore(dayTasks);
    const active = score.completed + score.partial + score.failed + score.pending;
    return {
      date: d,
      shortLabel: getShortWeekday(d),
      rate: score.rate,
      total: active,
      isClosed: closedSet.has(d),
      hitTarget: active > 0 && score.rate >= STREAK_TARGET_PERCENT,
    };
  });

  const overall = computeDayScore(tasks);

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

  // Time-slot failures
  const slotMap = new Map<TimeSlot, { failed: number; total: number }>();
  for (const slot of TIME_SLOT_LIST) {
    slotMap.set(slot, { failed: 0, total: 0 });
  }
  for (const t of tasks) {
    const entry = slotMap.get(t.time_slot) ?? { failed: 0, total: 0 };
    if (t.status !== 'postponed') {
      entry.total++;
    }
    if (t.status === 'failed') {
      entry.failed++;
    }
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

  // Chronic postponed tasks (>= 2)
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

  // Build honest, empathetic Turkish mirror message
  const mirrorMessage = buildMirrorMessage({
    periodDays,
    overall,
    reasonBreakdown,
    timeSlotFailures,
    chronicPostponed,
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
    dailyTrend,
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
}): string {
  const { periodDays, overall, reasonBreakdown, timeSlotFailures, chronicPostponed } = params;
  const active = overall.completed + overall.partial + overall.failed + overall.pending;

  if (active === 0) {
    return `Son ${periodDays} günde henüz kayıtlı görev yok. Bugün ekranından bir rutin şablonu aktararak ilk verini oluşturabilirsin.`;
  }

  const parts: string[] = [];
  parts.push(
    `Son ${periodDays} günde ${active} hedeften ${overall.completed}'ini tam, ${overall.partial}'ini kısmen tamamladın (%${overall.rate}).`
  );

  if (overall.failed > 0 && reasonBreakdown.length > 0) {
    const top = reasonBreakdown[0];
    parts.push(
      `Yapamadığın ${overall.failed} görevin ${top.count}'inde en sık sebep "${top.tag}" oldu.`
    );
  }

  if (timeSlotFailures.length > 0) {
    const hardestSlot = timeSlotFailures[0];
    parts.push(
      `Aksamalar en çok ${hardestSlot.label} diliminde yoğunlaşıyor (${hardestSlot.failedCount} görev).`
    );
  } else if (overall.failed === 0 && overall.rate >= 70) {
    parts.push('Hiç aksayan hedefin yok — bu tempoyu koruman harika.');
  }

  if (chronicPostponed.length > 0) {
    parts.push(
      `"${chronicPostponed[0].title}" görevini ${chronicPostponed[0].maxPostponeCount} kez erteledin; belki onu daha küçük bir adıma bölmelisin.`
    );
  }

  return parts.join(' ');
}
