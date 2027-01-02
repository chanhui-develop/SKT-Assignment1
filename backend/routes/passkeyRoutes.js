const express = require("express");
const { randomBytes } = require("node:crypto");

const {
    generateRegistrationOptions,
    verifyRegistrationResponse,
    generateAuthenticationOptions,
    verifyAuthenticationResponse
} = require("@simplewebauthn/server");

const db = require("../config/database");

const {
    rpName,
    rpID,
    origin,
    challengeTimeout
} = require("../config/webauthn");

const router = express.Router();
const consumedChallenges = new Set();
function canRegisterNewAccount(req) {

    const isLocal = [
        "127.0.0.1",
        "::1",
        "::ffff:127.0.0.1"
    ].includes(req.socket.remoteAddress);

    return process.env.NODE_ENV === "development" &&
        isLocal;

}
/**
 * POST /api/passkeys/register/options
 * 패스키 등록용 챌린지 발급
 */
router.post("/register/options", async (req, res) => {

    try {

        const username =
            typeof req.body.username === "string"
                ? req.body.username.trim()
                : "";

        if (!username || username.length > 64) {

            return res.status(400).json({
                success: false,
                message: "Invalid username"
            });

        }

        // 기존 사용자 조회
        const user = db.prepare(`
            SELECT id, username, webauthn_user_id
            FROM users
            WHERE username = ?
        `).get(username);

        // 기존 패스키 조회
        const passkeys = user
            ? db.prepare(`
                SELECT credential_id
                FROM passkeys
                WHERE user_id = ?
            `).all(user.id)
            : [];

        // 기존 계정의 추가 패스키 등록 권한 확인
        if (user && req.session.userId !== user.id) {

            return res.status(403).json({

                success: false,

                message: "Authentication required"

            });

        }

        if (
            !user &&
            (
                req.session.userId ||
                !canRegisterNewAccount(req)
            )
        ) {

            return res.status(403).json({

                success: false,

                message: "New account registration denied"

            });

        }

        // WebAuthn 전용 사용자 ID 준비
        const webauthnUserId = user
            ? Buffer.from(
                user.webauthn_user_id,
                "base64url"
            )
            : randomBytes(32);

        // 등록 옵션 생성
        const options =
            await generateRegistrationOptions({

                rpName,
                rpID,

                userID: webauthnUserId,
                userName: username,

                timeout: challengeTimeout,

                attestationType: "none",

                excludeCredentials: passkeys.map(
                    passkey => ({
                        id: passkey.credential_id
                    })
                ),

                authenticatorSelection: {
                    residentKey: "required",
                    userVerification: "required"
                }

            });

        // 세션에 챌린지와 등록 대상 저장
        req.session.registrationChallenge =
            options.challenge;

        req.session.registrationExpiresAt =
            Date.now() + challengeTimeout;

        req.session.registrationUser = {
            id: user?.id ?? null,
            username,
            webauthnUserId: options.user.id
        };

        // 세션 저장 후 응답
        req.session.save(error => {

            if (error) {

                return res.status(500).json({
                    success: false,
                    message: "Session save failed"
                });

            }

            res.set("Cache-Control", "no-store");

            return res.status(200).json(options);

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Registration options failed"
        });

    }

});

/**
 * POST /api/passkeys/register/verify
 * 패스키 등록 응답 검증 및 DB 저장
 */
router.post("/register/verify", async (req, res) => {

    try {

        // =========================
        // 1. Session Data
        // =========================

        const expectedChallenge =
            req.session.registrationChallenge;

        const expiresAt =
            req.session.registrationExpiresAt;

        const pendingUser =
            req.session.registrationUser;

        if (
            !expectedChallenge ||
            !pendingUser ||
            !Number.isFinite(expiresAt)
        ) {

            return res.status(400).json({
                success: false,
                message: "Registration challenge not found"
            });

        }

        // =========================
        // 2. Challenge Validation
        // =========================

        delete req.session.registrationChallenge;
        delete req.session.registrationExpiresAt;
        delete req.session.registrationUser;

        if (
            Date.now() >= expiresAt ||
            consumedChallenges.has(expectedChallenge)
        ) {

            return res.status(400).json({
                success: false,
                message: "Challenge expired or already used"
            });

        }

        consumedChallenges.add(expectedChallenge);

        setTimeout(() => {
            consumedChallenges.delete(expectedChallenge);
        }, expiresAt - Date.now()).unref();

        await new Promise((resolve, reject) => {

            req.session.save(error => {
                if (error) reject(error);
                else resolve();
            });

        });

        // =========================
        // 3. Registration Response
        // =========================

        const {
            credential: registrationResponse,
            deviceName = "My Passkey"
        } = req.body || {};

        if (
            !registrationResponse ||
            typeof registrationResponse !== "object" ||
            typeof deviceName !== "string" ||
            !deviceName.trim() ||
            deviceName.length > 64
        ) {

            return res.status(400).json({
                success: false,
                message: "Invalid registration response"
            });

        }

        // =========================
        // 4. WebAuthn Verification
        // =========================

        let verification;

        try {

            verification =
                await verifyRegistrationResponse({

                    response: registrationResponse,

                    expectedChallenge,

                    expectedOrigin: origin,

                    expectedRPID: rpID,

                    requireUserVerification: true

                });

        } catch (error) {

            console.error(error);

            return res.status(400).json({

                success: false,

                message: "Passkey verification failed"

            });

        }

        if (
            !verification.verified ||
            !verification.registrationInfo
        ) {

            return res.status(400).json({

                success: false,

                message: "Registration not verified"

            });

        }

        const {
            credential,
            credentialDeviceType,
            credentialBackedUp
        } = verification.registrationInfo;

        // =========================
        // 5. Database Transaction
        // =========================

        let userId;
        let passkeyId;

        db.exec("BEGIN IMMEDIATE");

        try {

            const user = db.prepare(`
                SELECT id, webauthn_user_id
                FROM users
                WHERE username = ?
            `).get(pendingUser.username);

            // 등록 챌린지 발급 당시 사용자 정보와 비교

            if (
                (user?.id ?? null) !== pendingUser.id ||
                (
                    user &&
                    user.webauthn_user_id !==
                        pendingUser.webauthnUserId
                )
            ) {

                throw Object.assign(
                    new Error("Registration user changed"),
                    { status: 409 }
                );

            }

            // =========================
            // Registration Authorization
            // =========================

            if (user) {

                // 기존 사용자의 패스키 추가 권한 검증

                if (req.session.userId !== user.id) {

                    throw Object.assign(

                        new Error("Authentication required"),

                        { status: 403 }

                    );

                }

            } else {

                // 신규 사용자 최초 등록 권한 검증

                if (
                    req.session.userId ||
                    !canRegisterNewAccount(req)
                ) {

                    throw Object.assign(

                        new Error("New account registration denied"),

                        { status: 403 }

                    );

                }

            }

            // 신규 사용자 등록

            if (!user) {

                const result = db.prepare(`
                    INSERT INTO users (
                        username,
                        webauthn_user_id
                    )
                    VALUES (?, ?)
                `).run(

                    pendingUser.username,

                    pendingUser.webauthnUserId

                );

                userId = Number(result.lastInsertRowid);

            } else {

                userId = user.id;

            }

            // Credential ID 중복 확인

            const duplicate = db.prepare(`
                SELECT id
                FROM passkeys
                WHERE credential_id = ?
            `).get(credential.id);

            if (duplicate) {

                throw Object.assign(
                    new Error("Passkey already registered"),
                    { status: 409 }
                );

            }

            // 패스키 저장

            const result = db.prepare(`
                INSERT INTO passkeys (
                    user_id,
                    credential_id,
                    public_key,
                    counter,
                    device_name,
                    transports,
                    device_type,
                    backed_up
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(

                userId,

                credential.id,

                Buffer.from(credential.publicKey),

                credential.counter,

                deviceName.trim(),

                JSON.stringify(
                    credential.transports || []
                ),

                credentialDeviceType,

                credentialBackedUp ? 1 : 0

            );

            passkeyId = Number(result.lastInsertRowid);

            db.exec("COMMIT");

        } catch (error) {

            db.exec("ROLLBACK");

            throw error;

        }

        // =========================
        // 6. Session Initialization
        // =========================

        await new Promise((resolve, reject) => {

            req.session.regenerate(error => {
                if (error) reject(error);
                else resolve();
            });

        });

        req.session.userId = userId;

        await new Promise((resolve, reject) => {

            req.session.save(error => {
                if (error) reject(error);
                else resolve();
            });

        });

        // =========================
        // 7. Success Response
        // =========================

        res.set("Cache-Control", "no-store");

        return res.status(201).json({

            success: true,

            verified: true,

            message: "Passkey registered successfully",

            passkeyId

        });

    } catch (error) {

        console.error(error);

        return res.status(error.status || 500).json({

            success: false,

            message: error.status
                ? error.message
                : "Passkey registration failed"

        });

    }

});
/**
 * POST /api/passkeys/login/options
 * 패스키 인증용 챌린지 발급
 */
router.post("/login/options", async (req, res) => {

    try {

        // =========================
        // 1. Username Validation
        // =========================

        const username =
            typeof req.body?.username === "string"
                ? req.body.username.trim()
                : "";

        if (!username || username.length > 64) {

            return res.status(400).json({

                success: false,

                message: "Invalid username"

            });

        }

        // =========================
        // 2. Find User
        // =========================

        const user = db.prepare(`
            SELECT id, username
            FROM users
            WHERE username = ?
        `).get(username);

        if (!user) {

            return res.status(401).json({

                success: false,

                message: "No eligible passkey"

            });

        }

        // =========================
        // 3. Find Registered Passkeys
        // =========================

        const passkeys = db.prepare(`
            SELECT
                credential_id,
                transports
            FROM passkeys
            WHERE user_id = ?
        `).all(user.id);

        if (passkeys.length === 0) {

            return res.status(401).json({

                success: false,

                message: "No eligible passkey"

            });

        }

        // =========================
        // 4. Authentication Options
        // =========================

        const options =
            await generateAuthenticationOptions({

                rpID,

                timeout: challengeTimeout,

                allowCredentials: passkeys.map(
                    passkey => ({

                        id: passkey.credential_id

                    })
                ),

                userVerification: "required"

            });

        // =========================
        // 5. Save Challenge
        // =========================

        req.session.authenticationChallenge =
            options.challenge;

        req.session.authenticationExpiresAt =
            Date.now() + challengeTimeout;

        req.session.authenticationUserId =
            user.id;

        // =========================
        // 6. Save Session
        // =========================

        await new Promise((resolve, reject) => {

            req.session.save(error => {

                if (error) reject(error);

                else resolve();

            });

        });

        // =========================
        // 7. Success Response
        // =========================

        res.set("Cache-Control", "no-store");

        return res.status(200).json(options);

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,

            message: "Authentication options failed"

        });

    }

});
/**
 * POST /api/passkeys/login/verify
 * 패스키 인증 응답 검증
 */
router.post("/login/verify", async (req, res) => {

    try {

        // =========================
        // 1. Session Data
        // =========================

        const expectedChallenge =
            req.session.authenticationChallenge;

        const expiresAt =
            req.session.authenticationExpiresAt;

        const userId =
            req.session.authenticationUserId;

        if (
            !expectedChallenge ||
            !userId ||
            !Number.isFinite(expiresAt)
        ) {

            return res.status(400).json({

                success: false,

                message: "Authentication challenge not found"

            });

        }

        // =========================
        // 2. Challenge Validation
        // =========================

        delete req.session.authenticationChallenge;
        delete req.session.authenticationExpiresAt;
        delete req.session.authenticationUserId;

        if (
            Date.now() >= expiresAt ||
            consumedChallenges.has(expectedChallenge)
        ) {

            return res.status(400).json({

                success: false,

                message: "Challenge expired or already used"

            });

        }

        consumedChallenges.add(expectedChallenge);

        setTimeout(() => {

            consumedChallenges.delete(expectedChallenge);

        }, expiresAt - Date.now()).unref();

        await new Promise((resolve, reject) => {

            req.session.save(error => {

                if (error) reject(error);

                else resolve();

            });

        });

        // =========================
        // 3. Authentication Response
        // =========================

        const {
            credential: authenticationResponse
        } = req.body || {};

        if (
            !authenticationResponse ||
            typeof authenticationResponse.id !== "string" ||
            !authenticationResponse.id
        ) {

            return res.status(400).json({

                success: false,

                message: "Invalid authentication response"

            });

        }

        // =========================
        // 4. Find Registered Passkey
        // =========================

        const passkey = db.prepare(`
            SELECT
                p.id,
                p.user_id,
                p.credential_id,
                p.public_key,
                p.counter,
                p.transports,
                u.webauthn_user_id
            FROM passkeys p
            JOIN users u ON u.id = p.user_id
            WHERE p.credential_id = ?
              AND p.user_id = ?
        `).get(

            authenticationResponse.id,

            userId

        );

        if (!passkey) {

            return res.status(401).json({

                success: false,

                message: "Authentication failed"

            });

        }

        // User Handle 검증

        const userHandle =
            authenticationResponse.response?.userHandle;

        if (
            userHandle != null &&
            userHandle !== passkey.webauthn_user_id
        ) {

            return res.status(401).json({

                success: false,

                message: "Authentication failed"

            });

        }

        // =========================
        // 5. WebAuthn Verification
        // =========================

        let verification;

        try {

            verification =
                await verifyAuthenticationResponse({

                    response: authenticationResponse,

                    expectedChallenge,

                    expectedOrigin: origin,

                    expectedRPID: rpID,

                    requireUserVerification: true,

                    credential: {

                        id: passkey.credential_id,

                        publicKey: new Uint8Array(
                            passkey.public_key
                        ),

                        counter: passkey.counter,

                        transports: JSON.parse(
                            passkey.transports || "[]"
                        )

                    }

                });

        } catch (error) {

            console.error(error);

            return res.status(401).json({

                success: false,

                message: "Authentication failed"

            });

        }

        if (!verification.verified) {

            return res.status(401).json({

                success: false,

                message: "Authentication failed"

            });

        }

        // =========================
        // 6. Update Counter
        // =========================

        const {
            newCounter
        } = verification.authenticationInfo;

        const result = db.prepare(`
            UPDATE passkeys
            SET counter = ?
            WHERE id = ?
              AND user_id = ?
              AND counter = ?
        `).run(

            newCounter,

            passkey.id,

            userId,

            passkey.counter

        );

        if (Number(result.changes) !== 1) {

            return res.status(409).json({

                success: false,

                message: "Credential state changed"

            });

        }
        // =========================
        // Session Initialization
        // =========================

        await new Promise((resolve, reject) => {

            req.session.regenerate(error => {

                if (error) reject(error);

                else resolve();

            });

        });

        req.session.userId = userId;

        await new Promise((resolve, reject) => {

            req.session.save(error => {

                if (error) reject(error);

                else resolve();

            });

        });
        // =========================
        // 7. Success Response
        // =========================

        res.set("Cache-Control", "no-store");

        return res.status(200).json({

            success: true,

            verified: true,

            message: "Authentication successful"

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,

            message: "Authentication verification failed"

        });

    }

});
/**
 * GET /api/passkeys/session
 * 현재 로그인 상태 확인
 */
router.get("/session", (req, res) => {

    try {

        res.set("Cache-Control", "no-store");

        const userId = req.session.userId;

        if (!userId) {

            return res.status(401).json({

                success: false,

                authenticated: false,

                message: "Authentication required"

            });

        }

        const user = db.prepare(`
            SELECT id, username
            FROM users
            WHERE id = ?
        `).get(userId);

        if (!user) {

            return res.status(401).json({

                success: false,

                authenticated: false,

                message: "Authentication required"

            });

        }

        return res.status(200).json({

            success: true,

            authenticated: true,

            user: {

                id: user.id,

                username: user.username

            }

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,

            message: "Session check failed"

        });

    }

});
/**
 * POST /api/passkeys/logout
 * 로그인 세션 삭제
 */
router.post("/logout", (req, res) => {

    res.set("Cache-Control", "no-store");

    const cookieOptions = {

        path: req.session.cookie.path || "/",

        httpOnly: req.session.cookie.httpOnly,

        sameSite: req.session.cookie.sameSite,

        secure: req.session.cookie.secure

    };

    if (req.session.cookie.domain) {

        cookieOptions.domain =
            req.session.cookie.domain;

    }

    req.session.destroy(error => {

        if (error) {

            console.error(error);

            return res.status(500).json({

                success: false,

                message: "Logout failed"

            });

        }

        res.clearCookie(
            "asgmt8.sid",
            cookieOptions
        );

        return res.status(200).json({

            success: true,

            authenticated: false,

            message: "Logout successful"

        });

    });

});
/**
 * GET /api/passkeys
 * 로그인한 사용자의 패스키 목록 조회
 */
router.get("/", (req, res) => {

    try {

        res.set("Cache-Control", "no-store");

        // =========================
        // 1. Authentication
        // =========================

        const userId = req.session.userId;

        if (!userId) {

            return res.status(401).json({

                success: false,

                message: "Authentication required"

            });

        }

        // =========================
        // 2. Find Passkeys
        // =========================

        const passkeys = db.prepare(`
            SELECT
                id,
                device_name,
                device_type,
                backed_up,
                counter,
                created_at
            FROM passkeys
            WHERE user_id = ?
            ORDER BY created_at DESC, id DESC
        `).all(userId);

        // =========================
        // 3. Success Response
        // =========================

        return res.status(200).json({

            success: true,

            count: passkeys.length,

            data: passkeys

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,

            message: "Failed to retrieve passkeys"

        });

    }

});
/**
 * DELETE /api/passkeys/:id
 * 등록된 패스키 삭제
 */
router.delete("/:id", (req, res) => {

    try {

        res.set("Cache-Control", "no-store");

        // =========================
        // 1. Authentication
        // =========================

        const userId = req.session.userId;

        if (!userId) {

            return res.status(401).json({

                success: false,

                message: "Authentication required"

            });

        }

        // =========================
        // 2. ID Validation
        // =========================

        const passkeyId = Number(req.params.id);

        if (
            !/^[1-9]\d*$/.test(req.params.id) ||
            !Number.isSafeInteger(passkeyId)
        ) {

            return res.status(400).json({

                success: false,

                message: "Invalid passkey ID"

            });

        }

        // =========================
        // 3. Database Transaction
        // =========================

        db.exec("BEGIN IMMEDIATE");

        try {

            // 패스키 존재 여부 및 소유권 검증

            const passkey = db.prepare(`
                SELECT id
                FROM passkeys
                WHERE id = ?
                  AND user_id = ?
            `).get(

                passkeyId,

                userId

            );

            if (!passkey) {

                throw Object.assign(
                    new Error("Passkey not found"),
                    { status: 404 }
                );

            }

            // =========================
            // 4. Last Passkey Protection
            // =========================

            const { count } = db.prepare(`
                SELECT COUNT(*) AS count
                FROM passkeys
                WHERE user_id = ?
            `).get(userId);

            if (count <= 1) {

                throw Object.assign(
                    new Error("Cannot delete the last passkey"),
                    { status: 409 }
                );

            }

            // =========================
            // 5. Delete Passkey
            // =========================

            const result = db.prepare(`
                DELETE FROM passkeys
                WHERE id = ?
                  AND user_id = ?
            `).run(

                passkeyId,

                userId

            );

            if (Number(result.changes) !== 1) {

                throw new Error("Passkey deletion failed");

            }

            db.exec("COMMIT");

        } catch (error) {

            db.exec("ROLLBACK");

            throw error;

        }

        // =========================
        // 6. Success Response
        // =========================

        return res.status(200).json({

            success: true,

            message: "Passkey deleted successfully",

            deletedId: passkeyId

        });

    } catch (error) {

        console.error(error);

        return res.status(error.status || 500).json({

            success: false,

            message: error.status
                ? error.message
                : "Passkey deletion failed"

        });

    }

});
module.exports = router;