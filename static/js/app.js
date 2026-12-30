document.addEventListener("DOMContentLoaded", () => {
    // DASHBOARD TABS
    const tabButtons = document.querySelectorAll(".tab-button");
    const panels = document.querySelectorAll(".tab-panel");

    tabButtons.forEach((button) => {
        button.addEventListener("click", () => {
            const selectedTab = button.dataset.tab;

            tabButtons.forEach((tab) => {
                tab.classList.toggle("active", tab === button);
            });

            panels.forEach((panel) => {
                panel.classList.toggle(
                    "active",
                    panel.id === selectedTab
                );
            });
        });
    });

    // TODAY'S DATE
    const dateElement = document.getElementById("todayDate");

    if (dateElement) {
        dateElement.textContent = new Date().toLocaleDateString(undefined, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    }

    // DASHBOARD STATISTICS
    window.loadDashboardStats = async function () {
        try {
            const [progress, tasks, habits] = await Promise.all([
                window.apiRequest("/api/progress"),
                window.apiRequest("/api/tasks"),
                window.apiRequest("/api/habits")
            ]);

            const progressText = document.getElementById("progressText");
            const progressFill = document.getElementById("progressFill");
            const progressDescription =
                document.getElementById("progressDescription");
            const totalTasks = document.getElementById("totalTasks");
            const totalHabits = document.getElementById("totalHabits");

            if (progressText) {
                progressText.textContent =
                    `${progress.percentage}% completed`;
            }

            if (progressFill) {
                progressFill.style.width = `${progress.percentage}%`;
            }

            if (progressDescription) {
                progressDescription.textContent =
                    `${progress.completed} of ${progress.total} tasks completed.`;
            }

            if (totalTasks) totalTasks.textContent = tasks.length;
            if (totalHabits) totalHabits.textContent = habits.length;
        } catch (error) {
            console.error("Could not load dashboard statistics:", error);
        }
    };

    // DAILY NOTES
    const notes = document.getElementById("dailyNotes");
    const saveNotesButton = document.getElementById("saveNotesButton");
    const notesMessage = document.getElementById("notesMessage");

    async function loadNotes() {
        if (!notes) return;

        try {
            const result = await window.apiRequest("/api/notes");
            notes.value = result.content || "";
        } catch (error) {
            window.showMessage(notesMessage, error.message, true);
        }
    }

    if (saveNotesButton && notes) {
        saveNotesButton.addEventListener("click", async () => {
            saveNotesButton.disabled = true;
            saveNotesButton.textContent = "Saving...";

            try {
                await window.apiRequest("/api/notes", {
                    method: "PUT",
                    body: JSON.stringify({
                        content: notes.value
                    })
                });

                window.showMessage(notesMessage, "Your notes have been saved.");
                window.loadHistory();
            } catch (error) {
                window.showMessage(notesMessage, error.message, true);
            } finally {
                saveNotesButton.disabled = false;
                saveNotesButton.textContent = "Save notes";
            }
        });
    }

    // ACTIVITY HISTORY
    window.loadHistory = async function () {
        const historyList = document.getElementById("historyList");
        if (!historyList) return;

        try {
            const history = await window.apiRequest("/api/history");
            historyList.replaceChildren();

            if (!history.length) {
                historyList.textContent = "Your activity will appear here.";
                return;
            }

            history.forEach((entry) => {
                const item = document.createElement("div");
                item.className = "history-item";

                const description = document.createElement("strong");
                description.textContent = entry.description;

                const date = document.createElement("div");
                date.className = "card-description";
                date.textContent = new Date(
                    entry.created_at
                ).toLocaleString();

                item.append(description, date);
                historyList.appendChild(item);
            });
        } catch (error) {
            historyList.textContent = error.message;
        }
    };

    // INITIAL LOAD
    window.loadDashboardStats();
    window.loadHistory();
    loadNotes();
});