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

            await refreshSession();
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
// =========================
// Authentication Elements
// =========================

const loginForm = document.getElementById(
    "passkey-login-form"
);

const loginUsernameInput = document.getElementById(
    "passkey-login-username"
);

const loginButton = document.getElementById(
    "passkey-login-button"
);

const logoutButton = document.getElementById(
    "passkey-logout-button"
);

const sessionStatus = document.getElementById(
    "passkey-session-status"
);

const authStatus = document.getElementById(
    "passkey-auth-status"
);


// =========================
// Render Session
// =========================

function renderSession(user) {

    const authenticated = Boolean(user);

    loginForm.hidden = authenticated;

    logoutButton.hidden = !authenticated;

    usernameInput.readOnly = authenticated;

    if (authenticated) {

        sessionStatus.textContent =
            `${user.username}님, 로그인 상태입니다.`;

        usernameInput.value = user.username;

        loginUsernameInput.value = user.username;

    } else {

        sessionStatus.textContent =
            "로그인이 필요합니다.";

    }

}


// =========================
// Check Session
// =========================

async function refreshSession() {

    try {

        const response = await fetch(
            "/api/passkeys/session",
            {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store"
            }
        );

        if (response.status === 401) {

            renderSession(null);

            return null;

        }

        const result = await response.json();

        if (!response.ok || !result.authenticated || !result.user) {

            throw new Error("Session check failed");

        }

        renderSession(result.user);

        return result.user;

    } catch (error) {

        console.error(error);

        sessionStatus.textContent =
            "로그인 상태를 확인할 수 없습니다.";

        return undefined;

    }

}


// =========================
// Passkey Login
// =========================

async function loginPasskey(event) {

    event.preventDefault();

    if (registerButton.disabled || loginButton.disabled) {

        return;

    }

    const username =
        loginUsernameInput.value.trim();

    if (!username) {

        authStatus.textContent =
            "사용자 이름을 입력해주세요.";

        return;

    }

    if (
        !window.isSecureContext ||
        !window.SimpleWebAuthnBrowser?.browserSupportsWebAuthn()
    ) {

        authStatus.textContent =
            "WebAuthn을 사용할 수 없는 환경입니다.";

        return;

    }

    loginButton.disabled = true;
    registerButton.disabled = true;

    try {

        // 1. 인증 챌린지 발급

        authStatus.textContent =
            "인증 챌린지를 요청하고 있습니다.";

        const optionsJSON = await postJSON(

            "/api/passkeys/login/options",

            { username }

        );

        // 2. 패스키 인증

        authStatus.textContent =
            "패스키 인증을 진행해주세요.";

        const credential =
            await window.SimpleWebAuthnBrowser
                .startAuthentication({

                    optionsJSON

                });

        // 3. 인증 응답 검증

        const result = await postJSON(

            "/api/passkeys/login/verify",

            { credential }

        );

        if (!result.verified) {

            throw new Error("Authentication failed");

        }

        // 4. 로그인 상태 확인

        const user = await refreshSession();

        if (!user) {

            throw new Error("Session check failed");

        }

        authStatus.textContent =
            "패스키 로그인에 성공했습니다.";

    } catch (error) {

        console.error(error);

        authStatus.textContent =
            `로그인 실패: ${error.message}`;

    } finally {

        loginButton.disabled = false;
        registerButton.disabled = false;

    }

}


// =========================
// Logout
// =========================

async function logoutPasskey() {

    if (registerButton.disabled || logoutButton.disabled) {

        return;

    }

    logoutButton.disabled = true;
    registerButton.disabled = true;

    try {

        await postJSON(

            "/api/passkeys/logout",

            {}

        );

        renderSession(null);

        authStatus.textContent =
            "로그아웃되었습니다.";

        await refreshSession();

    } catch (error) {

        console.error(error);

        authStatus.textContent =
            `로그아웃 실패: ${error.message}`;

    } finally {

        logoutButton.disabled = false;
        registerButton.disabled = false;

    }

}


// =========================
// Authentication Events
// =========================

loginForm.addEventListener(

    "submit",

    loginPasskey

);

logoutButton.addEventListener(

    "click",

    logoutPasskey

);


// =========================
// Initialize Session
// =========================

refreshSession();

})();