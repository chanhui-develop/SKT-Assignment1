const session = require("express-session");

// =========================
// Environment Validation
// =========================

const secret = process.env.SESSION_SECRET;

if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {

    throw new Error(
        "SESSION_SECRET must be a 64-character hex string."
    );

}

// =========================
// Session Configuration
// =========================

const sessionMiddleware = session({

    name: "asgmt8.sid",

    secret: secret,

    resave: false,

    saveUninitialized: false,

    cookie: {

        httpOnly: true,

        secure: process.env.NODE_ENV === "production",

        sameSite: "lax",

        maxAge: 1000 * 60 * 30

    }

});

module.exports = sessionMiddleware;