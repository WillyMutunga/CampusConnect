import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api';
import {
  UserPlus,
  Building2,
  X,
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  MessageSquare,
  RefreshCw,
  Eye,
  EyeOff,
  Upload,
  Download,
  GraduationCap
} from 'lucide-react';

export default function AddStaffModal({ isOpen, onClose, onStaffCreated, onDepartmentCreated, onStartDM }) {
  const { staff } = useAuth();
  const [tab, setTab] = useState('staff'); // 'staff' | 'class' | 'csv' | 'department'
  const [departments, setDepartments] = useState([]);
  const [classesList, setClassesList] = useState([]);
  const [classId, setClassId] = useState('');
  const [selectedTutorClassIds, setSelectedTutorClassIds] = useState([]);

  // Add Class form state
  const [classDeptId, setClassDeptId] = useState('');
  const [className, setClassName] = useState('');
  const [classCode, setClassCode] = useState('');
  const [classYear, setClassYear] = useState(`${new Date().getFullYear()}/${new Date().getFullYear() + 1}`);
  const [classTutorIds, setClassTutorIds] = useState([]);

  // Staff form state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [payrollNumber, setPayrollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [role, setRole] = useState('LECTURER');
  const [departmentId, setDepartmentId] = useState('');
  const [designation, setDesignation] = useState('');
  const [staffType, setStaffType] = useState('Teaching');
  const [officeRoom, setOfficeRoom] = useState('');
  const [phone, setPhone] = useState('');
  const [teachingUnits, setTeachingUnits] = useState('');

  // Department form state
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptType, setDeptType] = useState('STAFF'); // 'STAFF' | 'STUDENT_COHORT'
  const [createDeptChannel, setCreateDeptChannel] = useState(true);
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);
  const [availableTutors, setAvailableTutors] = useState([]);
  const [selectedTutorIds, setSelectedTutorIds] = useState([]);
  const [availableChannels, setAvailableChannels] = useState([]);
  const [selectedChannelIds, setSelectedChannelIds] = useState([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdRecord, setCreatedRecord] = useState(null);
  const [copied, setCopied] = useState(false);

  // Bulk CSV import state
  const [csvText, setCsvText] = useState('');
  const [csvResult, setCsvResult] = useState(null);

  const canCreateDepartment = ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'].includes(staff?.user_role);

  const loadDepartments = async (selectId = null) => {
    try {
      const res = await apiClient.get(`/departments?_t=${Date.now()}`);
      if (res.data?.success) {
        const list = res.data.departments || [];
        setDepartments(list);
        if (selectId) {
          setDepartmentId(selectId);
        } else if (!departmentId && list.length > 0) {
          setDepartmentId(staff?.department_id || list[0].id);
        }
      }
    } catch {
      // ignore
    }
  };

  const loadClasses = async (selectClassId = null) => {
    try {
      const res = await apiClient.get(`/classes?_t=${Date.now()}`);
      if (res.data?.success) {
        const list = res.data.classes || [];
        setClassesList(list);
        if (selectClassId) setClassId(selectClassId);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadDepartments();
      loadClasses();
      apiClient.get(`/staff?_t=${Date.now()}`)
        .then((res) => {
          if (res.data?.success) {
            setAvailableTutors((res.data.staff || []).filter((s) => s.user_role !== 'STUDENT'));
          }
        })
        .catch(() => {});
      apiClient.get(`/channels?_t=${Date.now()}`)
        .then((res) => {
          if (res.data?.success) {
            setAvailableChannels((res.data.channels || []).filter((c) => c.type !== 'CAMPUS_BROADCAST' && c.type !== 'STUDENT_CLASS'));
          }
        })
        .catch(() => {});
      setError('');
      setCreatedRecord(null);
      setCopied(false);
    }
  }, [isOpen]);

  // Refresh departments & classes whenever returning to the Add Member tab
  useEffect(() => {
    if (isOpen && tab === 'staff') {
      loadDepartments();
      loadClasses();
    }
    if (isOpen && tab === 'class' && !classDeptId && departments.length > 0) {
      setClassDeptId(departmentId || departments[0].id);
    }
  }, [tab]);

  if (!isOpen) return null;

  const generatePassword = () => {
    const words = ['Campus', 'Faculty', 'Senate', 'Scholar', 'Portal'];
    const word = words[Math.floor(Math.random() * words.length)];
    const digits = Math.floor(1000 + Math.random() * 9000);
    setPassword(`${word}@${digits}`);
  };

  const resetStaffForm = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setPayrollNumber('');
    setPassword('');
    setRole('LECTURER');
    setDesignation('');
    setStaffType('Teaching');
    setOfficeRoom('');
    setPhone('');
    setTeachingUnits('');
    setSelectedChannelIds([]);
    setError('');
    setCreatedRecord(null);
    setCopied(false);
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await apiClient.post('/staff', {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        payroll_number: payrollNumber.trim(),
        password,
        role,
        department_id: departmentId || null,
        class_id: role === 'STUDENT' ? (classId || null) : null,
        tutor_class_ids: role !== 'STUDENT' ? selectedTutorClassIds : [],
        designation: designation.trim() || (role === 'STUDENT' ? 'Student' : 'Faculty Member'),
        staff_type: role === 'STUDENT' ? 'Student' : staffType,
        office_room: officeRoom.trim(),
        phone: phone.trim(),
        teaching_units: teachingUnits.trim(),
        channel_ids: selectedChannelIds,
        send_email: sendWelcomeEmail
      });

      if (res.data?.success) {
        const newStaff = res.data.staff;
        setCreatedRecord({
          staff: newStaff,
          rawPassword: password,
          emailSent: Boolean(res.data.email_sent)
        });
        if (onStaffCreated) onStaffCreated(newStaff);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create staff account');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await apiClient.post('/departments', {
        name: deptName.trim(),
        code: deptCode.trim().toUpperCase(),
        description: deptDesc.trim(),
        department_type: deptType,
        create_channel: createDeptChannel,
        tutor_ids: deptType === 'STUDENT_COHORT' ? selectedTutorIds : []
      });

      if (res.data?.success) {
        const createdDept = res.data.department;
        setDeptName('');
        setDeptCode('');
        setDeptDesc('');
        setDeptType('STAFF');
        setSelectedTutorIds([]);
        if (createdDept) {
          setDepartments((prev) =>
            prev.some((d) => d.id === createdDept.id) ? prev : [...prev, createdDept]
          );
          setDepartmentId(createdDept.id);
        }
        await loadDepartments(createdDept?.id || null);
        if (onDepartmentCreated) onDepartmentCreated(createdDept);
        setTab('staff');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create department');
    } finally {
      setSubmitting(false);
    }
  };

  const parseCsvRows = (raw) => {
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''));
    return lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const obj = {};
      headers.forEach((h, i) => { obj[h] = cols[i] ?? ''; });
      return obj;
    });
  };

  const handleCsvFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateClass = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiClient.post('/classes', {
        department_id: classDeptId || departmentId,
        name: className.trim(),
        code: classCode.trim().toUpperCase(),
        academic_year: classYear.trim(),
        tutor_ids: classTutorIds
      });
      if (res.data?.success) {
        const created = res.data.class;
        setClassName('');
        setClassCode('');
        setClassTutorIds([]);
        if (created) {
          setClassesList((prev) => [...prev, created]);
          setDepartmentId(created.department_id);
          setClassId(created.id);
          setRole('STUDENT');
          setStaffType('Student');
        }
        await loadClasses(created?.id || null);
        if (onDepartmentCreated) onDepartmentCreated(created);
        setTab('staff');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create class');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sample =
      'first_name,last_name,email,payroll_number,password,role,department_code,class_code,designation,staff_type,phone,office_room\n' +
      'Jane,Mwangi,jane.mwangi@college.ac.ke,PAY-3001,Campus@2026,LECTURER,SCI,,Lecturer in Data Science,Teaching,+254712345678,Block B Room 102\n' +
      'Brian,Otieno,brian.otieno@students.college.ac.ke,ADM-2026-001,Campus@2026,STUDENT,SCI,CS-Y2,Student,Student,+254722111222,Main Campus\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'campusconnect_members_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    setError('');
    setCsvResult(null);
    const rows = parseCsvRows(csvText);
    if (rows.length === 0) {
      setError('Please upload or paste a valid CSV with a header row and at least 1 staff row.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.post('/staff/bulk-import', { rows });
      if (res.data?.success) {
        setCsvResult(res.data);
        if (onDepartmentCreated) onDepartmentCreated();
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Bulk CSV import failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyInvite = () => {
    if (!createdRecord) return;
    const portalUrl = window.location.origin;
    const s = createdRecord.staff;
    const text =
      `You have been added to CampusConnect!\n` +
      `Portal: ${portalUrl}\n` +
      `Payroll No: ${s.payroll_number}\n` +
      `Email: ${s.email}\n` +
      `Password: ${createdRecord.rawPassword}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-700 dark:text-indigo-400">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Onboard Staff, Students &amp; Departments</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Create staff or student logins, auto-enroll into department channels &amp; dispatch welcome emails
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        {!createdRecord && (
          <div className="flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 pt-2 gap-3 text-xs overflow-x-auto">
            <button
              type="button"
              onClick={() => { setTab('staff'); setError(''); }}
              className={`pb-2 px-1 font-semibold border-b-2 whitespace-nowrap transition-colors ${
                tab === 'staff'
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Add Member
            </button>
            <button
              type="button"
              onClick={() => { setTab('class'); setError(''); }}
              className={`pb-2 px-1 font-semibold border-b-2 whitespace-nowrap transition-colors ${
                tab === 'class'
                  ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Add Class
            </button>
            <button
              type="button"
              onClick={() => { setTab('csv'); setError(''); setCsvResult(null); }}
              className={`pb-2 px-1 font-semibold border-b-2 whitespace-nowrap transition-colors ${
                tab === 'csv'
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Bulk CSV Import
            </button>
            {canCreateDepartment && (
              <button
                type="button"
                onClick={() => { setTab('department'); setError(''); }}
                className={`pb-2 px-1 font-semibold border-b-2 whitespace-nowrap transition-colors ${
                  tab === 'department'
                    ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Add Department
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div className="p-4 overflow-y-auto text-xs">
          {error && (
            <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Success Invite Card */}
          {createdRecord ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/40 space-y-1">
                <div className="flex items-center space-x-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Account Ready!</span>
                </div>
                <p className="text-emerald-700 dark:text-emerald-200/80 text-xs">
                  <strong>{createdRecord.staff.first_name} {createdRecord.staff.last_name}</strong> ({createdRecord.staff.user_role}) has been created and enrolled in their department channel.
                </p>
                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  {createdRecord.emailSent
                    ? `✉ Welcome email with login credentials was dispatched to ${createdRecord.staff.email}.`
                    : `Note: Server email could not be confirmed — you can also copy & share the credentials below.`}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs space-y-1.5 text-slate-800 dark:text-slate-200">
                <div><span className="text-slate-500">Portal URL:</span> {window.location.origin}</div>
                <div><span className="text-slate-500">Payroll No:</span> <strong>{createdRecord.staff.payroll_number}</strong></div>
                <div><span className="text-slate-500">Email:</span> <strong>{createdRecord.staff.email}</strong></div>
                <div><span className="text-slate-500">Password:</span> <strong>{createdRecord.rawPassword}</strong></div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-semibold transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied to Clipboard!' : 'Copy Invite Details'}</span>
                </button>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={resetStaffForm}
                    className="px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50"
                  >
                    Add Another
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onStartDM?.(createdRecord.staff);
                      onClose();
                    }}
                    className="flex items-center space-x-1.5 px-3.5 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Message Now</span>
                  </button>
                </div>
              </div>
            </div>
          ) : tab === 'staff' ? (
            /* Add Staff Form */
            <form onSubmit={handleCreateStaff} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. William"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Mutunga"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@college.ac.ke"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {role === 'STUDENT' ? 'Admission / Reg Number *' : 'Payroll / Staff ID *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={payrollNumber}
                    onChange={(e) => setPayrollNumber(e.target.value)}
                    placeholder={role === 'STUDENT' ? 'e.g. ADM-2026-001' : 'e.g. PAY-2001'}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Initial Password * (min 6 chars)</label>
                  <button
                    type="button"
                    onClick={generatePassword}
                    className="text-[11px] font-semibold text-indigo-700 dark:text-blue-400 hover:underline flex items-center space-x-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Password</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Set login password for this staff member"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 pr-9 text-base sm:text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Department / Class</label>
                    {canCreateDepartment && (
                      <button
                        type="button"
                        onClick={() => { setTab('department'); setError(''); }}
                        className="text-[10px] font-bold text-indigo-700 dark:text-blue-400 hover:underline"
                      >
                        + New
                      </button>
                    )}
                  </div>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}{d.department_type === 'STUDENT_COHORT' ? ' (Students)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Portal Role</label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      setRole(nextRole);
                      if (nextRole === 'STUDENT') setStaffType('Student');
                      else if (staffType === 'Student') setStaffType('Teaching');
                    }}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  >
                    <option value="STUDENT">Student</option>
                    <option value="LECTURER">Lecturer / Tutor</option>
                    <option value="HOD">Head of Dept (HOD)</option>
                    <option value="DEAN">Dean</option>
                    <option value="REGISTRAR">Academic Registrar</option>
                    <option value="SECURITY_DESK">Security Gate Desk</option>
                    <option value="SUPER_ADMIN">SuperAdmin</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Member Type</label>
                  <select
                    value={staffType}
                    onChange={(e) => setStaffType(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  >
                    <option value="Student">Student</option>
                    <option value="Teaching">Teaching / Tutor</option>
                    <option value="Non-Teaching">Non-Teaching</option>
                    <option value="Adjunct">Adjunct</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Designation / Title</label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Lecturer, Software Engineering"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Office Room</label>
                  <input
                    type="text"
                    value={officeRoom}
                    onChange={(e) => setOfficeRoom(e.target.value)}
                    placeholder="e.g. Block B, Room 105"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone / Extension</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254 7XX XXX XXX"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Teaching Units / Role Notes</label>
                  <input
                    type="text"
                    value={teachingUnits}
                    onChange={(e) => setTeachingUnits(e.target.value)}
                    placeholder="e.g. CS 305: Operating Systems"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              {/* Student Class Selector (shown when onboarding a Student, filtered by parent Department) */}
              {role === 'STUDENT' && (
                <div className="p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-700/60 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-teal-900 dark:text-teal-300 text-[11px] flex items-center space-x-1">
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Enroll Student in Class (under selected Department) *</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => { setClassDeptId(departmentId); setTab('class'); setError(''); }}
                      className="text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline"
                    >
                      + New Class
                    </button>
                  </div>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="">-- Select Student Class --</option>
                    {classesList
                      .filter((cl) => !departmentId || cl.department_id === departmentId)
                      .map((cl) => (
                        <option key={cl.id} value={cl.id}>
                          {cl.code} — {cl.name} ({cl.academic_year || cl.department_code})
                        </option>
                      ))}
                  </select>
                  {classesList.filter((cl) => !departmentId || cl.department_id === departmentId).length === 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      No classes exist under this department yet. Click <strong>+ New Class</strong> above to create one first.
                    </p>
                  )}
                  <p className="text-[10px] text-teal-800/80 dark:text-teal-300/80">
                    Students are enrolled strictly into their Class channel &amp; Campus Notices — never into staff-only faculty channels.
                  </p>
                </div>
              )}

              {/* Tutor Class Assignment (shown when onboarding Staff / Tutors) */}
              {role !== 'STUDENT' && classesList.length > 0 && (
                <div className="p-2.5 rounded-xl bg-teal-50/50 dark:bg-slate-800/60 border border-teal-200/80 dark:border-slate-700 space-y-1.5">
                  <div className="font-semibold text-teal-900 dark:text-teal-300 text-[11px]">
                    Assign as Tutor to Student Classes (Optional — {selectedTutorClassIds.length} selected)
                  </div>
                  <div className="max-h-24 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {classesList.map((cl) => {
                      const checked = selectedTutorClassIds.includes(cl.id);
                      return (
                        <label
                          key={cl.id}
                          className="flex items-center space-x-2 p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer text-[11px]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedTutorClassIds((prev) =>
                                checked ? prev.filter((id) => id !== cl.id) : [...prev, cl.id]
                              )
                            }
                            className="rounded border-slate-300 text-teal-600"
                          />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {cl.code} — {cl.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Optional: Also enroll directly into specific channels / committees */}
              {availableChannels.length > 0 && (
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="font-semibold text-slate-700 dark:text-slate-300 text-[11px]">
                    Also Enroll in Channels / Committees (Optional — {selectedChannelIds.length} selected)
                  </div>
                  <div className="max-h-24 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {availableChannels.map((ch) => {
                      const checked = selectedChannelIds.includes(ch.id);
                      return (
                        <label
                          key={ch.id}
                          className="flex items-center space-x-2 p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer text-[11px]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedChannelIds((prev) =>
                                checked ? prev.filter((id) => id !== ch.id) : [...prev, ch.id]
                              )
                            }
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            #{ch.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center space-x-2 text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={sendWelcomeEmail}
                  onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Send welcome email with login credentials to the registered email</span>
              </label>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold shadow-sm"
                >
                  {submitting ? 'Creating Account...' : role === 'STUDENT' ? 'Create Student Account' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          ) : tab === 'class' ? (
            /* Add Student Class inside a Department */
            <form onSubmit={handleCreateClass} className="space-y-3">
              <div className="p-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-700/60 text-teal-900 dark:text-teal-200 text-xs">
                <div className="font-bold flex items-center space-x-1.5">
                  <GraduationCap className="w-4 h-4 text-teal-600" />
                  <span>Create a Student Class Inside a Department</span>
                </div>
                <p className="text-[11px] opacity-85 mt-0.5">
                  Classes live under their parent academic department, get their own dedicated class channel, and keep student discussions cleanly separated from staff-only department channels.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Parent Academic Department *</label>
                <select
                  required
                  value={classDeptId || departmentId}
                  onChange={(e) => setClassDeptId(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Class / Cohort Name *</label>
                  <input
                    type="text"
                    required
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="e.g. BSc Computer Science — Year 2"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Class Code *</label>
                  <input
                    type="text"
                    required
                    maxLength={25}
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value)}
                    placeholder="e.g. CS-Y2"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Academic Year / Intake</label>
                <input
                  type="text"
                  value={classYear}
                  onChange={(e) => setClassYear(e.target.value)}
                  placeholder="e.g. 2026/2027"
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
              </div>

              {availableTutors.length > 0 && (
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">
                    Assign Tutors / Lecturers to this Class ({classTutorIds.length} selected)
                  </div>
                  <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {availableTutors.map((t) => {
                      const checked = classTutorIds.includes(t.id);
                      return (
                        <label
                          key={t.id}
                          className="flex items-center space-x-2 p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer text-[11px]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setClassTutorIds((prev) =>
                                checked ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                              )
                            }
                            className="rounded border-slate-300 text-teal-600"
                          />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {t.first_name} {t.last_name} ({t.user_role})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold shadow-sm flex items-center space-x-1.5"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>{submitting ? 'Creating Class...' : 'Create Student Class'}</span>
                </button>
              </div>
            </form>
          ) : tab === 'csv' ? (
            /* Bulk CSV Staff Import */
            <form onSubmit={handleBulkImport} className="space-y-3">
              <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-indigo-900 dark:text-indigo-200">Import Multiple Staff via CSV</div>
                  <div className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                    Required columns: first_name, last_name, email, payroll_number (password defaults to Campus@2026).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-semibold whitespace-nowrap self-start sm:self-auto"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sample CSV</span>
                </button>
              </div>

              <div>
                <label className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose .CSV File</span>
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="hidden" />
                </label>
                {csvText && (
                  <span className="ml-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {parseCsvRows(csvText).length} row(s) detected
                  </span>
                )}
              </div>

              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'first_name,last_name,email,payroll_number,password,role,department_code,designation\nJane,Mwangi,jane@college.ac.ke,PAY-3001,Campus@2026,LECTURER,SCI,Lecturer'}
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 font-mono text-base sm:text-[11px] text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
              />

              {csvResult && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/40 space-y-1">
                  <div className="font-bold text-emerald-800 dark:text-emerald-300">{csvResult.message}</div>
                  {csvResult.errors?.length > 0 && (
                    <ul className="list-disc pl-4 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5 max-h-24 overflow-y-auto">
                      {csvResult.errors.map((e, i) => <li key={i}>{e}</li>)}
                    </ul>
                  )}
                </div>
              )}

              <div className="pt-1 flex justify-end space-x-2">
                <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting || !csvText.trim()}
                  className="px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold disabled:opacity-50"
                >
                  {submitting ? 'Importing...' : `Import ${parseCsvRows(csvText).length || ''} Staff`}
                </button>
              </div>
            </form>
          ) : (
            /* Add Department Form */
            <form onSubmit={handleCreateDepartment} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Department Audience *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeptType('STAFF')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      deptType === 'STAFF'
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-600 text-indigo-900 dark:text-white'
                        : 'bg-zinc-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs">Faculty / Staff Dept</div>
                    <div className="text-[10px] opacity-80">Lecturers, HODs &amp; admin staff</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeptType('STUDENT_COHORT')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      deptType === 'STUDENT_COHORT'
                        ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-600 text-teal-900 dark:text-white'
                        : 'bg-zinc-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs">Student Cohort / Class</div>
                    <div className="text-[10px] opacity-80">Purely students &amp; their tutors</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {deptType === 'STUDENT_COHORT' ? 'Student Class / Department Name *' : 'Department Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder={deptType === 'STUDENT_COHORT' ? 'e.g. BSc Computer Science — Year 2' : 'e.g. School of Business & Economics'}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Short Code *</label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    placeholder={deptType === 'STUDENT_COHORT' ? 'e.g. CS-Y2' : 'e.g. SBE'}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={deptDesc}
                  onChange={(e) => setDeptDesc(e.target.value)}
                  placeholder={deptType === 'STUDENT_COHORT' ? 'Class units, cohort year, and tutor coordination...' : 'Department scope and faculty programs...'}
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 resize-none"
                />
              </div>

              {/* Assign Tutors / Lecturers when creating a Student Cohort Department */}
              {deptType === 'STUDENT_COHORT' && availableTutors.length > 0 && (
                <div className="p-2.5 rounded-xl bg-teal-50/60 dark:bg-slate-800/60 border border-teal-200 dark:border-slate-700 space-y-1.5">
                  <div className="font-bold text-teal-900 dark:text-teal-300 text-[11px]">
                    Assign Tutors / Lecturers ({selectedTutorIds.length} selected)
                  </div>
                  <div className="max-h-28 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {availableTutors.map((t) => {
                      const checked = selectedTutorIds.includes(t.id);
                      return (
                        <label
                          key={t.id}
                          className="flex items-center space-x-2 p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer text-[11px]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedTutorIds((prev) =>
                                checked ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                              )
                            }
                            className="rounded border-slate-300 text-teal-600"
                          />
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {t.first_name} {t.last_name} ({t.user_role})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center space-x-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createDeptChannel}
                  onChange={(e) => setCreateDeptChannel(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  {deptType === 'STUDENT_COHORT'
                    ? 'Automatically create class channel & enroll assigned tutors as moderators'
                    : 'Automatically create a public department channel'}
                </span>
              </label>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold shadow-sm flex items-center space-x-1.5"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Creating...' : 'Create Department'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
