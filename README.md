# CampusConnect — College Staff Communication & Department Portal

**CampusConnect** is a high-performance, modular college intranet communication suite inspired by Zoho Cliq / Slack, specifically tailored for higher education faculty, academic senate, administration, and campus security operations.

---

## 🏛️ System Architecture

- **Frontend Client**: React 18 SPA (Vite), Tailwind CSS, Lucide React icons, Axios, and native EventSource real-time client.
- **Backend Service Layer**: Clean PHP 8.2+ OOP/MVC architecture with RESTful API routing, strict JSON responses, stateless HMAC-SHA256 JWT authentication, and native real-time broadcast engine (Server-Sent Events / EventSource).
- **Relational Database**: PostgreSQL 15+ using strict relational schemas, UUID primary keys, and indexed foreign keys for sub-millisecond query execution.

---

## 🚀 Live Services & Ports

| Service | Port / URL | Notes |
| :--- | :--- | :--- |
| **Frontend Workspace (Vite)** | `http://127.0.0.1:5173` | Hot-reloading development workspace with API proxying |
| **Backend API & Production Portal** | `http://127.0.0.1:8000` | PHP 8.3 REST API + Real-Time SSE Stream + SPA Host |
| **PostgreSQL Database** | `localhost:5432` | Database: `campus_connect` |

---

## 🔑 Pre-Configured Academic Personas (1-Click Test Switcher)

All test accounts share the default password: `campus123`

| Staff Member | Role | Payroll No. | Department | Permissions |
| :--- | :--- | :--- | :--- | :--- |
| **Prof. James Mutie** | DEAN | `PAY-1001` | School of Computing & Informatics | Official Senate Memos, Admin Channel Management |
| **Dr. Elena Vance** | HOD | `PAY-1002` | School of Computing & Informatics | Official Department Memos, Channel Moderation |
| **Dr. Marcus Thorne** | LECTURER | `PAY-1003` | School of Computing & Informatics | Exam Moderation Board Admin, Staff Messaging |
| **Dr. Aisha Patel** | LECTURER | `PAY-1004` | School of Computing & Informatics | Faculty Industry Liaison, Direct Messaging |
| **Grace Omondi** | REGISTRAR | `PAY-1000` | Office of the Academic Registrar | University Senate Circular Broadcasts |
| **Officer Daniel Koech**| SECURITY_DESK| `PAY-9001` | Campus Safety & Gate Operations | Visitor Gate Clearance & Host Dispatch |

---

## 📂 Project Structure

```
Headway Comms/
├── database/
│   ├── schema.sql                 # Complete PostgreSQL DDL (UUID PKs, indexes, constraints)
│   ├── seed.sql                   # Authentic university departments, staff, channels, memos & logs
│   └── migrate_and_seed.php       # Automated PostgreSQL migration & seeder runner
├── backend/
│   ├── config/
│   │   ├── database.php           # PDO PostgreSQL configuration
│   │   └── app.php                # App environment, JWT secrets & CORS settings
│   ├── src/
│   │   ├── Database.php           # Singleton PDO connection & prepared query helper
│   │   ├── Router.php             # REST router supporting regex params, CORS & JSON responses
│   │   ├── Auth/
│   │   │   ├── JWT.php            # Pure typed HS256 JWT encoder/decoder
│   │   │   └── AuthMiddleware.php # Bearer token extraction & RBAC verification
│   │   ├── Services/
│   │   │   └── EventBroadcaster.php # Real-time event dispatcher & SSE streaming
│   │   └── Controllers/
│   │       ├── AuthController.php      # Login via payroll, /auth/me, demo accounts
│   │       ├── ChannelController.php   # Broadcast, dept & committee channels, join/leave
│   │       ├── MessageController.php   # Paginated chat, memo validation, pins, emoji reactions
│   │       ├── DirectoryController.php # Faculty search, rooms, units, presence updater
│   │       └── GateLogController.php   # Security visitor check-in & host automated ping
│   ├── public/
│   │   ├── index.php              # Central API gateway & SPA static router
│   │   └── uploads/               # Document and circular storage repository
├── frontend/
│   ├── index.html                 # Academic workspace HTML shell
│   ├── vite.config.js             # Vite config with backend API reverse proxy
│   ├── tailwind.config.js         # Academic theme (slate-900 surfaces, memo-gold, campus-blue)
│   └── src/
│       ├── main.jsx               # React entry point
│       ├── App.jsx                # Zoho-inspired 3-pane responsive desktop workspace
│       ├── api.js                 # Axios instance & EventSource RealtimeStream manager
│       ├── context/
│       │   └── AuthContext.jsx    # Auth state, presence updater, persona switcher
│       └── components/
│           ├── Sidebar.jsx             # Left multi-tier channel navigation & presence
│           ├── MessageStream.jsx       # Center stream with official circular seals & reactions
│           ├── MessageComposer.jsx     # Rich composer with memo reference toggles
│           ├── RightPanel.jsx          # Right context (faculty profile, gate alerts, files)
│           ├── VisitorCheckInModal.jsx # Security gate clearance dialog
│           ├── PinnedMemosModal.jsx    # Pinned Senate circulars viewer
│           └── CreateChannelModal.jsx  # Department & committee channel creator
└── README.md
```

---

## 🗄️ Database Schema Summary (PostgreSQL 15+)

1. **`departments`**: `id UUID PRIMARY KEY`, `name`, `code`, `hod_id UUID`, `description`, `created_at`.
2. **`users`**: `id UUID PRIMARY KEY`, `email`, `password_hash`, `role` (`SUPER_ADMIN`, `DEAN`, `HOD`, `LECTURER`, `REGISTRAR`, `SECURITY_DESK`).
3. **`staff_profiles`**: `id UUID PRIMARY KEY`, `user_id UUID REFERENCES users`, `payroll_number UNIQUE`, `department_id UUID`, `first_name`, `last_name`, `designation`, `staff_type` (`Teaching`, `Non-Teaching`, `Adjunct`), `phone`, `office_room`, `consultation_hours`, `teaching_units`, `status` (`Online`, `In Lecture`, `In Meeting`, `On Leave`), `avatar_url`, `is_active`.
4. **`channels`**: `id UUID PRIMARY KEY`, `name`, `code UNIQUE`, `description`, `department_id UUID NULL`, `type` (`CAMPUS_BROADCAST`, `DEPT_PUBLIC`, `COMMITTEE_PRIVATE`), `created_by UUID`.
5. **`channel_members`**: `id UUID PRIMARY KEY`, `channel_id UUID`, `staff_id UUID`, `role` (`MEMBER`, `MODERATOR`, `ADMIN`), `joined_at`.
6. **`messages`**: `id UUID PRIMARY KEY`, `channel_id UUID NULL`, `sender_id UUID`, `recipient_id UUID NULL`, `content TEXT`, `is_official_memo BOOLEAN`, `is_pinned BOOLEAN`, `memo_reference_no VARCHAR(50)`, `memo_priority` (`NORMAL`, `HIGH`, `URGENT`), `created_at TIMESTAMPTZ`.
7. **`message_attachments`**: `id UUID PRIMARY KEY`, `message_id UUID`, `file_name`, `file_url`, `file_size`, `mime_type`, `uploaded_at`.
8. **`message_reactions`**: `id UUID PRIMARY KEY`, `message_id UUID`, `staff_id UUID`, `emoji VARCHAR(16)`, `created_at`, `UNIQUE(message_id, staff_id, emoji)`.
9. **`gate_visitor_alerts`**: `id UUID PRIMARY KEY`, `visitor_name`, `visitor_id_no`, `vehicle_reg`, `host_staff_id UUID`, `purpose`, `status` (`CHECKED_IN`, `CHECKED_OUT`), `badge_number`, `arrival_time TIMESTAMPTZ`, `departure_time TIMESTAMPTZ`.
10. **`system_events`**: `id BIGSERIAL PRIMARY KEY`, `event_type`, `payload JSONB`, `recipient_staff_id UUID NULL`, `created_at`.

### Optimal Production Indexes
- `idx_messages_channel_feed` on `messages (channel_id, created_at DESC)`
- `idx_messages_dm_thread` on `messages (LEAST(sender_id, recipient_id), GREATEST(sender_id, recipient_id), created_at DESC)`
- `idx_messages_pinned_channel` on `messages (channel_id, is_pinned) WHERE is_pinned = TRUE`
- `idx_staff_profiles_payroll` on `staff_profiles (payroll_number)`
- `idx_gate_alerts_host_time` on `gate_visitor_alerts (host_staff_id, arrival_time DESC)`

---

## 🔌 Core API Endpoints

### Authentication & Directory
- `POST /api/auth/login`: Authenticate via payroll number/email and password. Returns token & permissions.
- `GET /api/auth/me`: Authenticated staff session and profile payload.
- `GET /api/auth/demo-accounts`: Fast 1-click persona switcher list for demonstration.
- `GET /api/staff`: Searchable staff list with query parameter `q`, `department_id`, and `status`.
- `POST /api/staff/status`: Update status (`Online`, `In Lecture`, `In Meeting`, `On Leave`).

### Channels & Messages
- `GET /api/channels`: List channels visible to the authenticated staff member.
- `POST /api/channels`: Create a new department public or committee private channel.
- `GET /api/channels/{id}/messages?cursor=...`: Cursor-paginated message feed.
- `POST /api/channels/{id}/messages`: Post a message. Handles document upload and official memo validation (`can_post_official_memo`).
- `GET /api/direct-messages/{staffId}` & `POST /api/direct-messages/{staffId}`: 1-on-1 staff direct messaging.
- `POST /api/messages/{id}/pin`: Toggle pinned notice.
- `POST /api/messages/{id}/reactions`: Toggle emoji reaction pill.
- `GET /api/channels/{id}/pinned`: Pinned memos repository.
- `GET /api/channels/{id}/files`: Shared attachments and circular repository.

### Campus Security Gate Desk
- `POST /api/gate-alerts`: Security logs visitor arrival, dispatching instant real-time notification to the host staff member.
- `GET /api/gate-alerts`: Visitor log stream (filtered by host for faculty, all for security).
- `POST /api/gate-alerts/{id}/checkout`: Mark visitor departure.

### Real-Time Push Stream
- `GET /api/events/stream?token=...`: Server-Sent Events (SSE) push channel for instant multi-client synchronization.
- `GET /api/events/poll?since_id=...`: High-resilience fallback polling.
