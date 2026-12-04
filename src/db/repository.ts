import { getDatabase, seedTemplatesForProfile } from '@/db/database';
import {
  AnalyticsSummary,
  BackupPayload,
  DailyLog,
  DailyTrendPoint,
  DayMood,
  DayScoreSummary,
  OnboardingProfile,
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
  getWeekdayIndex,
  TIME_SLOT_LIST,
  TIME_SLOT_META,
} from '@/utils/date';

const STREAK_TARGET_PERCENT = 70;

interface RawTemplateRow {
  id: number;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  weekdays: string | null;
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

  // Update the evening closing reminder to the chosen time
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
  const rows = await db.getAllAsync<Task>(
    `SELECT * FROM tasks WHERE date = ? ORDER BY sort_order ASC, id ASC`,
    [date]
  );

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
  const rawTemplates = await db.getAllAsync<RawTemplateRow>(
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

  return rawTemplates.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    color: t.color,
    icon: t.icon,
    weekdays: parseWeekdaysCsv(t.weekdays),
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
    // Suggest if at least one item from this template is not yet in the day's list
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

// ---------------- JSON BACKUP & RESTORE ----------------

export async function exportBackupJson(): Promise<string> {
  const db = await getDatabase();
  const [tasks, templates, templateItems, dailyLogs, reasonTags, reminders] =
    await Promise.all([
      db.getAllAsync<Task>(`SELECT * FROM tasks ORDER BY id ASC`),
      db.getAllAsync<RawTemplateRow>(`SELECT * FROM templates ORDER BY id ASC`),
      db.getAllAsync<TemplateItem>(`SELECT * FROM template_items ORDER BY id ASC`),
      db.getAllAsync<DailyLog>(`SELECT * FROM daily_logs ORDER BY date ASC`),
      db.getAllAsync<ReasonTag>(`SELECT * FROM reason_tags ORDER BY id ASC`),
      db.getAllAsync<ReminderSetting>(`SELECT * FROM reminders ORDER BY id ASC`),
    ]);

  const payload: BackupPayload = {
    app: 'gunduzen',
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks,
    templates: templates.map((t) => ({
      ...t,
      weekdays: t.weekdays ?? '',
    })),
    template_items: templateItems,
    daily_logs: dailyLogs,
    reason_tags: reasonTags,
    reminders,
  };

  return JSON.stringify(payload, null, 2);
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

  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM template_items`);
    await db.runAsync(`DELETE FROM templates`);
    await db.runAsync(`DELETE FROM tasks`);
    await db.runAsync(`DELETE FROM daily_logs`);
    if (reasonTags.length > 0) {
      await db.runAsync(`DELETE FROM reason_tags`);
    }
    if (reminders.length > 0) {
      await db.runAsync(`DELETE FROM reminders`);
    }

    for (const tpl of templates) {
      await db.runAsync(
        `INSERT INTO templates (id, name, description, color, icon, weekdays, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          tpl.id,
          tpl.name,
          tpl.description ?? null,
          tpl.color ?? '#6366F1',
          tpl.icon ?? 'layers-outline',
          tpl.weekdays ?? '',
          tpl.created_at ?? new Date().toISOString(),
        ]
      );
    }

    for (const item of templateItems) {
      await db.runAsync(
        `INSERT INTO template_items (id, template_id, title, time_slot, time_label, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.template_id,
          item.title,
          item.time_slot ?? 'esnek',
          item.time_label ?? null,
          item.sort_order ?? 0,
        ]
      );
    }

    for (const t of tasks) {
      await db.runAsync(
        `INSERT INTO tasks
          (id, title, date, time_slot, time_label, status, fail_reason_tag, fail_reason_note, postpone_count, template_id, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
  const allTasks = await db.getAllAsync<Task>(`SELECT * FROM tasks ORDER BY date ASC`);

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

  const [tasks30, logs30, tags, streak] = await Promise.all([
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
  ]);

  const tagColorMap = new Map<string, string>();
  for (const tag of tags) {
    tagColorMap.set(tag.label, tag.color);
  }

  const closedSet30 = new Set(logs30.map((l) => l.date));
  const tasksByDate30 = new Map<string, Task[]>();
  for (const t of tasks30) {
    const arr = tasksByDate30.get(t.date) ?? [];
    arr.push(t);
    tasksByDate30.set(t.date, arr);
  }

  // Always build 30-day heatmap
  const heatmap30: DailyTrendPoint[] = range30.map((d) => {
    const dayTasks = tasksByDate30.get(d) ?? [];
    const score = computeDayScore(dayTasks);
    const active = score.completed + score.partial + score.failed + score.pending;
    return {
      date: d,
      shortLabel: getShortWeekday(d),
      rate: score.rate,
      total: active,
      isClosed: closedSet30.has(d),
      hitTarget: active > 0 && score.rate >= STREAK_TARGET_PERCENT,
    };
  });

  const heatmapHitDays = heatmap30.filter((p) => p.hitTarget).length;
  const dailyTrend = periodDays === 30 ? heatmap30 : heatmap30.slice(-7);

  // Filter tasks & logs to selected period
  const tasks = tasks30.filter((t) => t.date >= startDate);
  const logs = logs30.filter((l) => l.date >= startDate);
  const overall = computeDayScore(tasks);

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
