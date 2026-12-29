const express = require("express");

const router = express.Router();

/**
 * GET /api/private
 * 비공개 자료 조회
 */
router.get("/", (req, res) => {

    return res.status(401).json({

        success: false,

        message: "패스키 인증이 필요합니다."

    });

});

module.exports = router;