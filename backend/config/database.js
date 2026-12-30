const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");

// 데이터베이스 경로
const dbPath = path.join(
    __dirname,
    "../database/assignment8.sqlite"
);

// SQLite 연결
const db = new DatabaseSync(dbPath);

// 외래키 제약조건 활성화
db.exec("PRAGMA foreign_keys = ON;");

// WAL 모드 활성화
db.exec("PRAGMA journal_mode = WAL;");

module.exports = db;