# Relay — Project & Task Management

Relay is a multi-tenant Project & Task Management application built with **FastAPI**, **SQLAlchemy 2.0**, **PostgreSQL 16**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **TanStack Query**.

It organizes teams inside isolated workspaces (organizations) with role-based access control (**Admin**, **Manager**, **Employee**), Kanban & Table views, full search/filter/sort/pagination, dashboard analytics, and an atomic task activity audit log.

---

## Features

- **Organizations & Team Management:** Isolated multi-tenant workspaces, self-serve workspace registration (first user becomes Admin), role promotion/demotion, name editing, password reset by an Admin (which signs the person out), account deactivation/reactivation, and removal.
- **Projects:** Create, list (paginated with live status progress bars), filter by status, update, and cascade-delete. A project opens on an overview with its details, progress, members and files, with the tasks and issues in their own tabs. Gracefully handles 0-task projects.
- **Tasks:** Create under a project, assign to active teammates (or leave unassigned), edit details, update status (`To Do`, `In Progress`, `Review`, `Completed`), drag-and-drop Kanban board with saved card positions (`@dnd-kit/core` with pointer, touch, and keyboard sensors), overdue & due-soon indicators, and a slide-over **Task Detail Drawer** with an **Activity / Audit Log**.
- **Search, Filter, Sort & Export:** Escaped case-insensitive keyword search (title + description, debounced in UI), filters by status, priority, and assignee (including unassigned), deterministic sorting by creation date, priority (semantic order), or due date (`NULL`s last), URL query-param state persistence, and CSV export (with formula-injection neutralization).
- **Task Comments:** Anyone in the organization can comment on a task and mention people with `@Full Name`. Comments on tasks and issues can be answered in a thread, and an open thread shows new comments within about 5 seconds. A deleted comment leaves a placeholder while it has replies.
- **Issues:** Project members can raise issues with a severity, an assignee and an optional related task, and move them through `Open`, `In Progress`, `Resolved` and `Closed`. Finished issues can be reopened. Each issue has comments with mentions and a history of every change.
- **Files:** Project members can upload PDFs and images (PNG, JPEG, GIF, WebP, up to 10 MB) to a project or a task. Everyone in the organization can view and download files. Images open on the page and PDFs in a new tab. The server checks the real content of each file and stores it under a random name, in a private Supabase Storage bucket or on the server's own disk.
- **Notifications:** Unread count in the sidebar (refreshed about every 5 seconds), a dashboard card with the latest five, full history, and mark one or all as read. Only mentions and replies also pop up. Replies and mentions show the start of the comment. People are told when a task is assigned to them, and when a task they are assigned to, created or own the project of changes status. Mentioned people and people whose comment gets a reply are told too, project members hear about new issues, everyone in the organization hears when a project is archived, and assignees about issues given to them. A file on a project is announced to its members, and a file on a task to its assignee, its creator and the project owner. Nobody is notified about their own actions, and users can only read their own notifications.
- **Activity Log (Admin only):** Everything people do in the organization, newest first: projects, tasks, issues, comments, files and team changes, with filters by type and person. Entries are saved in the same transaction as the change, and stay after the task, project or account they mention is deleted.
- **Dashboard Analytics:** Single-endpoint summary with total projects, total tasks, unassigned count, overdue count, status distribution bar, per-employee task breakdown, and recent projects with progress bars.

---

## Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Backend | Python 3.12+ / FastAPI | Async-ready, automatic OpenAPI/Swagger docs, strong Pydantic v2 validation |
| ORM & Migrations | SQLAlchemy 2.0 + Alembic | Explicit typed mappings, composite tenant FKs, reproducible migrations |
| Database | PostgreSQL 16 | Enforces composite FKs (`ON DELETE SET NULL (col)`), functional unique index on `(organization_id, lower(email))`, CHECK constraints |
| Auth | PyJWT + `pwdlib[argon2]` | Argon2id password hashing, signed HS256 JWTs with `sub`, `iat`, `exp`, `jti`, timing-safe login verification |
| Frontend | React 19 + Vite + TypeScript | Fast builds, strict typing, route-level lazy code splitting |
| Server State | TanStack Query v5 | `keepPreviousData` smooth transitions, scoped optimistic Kanban updates with automatic rollback |
| UI & DnD | Tailwind CSS v4 + Lucide + `@dnd-kit/core` | Accessible drag-and-drop (pointer, touch, keyboard) and clean responsive layout |
| Testing | Pytest + FastAPI `TestClient` | Transactional savepoint-isolated integration tests against PostgreSQL |

---

## Quick Start (Local Development)

### 1. Start PostgreSQL
```bash
cp .env.example .env
docker compose up -d db
```

### 2. Backend Setup
```bash
cd backend
python -m venv .venv

# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

pip install -r requirements-dev.txt
alembic upgrade head
python -m app.db.seed
uvicorn app.main:app --reload
```

- API base URL: `http://127.0.0.1:8000/api/v1`
- Interactive Swagger docs: `http://127.0.0.1:8000/api/v1/docs` (and `http://<VM_IP>/api/v1/docs` behind Nginx)
- ReDoc: `http://127.0.0.1:8000/api/v1/redoc`
- OpenAPI JSON: `http://127.0.0.1:8000/api/v1/openapi.json`

### 3. Frontend Setup
```bash
cd frontend
npm install

# Optional: hide quick-fill demo account buttons on /login (enabled by default)
echo "VITE_ENABLE_DEMO_ACCOUNTS=false" > .env.local

npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` requests to `http://127.0.0.1:8000`.

### Seeded Local Accounts
| Role | Email | Password |
|---|---|---|
| Admin | `admin@relay.dev` | `Admin123!` |
| Manager | `manager@relay.dev` | `Manager123!` |
| Employee | `alice@relay.dev` | `Employee123!` |
| Employee | `bob@relay.dev` | `Employee123!` |

### Supabase Storage (optional)
Without these settings, uploaded files are kept in `backend/uploads`. To keep them in Supabase:

1. Create a project at [supabase.com](https://supabase.com).
2. Set `SUPABASE_URL` (the project URL) and `SUPABASE_SECRET_KEY` (a secret key from **Settings > API Keys**) in `.env`. The key gives full access to the project, so never commit it or use it in the frontend.
3. Create the private bucket and copy existing files into it:

```bash
cd backend
python -m app.db.setup_storage
```

4. Restart the backend.

Downloads still go through the API, so Relay's own login and organization checks apply to every file. If Supabase cannot be reached, uploads and downloads answer `503` and the rest of the app keeps working.

---

## Production Docker Deployment

```bash
# 1. Create .env on your VM/server from the template
cp .env.example .env

# 2. Set a strong SECRET_KEY (>= 32 chars) and your server's origin in .env:
#    SECRET_KEY=$(openssl rand -hex 32)
#    CORS_ORIGINS=["http://YOUR_VM_IP"]        # add :WEB_PORT if not using port 80
#    WEB_PORT=80                               # optional custom host port

# 3. Build and start the full stack
docker compose -f docker-compose.prod.yml up --build -d

# 4. (Optional) Seed the 4 demo accounts & sample projects/tasks into a fresh DB
docker compose -f docker-compose.prod.yml exec api python -m app.db.seed
```

- Runs `alembic upgrade head` automatically before starting Uvicorn as a non-root user.
- Demo data is **not** seeded automatically on production startup (by design) — either sign up at `/register` or run the seed command above.
- Uploaded files are kept in Supabase Storage when `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are set in `.env`. Run `python -m app.db.setup_storage` once in the `api` container to create the bucket. Without them, files are kept in the `uploads` volume, so they survive rebuilds. Back it up together with the database.
- Builds the React SPA into Nginx with gzip compression, basic security headers, SPA fallback, and `/api/` reverse proxy.
- Both `backend/.dockerignore` and `frontend/.dockerignore` exclude local `.venv/`, `node_modules/`, `dist/`, caches, and `.env*` files so Linux builds stay fast and native binaries aren't overwritten.

---

## Architecture & Design Decisions

```text
backend/app/
  core/          # Settings (fail-fast prod SECRET_KEY), security, domain exceptions, file storage, request-ID logging
  db/            # SQLAlchemy Base, SessionLocal, Unit of Work transaction(), idempotent seed
  models/        # ORM entities (Organization, User, Project, Task, Issue, Attachment, Notification, ...) + enums/mixins
  schemas/       # Pydantic v2 contracts, trimmed string constraints, PaginatedResponse[T]
  repositories/  # Pure persistence queries (flush only, never commit; escaped LIKE; pagination)
  services/      # Business rules, RBAC guards, transaction boundaries, atomic activity recording
  api/v1/        # Thin FastAPI routers + RoleChecker OOP dependency

frontend/src/
  lib/           # API client (structured error parsing), auth hydration fix, toast, format/CSV helpers
  hooks/         # TanStack Query hooks (keepPreviousData, scoped optimistic updates) + debounce hook
  components/    # Layout, Badges, accessible Modal/ConfirmModal, ErrorBoundary, KanbanBoard, TaskTable, task and issue drawers, comments, files
  pages/         # Lazy-loaded route pages (Dashboard, Projects, ProjectDetail, Notifications, Team, Login, Register)
```

### Key Engineering Decisions & Trade-offs
1. **Unit of Work (`app/db/uow.py`):** Repositories only `add`/`flush`/`delete` — services own `commit()`/`rollback()`. This guarantees task mutations and their `TaskActivity` audit log entries commit atomically in a single transaction.
2. **Database-Enforced Multi-Tenancy:** Both `projects` and `tasks` carry `organization_id` and composite foreign keys referencing `(id, organization_id)` with PostgreSQL 15+ column-list `ON DELETE SET NULL (assignee_id)` / `ON DELETE SET NULL (owner_id)`. Even a bug in Python cannot link a task to another organization's project or assignee.
3. **Domain Exceptions + Structured Error Envelope:** Services raise transport-agnostic `DomainError` subclasses (`NotFoundError`, `ConflictError`, `ForbiddenError`, `ValidationError`), mapped centrally in `app/main.py` to `{ "detail": ..., "error": { "code", "message", "request_id" } }` with `X-Request-ID` headers.
4. **Bearer JWT vs. HttpOnly Cookies (Trade-off):** Relay uses Bearer JWTs so Postman, `curl`, and Swagger UI work seamlessly out of the box. Production deployments should keep `SECRET_KEY` strong (enforced at startup) and note that moving to `HttpOnly; SameSite=Lax; Secure` cookies + CSRF tokens further mitigates XSS token theft in browser-only deployments.
5. **UI Label Alignment:** Internal enum uses `done` while the UI renders **Completed** to match product requirements cleanly (`To Do`, `In Progress`, `Review`, `Completed`).
6. **Emails Are Unique per Organization (Trade-off):** The same email can have an account in several organizations, each with its own password and role, but only one account inside each organization. Login checks the password against every account with that email and asks which organization only when more than one matches. This keeps every user tied to one tenant, at the cost of signing in again to switch organizations.

### Role-Based Access Control (RBAC)
| Action | Employee | Manager | Admin |
|---|:---:|:---:|:---:|
| View dashboard, projects, tasks, activity, team | Yes | Yes | Yes |
| Move status of own assigned task | Yes | Yes | Yes |
| Move status of any task in org | No (`403`) | Yes | Yes |
| Create / edit projects & tasks, delete tasks | No (`403`) | Yes | Yes |
| Add / remove project members | No (`403`) | Yes | Yes |
| Archive / restore projects | No (`403`) | Yes | Yes |
| Comment on tasks, delete own comments | Yes | Yes | Yes |
| View issues, comment on them | Yes | Yes | Yes |
| Raise issues | Project members | Yes | Yes |
| Edit, assign, close or reopen an issue | Reporter or assignee | Yes | Yes |
| View and download files | Yes | Yes | Yes |
| Upload files | Project members | Yes | Yes |
| Delete a file | Uploader | Yes | Yes |
| Delete other people's comments | No (`403`) | Yes | Yes |
| Delete issues | No (`403`) | No (`403`) | Yes |
| Delete projects | No (`403`) | No (`403`) | Yes |
| Add Employee member | No (`403`) | Yes | Yes |
| Add Manager / Admin, change roles, deactivate/remove members | No (`403`) | No (`403`) | Yes |

### Archived Projects
Archiving deletes nothing. While a project is archived:
- It is hidden from the main project list, the dashboard and the workload page, and appears under **Projects → View archived** with who archived it and when.
- **Existing tasks stay visible but are read-only.** They cannot be edited, moved, reassigned or deleted, and no new tasks can be created (`409 Conflict`).
- Issues are kept and stay readable, but cannot be raised, changed or commented on.
- Files can still be downloaded, but not uploaded or deleted.
- Project details and members are read-only too. An Admin can still delete the project.

Restoring a project makes it Active again and its tasks editable. Projects archived before this feature existed use their last update as the archive date, with no person recorded.

---

## Database Schema (ER Diagram)

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ USERS : contains
    ORGANIZATIONS ||--o{ PROJECTS : owns
    ORGANIZATIONS ||--o{ TASKS : scopes
    USERS ||--o{ PROJECTS : owns_optional
    PROJECTS ||--o{ TASKS : contains
    PROJECTS ||--o{ PROJECT_MEMBERS : has
    USERS ||--o{ PROJECT_MEMBERS : joins
    USERS ||--o{ NOTIFICATIONS : receives
    PROJECTS ||--o{ NOTIFICATIONS : about
    ORGANIZATIONS ||--o{ AUDIT_LOGS : records
    USERS ||--o{ TASKS : assigned_optional
    TASKS ||--o{ TASK_ACTIVITIES : logs
    TASKS ||--o{ TASK_COMMENTS : has
    USERS ||--o{ TASK_COMMENTS : writes
    USERS ||--o{ TASK_ACTIVITIES : acts_optional
    PROJECTS ||--o{ ISSUES : has
    TASKS |o--o{ ISSUES : linked_optional
    USERS ||--o{ ISSUES : reports_or_assigned
    ISSUES ||--o{ ISSUE_COMMENTS : has
    ISSUES ||--o{ ISSUE_ACTIVITIES : logs
    ISSUES |o--o{ NOTIFICATIONS : about_optional
    PROJECTS ||--o{ ATTACHMENTS : has
    TASKS |o--o{ ATTACHMENTS : has_optional
    USERS |o--o{ ATTACHMENTS : uploads

    ORGANIZATIONS {
        int id PK
        string name
        string slug UK
        timestamptz created_at
        timestamptz updated_at
    }
    USERS {
        int id PK
        int organization_id FK
        string full_name
        string email UK "lower(email), unique per organization"
        string hashed_password
        enum role "admin|manager|employee"
        bool is_active
    }
    PROJECTS {
        int id PK
        int organization_id FK
        int owner_id FK "SET NULL (owner_id)"
        string name
        text description
        enum status "active|completed|archived"
        timestamptz archived_at "set only when archived"
        int archived_by_id FK "SET NULL (archived_by_id)"
    }
    PROJECT_MEMBERS {
        int project_id PK "FK, CASCADE"
        int user_id PK "FK, CASCADE"
        int organization_id FK
        timestamptz created_at
    }
    TASKS {
        int id PK
        int organization_id FK
        int project_id FK "CASCADE"
        int assignee_id FK "SET NULL (assignee_id)"
        string title
        text description
        enum status "todo|in_progress|review|done"
        int position "order in its board column"
        enum priority "low|medium|high|urgent"
        date due_date
    }
    ISSUES {
        int id PK
        int organization_id FK
        int project_id FK "CASCADE"
        int task_id FK "SET NULL"
        int reporter_id FK "SET NULL"
        int assignee_id FK "SET NULL (assignee_id)"
        string title
        text description
        enum severity "critical|high|medium|low"
        enum status "open|in_progress|resolved|closed"
        timestamptz created_at
        timestamptz updated_at
    }
    ATTACHMENTS {
        int id PK
        int organization_id FK
        int project_id FK "CASCADE"
        int task_id FK "CASCADE, empty for project files"
        int uploaded_by_id FK "SET NULL"
        string file_name
        string content_type
        int size_bytes
        string storage_key UK "name in storage"
        timestamptz created_at
    }
    AUDIT_LOGS {
        int id PK
        int organization_id FK
        int actor_id FK "SET NULL"
        string actor_name "kept after the account is removed"
        enum category "project|task|issue|file|team"
        text message
        int project_id FK "SET NULL"
        timestamptz created_at
    }
    NOTIFICATIONS {
        int id PK
        int organization_id FK
        int user_id FK "who receives it, CASCADE"
        int actor_id FK "SET NULL"
        int project_id FK "CASCADE"
        int task_id FK "SET NULL"
        int issue_id FK "SET NULL"
        enum type "task_assigned|task_status_changed|mentioned|issue_raised|issue_assigned|comment_reply|project_archived|file_uploaded"
        text message
        string excerpt "start of the comment"
        timestamptz read_at "empty while unread"
        timestamptz created_at
    }
    TASK_COMMENTS {
        int id PK
        int task_id FK "CASCADE"
        int organization_id FK
        int author_id FK "SET NULL"
        int parent_id FK "comment it answers, CASCADE"
        text body
        bool is_deleted
        timestamptz created_at
    }
    ISSUE_COMMENTS {
        int id PK
        int issue_id FK "CASCADE"
        int organization_id FK
        int author_id FK "SET NULL"
        int parent_id FK "comment it answers, CASCADE"
        text body
        bool is_deleted
        timestamptz created_at
    }
    ISSUE_ACTIVITIES {
        int id PK
        int issue_id FK "CASCADE"
        int organization_id FK
        int actor_id FK "SET NULL"
        enum action "same values as task activities"
        string field_name
        text old_value
        text new_value
        timestamptz created_at
    }
    TASK_ACTIVITIES {
        int id PK
        int task_id FK "CASCADE"
        int organization_id FK "CASCADE"
        int actor_id FK "SET NULL"
        enum action "created|updated|status_changed|assigned|unassigned"
        string field_name
        text old_value
        text new_value
        timestamptz created_at
    }
```

---

## API Overview (`/api/v1`)

| Method | Endpoint | Auth / Role | Description |
|---|---|---|---|
| `GET` | `/health` | Public | DB connectivity check |
| `POST` | `/auth/register` | Public | Create new organization + founding Admin |
| `POST` | `/auth/login` | Public | Authenticate & receive JWT. If the email and password work in several organizations, answers `409` with code `organization_required` and the list. Send `organization_id` to pick one |
| `GET` | `/auth/me` | Any | Current authenticated user profile |
| `GET` | `/dashboard` | Any | Org KPIs, status counts, overdue count, employee distribution, recent projects |
| `GET` | `/users` | Any | Paginated org members (`?active_only=true&limit=&offset=`) |
| `POST` | `/users` | Manager / Admin | Add team member (Managers: Employees only) |
| `PATCH` | `/users/{id}` | Admin | Update name, role, or `is_active` |
| `POST` | `/users/{id}/password` | Admin | Set a new password for someone else and sign them out |
| `DELETE` | `/users/{id}` | Admin | Remove member (tasks become unassigned) |
| `GET` | `/projects` | Any | Paginated projects with `status_counts` (`?status=&include_archived=&limit=&offset=`). Archived projects are left out by default; `?status=archived` lists only them |
| `POST` | `/projects` | Manager / Admin | Create project |
| `GET` | `/projects/{id}` | Any | Lightweight project metadata + `status_counts` |
| `PATCH` | `/projects/{id}` | Manager / Admin | Partial project update |
| `POST` | `/projects/{id}/archive` | Manager / Admin | Archive a project, recording who and when |
| `POST` | `/projects/{id}/restore` | Manager / Admin | Restore an archived project as Active |
| `DELETE` | `/projects/{id}` | Admin | Delete project (cascades to tasks) |
| `GET` | `/projects/{id}/board` | Any | All tasks in saved board order (`priority`, `assignee_id`, `unassigned`, `search`) |
| `GET` | `/projects/{id}/members` | Any | List project members |
| `POST` | `/projects/{id}/members` | Manager / Admin | Add a member (owners and assignees are added automatically) |
| `DELETE` | `/projects/{id}/members/{user_id}` | Manager / Admin | Remove a member (not the owner, or anyone with unfinished tasks or issues) |
| `GET` | `/notifications` | Any | Your own notifications, newest first (`unread_only`, `limit`, `offset`) |
| `GET` | `/notifications/unread-count` | Any | Your unread count |
| `POST` | `/notifications/{id}/read` | Any | Mark one of your notifications as read |
| `POST` | `/notifications/read-all` | Any | Mark all your notifications as read |
| `GET` | `/audit-logs` | Admin | Activity log of the organization, newest first (`category`, `actor_id`, `limit`, `offset`) |
| `GET` | `/tasks` | Any | Paginated search/filter/sort (`project_id`, `status`, `priority`, `assignee_id`, `unassigned`, `search`, `sort_by`, `sort_order`, `limit`, `offset`) |
| `POST` | `/tasks` | Manager / Admin | Create task + initial activity record |
| `GET` | `/tasks/{id}` | Any | Single task details |
| `GET` | `/tasks/{id}/activity` | Any | Task audit history (newest first) |
| `PATCH` | `/tasks/{id}` | Manager / Admin | Partial task update + activity records |
| `PATCH` | `/tasks/{id}/status` | Assigned / Manager / Admin | Fast status update + activity record |
| `PATCH` | `/tasks/{id}/move` | Assigned / Manager / Admin | Move a card on the board: `status`, plus `before_task_id` for its place in the column |
| `GET` | `/tasks/{id}/comments` | Any | Task comments, oldest first |
| `POST` | `/tasks/{id}/comments` | Any | Add a comment, or a reply with `parent_id`. `@Full Name` notifies that person |
| `DELETE` | `/tasks/{id}/comments/{comment_id}` | Author / Manager / Admin | Delete a comment |
| `DELETE` | `/tasks/{id}` | Manager / Admin | Delete task |
| `GET` | `/issues` | Any | Paginated issues, newest first (`project_id`, `status`, `severity`, `assignee_id`, `limit`, `offset`) |
| `POST` | `/issues` | Project member / Manager / Admin | Raise an issue |
| `GET` | `/issues/{id}` | Any | Single issue |
| `PATCH` | `/issues/{id}` | Reporter / Assignee / Manager / Admin | Edit, assign, close or reopen |
| `DELETE` | `/issues/{id}` | Admin | Delete an issue with its comments and history |
| `GET` | `/issues/{id}/activity` | Any | Issue history, newest first |
| `GET` | `/issues/{id}/comments` | Any | Issue comments, oldest first |
| `POST` | `/issues/{id}/comments` | Any | Add a comment, or a reply with `parent_id`. `@Full Name` notifies that person |
| `DELETE` | `/issues/{id}/comments/{comment_id}` | Author / Manager / Admin | Delete a comment |
| `GET` | `/attachments` | Any | Files of one project or task (`project_id` or `task_id`) |
| `POST` | `/attachments` | Project member / Manager / Admin | Upload a file (multipart form: `file` and `project_id` or `task_id`) |
| `GET` | `/attachments/{id}/file` | Any | Download a file |
| `DELETE` | `/attachments/{id}` | Uploader / Manager / Admin | Delete a file |

---

## Testing & Verification

```bash
# Backend integration tests (uses savepoint rollback on a sibling *_test database)
cd backend
pytest -v

# Verify Alembic migration upgrade / downgrade cycle
alembic upgrade head
alembic downgrade b4d6f0a72e91   # -1 does not work from a merge migration
alembic upgrade head

# Frontend typecheck & production build
cd frontend
npm run typecheck
npm run build
```

---

## Screenshots

### Dashboard
![Relay Dashboard](docs/screenshots/02-dashboard.png)

### Team Workload & Project Overlap (Venn View)
![Team Workload & Venn Diagram](docs/screenshots/09-workload.png)

### My Tasks (Employee View)
![My Tasks View](docs/screenshots/08-my-tasks.png)

### Project Kanban Board
![Project Kanban Board](docs/screenshots/04-kanban.png)

### Task Detail Drawer & Activity Log
![Task Detail Drawer](docs/screenshots/05-task-drawer.png)

### Issues
![Issues in a project](docs/screenshots/16-issues.png)
![Issue with comments and history](docs/screenshots/18-issue-details.png)

### Files
![Project files with an image preview](docs/screenshots/19-project-files.png)

### Notifications
![Notifications](docs/screenshots/14-notifications.png)

### Archived Project
![Read-only archived project](docs/screenshots/11-project-archived.png)

More screenshots are in [docs/screenshots](docs/screenshots). Branches, pull requests, checks and the merge conflict are shown in [docs/git-evidence](docs/git-evidence/README.md).

### Cross-Project All Tasks
![All Tasks View](docs/screenshots/06-all-tasks.png)

### Projects
![Projects List](docs/screenshots/03-projects.png)

### Team Management
![Team Management](docs/screenshots/07-team.png)

### Login
![Login Page](docs/screenshots/01-login.png)
