const express = require("express");
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const privateRoutes = require("./routes/privateRoutes");

// JSON 요청 처리
app.use(express.json());
app.use("/api/private", privateRoutes);
// 정적 프론트엔드 파일 제공
const frontendPath = path.join(__dirname, "../frontend");

app.use(express.static(frontendPath));

// 서버 상태 확인 API
app.get("/api/health", (req, res) => {

    res.status(200).json({
        success: true,
        message: "Server is running."
    });

});

// 서버 실행
app.listen(PORT, () => {

    console.log(`Server running at http://localhost:${PORT}`);

});