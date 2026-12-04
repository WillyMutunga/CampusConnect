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
  EyeOff
} from 'lucide-react';

export default function AddStaffModal({ isOpen, onClose, onStaffCreated, onDepartmentCreated, onStartDM }) {
  const { staff } = useAuth();
  const [tab, setTab] = useState('staff'); // 'staff' | 'department'
  const [departments, setDepartments] = useState([]);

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
  const [createDeptChannel, setCreateDeptChannel] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdRecord, setCreatedRecord] = useState(null);
  const [copied, setCopied] = useState(false);

  const canCreateDepartment = ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'].includes(staff?.user_role);

  const loadDepartments = () => {
    apiClient.get('/departments')
      .then((res) => {
        if (res.data?.success) {
          const list = res.data.departments || [];
          setDepartments(list);
          if (!departmentId && list.length > 0) {
            setDepartmentId(staff?.department_id || list[0].id);
          }
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (isOpen) {
      loadDepartments();
      setError('');
      setCreatedRecord(null);
      setCopied(false);
    }
  }, [isOpen]);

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
        designation: designation.trim() || 'Faculty Member',
        staff_type: staffType,
        office_room: officeRoom.trim(),
        phone: phone.trim(),
        teaching_units: teachingUnits.trim()
      });

      if (res.data?.success) {
        const newStaff = res.data.staff;
        setCreatedRecord({
          staff: newStaff,
          rawPassword: password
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
        create_channel: createDeptChannel
      });

      if (res.data?.success) {
        setDeptName('');
        setDeptCode('');
        setDeptDesc('');
        loadDepartments();
        if (onDepartmentCreated) onDepartmentCreated(res.data.department);
        setTab('staff');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create department');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-700 dark:text-indigo-400">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Onboard Real Staff & Departments</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Create real user logins and auto-enroll them into campus & department channels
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
        {canCreateDepartment && !createdRecord && (
          <div className="flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 pt-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => { setTab('staff'); setError(''); }}
              className={`pb-2 px-2 font-semibold border-b-2 transition-colors ${
                tab === 'staff'
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Add Staff Member
            </button>
            <button
              type="button"
              onClick={() => { setTab('department'); setError(''); }}
              className={`pb-2 px-2 font-semibold border-b-2 transition-colors ${
                tab === 'department'
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Add Department
            </button>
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
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/40">
                <div className="flex items-center space-x-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm mb-1">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Staff Account Ready!</span>
                </div>
                <p className="text-emerald-700 dark:text-emerald-200/80 text-xs">
                  <strong>{createdRecord.staff.first_name} {createdRecord.staff.last_name}</strong> has been created and enrolled in Campus Broadcasts &amp; their department channels. Share these login details with them:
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. William"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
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
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@college.ac.ke"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Payroll / Staff ID *</label>
                  <input
                    type="text"
                    required
                    value={payrollNumber}
                    onChange={(e) => setPayrollNumber(e.target.value)}
                    placeholder="e.g. PAY-2001"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-600"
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
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 pr-9 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-600"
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

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Department</label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Portal Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  >
                    <option value="LECTURER">Lecturer</option>
                    <option value="HOD">Head of Dept (HOD)</option>
                    <option value="DEAN">Dean</option>
                    <option value="REGISTRAR">Academic Registrar</option>
                    <option value="SECURITY_DESK">Security Gate Desk</option>
                    <option value="SUPER_ADMIN">SuperAdmin</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Staff Type</label>
                  <select
                    value={staffType}
                    onChange={(e) => setStaffType(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  >
                    <option value="Teaching">Teaching</option>
                    <option value="Non-Teaching">Non-Teaching</option>
                    <option value="Adjunct">Adjunct</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Designation / Title</label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Lecturer, Software Engineering"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Office Room</label>
                  <input
                    type="text"
                    value={officeRoom}
                    onChange={(e) => setOfficeRoom(e.target.value)}
                    placeholder="e.g. Block B, Room 105"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone / Extension</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254 7XX XXX XXX"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Teaching Units / Role Notes</label>
                  <input
                    type="text"
                    value={teachingUnits}
                    onChange={(e) => setTeachingUnits(e.target.value)}
                    placeholder="e.g. CS 305: Operating Systems"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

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
                  {submitting ? 'Creating Account...' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          ) : (
            /* Add Department Form */
            <form onSubmit={handleCreateDepartment} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Department Name *</label>
                  <input
                    type="text"
                    required
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="e.g. School of Business & Economics"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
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
                    placeholder="e.g. SBE"
                    className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white font-mono uppercase focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={deptDesc}
                  onChange={(e) => setDeptDesc(e.target.value)}
                  placeholder="Department scope and faculty programs..."
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 resize-none"
                />
              </div>

              <label className="flex items-center space-x-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createDeptChannel}
                  onChange={(e) => setCreateDeptChannel(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Automatically create a public department channel</span>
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
