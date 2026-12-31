(() => {

    const form = document.getElementById(
        "passkey-register-form"
    );

    const usernameInput = document.getElementById(
        "passkey-username"
    );

    const deviceNameInput = document.getElementById(
        "passkey-device-name"
    );

    const registerButton = document.getElementById(
        "passkey-register-button"
    );

    const status = document.getElementById(
        "passkey-register-status"
    );

    if (!form) return;

    // =========================
    // API Request
    // =========================

    async function postJSON(url, data) {

        const response = await fetch(url, {

            method: "POST",

            credentials: "same-origin",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(data)

        });

        const result = await response.json();

        if (!response.ok) {

            throw new Error(
                result.message || "API request failed"
            );

        }

        return result;

    }

    // =========================
    // Passkey Registration
    // =========================

    async function registerPasskey(event) {

        event.preventDefault();

        const username =
            usernameInput.value.trim();

        const deviceName =
            deviceNameInput.value.trim() || "My Passkey";

        if (!username) {

            status.textContent =
                "사용자 이름을 입력해주세요.";

            return;

        }

        if (
            !window.isSecureContext ||
            !window.SimpleWebAuthnBrowser?.browserSupportsWebAuthn()
        ) {

            status.textContent =
                "WebAuthn을 사용할 수 없는 환경입니다.";

            return;

        }

        registerButton.disabled = true;

        try {

            // =========================
            // 1. Challenge Request
            // =========================

            status.textContent =
                "등록 챌린지를 요청하고 있습니다.";

            const optionsJSON = await postJSON(

                "/api/passkeys/register/options",

                { username }

            );

            // =========================
            // 2. Create Passkey
            // =========================

            status.textContent =
                "인증장치에서 인증을 진행해주세요.";

            const credential =
                await window.SimpleWebAuthnBrowser
                    .startRegistration({

                        optionsJSON

                    });

            // =========================
            // 3. Verify Registration
            // =========================

            status.textContent =
                "패스키 등록 응답을 검증하고 있습니다.";

            const result = await postJSON(

                "/api/passkeys/register/verify",

                {
                    credential,
                    deviceName
                }

            );

            if (!result.verified) {

                throw new Error(
                    "Passkey registration failed"
                );

            }

            // =========================
            // 4. Success
            // =========================

            status.textContent =
                "패스키 등록이 완료되었습니다.";

            deviceNameInput.value = "";

        } catch (error) {

            console.error(error);

            status.textContent =
                `등록 실패: ${error.message}`;

        } finally {

            registerButton.disabled = false;

        }

    }

    // =========================
    // Event Listener
    // =========================

    form.addEventListener(
        "submit",
        registerPasskey
    );

})();