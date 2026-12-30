document.addEventListener("DOMContentLoaded", () => {
    const dateInput = document.getElementById("calendarDate");
    const message = document.getElementById("calendarMessage");

    if (!dateInput || !message) return;

    const today = new Date();
    const localDate = new Date(
        today.getTime() - today.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 10);

    dateInput.value = localDate;

    function updateCalendarMessage() {
        if (!dateInput.value) {
            message.textContent = "Choose a date to plan your day.";
            return;
        }

        const selected = new Date(`${dateInput.value}T12:00:00`);

        message.textContent = selected.toLocaleDateString(undefined, {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric"
        }) + " — What would you like to accomplish?";
    }

    dateInput.addEventListener("change", updateCalendarMessage);
    updateCalendarMessage();
});