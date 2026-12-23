import SQLite from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

import { MEAL_SOURCES } from '../shared/model'

export const USERS = sqliteTable('users', {
  id: integer().primaryKey(),
  username: text().notNull().unique(),
  passwordHash: text().notNull(),
  locale: text().notNull().default('sv-SE'),
})
export const GOALS = sqliteTable('nutrition_goals', {
  userId: integer()
    .primaryKey()
    .references(() => USERS.id, { onDelete: 'cascade' }),
  calories: integer(),
  protein: real(),
  carbs: real(),
  fat: real(),
})
export const SESSIONS = sqliteTable('sessions', {
  tokenHash: text().primaryKey(),
  userId: integer()
    .notNull()
    .references(() => USERS.id),
  expires: integer().notNull(),
})
export const MEALS = sqliteTable('meals', {
  id: integer().primaryKey(),
  userId: integer()
    .notNull()
    .references(() => USERS.id),
  name: text().notNull(),
  date: text().notNull(),
  time: text().notNull(),
  source: text({ enum: MEAL_SOURCES }),
})
export const API_KEYS = sqliteTable('api_keys', {
  userId: integer()
    .primaryKey()
    .references(() => USERS.id, { onDelete: 'cascade' }),
  encrypted: text().notNull(),
})
export const ITEMS = sqliteTable('meal_items', {
  id: integer().primaryKey(),
  mealId: integer()
    .notNull()
    .references(() => MEALS.id, { onDelete: 'cascade' }),
  name: text(),
  amount: real(),
  unit: text({ enum: ['g', 'ml'] }),
  uncertain: integer({ mode: 'boolean' }),
  calories: integer().notNull(),
  protein: real().notNull(),
  carbs: real().notNull(),
  fat: real().notNull(),
})

export const openDatabase = (path = process.env.DB_PATH || 'data/deffy.sqlite') => {
  mkdirSync(dirname(path), { recursive: true })
  const sqlite = new SQLite(path)
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('journal_mode = WAL')
  sqlite
    .transaction(() => {
      const version = Number(sqlite.pragma('user_version', { simple: true }))
      if (version < 0 || version > 4) throw Error('Unsupported database version')
      if (version === 0) {
        sqlite.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL,
        passwordHash TEXT NOT NULL, locale TEXT NOT NULL DEFAULT 'sv-SE');
      CREATE TABLE sessions (tokenHash TEXT PRIMARY KEY NOT NULL,
        userId INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
      CREATE TABLE meals (id INTEGER PRIMARY KEY AUTOINCREMENT, userId INTEGER NOT NULL REFERENCES users(id),
        name TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL);
      CREATE INDEX daily ON meals(userId, date, time);
      CREATE TABLE meal_items (id INTEGER PRIMARY KEY, mealId INTEGER NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
        calories INTEGER NOT NULL, protein REAL NOT NULL, carbs REAL NOT NULL, fat REAL NOT NULL);
      CREATE INDEX by_meal ON meal_items(mealId);
      PRAGMA user_version = 1;
    `)
      }
      if (version < 2) {
        sqlite.exec(`
      CREATE TABLE nutrition_goals (userId INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        calories INTEGER, protein REAL, carbs REAL, fat REAL);
      PRAGMA user_version = 2;
    `)
      }
      if (version < 3) {
        sqlite.exec(`
      CREATE TABLE api_keys (userId INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        encrypted TEXT NOT NULL);
      ALTER TABLE meal_items ADD COLUMN name TEXT;
      ALTER TABLE meal_items ADD COLUMN amount REAL;
      ALTER TABLE meal_items ADD COLUMN unit TEXT;
      ALTER TABLE meal_items ADD COLUMN uncertain INTEGER;
      PRAGMA user_version = 3;
    `)
      }
      if (version < 4) {
        sqlite.exec(`
      ALTER TABLE meals ADD COLUMN source TEXT CHECK (source IN ('manual', 'ai', 'repeat'));
      PRAGMA user_version = 4;
    `)
      }
    })
    .immediate()
  return drizzle(sqlite)
}
export type Store = ReturnType<typeof openDatabase>
