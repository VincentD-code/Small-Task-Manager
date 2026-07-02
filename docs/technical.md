# Technical Recommendations

## Platform Strategy

Desktop-first, mobile later. Desktop is ideal for task management during work/study and allows faster iteration. A mobile companion app can follow once core gameplay is polished.

---

## Frontend

| Technology | Purpose |
|---|---|
| TypeScript | Strong typing as the project grows |
| React | UI framework |
| Tailwind CSS | Styling |
| React Query | App data management |

## Desktop App

| Option | Pros | Cons |
|---|---|---|
| Electron | Ecosystem, simplicity | Larger installer, more RAM |
| **Tauri** (recommended) | **Small installer, low RAM, good performance** | Smaller ecosystem |

Given the app's light requirements, **Tauri is the recommended choice.**

---

## Backend

Initially, **no server needed.** Everything stored locally for offline use.

When cloud sync or multiplayer features are desired later:
- REST or GraphQL API
- PostgreSQL database
- User authentication

---

## Database

For local storage:

| Option | Notes |
|---|---|
| **SQLite** (recommended) | Robust, reliable, fits relational data well |
| IndexedDB | Web-first alternative |

SQLite is preferable because task history, streaks, and procedural tree data fit naturally into a relational database.
