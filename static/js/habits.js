window.loadHabits = async function () {
    const list = document.getElementById("habitList");
    if (!list) return;

    try {
        const habits = await window.apiRequest("/api/habits");
        list.replaceChildren();

        if (!habits.length) {
            list.textContent = "No habits yet. Add a habit to get started.";
            list.className = "task-list empty-message";
            return;
        }

        list.className = "task-list";

        habits.forEach((habit) => {
            const item = document.createElement("div");
            item.className = "task-item";

            if (habit.completed) item.classList.add("completed");

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = habit.completed;
            checkbox.setAttribute("aria-label", "Mark habit complete today");

            checkbox.addEventListener("change", async () => {
                try {
                    await window.apiRequest(`/api/habits/${habit.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({
                            completed: checkbox.checked
                        })
                    });

                    window.loadHabits();
                } catch (error) {
                    alert(error.message);
                }
            });

            const title = document.createElement("span");
            title.textContent = habit.title;

            const remove = document.createElement("button");
            remove.className = "delete-button";
            remove.type = "button";
            remove.textContent = "×";
            remove.setAttribute("aria-label", "Delete habit");

            remove.addEventListener("click", async () => {
                if (!confirm("Delete this habit?")) return;

                try {
                    await window.apiRequest(`/api/habits/${habit.id}`, {
                        method: "DELETE"
                    });

                    window.loadHabits();
                    window.loadDashboardStats();
                    window.loadHistory();
                } catch (error) {
                    alert(error.message);
                }
            });

            item.append(checkbox, title, remove);
            list.appendChild(item);
        });
    } catch (error) {
        list.textContent = error.message;
    }
};

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("habitForm");
    const input = document.getElementById("habitInput");

    if (!form || !input) return;

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const title = input.value.trim();
        if (!title) return;

        try {
            await window.apiRequest("/api/habits", {
                method: "POST",
                body: JSON.stringify({ title })
            });

            input.value = "";
            await window.loadHabits();
            await window.loadDashboardStats();
            await window.loadHistory();
        } catch (error) {
            alert(error.message);
        }
    });

    window.loadHabits();
});