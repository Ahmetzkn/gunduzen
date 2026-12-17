import * as SQLite from 'expo-sqlite';

import { EnergyLevel, OnboardingProfile, TimeSlot } from '@/types/models';

const DB_NAME = 'gunduzen_v1.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

interface SeedTemplateDef {
  name: string;
  description: string;
  color: string;
  icon: string;
  weekdays: string;
  items: Array<{
    title: string;
    time_slot: TimeSlot;
    time_label: string;
    duration_min: number;
    energy_level: EnergyLevel;
  }>;
}

const PROFILE_TEMPLATES: Record<OnboardingProfile, SeedTemplateDef[]> = {
  personal: [
    {
      name: 'İŞKUR Günü',
      description: 'Yoğun iş gününde ana disiplini koruyan dengeli rutin',
      color: '#6366F1',
      icon: 'briefcase-outline',
      weekdays: '1,2,5',
      items: [
        {
          title: 'Günü planla ve öncelikleri seç',
          time_slot: 'sabah',
          time_label: '08:30',
          duration_min: 10,
          energy_level: 'low',
        },
        {
          title: '50 dk OOP / Ders çalış',
          time_slot: 'aksam',
          time_label: '18:00',
          duration_min: 50,
          energy_level: 'high',
        },
        {
          title: 'Günlük yürüyüş (30 dk)',
          time_slot: 'aksam',
          time_label: '19:30',
          duration_min: 30,
          energy_level: 'normal',
        },
        {
          title: 'Temiz beslenme ve su takibi',
          time_slot: 'gece',
          time_label: '21:00',
          duration_min: 10,
          energy_level: 'low',
        },
      ],
    },
    {
      name: 'Ders & Siber Vatan Günü',
      description: 'Boş günlerde derin odak ve teknik ilerleme rutini',
      color: '#10B981',
      icon: 'terminal-outline',
      weekdays: '3,4',
      items: [
        {
          title: 'Siber Vatan modülünü ilerlet (1 blok)',
          time_slot: 'sabah',
          time_label: '10:00',
          duration_min: 60,
          energy_level: 'high',
        },
        {
          title: '50 dk OOP / Algoritma pratiği',
          time_slot: 'ogle',
          time_label: '14:00',
          duration_min: 50,
          energy_level: 'high',
        },
        {
          title: 'Günlük yürüyüş (45 dk)',
          time_slot: 'aksam',
          time_label: '18:00',
          duration_min: 45,
          energy_level: 'normal',
        },
        {
          title: 'Kısa tekrar ve yarını hazırla',
          time_slot: 'gece',
          time_label: '22:00',
          duration_min: 15,
          energy_level: 'low',
        },
      ],
    },
    {
      name: 'Hafta Sonu Toparlanma',
      description: 'Haftalık açıkları kapatma ve yeni haftaya hazırlık',
      color: '#F59E0B',
      icon: 'sunny-outline',
      weekdays: '6,0',
      items: [
        {
          title: 'Haftanın eksik konularını toparla',
          time_slot: 'sabah',
          time_label: '11:00',
          duration_min: 50,
          energy_level: 'high',
        },
        {
          title: 'Uzun yürüyüş ve zihin molası',
          time_slot: 'aksam',
          time_label: '17:00',
          duration_min: 45,
          energy_level: 'normal',
        },
        {
          title: 'Haftalık Ayna raporunu incele',
          time_slot: 'gece',
          time_label: '21:30',
          duration_min: 10,
          energy_level: 'low',
        },
      ],
    },
  ],
  student: [
    {
      name: 'Ders & Odak Günü',
      description: 'Hafta içi ders, tekrar ve hareket dengesi',
      color: '#6366F1',
      icon: 'school-outline',
      weekdays: '1,2,3,4,5',
      items: [
        {
          title: 'Günün 3 ana hedefini belirle',
          time_slot: 'sabah',
          time_label: '09:00',
          duration_min: 10,
          energy_level: 'low',
        },
        {
          title: 'Derin çalışma bloğu (50 dk)',
          time_slot: 'ogle',
          time_label: '14:00',
          duration_min: 50,
          energy_level: 'high',
        },
        {
          title: '30 dk yürüyüş veya egzersiz',
          time_slot: 'aksam',
          time_label: '18:00',
          duration_min: 30,
          energy_level: 'normal',
        },
        {
          title: 'Not tekrarı ve yarını planla',
          time_slot: 'gece',
          time_label: '21:30',
          duration_min: 15,
          energy_level: 'low',
        },
      ],
    },
    {
      name: 'Hafta Sonu Tekrarı',
      description: 'Eksik konuları kapatma ve zihin dinlendirme',
      color: '#10B981',
      icon: 'sunny-outline',
      weekdays: '6,0',
      items: [
        {
          title: 'Haftanın zor konularını tekrar et',
          time_slot: 'sabah',
          time_label: '11:00',
          duration_min: 50,
          energy_level: 'high',
        },
        {
          title: 'Açık hava yürüyüşü (45 dk)',
          time_slot: 'aksam',
          time_label: '17:00',
          duration_min: 45,
          energy_level: 'normal',
        },
        {
          title: 'Haftalık Ayna analizini incele',
          time_slot: 'gece',
          time_label: '21:00',
          duration_min: 10,
          energy_level: 'low',
        },
      ],
    },
  ],
  worker: [
    {
      name: 'Mesai Günü',
      description: 'İş yoğunluğu içinde kişisel gelişim ve sağlık disiplini',
      color: '#6366F1',
      icon: 'briefcase-outline',
      weekdays: '1,2,3,4,5',
      items: [
        {
          title: 'Günün en kritik 1 işini öne al',
          time_slot: 'sabah',
          time_label: '08:30',
          duration_min: 15,
          energy_level: 'low',
        },
        {
          title: 'İş sonrası 30 dk yürüyüş / spor',
          time_slot: 'aksam',
          time_label: '18:30',
          duration_min: 30,
          energy_level: 'normal',
        },
        {
          title: '45 dk kişisel proje veya okuma',
          time_slot: 'aksam',
          time_label: '20:00',
          duration_min: 45,
          energy_level: 'high',
        },
        {
          title: 'Ekranı erken bırak & günü kapat',
          time_slot: 'gece',
          time_label: '22:30',
          duration_min: 10,
          energy_level: 'low',
        },
      ],
    },
    {
      name: 'Hafta Sonu Reset',
      description: 'Dinlenme, düzen ve haftalık planlama',
      color: '#F59E0B',
      icon: 'sunny-outline',
      weekdays: '6,0',
      items: [
        {
          title: 'Kişisel işleri ve eksikleri temizle',
          time_slot: 'sabah',
          time_label: '11:00',
          duration_min: 45,
          energy_level: 'normal',
        },
        {
          title: 'Açık havada kaliteli zaman',
          time_slot: 'aksam',
          time_label: '16:00',
          duration_min: 45,
          energy_level: 'low',
        },
        {
          title: 'Haftalık bahane analizine bak',
          time_slot: 'gece',
          time_label: '21:00',
          duration_min: 10,
          energy_level: 'low',
        },
      ],
    },
  ],
  blank: [],
};

async function createSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      color TEXT NOT NULL DEFAULT '#6366F1',
      icon TEXT NOT NULL DEFAULT 'layers-outline',
      weekdays TEXT NOT NULL DEFAULT '',
      auto_apply INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS template_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      time_slot TEXT NOT NULL DEFAULT 'esnek',
      time_label TEXT,
      duration_min INTEGER NOT NULL DEFAULT 30,
      energy_level TEXT NOT NULL DEFAULT 'normal',
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      time_slot TEXT NOT NULL DEFAULT 'esnek',
      time_label TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      fail_reason_tag TEXT,
      fail_reason_note TEXT,
      postpone_count INTEGER NOT NULL DEFAULT 0,
      template_id INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      duration_min INTEGER NOT NULL DEFAULT 30,
      actual_focus_min INTEGER NOT NULL DEFAULT 0,
      deep_work_bonus INTEGER NOT NULL DEFAULT 0,
      energy_level TEXT NOT NULL DEFAULT 'normal',
      xp_earned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

    CREATE TABLE IF NOT EXISTS daily_logs (
      date TEXT PRIMARY KEY NOT NULL,
      mood TEXT NOT NULL,
      summary_note TEXT,
      completion_rate INTEGER NOT NULL DEFAULT 0,
      completed_count INTEGER NOT NULL DEFAULT 0,
      partial_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      total_count INTEGER NOT NULL DEFAULT 0,
      is_closed INTEGER NOT NULL DEFAULT 1,
      closed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS reason_tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#EF4444',
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      hour INTEGER NOT NULL,
      minute INTEGER NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      notification_id TEXT
    );

    CREATE TABLE IF NOT EXISTS streak_freezes (
      date TEXT PRIMARY KEY NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pinned_chips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL UNIQUE,
      duration_min INTEGER NOT NULL DEFAULT 30,
      energy_level TEXT NOT NULL DEFAULT 'normal',
      time_slot TEXT NOT NULL DEFAULT 'esnek',
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `);
}

async function ensureColumn(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  definition: string
): Promise<boolean> {
  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!columns.some((c) => c.name === column)) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    return true;
  }
  return false;
}

async function runMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  // v1.1 migration: weekdays on templates
  const addedWeekdays = await ensureColumn(
    db,
    'templates',
    'weekdays',
    `TEXT NOT NULL DEFAULT ''`
  );
  if (addedWeekdays) {
    await db.runAsync(
      `UPDATE templates SET weekdays = '1,2,5' WHERE name = 'İŞKUR Günü' AND weekdays = ''`
    );
    await db.runAsync(
      `UPDATE templates SET weekdays = '3,4' WHERE name = 'Ders & Siber Vatan Günü' AND weekdays = ''`
    );
    await db.runAsync(
      `UPDATE templates SET weekdays = '6,0' WHERE name = 'Hafta Sonu Toparlanma' AND weekdays = ''`
    );
  }

  // v2.0 migrations: flexible duration, focus minutes, deep work bonus, energy level, XP
  await ensureColumn(db, 'tasks', 'duration_min', `INTEGER NOT NULL DEFAULT 30`);
  await ensureColumn(db, 'tasks', 'actual_focus_min', `INTEGER NOT NULL DEFAULT 0`);
  await ensureColumn(db, 'tasks', 'deep_work_bonus', `INTEGER NOT NULL DEFAULT 0`);
  await ensureColumn(db, 'tasks', 'energy_level', `TEXT NOT NULL DEFAULT 'normal'`);
  await ensureColumn(db, 'tasks', 'xp_earned', `INTEGER NOT NULL DEFAULT 0`);

  await ensureColumn(db, 'template_items', 'duration_min', `INTEGER NOT NULL DEFAULT 30`);
  await ensureColumn(db, 'template_items', 'energy_level', `TEXT NOT NULL DEFAULT 'normal'`);

  // Backfill XP for previously completed/failed v1.x tasks so users upgrading immediately see XP
  const v2Backfilled = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'v2_xp_backfilled'`
  );
  if (v2Backfilled?.value !== '1') {
    await db.runAsync(
      `UPDATE tasks SET xp_earned = 20 WHERE status = 'completed' AND xp_earned = 0`
    );
    await db.runAsync(
      `UPDATE tasks SET xp_earned = 10 WHERE status = 'partial' AND xp_earned = 0`
    );
    await db.runAsync(
      `UPDATE tasks SET xp_earned = 10 WHERE status = 'failed' AND fail_reason_tag IS NOT NULL AND xp_earned = 0`
    );
    await db.runAsync(
      `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('v2_xp_backfilled', '1')`
    );
  }

  // v2.0.1 migrations: auto_apply on templates + default pinned micro-chips
  await ensureColumn(db, 'templates', 'auto_apply', `INTEGER NOT NULL DEFAULT 0`);

  const chipsSeeded = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'pinned_chips_seeded'`
  );
  if (chipsSeeded?.value !== '1') {
    const starterChips: Array<[string, number, EnergyLevel, TimeSlot, number]> = [
      ['50 dk Ders / Odak', 50, 'high', 'aksam', 0],
      ['30 dk Yürüyüş', 30, 'normal', 'aksam', 1],
      ['20 dk Kitap Oku', 20, 'low', 'gece', 2],
      ['Su & Temiz Beslenme', 10, 'low', 'esnek', 3],
      ['15 dk Not Tekrarı', 15, 'low', 'gece', 4],
    ];
    for (const [title, duration, energy, slot, order] of starterChips) {
      await db.runAsync(
        `INSERT OR IGNORE INTO pinned_chips (title, duration_min, energy_level, time_slot, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [title, duration, energy, slot, order]
      );
    }
    await db.runAsync(
      `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('pinned_chips_seeded', '1')`
    );
  }

  // Default v2.0 meta settings
  await db.runAsync(
    `INSERT OR IGNORE INTO app_meta (key, value) VALUES ('theme_mode', 'obsidian')`
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO app_meta (key, value) VALUES ('daily_focus_quota_min', '120')`
  );

  // If upgrading an existing v1.x DB with tasks, don't force onboarding again
  const onboardingMeta = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'onboarding_done'`
  );
  if (!onboardingMeta) {
    const existingTasks = await db.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM tasks`
    );
    if ((existingTasks?.cnt ?? 0) > 0) {
      await db.runAsync(
        `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('onboarding_done', '1')`
      );
    }
  }
}

export async function seedTemplatesForProfile(
  db: SQLite.SQLiteDatabase,
  profile: OnboardingProfile,
  replaceExisting = false
): Promise<void> {
  if (replaceExisting) {
    await db.runAsync(`DELETE FROM template_items`);
    await db.runAsync(`DELETE FROM templates`);
  }

  const now = new Date().toISOString();
  const defs = PROFILE_TEMPLATES[profile] ?? [];

  for (const tpl of defs) {
    const res = await db.runAsync(
      `INSERT INTO templates (name, description, color, icon, weekdays, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [tpl.name, tpl.description, tpl.color, tpl.icon, tpl.weekdays, now]
    );
    const templateId = res.lastInsertRowId;
    for (let i = 0; i < tpl.items.length; i++) {
      const item = tpl.items[i];
      await db.runAsync(
        `INSERT INTO template_items (template_id, title, time_slot, time_label, duration_min, energy_level, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          templateId,
          item.title,
          item.time_slot,
          item.time_label,
          item.duration_min,
          item.energy_level,
          i,
        ]
      );
    }
  }
}

async function seedDefaultsIfNeeded(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'seeded_v1'`
  );
  if (row?.value === '1') {
    return;
  }

  const defaultReasons: Array<[string, string]> = [
    ['İş / Ders Yorgunluğu', '#F59E0B'],
    ['Erteledim / Üşendim', '#EF4444'],
    ['Zaman Yetmedi', '#8B5CF6'],
    ['Beklenmedik Durum', '#3B82F6'],
    ['Modum Düşüktü', '#EC4899'],
    ['Plansızlık / Odak Dağıldı', '#14B8A6'],
  ];

  for (const [label, color] of defaultReasons) {
    await db.runAsync(
      `INSERT OR IGNORE INTO reason_tags (label, color, is_default) VALUES (?, ?, 1)`,
      [label, color]
    );
  }

  await seedTemplatesForProfile(db, 'personal', false);

  const defaultReminders = [
    {
      title: 'Sabah Başlangıcı',
      body: 'Bugünün şablonunu seçtin mi? 10 saniyede gününü sıraya koy.',
      hour: 8,
      minute: 30,
      enabled: 1,
    },
    {
      title: 'Geçiş Anı Hatırlatıcısı',
      body: 'Günün kırılma saati: Akşam bloğunu şimdi aradan çıkarırsan gece sana kalır.',
      hour: 17,
      minute: 15,
      enabled: 1,
    },
    {
      title: 'Günü Kapatma Vakti',
      body: 'Yatmadan 1 dakika ayır: Bekleyen görevlerini işaretle ve günü mühürle.',
      hour: 22,
      minute: 30,
      enabled: 1,
    },
  ];

  for (const rem of defaultReminders) {
    await db.runAsync(
      `INSERT INTO reminders (title, body, hour, minute, enabled, notification_id)
       VALUES (?, ?, ?, ?, ?, NULL)`,
      [rem.title, rem.body, rem.hour, rem.minute, rem.enabled]
    );
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded_v1', '1')`
  );
  await db.runAsync(
    `INSERT OR REPLACE INTO app_meta (key, value) VALUES ('onboarding_done', '0')`
  );
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await createSchema(db);
      await runMigrations(db);
      await seedDefaultsIfNeeded(db);
      dbInstance = db;
      return db;
    })();
  }
  return initPromise;
}
