const privateAccessButton = document.getElementById(
    "private-access-button"
);

const privateStatus = document.getElementById(
    "private-status"
);

privateAccessButton.addEventListener("click", async () => {

    try {

        const response = await fetch("/api/private", {
            method: "GET",
            credentials: "include"
        });

        if (response.status === 401 || response.status === 403) {

            privateStatus.textContent =
                "접근 거절: 패스키 인증이 필요합니다.";

            return;

        }

        privateStatus.textContent =
            "예상하지 못한 서버 응답입니다.";

    } catch (error) {

        privateStatus.textContent =
            "서버에 연결할 수 없습니다.";

        console.error(error);

    }

});