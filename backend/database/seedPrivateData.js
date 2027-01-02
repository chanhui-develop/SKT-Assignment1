require("dotenv").config();

const db = require("../config/database");

// =========================
// 가상 비공개 자료
// 실제 개인정보가 아닌 과제 검증용 데이터
// =========================

const fixtures = [

    {
        username: "chanhui",

        documents: [

            {
                title: "DEMO-A-01 비공개 프로젝트 계획",
                content: "사용자 A의 가상 프로젝트 계획 자료입니다."
            },

            {
                title: "DEMO-A-02 비공개 학습 기록",
                content: "사용자 A의 가상 학습 기록입니다."
            },

            {
                title: "DEMO-A-03 비공개 진로 계획",
                content: "사용자 A의 가상 진로 및 취업 준비 계획입니다."
            }

        ]
    },

    {
        username: "demo-user-b-recovery",

        documents: [

            {
                title: "DEMO-B-01 비공개 업무 계획",
                content: "사용자 B의 가상 업무 계획 자료입니다."
            },

            {
                title: "DEMO-B-02 비공개 회고 기록",
                content: "사용자 B의 가상 회고 기록입니다."
            },

            {
                title: "DEMO-B-03 비공개 연구 메모",
                content: "사용자 B의 가상 연구 프로젝트 메모입니다."
            }

        ]
    }

];

// =========================
// Database Transaction
// =========================

db.exec("BEGIN IMMEDIATE");

try {

    for (const fixture of fixtures) {

        const user = db.prepare(`
            SELECT id
            FROM users
            WHERE username = ?
        `).get(fixture.username);

        if (!user) {

            throw new Error(
                `User not found: ${fixture.username}`
            );

        }

        for (const document of fixture.documents) {

            db.prepare(`
                INSERT INTO private_data (
                    user_id,
                    title,
                    content
                )
                SELECT ?, ?, ?
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM private_data
                    WHERE user_id = ?
                      AND title = ?
                )
            `).run(

                user.id,

                document.title,

                document.content,

                user.id,

                document.title

            );

        }

        console.log(
            `Private data initialized: ${fixture.username}`
        );

    }

    db.exec("COMMIT");

    console.log("Private data seed complete.");

} catch (error) {

    db.exec("ROLLBACK");

    console.error(error);

    process.exitCode = 1;

} finally {

    db.close();

}