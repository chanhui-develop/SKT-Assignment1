(() => {

    const accessButton = document.getElementById(
        "private-access-button"
    );

    const status = document.getElementById(
        "private-status"
    );

    const content = document.getElementById(
        "private-content"
    );

    if (!accessButton || !status || !content) return;

    let requestId = 0;
    let controller = null;


    // =========================
    // Clear Private Data
    // =========================

    function clearPrivateData(message) {

        requestId++;

        controller?.abort();
        controller = null;

        content.replaceChildren();

        content.hidden = true;

        accessButton.disabled = false;

        status.textContent = message;

    }


    // =========================
    // Render Private Data
    // =========================

    function renderPrivateData(items) {

        content.replaceChildren();

        if (items.length === 0) {

            status.textContent =
                "등록된 비공개 자료가 없습니다.";

            content.hidden = true;

            return;

        }

        items.forEach(item => {

            const article =
                document.createElement("article");

            const title =
                document.createElement("h4");

            title.textContent = item.title;

            const body =
                document.createElement("p");

            body.textContent = item.content;

            const createdAt =
                document.createElement("small");

            createdAt.textContent =
                `등록일: ${item.created_at}`;

            article.append(

                title,

                body,

                createdAt

            );

            content.appendChild(article);

        });

        content.hidden = false;

        status.textContent =
            `비공개 자료 ${items.length}개를 불러왔습니다.`;

    }


    // =========================
    // Load Private Data
    // =========================

    async function loadPrivateData() {

        controller?.abort();

        controller = new AbortController();

        const currentRequestId = ++requestId;

        accessButton.disabled = true;

        content.replaceChildren();

        content.hidden = true;

        status.textContent =
            "비공개 자료를 불러오고 있습니다.";

        try {

            const response = await fetch(
                "/api/private",
                {

                    method: "GET",

                    credentials: "same-origin",

                    cache: "no-store",

                    signal: controller.signal

                }
            );

            if (currentRequestId !== requestId) {

                return;

            }

            if (
                response.status === 401 ||
                response.status === 403
            ) {

                clearPrivateData(
                    "접근 거절: 패스키 인증이 필요합니다."
                );

                return;

            }

            const result = await response.json();

            if (currentRequestId !== requestId) {

                return;

            }

            if (
                !response.ok ||
                !Array.isArray(result.data)
            ) {

                throw new Error(
                    result.message || "Private data load failed"
                );

            }

            renderPrivateData(result.data);

        } catch (error) {

            if (
                error.name === "AbortError" ||
                currentRequestId !== requestId
            ) {

                return;

            }

            console.error(error);

            clearPrivateData(
                `자료 조회 실패: ${error.message}`
            );

        } finally {

            if (currentRequestId === requestId) {

                accessButton.disabled = false;

                controller = null;

            }

        }

    }


    // =========================
    // Event Listeners
    // =========================

    accessButton.addEventListener(

        "click",

        loadPrivateData

    );

    document.addEventListener(

        "passkey:session-changed",

        event => {

            clearPrivateData(

                event.detail.authenticated

                    ? "로그인 완료. 비공개 자료를 열 수 있습니다."

                    : "패스키 인증이 필요합니다."

            );

        }

    );

})();