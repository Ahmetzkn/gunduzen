import * as SQLite from 'expo-sqlite';

const DB_NAME = 'gunduzen_v1.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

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
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS template_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      time_slot TEXT NOT NULL DEFAULT 'esnek',
      time_label TEXT,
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
  `);
}

async function seedDefaultsIfNeeded(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'seeded_v1'`
  );
  if (row?.value === '1') {
    return;
  }

  const now = new Date().toISOString();

  // 1. Default Reason Tags (1-tap chips)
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

  // 2. Default Routine Templates
  const templatesToSeed = [
    {
      name: 'İŞKUR Günü',
      description: 'Yoğun iş gününde ana disiplini koruyan dengeli rutin',
      color: '#6366F1',
      icon: 'briefcase-outline',
      items: [
        { title: 'Günü planla ve öncelikleri seç', time_slot: 'sabah', time_label: '08:30' },
        { title: '50 dk OOP / Ders çalış', time_slot: 'aksam', time_label: '18:00' },
        { title: 'Günlük yürüyüş (30 dk)', time_slot: 'aksam', time_label: '19:30' },
        { title: 'Temiz beslenme ve su takibi', time_slot: 'gece', time_label: '21:00' },
      ],
    },
    {
      name: 'Ders & Siber Vatan Günü',
      description: 'Boş günlerde derin odak ve teknik ilerleme rutini',
      color: '#10B981',
      icon: 'terminal-outline',
      items: [
        { title: 'Siber Vatan modülünü ilerlet (1 blok)', time_slot: 'sabah', time_label: '10:00' },
        { title: '50 dk OOP / Algoritma pratiği', time_slot: 'ogle', time_label: '14:00' },
        { title: 'Günlük yürüyüş (45 dk)', time_slot: 'aksam', time_label: '18:00' },
        { title: 'Kısa tekrar ve yarını hazırla', time_slot: 'gece', time_label: '22:00' },
      ],
    },
    {
      name: 'Hafta Sonu Toparlanma',
      description: 'Haftalık açıkları kapatma ve yeni haftaya hazırlık',
      color: '#F59E0B',
      icon: 'sunny-outline',
      items: [
        { title: 'Haftanın eksik konularını toparla', time_slot: 'sabah', time_label: '11:00' },
        { title: 'Uzun yürüyüş ve zihin molası', time_slot: 'aksam', time_label: '17:00' },
        { title: 'Haftalık bahane analizini incele', time_slot: 'gece', time_label: '21:30' },
      ],
    },
  ];

  for (const tpl of templatesToSeed) {
    const res = await db.runAsync(
      `INSERT INTO templates (name, description, color, icon, created_at) VALUES (?, ?, ?, ?, ?)`,
      [tpl.name, tpl.description, tpl.color, tpl.icon, now]
    );
    const templateId = res.lastInsertRowId;
    for (let i = 0; i < tpl.items.length; i++) {
      const item = tpl.items[i];
      await db.runAsync(
        `INSERT INTO template_items (template_id, title, time_slot, time_label, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [templateId, item.title, item.time_slot, item.time_label, i]
      );
    }
  }

  // 3. Default Context-Based Reminders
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
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await createSchema(db);
      await seedDefaultsIfNeeded(db);
      dbInstance = db;
      return db;
    })();
  }
  return initPromise;
}
