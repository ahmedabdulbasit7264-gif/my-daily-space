window.loadTasks = async function () {
    const list = document.getElementById("taskList");
    if (!list) return;

    try {
        const tasks = await window.apiRequest("/api/tasks");
        list.replaceChildren();

        if (!tasks.length) {
            list.textContent = "No tasks yet. Add your first task above.";
            list.className = "task-list empty-message";
            return;
        }

        list.className = "task-list";

        tasks.forEach((task) => {
            const item = document.createElement("div");
            item.className = "task-item";

            if (task.completed) item.classList.add("completed");

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = task.completed;
            checkbox.setAttribute("aria-label", "Mark task complete");

            checkbox.addEventListener("change", async () => {
                try {
                    await window.apiRequest(`/api/tasks/${task.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({
                            completed: checkbox.checked
                        })
                    });

                    window.loadTasks();
                    window.loadDashboardStats();
                } catch (error) {
                    alert(error.message);
                }
            });

            const title = document.createElement("span");
            title.textContent = task.title;

            const remove = document.createElement("button");
            remove.className = "delete-button";
            remove.type = "button";
            remove.textContent = "×";
            remove.setAttribute("aria-label", "Delete task");

            remove.addEventListener("click", async () => {
                if (!confirm("Delete this task?")) return;

                try {
                    await window.apiRequest(`/api/tasks/${task.id}`, {
                        method: "DELETE"
                    });

                    window.loadTasks();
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
    const form = document.getElementById("taskForm");
    const input = document.getElementById("taskInput");

    if (!form || !input) return;

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const title = input.value.trim();
        if (!title) return;

        try {
            await window.apiRequest("/api/tasks", {
                method: "POST",
                body: JSON.stringify({ title })
            });

            input.value = "";
            await window.loadTasks();
            await window.loadDashboardStats();
            await window.loadHistory();
        } catch (error) {
            alert(error.message);
        }
    });

    window.loadTasks();
});