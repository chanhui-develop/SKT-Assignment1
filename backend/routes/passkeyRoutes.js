const express = require("express");
const { randomBytes } = require("node:crypto");

const {
    generateRegistrationOptions
} = require("@simplewebauthn/server");

const db = require("../config/database");

const {
    rpName,
    rpID,
    challengeTimeout
} = require("../config/webauthn");

const router = express.Router();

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
        if (
            passkeys.length > 0 &&
            req.session.userId !== user.id
        ) {

            return res.status(403).json({
                success: false,
                message: "Authentication required"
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

module.exports = router;