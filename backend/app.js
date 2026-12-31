const express = require("express");
const path = require("node:path");

require("dotenv").config();

// =========================
// Configuration
// =========================

const sessionMiddleware = require("./config/session");

const webauthnConfig = require("./config/webauthn");

const initDatabase = require("./database/initDatabase");

const privateRoutes = require("./routes/privateRoutes");

const passkeyRoutes = require("./routes/passkeyRoutes");

// =========================
// Express
// =========================

const app = express();

const PORT = process.env.PORT || 3000;

// =========================
// Database
// =========================

initDatabase();

// =========================
// Middleware
// =========================

app.use(express.json());

app.use(sessionMiddleware);

// =========================
// Routes
// =========================

app.use("/api/private", privateRoutes);

app.use("/api/passkeys", passkeyRoutes);

// =========================
// Static Files
// =========================
app.get("/vendor/simplewebauthn-browser.js", (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            "../node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js"
        )
    );

});

const frontendPath = path.join(
    __dirname,
    "../frontend"
);

app.use(express.static(frontendPath));

// =========================
// Health Check
// =========================

app.get("/api/health", (req, res) => {

    res.status(200).json({

        success: true,

        message: "Server is running."

    });

});

// =========================
// Session Test - Development Only
// =========================

if (process.env.NODE_ENV === "development") {

    app.get("/api/test/session", (req, res) => {

        req.session.visitCount =
            (req.session.visitCount || 0) + 1;

        res.set("Cache-Control", "no-store");

        res.status(200).json({

            success: true,

            visitCount: req.session.visitCount

        });

    });

}

// =========================
// Server Start
// =========================

app.listen(PORT, () => {

    console.log(
        `Server running at http://localhost:${PORT}`
    );

    console.log("Session middleware initialized.");

    console.log("WebAuthn configuration loaded.");

    console.log("RP ID:", webauthnConfig.rpID);

    console.log("Origin:", webauthnConfig.origin);

});