import os
import hmac
from datetime import timedelta
from pathlib import Path
from functools import wraps

import psycopg
from psycopg.rows import dict_row
from flask import (
    Flask, request, jsonify, session,
    redirect, send_from_directory
)

# --------------------------------------------------
# APPLICATION SETTINGS
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent

app = Flask(
    __name__,
    static_folder=str(BASE_DIR),
    static_url_path="/static"
)

app.secret_key = os.environ.get("SECRET_KEY")

if not app.secret_key:
    raise RuntimeError("SECRET_KEY environment variable is missing.")

PLANNER_NAME = "Basit"
PLANNER_PASSWORD = os.environ.get("PLANNER_PASSWORD")

if not PLANNER_PASSWORD:
    raise RuntimeError("PLANNER_PASSWORD environment variable is missing.")

DATABASE_URL = os.environ.get("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL environment variable is missing.")

app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "false").lower() == "true",
    PERMANENT_SESSION_LIFETIME=timedelta(hours=12)
)

IDLE_TIMEOUT_SECONDS = 300


# --------------------------------------------------
# DATABASE CONNECTION
# --------------------------------------------------

def get_db():
    return psycopg.connect(
        DATABASE_URL,
        row_factory=dict_row,
        connect_timeout=10
    )


def initialise_database():
    with get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS tasks (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                completed BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS habits (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS habit_logs (
                id SERIAL PRIMARY KEY,
                habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
                log_date DATE NOT NULL DEFAULT CURRENT_DATE,
                completed BOOLEAN NOT NULL DEFAULT TRUE,
                UNIQUE (habit_id, log_date)
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS daily_notes (
                id SERIAL PRIMARY KEY,
                note_date DATE NOT NULL UNIQUE DEFAULT CURRENT_DATE,
                content TEXT NOT NULL DEFAULT '',
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS activity_history (
                id SERIAL PRIMARY KEY,
                description TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """)


initialise_database()


# --------------------------------------------------
# AUTHENTICATION AND SESSION
# --------------------------------------------------

@app.before_request
def check_session_timeout():
    if session.get("authenticated"):
        from time import time

        last_activity = session.get("last_activity", time())

        if time() - last_activity > IDLE_TIMEOUT_SECONDS:
            session.clear()

            if request.path.startswith("/api/"):
                return jsonify({
                    "success": False,
                    "message": "Your session expired. Please log in again."
                }), 401

            return redirect("/login")

        session["last_activity"] = time()


def login_required(function):
    @wraps(function)
    def wrapper(*args, **kwargs):
        if not session.get("authenticated"):
            return jsonify({
                "success": False,
                "message": "Please log in first."
            }), 401

        return function(*args, **kwargs)

    return wrapper


def record_activity(description):
    with get_db() as conn:
        conn.execute(
            "INSERT INTO activity_history (description) VALUES (%s)",
            (description,)
        )


# --------------------------------------------------
# WEBSITE PAGES
# --------------------------------------------------

@app.get("/")
@app.get("/login")
def login_page():
    if session.get("authenticated"):
        return redirect("/dashboard")

    return send_from_directory(BASE_DIR, "login.html")


@app.get("/index.html")
def index_page():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/dashboard")
def dashboard_page():
    if not session.get("authenticated"):
        return redirect("/login")

    return send_from_directory(BASE_DIR, "dashboard.html")


# --------------------------------------------------
# LOGIN API
# --------------------------------------------------

@app.post("/api/login")
def api_login():
    data = request.get_json(silent=True) or {}

    entered_name = str(data.get("name", "")).strip()
    entered_password = str(data.get("password", ""))

    correct_name = hmac.compare_digest(
        entered_name.casefold(),
        PLANNER_NAME.casefold()
    )

    correct_password = hmac.compare_digest(
        entered_password,
        PLANNER_PASSWORD
    )

    if not correct_name or not correct_password:
        return jsonify({
            "success": False,
            "message": "The name or password is incorrect."
        }), 401

    session.clear()
    session.permanent = True
    session["authenticated"] = True
    session["planner_name"] = PLANNER_NAME

    from time import time
    session["last_activity"] = time()

    record_activity("Logged in")

    return jsonify({
        "success": True,
        "message": "Welcome to your daily space!",
        "redirect": "/dashboard"
    })


@app.post("/api/logout")
@login_required
def api_logout():
    record_activity("Logged out")
    session.clear()

    return jsonify({
        "success": True,
        "redirect": "/login"
    })


@app.get("/api/me")
@login_required
def api_me():
    return jsonify({
        "success": True,
        "name": PLANNER_NAME
    })


@app.get("/api/health")
def health():
    try:
        with get_db() as conn:
            conn.execute("SELECT 1")

        return jsonify({
            "success": True,
            "database": "connected"
        })

    except Exception:
        app.logger.exception("Health check failed")
        return jsonify({
            "success": False,
            "database": "unavailable"
        }), 503


# --------------------------------------------------
# TASKS API
# --------------------------------------------------

@app.get("/api/tasks")
@login_required
def get_tasks():
    with get_db() as conn:
        rows = conn.execute("""
            SELECT id, title, completed, created_at
            FROM tasks
            ORDER BY created_at DESC
        """).fetchall()

    return jsonify(rows)


@app.post("/api/tasks")
@login_required
def add_task():
    data = request.get_json(silent=True) or {}
    title = str(data.get("title", "")).strip()

    if not title:
        return jsonify({"message": "Enter a task name."}), 400

    with get_db() as conn:
        task = conn.execute("""
            INSERT INTO tasks (title)
            VALUES (%s)
            RETURNING id, title, completed, created_at
        """, (title,)).fetchone()

    record_activity("Added a task")
    return jsonify(task), 201


@app.patch("/api/tasks/<int:task_id>")
@login_required
def update_task(task_id):
    data = request.get_json(silent=True) or {}

    if "completed" not in data:
        return jsonify({"message": "Missing completion status."}), 400

    with get_db() as conn:
        task = conn.execute("""
            UPDATE tasks
            SET completed = %s
            WHERE id = %s
            RETURNING id, title, completed, created_at
        """, (bool(data["completed"]), task_id)).fetchone()

    if not task:
        return jsonify({"message": "Task not found."}), 404

    return jsonify(task)


@app.delete("/api/tasks/<int:task_id>")
@login_required
def delete_task(task_id):
    with get_db() as conn:
        result = conn.execute(
            "DELETE FROM tasks WHERE id = %s",
            (task_id,)
        )

    if result.rowcount == 0:
        return jsonify({"message": "Task not found."}), 404

    record_activity("Deleted a task")
    return jsonify({"success": True})


# --------------------------------------------------
# HABITS API
# --------------------------------------------------

@app.get("/api/habits")
@login_required
def get_habits():
    with get_db() as conn:
        rows = conn.execute("""
            SELECT
                h.id,
                h.title,
                COALESCE(
                    (SELECT hl.completed
                     FROM habit_logs hl
                     WHERE hl.habit_id = h.id
                     AND hl.log_date = CURRENT_DATE),
                    FALSE
                ) AS completed
            FROM habits h
            ORDER BY h.created_at DESC
        """).fetchall()

    return jsonify(rows)


@app.post("/api/habits")
@login_required
def add_habit():
    data = request.get_json(silent=True) or {}
    title = str(data.get("title", "")).strip()

    if not title:
        return jsonify({"message": "Enter a habit name."}), 400

    with get_db() as conn:
        habit = conn.execute("""
            INSERT INTO habits (title)
            VALUES (%s)
            RETURNING id, title
        """, (title,)).fetchone()

    record_activity("Added a habit")
    return jsonify(habit), 201


@app.patch("/api/habits/<int:habit_id>")
@login_required
def update_habit(habit_id):
    data = request.get_json(silent=True) or {}
    completed = bool(data.get("completed", False))

    with get_db() as conn:
        exists = conn.execute(
            "SELECT id FROM habits WHERE id = %s",
            (habit_id,)
        ).fetchone()

        if not exists:
            return jsonify({"message": "Habit not found."}), 404

        conn.execute("""
            INSERT INTO habit_logs (habit_id, log_date, completed)
            VALUES (%s, CURRENT_DATE, %s)
            ON CONFLICT (habit_id, log_date)
            DO UPDATE SET completed = EXCLUDED.completed
        """, (habit_id, completed))

    return jsonify({"success": True, "completed": completed})


@app.delete("/api/habits/<int:habit_id>")
@login_required
def delete_habit(habit_id):
    with get_db() as conn:
        result = conn.execute(
            "DELETE FROM habits WHERE id = %s",
            (habit_id,)
        )

    if result.rowcount == 0:
        return jsonify({"message": "Habit not found."}), 404

    record_activity("Deleted a habit")
    return jsonify({"success": True})


# --------------------------------------------------
# DAILY NOTES API
# --------------------------------------------------

@app.get("/api/notes")
@login_required
def get_notes():
    with get_db() as conn:
        note = conn.execute("""
            SELECT content
            FROM daily_notes
            WHERE note_date = CURRENT_DATE
        """).fetchone()

    return jsonify({
        "content": note["content"] if note else ""
    })


@app.put("/api/notes")
@login_required
def save_notes():
    data = request.get_json(silent=True) or {}
    content = str(data.get("content", ""))

    with get_db() as conn:
        conn.execute("""
            INSERT INTO daily_notes (note_date, content, updated_at)
            VALUES (CURRENT_DATE, %s, NOW())
            ON CONFLICT (note_date)
            DO UPDATE SET
                content = EXCLUDED.content,
                updated_at = NOW()
        """, (content,))

    record_activity("Saved daily notes")
    return jsonify({"success": True})


# --------------------------------------------------
# ACTIVITY HISTORY AND PROGRESS
# --------------------------------------------------

@app.get("/api/history")
@login_required
def get_history():
    with get_db() as conn:
        rows = conn.execute("""
            SELECT description, created_at
            FROM activity_history
            ORDER BY created_at DESC
            LIMIT 30
        """).fetchall()

    return jsonify(rows)


@app.get("/api/progress")
@login_required
def get_progress():
    with get_db() as conn:
        totals = conn.execute("""
            SELECT
                COUNT(*) AS total,
                COUNT(*) FILTER (WHERE completed = TRUE) AS completed
            FROM tasks
        """).fetchone()

    total = totals["total"]
    completed = totals["completed"]

    percentage = round((completed / total) * 100) if total else 0

    return jsonify({
        "total": total,
        "completed": completed,
        "percentage": percentage
    })


# --------------------------------------------------
# START SERVER
# --------------------------------------------------

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )