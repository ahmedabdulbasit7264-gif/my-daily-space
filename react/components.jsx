import React from "react";

export function SectionHeader({ eyebrow, title, description }) {
    return (
        <div className="section-heading">
            <div>
                {eyebrow && <p className="card-label">{eyebrow}</p>}
                <h2>{title}</h2>
                {description && (
                    <p className="card-description">{description}</p>
                )}
            </div>
        </div>
    );
}

export function StatCard({ label, value, description }) {
    return (
        <article className="dashboard-card">
            <p className="card-label">{label}</p>
            <h3>{value}</h3>
            {description && (
                <p className="card-description">{description}</p>
            )}
        </article>
    );
}

export function TaskCard({ title, completed = false }) {
    return (
        <div className={`task-item ${completed ? "completed" : ""}`}>
            <input
                type="checkbox"
                checked={completed}
                readOnly
                aria-label={`Task: ${title}`}
            />
            <span>{title}</span>
        </div>
    );
}

export function EmptyState({ message = "Nothing here yet." }) {
    return <p className="empty-message">{message}</p>;
}

export function ProfileCard({ name, image }) {
    return (
        <div className="welcome-section">
            <div>
                <p className="eyebrow">YOUR SPACE, YOUR PACE</p>
                <h2>Welcome, {name}.</h2>
                <p className="welcome-description">
                    Plan your day. Build better habits. Make progress.
                </p>
            </div>
            <img
                src={image}
                alt={`${name}'s profile`}
                className="profile-image"
            />
        </div>
    );
}