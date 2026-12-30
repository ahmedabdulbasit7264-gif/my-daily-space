document.addEventListener("DOMContentLoaded", () => {
    const loginForm = document.getElementById("loginForm");
    const passwordInput = document.getElementById("loginPassword");
    const togglePassword = document.getElementById("togglePassword");
    const loginError = document.getElementById("loginError");
    const loginButton = document.getElementById("loginButton");
    const logoutButton = document.getElementById("logoutButton");

    if (togglePassword && passwordInput) {
        togglePassword.addEventListener("click", () => {
            const showing = passwordInput.type === "text";
            passwordInput.type = showing ? "password" : "text";
            togglePassword.textContent = showing ? "Show" : "Hide";
        });
    }

    if (loginForm) {
        loginForm.addEventListener("submit", async (event) => {
            event.preventDefault();

            loginError.textContent = "";
            loginButton.disabled = true;
            loginButton.textContent = "Entering your space...";

            const name = document.getElementById("loginName").value.trim();
            const password = passwordInput.value;

            try {
                const result = await window.apiRequest("/api/login", {
                    method: "POST",
                    body: JSON.stringify({ name, password })
                });

                if (result.success) {
                    window.location.href = result.redirect || "/dashboard";
                }
            } catch (error) {
                loginError.textContent = error.message;
                loginButton.disabled = false;
                loginButton.textContent = "Enter your space ↗";
            }
        });
    }

    if (logoutButton) {
        logoutButton.addEventListener("click", async () => {
            logoutButton.disabled = true;

            try {
                const result = await window.apiRequest("/api/logout", {
                    method: "POST",
                    body: JSON.stringify({})
                });

                window.location.href = result.redirect || "/login";
            } catch (error) {
                logoutButton.disabled = false;
                alert(error.message);
            }
        });
    }

    if (document.body.classList.contains("dashboard-page")) {
        window.apiRequest("/api/me")
            .then((result) => {
                const title = document.getElementById("welcomeTitle");

                if (title && result.name) {
                    title.textContent =
                        `Welcome to your daily space, ${result.name}.`;
                }
            })
            .catch(() => {
                window.location.href = "/login";
            });
    }
});