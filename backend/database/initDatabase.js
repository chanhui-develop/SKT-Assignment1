const db = require("../config/database");

function initDatabase() {

    console.log("Initializing Database...");

    // =========================
    // Users
    // =========================

    db.exec(`
        CREATE TABLE IF NOT EXISTS users (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            username TEXT NOT NULL UNIQUE,

            webauthn_user_id TEXT NOT NULL UNIQUE,

            created_at TEXT NOT NULL
                DEFAULT CURRENT_TIMESTAMP

        );
    `);

    // =========================
    // Passkeys
    // =========================

    db.exec(`
        CREATE TABLE IF NOT EXISTS passkeys (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            user_id INTEGER NOT NULL,

            credential_id TEXT NOT NULL UNIQUE,

            public_key BLOB NOT NULL,

            counter INTEGER NOT NULL DEFAULT 0,

            device_name TEXT NOT NULL,

            transports TEXT NOT NULL DEFAULT '[]',

            device_type TEXT,

            backed_up INTEGER NOT NULL DEFAULT 0,

            created_at TEXT NOT NULL
                DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (user_id)
                REFERENCES users(id)
                ON DELETE CASCADE

        );
    `);

    // =========================
    // Private Data
    // =========================

    db.exec(`
        CREATE TABLE IF NOT EXISTS private_data (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            user_id INTEGER NOT NULL,

            title TEXT NOT NULL,

            content TEXT NOT NULL,

            created_at TEXT NOT NULL
                DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (user_id)
                REFERENCES users(id)
                ON DELETE CASCADE

        );
    `);

    console.log("Database initialized successfully.");

}

module.exports = initDatabase;