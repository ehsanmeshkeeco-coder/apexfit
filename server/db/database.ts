import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'kinetix.sqlite');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// AES-256-GCM encryption key for private progress photos (derived from env or persisted server key in DB)
let cachedPhotoKey: Buffer | null = null;

function getPhotoEncryptionKey(): Buffer {
  if (cachedPhotoKey) return cachedPhotoKey;
  const envHex = process.env.PHOTO_ENCRYPTION_KEY?.trim();
  if (envHex && /^[0-9a-fA-F]{64}$/.test(envHex)) {
    cachedPhotoKey = Buffer.from(envHex, 'hex');
    return cachedPhotoKey;
  }
  const row = db
    .prepare(`SELECT value FROM app_secrets WHERE key = 'photo_encryption_key'`)
    .get() as { value: string } | undefined;
  if (row?.value) {
    cachedPhotoKey = Buffer.from(row.value, 'hex');
    return cachedPhotoKey;
  }
  const generated = crypto.randomBytes(32);
  db.prepare(`INSERT INTO app_secrets (key, value) VALUES ('photo_encryption_key', ?)`).run(
    generated.toString('hex')
  );
  cachedPhotoKey = generated;
  return cachedPhotoKey;
}

export function encryptSensitivePayload(plaintext: string): string {
  const key = getPhotoEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('base64')}`;
}

export function decryptSensitivePayload(ciphertext: string): string {
  if (!ciphertext.includes(':')) return ciphertext;
  const parts = ciphertext.split(':');
  if (parts.length !== 3) return ciphertext;
  const [ivHex, tagHex, dataB64] = parts;
  const key = getPhotoEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscode(passcode: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function runMigrations(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      display_name TEXT NOT NULL DEFAULT 'Personal Athlete',
      passcode_hash TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      age INTEGER NOT NULL,
      sex TEXT NOT NULL,
      height_cm REAL NOT NULL,
      current_weight_kg REAL NOT NULL,
      target_weight_kg REAL NOT NULL,
      target_waist_cm REAL NOT NULL,
      experience_level TEXT NOT NULL,
      training_location TEXT NOT NULL,
      training_frequency INTEGER NOT NULL,
      training_preference TEXT NOT NULL,
      primary_goal TEXT NOT NULL,
      muscle_preference TEXT NOT NULL,
      nutrition_budget_tier TEXT NOT NULL,
      monthly_food_budget REAL NOT NULL,
      budget_currency TEXT NOT NULL DEFAULT 'USD',
      activity_level TEXT NOT NULL,
      transformation_phase TEXT NOT NULL,
      daily_calorie_target INTEGER NOT NULL,
      protein_target_g INTEGER NOT NULL,
      carbs_target_g INTEGER NOT NULL,
      fat_target_g INTEGER NOT NULL,
      water_target_ml INTEGER NOT NULL,
      steps_target INTEGER NOT NULL,
      sleep_target_hours REAL NOT NULL,
      preferred_language TEXT NOT NULL DEFAULT 'en',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS body_measurements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recorded_date TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      waist_cm REAL,
      chest_cm REAL,
      arm_cm REAL,
      thigh_cm REAL,
      hip_cm REAL,
      neck_cm REAL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_measurements_date ON body_measurements(user_id, recorded_date);

    CREATE TABLE IF NOT EXISTS progress_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recorded_date TEXT NOT NULL,
      pose TEXT NOT NULL,
      lighting_note TEXT,
      weight_at_date REAL,
      encrypted_image_data TEXT NOT NULL,
      ai_analysis_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_photos_date ON progress_photos(user_id, recorded_date);

    CREATE TABLE IF NOT EXISTS exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      name_fa TEXT NOT NULL,
      primary_muscle TEXT NOT NULL,
      secondary_muscles_json TEXT NOT NULL DEFAULT '[]',
      equipment TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      instructions TEXT NOT NULL,
      common_mistakes TEXT NOT NULL,
      substitutions_json TEXT NOT NULL DEFAULT '[]',
      default_rest_sec INTEGER NOT NULL DEFAULT 120
    );

    CREATE TABLE IF NOT EXISTS workout_programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      name_fa TEXT NOT NULL,
      structure TEXT NOT NULL,
      days_per_week INTEGER NOT NULL,
      level TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS program_days (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      program_id INTEGER NOT NULL REFERENCES workout_programs(id) ON DELETE CASCADE,
      day_index INTEGER NOT NULL,
      name TEXT NOT NULL,
      name_fa TEXT NOT NULL,
      focus TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS program_exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      program_day_id INTEGER NOT NULL REFERENCES program_days(id) ON DELETE CASCADE,
      exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      order_index INTEGER NOT NULL,
      target_sets INTEGER NOT NULL,
      rep_range_min INTEGER NOT NULL,
      rep_range_max INTEGER NOT NULL,
      target_rir INTEGER NOT NULL DEFAULT 2,
      rest_sec INTEGER NOT NULL DEFAULT 120
    );

    CREATE TABLE IF NOT EXISTS workout_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      program_id INTEGER REFERENCES workout_programs(id) ON DELETE SET NULL,
      program_day_id INTEGER REFERENCES program_days(id) ON DELETE SET NULL,
      day_name TEXT NOT NULL,
      session_date TEXT NOT NULL,
      duration_min INTEGER,
      status TEXT NOT NULL DEFAULT 'in_progress',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_workout_sessions_date ON workout_sessions(user_id, session_date);

    CREATE TABLE IF NOT EXISTS exercise_sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
      exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      set_number INTEGER NOT NULL,
      weight_kg REAL NOT NULL,
      reps INTEGER NOT NULL,
      rir INTEGER,
      rest_sec INTEGER,
      completed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_exercise_sets_ex ON exercise_sets(exercise_id, session_id);

    CREATE TABLE IF NOT EXISTS food_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_fa TEXT NOT NULL,
      category TEXT NOT NULL,
      origin TEXT NOT NULL,
      state TEXT NOT NULL,
      calories_per_100g REAL NOT NULL,
      protein_per_100g REAL NOT NULL,
      carbs_per_100g REAL NOT NULL,
      fat_per_100g REAL NOT NULL,
      fiber_per_100g REAL NOT NULL DEFAULT 0,
      default_serving_g REAL NOT NULL DEFAULT 100,
      household_unit TEXT NOT NULL DEFAULT 'serving',
      household_unit_fa TEXT NOT NULL DEFAULT 'پرس',
      is_verified INTEGER NOT NULL DEFAULT 1,
      is_custom INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS food_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      food_item_id INTEGER NOT NULL UNIQUE REFERENCES food_items(id) ON DELETE CASCADE,
      price_per_kg REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      supplier_name TEXT,
      is_estimate INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      name_fa TEXT NOT NULL,
      servings INTEGER NOT NULL DEFAULT 1,
      prep_minutes INTEGER NOT NULL DEFAULT 15,
      ingredients_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS meal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      meal_slot TEXT NOT NULL,
      food_item_id INTEGER REFERENCES food_items(id) ON DELETE SET NULL,
      food_name TEXT NOT NULL,
      food_state TEXT NOT NULL DEFAULT 'prepared',
      grams REAL NOT NULL,
      household_qty REAL,
      household_unit TEXT,
      calories INTEGER NOT NULL,
      protein_g REAL NOT NULL,
      carbs_g REAL NOT NULL,
      fat_g REAL NOT NULL,
      fiber_g REAL NOT NULL DEFAULT 0,
      estimated_cost REAL NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'database',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_meal_entries_date ON meal_entries(user_id, log_date);

    CREATE TABLE IF NOT EXISTS recovery_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      sleep_hours REAL NOT NULL DEFAULT 7.5,
      sleep_quality INTEGER NOT NULL DEFAULT 7,
      steps INTEGER NOT NULL DEFAULT 6000,
      water_ml INTEGER NOT NULL DEFAULT 2500,
      soreness INTEGER NOT NULL DEFAULT 4,
      fatigue INTEGER NOT NULL DEFAULT 4,
      energy INTEGER NOT NULL DEFAULT 7,
      readiness_score INTEGER NOT NULL DEFAULT 75,
      is_rest_day INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      UNIQUE(user_id, log_date)
    );

    CREATE TABLE IF NOT EXISTS supplements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      frequency TEXT NOT NULL,
      timing TEXT NOT NULL,
      start_date TEXT NOT NULL,
      estimated_monthly_cost REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS supplement_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplement_id INTEGER NOT NULL REFERENCES supplements(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      taken INTEGER NOT NULL DEFAULT 1,
      UNIQUE(supplement_id, log_date)
    );

    CREATE TABLE IF NOT EXISTS ai_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      tools_used_json TEXT NOT NULL DEFAULT '[]',
      pending_change_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      title TEXT NOT NULL,
      observed_pattern TEXT NOT NULL,
      supporting_data TEXT NOT NULL,
      explanation TEXT NOT NULL,
      suggested_action TEXT NOT NULL,
      evaluation_period TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      action_payload_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS weekly_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      week_start TEXT NOT NULL,
      week_end TEXT NOT NULL,
      report_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pref_key TEXT NOT NULL,
      label TEXT NOT NULL,
      label_fa TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      reminder_time TEXT NOT NULL,
      frequency TEXT NOT NULL,
      UNIQUE(user_id, pref_key)
    );

    CREATE TABLE IF NOT EXISTS plan_change_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      change_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT,
      approved_by_user INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_request_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      task_type TEXT NOT NULL,
      latency_ms INTEGER NOT NULL,
      estimated_tokens INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}
