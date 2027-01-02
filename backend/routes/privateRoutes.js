const express = require("express");

const db = require("../config/database");

const router = express.Router();


// =========================
// Authentication Middleware
// =========================

router.use((req, res, next) => {

    res.set("Cache-Control", "no-store");

    try {

        const userId = req.session?.userId;

        if (!userId) {

            return res.status(401).json({

                success: false,

                message: "Authentication required"

            });

        }

        const user = db.prepare(`
            SELECT id
            FROM users
            WHERE id = ?
        `).get(userId);

        if (!user) {

            return res.status(401).json({

                success: false,

                message: "Authentication required"

            });

        }

        next();

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,

            message: "Authentication check failed"

        });

    }

});


// =========================
// GET PRIVATE DATA LIST
// =========================

/**
 * GET /api/private
 * 자신의 비공개 자료 목록 조회
 */
router.get("/", (req, res) => {

    try {

        const userId = req.session.userId;

        const privateData = db.prepare(`
            SELECT
                id,
                user_id,
                title,
                content,
                created_at
            FROM private_data
            WHERE user_id = ?
            ORDER BY id ASC
        `).all(userId);

        return res.status(200).json({

            success: true,

            count: privateData.length,

            data: privateData

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,

            message: "Failed to retrieve private data"

        });

    }

});


// =========================
// GET PRIVATE DATA DETAIL
// =========================

/**
 * GET /api/private/:id
 * 자신의 개별 비공개 자료 조회
 */
router.get("/:id", (req, res) => {

    try {

        const userId = req.session.userId;

        const dataId = Number(req.params.id);

        if (
            !/^[1-9]\d*$/.test(req.params.id) ||
            !Number.isSafeInteger(dataId)
        ) {

            return res.status(400).json({

                success: false,

                message: "Invalid private data ID"

            });

        }

        const privateData = db.prepare(`
            SELECT
                id,
                user_id,
                title,
                content,
                created_at
            FROM private_data
            WHERE id = ?
              AND user_id = ?
        `).get(

            dataId,

            userId

        );

        if (!privateData) {

            return res.status(404).json({

                success: false,

                message: "Private data not found"

            });

        }

        return res.status(200).json({

            success: true,

            data: privateData

        });

    } catch (error) {

        console.error(error);

        return res.status(500).json({

            success: false,

            message: "Failed to retrieve private data"

        });

    }

});


module.exports = router;