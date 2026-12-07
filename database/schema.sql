-- ============================================================================
-- CAMPUSCONNECT: College Staff Communication & Department Portal
-- Production PostgreSQL 15+ Schema
-- ============================================================================

-- Use core gen_random_uuid() on PostgreSQL 13+; define pure-SQL UUIDv4 fallback on older versions without pgcrypto
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'gen_random_uuid') THEN
        CREATE OR REPLACE FUNCTION gen_random_uuid() RETURNS uuid AS $func$
            SELECT (
                substr(h, 1, 8) || '-' ||
                substr(h, 9, 4) || '-4' ||
                substr(h, 14, 3) || '-' ||
                substr('89ab', (floor(random() * 4)::int + 1), 1) ||
                substr(h, 18, 3) || '-' ||
                substr(h, 21, 12)
            )::uuid
            FROM (SELECT md5(random()::text || clock_timestamp()::text || random()::text) AS h) s;
        $func$ LANGUAGE SQL;
    END IF;
END $$;

-- Drop existing tables in reverse dependency order if rebuilding
DROP TABLE IF EXISTS message_reactions CASCADE;
DROP TABLE IF EXISTS message_attachments CASCADE;
DROP TABLE IF EXISTS messages CASCADE;
DROP TABLE IF EXISTS channel_members CASCADE;
DROP TABLE IF EXISTS channels CASCADE;
DROP TABLE IF EXISTS gate_visitor_alerts CASCADE;
DROP TABLE IF EXISTS staff_profiles CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS system_events CASCADE;
DROP TABLE IF EXISTS push_subscriptions CASCADE;
DROP TABLE IF EXISTS app_settings CASCADE;
DROP TABLE IF EXISTS memo_acknowledgments CASCADE;
DROP TABLE IF EXISTS login_attempts CASCADE;

-- ----------------------------------------------------------------------------
-- 1. DEPARTMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    code VARCHAR(20) NOT NULL UNIQUE,
    description TEXT,
    department_type VARCHAR(30) NOT NULL DEFAULT 'STAFF' CHECK (department_type IN ('STAFF', 'STUDENT_COHORT')),
    hod_id UUID NULL, -- Circular foreign key added after staff_profiles
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 2. USERS (Authentication & Role Credentials)
-- ----------------------------------------------------------------------------
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('SUPER_ADMIN', 'DEAN', 'HOD', 'LECTURER', 'REGISTRAR', 'SECURITY_DESK', 'STUDENT')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 3. STAFF & STUDENT PROFILES
-- ----------------------------------------------------------------------------
CREATE TABLE staff_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    payroll_number VARCHAR(50) NOT NULL UNIQUE,
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    designation VARCHAR(150) NOT NULL,
    staff_type VARCHAR(50) NOT NULL CHECK (staff_type IN ('Teaching', 'Non-Teaching', 'Adjunct', 'Student')),
    phone VARCHAR(60),
    office_room VARCHAR(120),
    consultation_hours VARCHAR(255),
    teaching_units TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'Online' CHECK (status IN ('Online', 'In Lecture', 'In Meeting', 'On Leave', 'Offline')),
    avatar_url VARCHAR(500),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Add foreign key constraint for department hod_id now that staff_profiles exists
ALTER TABLE departments
    ADD CONSTRAINT fk_department_hod
    FOREIGN KEY (hod_id) REFERENCES staff_profiles(id) ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- 4. CHANNELS
-- ----------------------------------------------------------------------------
CREATE TABLE channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    department_id UUID REFERENCES departments(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN ('CAMPUS_BROADCAST', 'DEPT_PUBLIC', 'COMMITTEE_PRIVATE')),
    created_by UUID REFERENCES staff_profiles(id) ON DELETE SET NULL,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 5. CHANNEL MEMBERS
-- ----------------------------------------------------------------------------
CREATE TABLE channel_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    staff_id UUID NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
    role VARCHAR(30) NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('MEMBER', 'MODERATOR', 'ADMIN')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_read_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_channel_member UNIQUE (channel_id, staff_id)
);

-- ----------------------------------------------------------------------------
-- 6. MESSAGES (Channels & Direct Messages)
-- ----------------------------------------------------------------------------
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID REFERENCES channels(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
    recipient_id UUID REFERENCES staff_profiles(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    message_type VARCHAR(30) NOT NULL DEFAULT 'STANDARD' CHECK (message_type IN ('STANDARD', 'OFFICIAL_MEMO', 'GATE_ALERT')),
    is_official_memo BOOLEAN NOT NULL DEFAULT FALSE,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    is_edited BOOLEAN NOT NULL DEFAULT FALSE,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    memo_reference_no VARCHAR(50) NULL,
    memo_priority VARCHAR(20) DEFAULT 'NORMAL' CHECK (memo_priority IN ('NORMAL', 'HIGH', 'URGENT')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_message_target CHECK (
        (channel_id IS NOT NULL AND recipient_id IS NULL) OR
        (channel_id IS NULL AND recipient_id IS NOT NULL)
    )
);

-- ----------------------------------------------------------------------------
-- 7. MESSAGE ATTACHMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE message_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 8. MESSAGE REACTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE message_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    staff_id UUID NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
    emoji VARCHAR(16) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_message_staff_reaction UNIQUE (message_id, staff_id, emoji)
);

-- ----------------------------------------------------------------------------
-- 9. GATE VISITOR ALERTS
-- ----------------------------------------------------------------------------
CREATE TABLE gate_visitor_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    visitor_name VARCHAR(150) NOT NULL,
    visitor_id_no VARCHAR(50) NOT NULL,
    vehicle_reg VARCHAR(30),
    host_staff_id UUID NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'CHECKED_IN' CHECK (status IN ('CHECKED_IN', 'CHECKED_OUT')),
    badge_number VARCHAR(50) NOT NULL,
    arrival_time TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    departure_time TIMESTAMPTZ NULL,
    logged_by UUID REFERENCES staff_profiles(id) ON DELETE SET NULL
);

-- ----------------------------------------------------------------------------
-- 10. SYSTEM REALTIME EVENTS LOG (For SSE / WebSocket Push & Offline Catchup)
-- ----------------------------------------------------------------------------
CREATE TABLE system_events (
    id BIGSERIAL PRIMARY KEY,
    event_type VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    recipient_staff_id UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 11. WEB PUSH SUBSCRIPTIONS (Background OS & Mobile Notifications)
-- ----------------------------------------------------------------------------
CREATE TABLE push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    staff_id UUID NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    user_agent VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 12. APP SETTINGS (Stores persistent VAPID keypair & portal configuration)
-- ----------------------------------------------------------------------------
CREATE TABLE app_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- OPTIMAL PERFORMANCE INDEXES
-- ============================================================================

-- Channel feed pagination (Cursor / time index)
CREATE INDEX idx_messages_channel_feed ON messages (channel_id, created_at DESC) WHERE channel_id IS NOT NULL;

-- Direct message thread lookup
CREATE INDEX idx_messages_dm_thread ON messages (
    LEAST(sender_id, recipient_id),
    GREATEST(sender_id, recipient_id),
    created_at DESC
) WHERE channel_id IS NULL;

-- Direct message recipient inbox & unread index
CREATE INDEX idx_messages_recipient_created ON messages (recipient_id, created_at DESC) WHERE recipient_id IS NOT NULL;
CREATE INDEX idx_messages_unread_dm ON messages (recipient_id, sender_id) WHERE channel_id IS NULL AND is_read = FALSE;

-- Pinned messages lookup in channels
CREATE INDEX idx_messages_pinned_channel ON messages (channel_id, is_pinned) WHERE is_pinned = TRUE;

-- Staff profile lookup by payroll, user, and department
CREATE INDEX idx_staff_profiles_payroll ON staff_profiles (payroll_number);
CREATE INDEX idx_staff_profiles_user_id ON staff_profiles (user_id);
CREATE INDEX idx_staff_profiles_department ON staff_profiles (department_id);
CREATE INDEX idx_staff_profiles_status ON staff_profiles (status);

-- Channel membership indexes
CREATE INDEX idx_channel_members_staff ON channel_members (staff_id, channel_id);
CREATE INDEX idx_channel_members_channel ON channel_members (channel_id);

-- Message attachments & reactions lookup
CREATE INDEX idx_message_attachments_msg ON message_attachments (message_id);
CREATE INDEX idx_message_reactions_msg ON message_reactions (message_id);

-- Gate visitor alert indexes
CREATE INDEX idx_gate_alerts_host_time ON gate_visitor_alerts (host_staff_id, arrival_time DESC);
CREATE INDEX idx_gate_alerts_status ON gate_visitor_alerts (status);

-- System events index for real-time streaming
CREATE INDEX idx_system_events_id_time ON system_events (id, created_at);

-- Push subscriptions lookup by staff member
CREATE INDEX idx_push_subscriptions_staff ON push_subscriptions (staff_id);

-- ----------------------------------------------------------------------------
-- 13. OFFICIAL MEMO ACKNOWLEDGMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE memo_acknowledgments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    staff_id UUID NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_memo_ack UNIQUE (message_id, staff_id)
);
CREATE INDEX idx_memo_ack_msg ON memo_acknowledgments (message_id);

-- ----------------------------------------------------------------------------
-- 14. LOGIN ATTEMPTS (Brute-force rate limiting)
-- ----------------------------------------------------------------------------
CREATE TABLE login_attempts (
    id BIGSERIAL PRIMARY KEY,
    identifier VARCHAR(255) NOT NULL,
    ip_address VARCHAR(64) NOT NULL,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_login_attempts_lookup ON login_attempts (ip_address, attempted_at DESC);
