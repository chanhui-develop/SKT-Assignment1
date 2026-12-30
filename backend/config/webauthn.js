// =========================
// WebAuthn Configuration
// =========================

const rpName = process.env.RP_NAME;

const rpID = process.env.RP_ID;

const origin = process.env.ORIGIN;

// =========================
// Environment Validation
// =========================

if (!rpName || !rpID || !origin) {

    throw new Error(
        "WebAuthn environment variables are missing."
    );

}

const url = new URL(origin);

if (url.hostname !== rpID || url.origin !== origin) {

    throw new Error(
        "Invalid WebAuthn RP_ID or ORIGIN."
    );

}

if (
    url.protocol !== "https:" &&
    !(url.protocol === "http:" && rpID === "localhost")
) {

    throw new Error(
        "HTTPS is required outside localhost."
    );

}

// =========================
// Export
// =========================

module.exports = {

    rpName,

    rpID,

    origin,

    challengeTimeout: 1000 * 60 * 2

};