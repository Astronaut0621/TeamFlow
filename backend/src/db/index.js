const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const { CORE_SCHEMA } = require('./schema');
const { runMigrations } = require('./migrate');

const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, '../../data/teamflow.db');

if (dbPath !== ':memory:') {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(CORE_SCHEMA);
runMigrations(db);

module.exports = db;
