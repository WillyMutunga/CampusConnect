-- ============================================================================
-- CAMPUSCONNECT: Realistic Seed Data for Higher Education Environment
-- ============================================================================

-- Clear existing data
TRUNCATE TABLE system_events, gate_visitor_alerts, message_reactions, message_attachments, messages, channel_members, channels, staff_profiles, users, departments CASCADE;

-- ----------------------------------------------------------------------------
-- 1. DEPARTMENTS
-- ----------------------------------------------------------------------------
INSERT INTO departments (id, name, code, description) VALUES
('11111111-1111-4111-8111-111111111101', 'School of Computing & Informatics', 'SCI', 'Department of Computer Science, Software Engineering & Artificial Intelligence'),
('11111111-1111-4111-8111-111111111102', 'Faculty of Engineering & Technology', 'ENG', 'Electrical, Mechanical, and Civil Engineering Faculty'),
('11111111-1111-4111-8111-111111111103', 'Office of the Academic Registrar', 'REG', 'University Admissions, Examinations, Senate Secretariat, and Academic Policy'),
('11111111-1111-4111-8111-111111111104', 'Campus Safety & Gate Operations', 'SEC', 'Campus Security Command, Perimeter Gates, and Visitor Registration');

-- ----------------------------------------------------------------------------
-- 2. USERS (Pass: Campus@2026 - bcrypt hash $2y$10$wE6v.29F58vF4QZg0v061uJ.e2.g616vR.eGj5z5fI7z/V6jPqX2q)
-- Let's use standard PHP password_hash compatible string:
-- password_hash('password123', PASSWORD_BCRYPT) -> $2y$10$4yK2J8l.Y5/K4K8e5z2vteW0hX0C.Jb3hB9hPj8xM1oI3p1H6E6C2
-- ----------------------------------------------------------------------------
-- Default test password for all seed accounts: "campus123"
-- Generated hash: $2y$10$8W3YgJqR.C9W4F7b9O4Yfe3o9L5A3Y4K8v8J2S1E4G7A9B1C2D3E4
-- We will also handle fallback plain check or generate exact hash during migration.

INSERT INTO users (id, email, password_hash, role) VALUES
-- Dean
('22222222-2222-4222-8222-222222222201', 'dean.mutie@university.ac', '__PASSWORD_HASH__', 'DEAN'),
-- HOD Computer Science
('22222222-2222-4222-8222-222222222202', 'elena.vance@university.ac', '__PASSWORD_HASH__', 'HOD'),
-- Senior Lecturer
('22222222-2222-4222-8222-222222222203', 'marcus.thorne@university.ac', '__PASSWORD_HASH__', 'LECTURER'),
-- Lecturer
('22222222-2222-4222-8222-222222222204', 'aisha.patel@university.ac', '__PASSWORD_HASH__', 'LECTURER'),
-- Academic Registrar
('22222222-2222-4222-8222-222222222205', 'grace.omondi@university.ac', '__PASSWORD_HASH__', 'REGISTRAR'),
-- Security Gate Desk Officer
('22222222-2222-4222-8222-222222222206', 'security.gate@university.ac', '__PASSWORD_HASH__', 'SECURITY_DESK');

-- ----------------------------------------------------------------------------
-- 3. STAFF PROFILES
-- ----------------------------------------------------------------------------
INSERT INTO staff_profiles (id, user_id, payroll_number, department_id, first_name, last_name, designation, staff_type, phone, office_room, consultation_hours, teaching_units, status, avatar_url, is_active) VALUES
(
    '33333333-3333-4333-8333-333333333301',
    '22222222-2222-4222-8222-222222222201',
    'PAY-1001',
    '11111111-1111-4111-8111-111111111101',
    'James',
    'Mutie',
    'Dean & Professor of Computer Systems',
    'Teaching',
    '+254 (020) 491-3001 / Ext. 301',
    'Tech Complex, Block A, Room 204',
    'Tuesdays & Thursdays, 14:00 - 16:30',
    'CS 801: Advanced Distributed Systems, CS 905: Research Seminar',
    'Online',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&fit=crop&crop=faces',
    TRUE
),
(
    '33333333-3333-4333-8333-333333333302',
    '22222222-2222-4222-8222-222222222202',
    'PAY-1002',
    '11111111-1111-4111-8111-111111111101',
    'Elena',
    'Vance',
    'Head of Department & Associate Professor',
    'Teaching',
    '+254 (020) 491-3002 / Ext. 302',
    'Tech Complex, Block A, Room 210',
    'Mondays & Wednesdays, 10:00 - 12:00',
    'CS 402: Cloud Architecture, CS 301: Database Engineering',
    'In Meeting',
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&fit=crop&crop=faces',
    TRUE
),
(
    '33333333-3333-4333-8333-333333333303',
    '22222222-2222-4222-8222-222222222203',
    'PAY-1003',
    '11111111-1111-4111-8111-111111111101',
    'Marcus',
    'Thorne',
    'Senior Lecturer & Exam Moderation Lead',
    'Teaching',
    '+254 (020) 491-3003 / Ext. 308',
    'Tech Complex, Block B, Room 114',
    'Daily by Appointment, 11:00 - 13:00',
    'CS 204: Algorithms & Data Structures, CS 410: Security Protocols',
    'In Lecture',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&fit=crop&crop=faces',
    TRUE
),
(
    '33333333-3333-4333-8333-333333333304',
    '22222222-2222-4222-8222-222222222204',
    'PAY-1004',
    '11111111-1111-4111-8111-111111111101',
    'Aisha',
    'Patel',
    'Lecturer & Faculty Industry Coordinator',
    'Teaching',
    '+254 (020) 491-3004 / Ext. 312',
    'Tech Complex, Block B, Room 118',
    'Wednesdays & Fridays, 13:00 - 15:00',
    'CS 220: Human-Computer Interaction, CS 330: Mobile Computing',
    'Online',
    'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&fit=crop&crop=faces',
    TRUE
),
(
    '33333333-3333-4333-8333-333333333305',
    '22222222-2222-4222-8222-222222222205',
    'PAY-1000',
    '11111111-1111-4111-8111-111111111103',
    'Grace',
    'Omondi',
    'Academic Registrar',
    'Non-Teaching',
    '+254 (020) 491-1000 / Ext. 101',
    'Administration Towers, 4th Floor, Suite 401',
    'Tuesdays to Thursdays, 09:00 - 12:30',
    'Senate Academic Secretariat, University Admissions & Standards',
    'Online',
    'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?w=200&fit=crop&crop=faces',
    TRUE
),
(
    '33333333-3333-4333-8333-333333333306',
    '22222222-2222-4222-8222-222222222206',
    'PAY-9001',
    '11111111-1111-4111-8111-111111111104',
    'Daniel',
    'Koech',
    'Chief Gate Security Officer',
    'Non-Teaching',
    '+254 (020) 491-9999 / Gate Intercom 01',
    'Main Campus Gatehouse 1',
    '24/7 Operations Desk',
    'Campus Access Control, Visitor Clearance & VIP Escort',
    'Online',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&fit=crop&crop=faces',
    TRUE
);

-- Update HOD pointers in departments
UPDATE departments SET hod_id = '33333333-3333-4333-8333-333333333302' WHERE code = 'SCI';
UPDATE departments SET hod_id = '33333333-3333-4333-8333-333333333305' WHERE code = 'REG';

-- ----------------------------------------------------------------------------
-- 4. CHANNELS
-- ----------------------------------------------------------------------------
INSERT INTO channels (id, name, code, description, department_id, type, created_by) VALUES
(
    '44444444-4444-4444-8444-444444444401',
    'Senate & Executive Circulars',
    'senate-circulars',
    'Official high-priority circulars, policy notifications, and senate resolutions for all university staff.',
    NULL,
    'CAMPUS_BROADCAST',
    '33333333-3333-4333-8333-333333333305'
),
(
    '44444444-4444-4444-8444-444444444402',
    'Campus General Broadcast',
    'campus-general',
    'All-staff announcements regarding campus facilities, public holidays, town hall briefings, and events.',
    NULL,
    'CAMPUS_BROADCAST',
    '33333333-3333-4333-8333-333333333301'
),
(
    '44444444-4444-4444-8444-444444444403',
    'Computer Science Faculty',
    'comp-sci-faculty',
    'Academic staff discussions, lab resources, timetable coordination, and project advising.',
    '11111111-1111-4111-8111-111111111101',
    'DEPT_PUBLIC',
    '33333333-3333-4333-8333-333333333302'
),
(
    '44444444-4444-4444-8444-444444444404',
    'Curriculum Review Committee',
    'curriculum-review-committee',
    'Confidential review of 2026/2027 academic syllabus, ABET / CUE accreditation benchmarks.',
    '11111111-1111-4111-8111-111111111101',
    'COMMITTEE_PRIVATE',
    '33333333-3333-4333-8333-333333333301'
),
(
    '44444444-4444-4444-8444-444444444405',
    'Exam Moderation Board',
    'exam-moderation-board',
    'Internal draft exam papers, marking schemes, and external examiner reviews.',
    '11111111-1111-4111-8111-111111111101',
    'COMMITTEE_PRIVATE',
    '33333333-3333-4333-8333-333333333303'
);

-- ----------------------------------------------------------------------------
-- 5. CHANNEL MEMBERS
-- ----------------------------------------------------------------------------
INSERT INTO channel_members (channel_id, staff_id, role) VALUES
-- Senate circulars: all members
('44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333301', 'ADMIN'),
('44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333302', 'MODERATOR'),
('44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333303', 'MEMBER'),
('44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333304', 'MEMBER'),
('44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333305', 'ADMIN'),
('44444444-4444-4444-8444-444444444401', '33333333-3333-4333-8333-333333333306', 'MEMBER'),

-- Campus General: all members
('44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333301', 'ADMIN'),
('44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333302', 'MEMBER'),
('44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333303', 'MEMBER'),
('44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333304', 'MEMBER'),
('44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333305', 'MEMBER'),
('44444444-4444-4444-8444-444444444402', '33333333-3333-4333-8333-333333333306', 'MEMBER'),

-- Computer Science Faculty
('44444444-4444-4444-8444-444444444403', '33333333-3333-4333-8333-333333333301', 'ADMIN'),
('44444444-4444-4444-8444-444444444403', '33333333-3333-4333-8333-333333333302', 'ADMIN'),
('44444444-4444-4444-8444-444444444403', '33333333-3333-4333-8333-333333333303', 'MEMBER'),
('44444444-4444-4444-8444-444444444403', '33333333-3333-4333-8333-333333333304', 'MEMBER'),

-- Curriculum Review Committee
('44444444-4444-4444-8444-444444444404', '33333333-3333-4333-8333-333333333301', 'ADMIN'),
('44444444-4444-4444-8444-444444444404', '33333333-3333-4333-8333-333333333302', 'MEMBER'),
('44444444-4444-4444-8444-444444444404', '33333333-3333-4333-8333-333333333304', 'MEMBER'),

-- Exam Moderation Board
('44444444-4444-4444-8444-444444444405', '33333333-3333-4333-8333-333333333301', 'MEMBER'),
('44444444-4444-4444-8444-444444444405', '33333333-3333-4333-8333-333333333302', 'MEMBER'),
('44444444-4444-4444-8444-444444444405', '33333333-3333-4333-8333-333333333303', 'ADMIN');

-- ----------------------------------------------------------------------------
-- 6. MESSAGES
-- ----------------------------------------------------------------------------
-- Set initial channel_members last_read_at to 10 hours ago for realistic unread counts
UPDATE channel_members SET last_read_at = NOW() - INTERVAL '10 hours';

-- Senate Circular 1 (Official Memo)
INSERT INTO messages (id, channel_id, sender_id, recipient_id, content, message_type, is_official_memo, is_pinned, is_read, memo_reference_no, memo_priority, created_at) VALUES
(
    '55555555-5555-4555-8555-555555555501',
    '44444444-4444-4444-8444-444444444401',
    '33333333-3333-4333-8333-333333333305',
    NULL,
    'OFFICIAL CIRCULAR: SUBMISSION OF SEMESTER II DRAFT EXAMINATION PAPERS & MARKING GUIDELINES.
All Academic Staff and Department Heads are reminded that the 348th Senate sitting mandated all draft examination papers to be moderated and submitted to the Academic Registry by Friday, 28th November. Please ensure all question papers adhere to the revised Bloom''s Taxonomy rubric and include clear point distributions.',
    'OFFICIAL_MEMO',
    TRUE,
    TRUE,
    FALSE,
    'REF: UNIV/SEN/2026/CIR-088',
    'URGENT',
    NOW() - INTERVAL '2 days 4 hours'
),
(
    '55555555-5555-4555-8555-555555555502',
    '44444444-4444-4444-8444-444444444401',
    '33333333-3333-4333-8333-333333333301',
    NULL,
    'Dean''s Note: School of Computing faculty members should complete their internal peer moderation by next Wednesday ahead of the Senate deadline. Dr. Thorne has scheduled the moderation board slots in Block B.',
    'STANDARD',
    FALSE,
    FALSE,
    FALSE,
    NULL,
    'NORMAL',
    NOW() - INTERVAL '1 day 18 hours'
),
-- Computer Science Faculty Discussion
(
    '55555555-5555-4555-8555-555555555503',
    '44444444-4444-4444-8444-444444444403',
    '33333333-3333-4333-8333-333333333302',
    NULL,
    'Good morning colleagues. The high-performance GPU cluster (NVIDIA A100 nodes in Lab 4) has been provisioned for student final year research projects. Access credentials and Slurm scheduler quotas have been emailed to course instructors.',
    'STANDARD',
    FALSE,
    TRUE,
    FALSE,
    NULL,
    'NORMAL',
    NOW() - INTERVAL '18 hours'
),
(
    '55555555-5555-4555-8555-555555555504',
    '44444444-4444-4444-8444-444444444403',
    '33333333-3333-4333-8333-333333333304',
    NULL,
    'Thank you Dr. Vance! The fourth-year HCI and Computer Vision cohort will start their training runs this afternoon. I will monitor their resource allocation.',
    'STANDARD',
    FALSE,
    FALSE,
    FALSE,
    NULL,
    'NORMAL',
    NOW() - INTERVAL '16 hours'
),
(
    '55555555-5555-4555-8555-555555555505',
    '44444444-4444-4444-8444-444444444403',
    '33333333-3333-4333-8333-333333333302',
    NULL,
    'Official Departmental Notice: The Industry Advisory Board meeting with Google Cloud and Safaricom engineers is slated for this Friday at 10:00 AM in the Dean''s Conference Room.',
    'OFFICIAL_MEMO',
    TRUE,
    FALSE,
    FALSE,
    'REF: SCI/HOD/2026/MEMO-014',
    'HIGH',
    NOW() - INTERVAL '5 hours'
),
(
    '55555555-5555-4555-8555-555555555506',
    '44444444-4444-4444-8444-444444444403',
    '33333333-3333-4333-8333-333333333301',
    NULL,
    'I will be chairing this session. Please review the updated syllabus draft attached before Friday morning.',
    'STANDARD',
    FALSE,
    FALSE,
    FALSE,
    NULL,
    'NORMAL',
    NOW() - INTERVAL '3 hours'
),
-- Direct Messages between Dean Mutie and Dr. Aisha Patel
(
    '55555555-5555-4555-8555-555555555507',
    NULL,
    '33333333-3333-4333-8333-333333333304',
    '33333333-3333-4333-8333-333333333301',
    'Good afternoon Dean Mutie. The IEEE Student Branch symposium budget proposal has been completed. May I drop by your office at 14:30 today for your signature?',
    'STANDARD',
    FALSE,
    FALSE,
    TRUE,
    NULL,
    'NORMAL',
    NOW() - INTERVAL '2 hours'
),
(
    '55555555-5555-4555-8555-555555555508',
    NULL,
    '33333333-3333-4333-8333-333333333301',
    '33333333-3333-4333-8333-333333333304',
    'Hello Dr. Patel. Yes, 14:30 works well. I have an external examiner arriving around 15:00 so we can review the figures right before then.',
    'STANDARD',
    FALSE,
    FALSE,
    TRUE,
    NULL,
    'NORMAL',
    NOW() - INTERVAL '1 hour 45 minutes'
),
(
    '55555555-5555-4555-8555-555555555509',
    NULL,
    '33333333-3333-4333-8333-333333333304',
    '33333333-3333-4333-8333-333333333301',
    'Perfect, I have printed two copies and will bring them over shortly.',
    'STANDARD',
    FALSE,
    FALSE,
    FALSE,
    NULL,
    'NORMAL',
    NOW() - INTERVAL '40 minutes'
),
-- System Gate Desk Visitor Notification Message to Dean Mutie
(
    '55555555-5555-4555-8555-555555555510',
    NULL,
    '33333333-3333-4333-8333-333333333306',
    '33333333-3333-4333-8333-333333333301',
    'Gate Desk: Visitor Prof. Arthur Sterling (Badge #V-104, Vehicle: KDA 920X) checked in to visit Prof. James Mutie at Tech Complex, Block A, Room 204. Purpose: External Examination for Postgraduate CS Theses & Senate Consultation.',
    'GATE_ALERT',
    FALSE,
    FALSE,
    FALSE,
    'BADGE: V-104',
    'HIGH',
    NOW() - INTERVAL '35 minutes'
);

-- ----------------------------------------------------------------------------
-- 7. MESSAGE ATTACHMENTS
-- ----------------------------------------------------------------------------
INSERT INTO message_attachments (id, message_id, file_name, file_url, file_size, mime_type) VALUES
(
    '66666666-6666-4666-8666-666666666601',
    '55555555-5555-4555-8555-555555555501',
    'Senate_Approved_Exam_Moderation_Policy_2026.pdf',
    '/uploads/Senate_Approved_Exam_Moderation_Policy_2026.pdf',
    1842000,
    'application/pdf'
),
(
    '66666666-6666-4666-8666-666666666602',
    '55555555-5555-4555-8555-555555555503',
    'GPU_Cluster_Lab4_Access_Guide.pdf',
    '/uploads/GPU_Cluster_Lab4_Access_Guide.pdf',
    924500,
    'application/pdf'
),
(
    '66666666-6666-4666-8666-666666666603',
    '55555555-5555-4555-8555-555555555505',
    'Industry_Advisory_Board_Agenda_2026.docx',
    '/uploads/Industry_Advisory_Board_Agenda_2026.docx',
    412300,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
),
(
    '66666666-6666-4666-8666-666666666604',
    '55555555-5555-4555-8555-555555555507',
    'IEEE_Symposium_Budget_2026.xlsx',
    '/uploads/IEEE_Symposium_Budget_2026.xlsx',
    215000,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
);

-- ----------------------------------------------------------------------------
-- 8. MESSAGE REACTIONS
-- ----------------------------------------------------------------------------
INSERT INTO message_reactions (message_id, staff_id, emoji) VALUES
('55555555-5555-4555-8555-555555555501', '33333333-3333-4333-8333-333333333301', '📌'),
('55555555-5555-4555-8555-555555555501', '33333333-3333-4333-8333-333333333302', '👍'),
('55555555-5555-4555-8555-555555555501', '33333333-3333-4333-8333-333333333303', '✅'),
('55555555-5555-4555-8555-555555555503', '33333333-3333-4333-8333-333333333303', '👏'),
('55555555-5555-4555-8555-555555555503', '33333333-3333-4333-8333-333333333304', '🚀'),
('55555555-5555-4555-8555-555555555505', '33333333-3333-4333-8333-333333333301', '🏛️');

-- ----------------------------------------------------------------------------
-- 9. GATE VISITOR ALERTS
-- ----------------------------------------------------------------------------
INSERT INTO gate_visitor_alerts (id, visitor_name, visitor_id_no, vehicle_reg, host_staff_id, purpose, status, badge_number, arrival_time, logged_by) VALUES
(
    '77777777-7777-4777-8777-777777777701',
    'Prof. Arthur Sterling',
    'PASS-UK-882910',
    'KDA 920X',
    '33333333-3333-4333-8333-333333333301',
    'External Examination for Postgraduate CS Theses & Senate Consultation',
    'CHECKED_IN',
    'V-104',
    NOW() - INTERVAL '35 minutes',
    '33333333-3333-4333-8333-333333333306'
),
(
    '77777777-7777-4777-8777-777777777702',
    'Eng. Brenda Chebet',
    'ID-31998421',
    'KCH 441L',
    '33333333-3333-4333-8333-333333333302',
    'Curriculum Advisory on Cloud Infrastructure & Industrial Attachment',
    'CHECKED_IN',
    'V-105',
    NOW() - INTERVAL '15 minutes',
    '33333333-3333-4333-8333-333333333306'
),
(
    '77777777-7777-4777-8777-777777777703',
    'Dr. Michael Mwangi',
    'ID-22448910',
    'KBB 101P',
    '33333333-3333-4333-8333-333333333305',
    'Ministry of Education Higher Education Oversight Audit',
    'CHECKED_OUT',
    'V-098',
    NOW() - INTERVAL '4 hours',
    '33333333-3333-4333-8333-333333333306'
);
