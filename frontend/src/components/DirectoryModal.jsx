import React, { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Users,
  Search,
  X,
  Building2,
  MapPin,
  Phone,
  Clock,
  BookOpen,
  MessageSquare,
  Pencil,
  KeyRound,
  UserX,
  UserCheck,
  Trash2,
  CheckCircle2,
  AlertCircle,
  GraduationCap
} from 'lucide-react';

const STATUS_DOT = {
  'Online': 'bg-emerald-500',
  'In Lecture': 'bg-amber-500',
  'In Meeting': 'bg-indigo-500',
  'On Leave': 'bg-slate-400',
  'Offline': 'bg-slate-400'
};

export default function DirectoryModal({ isOpen, onClose, onStartDM, onDataChanged }) {
  const { staff: currentStaff } = useAuth();
  const isAdmin = ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'].includes(currentStaff?.user_role);

  const [activeTab, setActiveTab] = useState('staff'); // 'staff' | 'classes' | 'departments'
  const [query, setQuery] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [staffType, setStaffType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);

  const [departments, setDepartments] = useState([]);
  const [classesList, setClassesList] = useState([]);
  const [editingClass, setEditingClass] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'ok' | 'err', text }

  // Admin inline edit staff state
  const [editingStaff, setEditingStaff] = useState(null);
  const [resettingStaff, setResettingStaff] = useState(null);
  const [newTempPassword, setNewTempPassword] = useState('');

  // Admin inline edit department state
  const [editingDept, setEditingDept] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchDepartments = useCallback(() => {
    apiClient.get('/departments')
      .then((res) => {
        if (res.data?.success) setDepartments(res.data.departments || []);
      })
      .catch(() => {});
  }, []);

  const fetchClasses = useCallback(() => {
    apiClient.get('/classes')
      .then((res) => {
        if (res.data?.success) setClassesList(res.data.classes || []);
      })
      .catch(() => {});
  }, []);

  const fetchStaff = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.append('q', query.trim());
    if (departmentId) params.append('department_id', departmentId);
    if (staffType) params.append('staff_type', staffType);
    if (statusFilter) params.append('status', statusFilter);
    if (includeInactive && isAdmin) params.append('include_inactive', '1');

    apiClient.get(`/staff?${params.toString()}`)
      .then((res) => {
        if (res.data?.success) setResults(res.data.staff || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [query, departmentId, staffType, statusFilter, includeInactive, isAdmin]);

  useEffect(() => {
    if (!isOpen) {
      setEditingStaff(null);
      setResettingStaff(null);
      setEditingDept(null);
      setEditingClass(null);
      setFeedback(null);
      return;
    }
    fetchDepartments();
    fetchClasses();
  }, [isOpen, fetchDepartments, fetchClasses]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(fetchStaff, 150);
    return () => clearTimeout(timer);
  }, [isOpen, fetchStaff]);

  if (!isOpen) return null;

  const showMsg = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleSaveStaffEdit = async (e) => {
    e.preventDefault();
    if (!editingStaff) return;
    setSaving(true);
    try {
      const res = await apiClient.put(`/staff/${editingStaff.id}`, {
        first_name: editingStaff.first_name,
        last_name: editingStaff.last_name,
        designation: editingStaff.designation,
        role: editingStaff.user_role,
        department_id: editingStaff.department_id || null,
        class_id: editingStaff.user_role === 'STUDENT' ? (editingStaff.class_id || null) : null,
        staff_type: editingStaff.staff_type,
        phone: editingStaff.phone || '',
        office_room: editingStaff.office_room || '',
        is_active: editingStaff.is_active
      });
      if (res.data?.success) {
        showMsg('ok', `Updated ${editingStaff.first_name} ${editingStaff.last_name}.`);
        setEditingStaff(null);
        fetchStaff();
        onDataChanged?.();
      }
    } catch (err) {
      showMsg('err', err.response?.data?.error || 'Failed to update staff record.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (person) => {
    const nextActive = !person.is_active;
    const verb = nextActive ? 'reactivate' : 'suspend/deactivate';
    if (!window.confirm(`Are you sure you want to ${verb} ${person.first_name} ${person.last_name}?`)) return;
    try {
      const res = await apiClient.put(`/staff/${person.id}`, { is_active: nextActive });
      if (res.data?.success) {
        showMsg('ok', `${person.first_name} ${person.last_name} has been ${nextActive ? 'reactivated' : 'suspended'}.`);
        fetchStaff();
        onDataChanged?.();
      }
    } catch (err) {
      showMsg('err', err.response?.data?.error || 'Failed to update account status.');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resettingStaff || newTempPassword.length < 6) return;
    setSaving(true);
    try {
      const res = await apiClient.post(`/staff/${resettingStaff.id}/reset-password`, {
        new_password: newTempPassword
      });
      if (res.data?.success) {
        navigator.clipboard?.writeText(`Payroll: ${resettingStaff.payroll_number}\nNew Password: ${newTempPassword}`).catch(() => {});
        showMsg('ok', `Password reset for ${resettingStaff.first_name} ${resettingStaff.last_name} (copied to clipboard).`);
        setResettingStaff(null);
        setNewTempPassword('');
      }
    } catch (err) {
      showMsg('err', err.response?.data?.error || 'Failed to reset password.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDeptEdit = async (e) => {
    e.preventDefault();
    if (!editingDept) return;
    setSaving(true);
    try {
      const res = await apiClient.put(`/departments/${editingDept.id}`, {
        name: editingDept.name,
        code: editingDept.code,
        description: editingDept.description || '',
        hod_id: editingDept.hod_id || null
      });
      if (res.data?.success) {
        showMsg('ok', `Department '${editingDept.name}' updated.`);
        setEditingDept(null);
        fetchDepartments();
        onDataChanged?.();
      }
    } catch (err) {
      showMsg('err', err.response?.data?.error || 'Failed to update department.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDept = async (dept) => {
    if (!window.confirm(`Delete department "${dept.name}" (${dept.code})?`)) return;
    try {
      const res = await apiClient.delete(`/departments/${dept.id}`);
      if (res.data?.success) {
        showMsg('ok', `Department '${dept.name}' deleted.`);
        fetchDepartments();
        onDataChanged?.();
      }
    } catch (err) {
      showMsg('err', err.response?.data?.error || 'Cannot delete department.');
    }
  };

  const handleSaveClassEdit = async (e) => {
    e.preventDefault();
    if (!editingClass) return;
    setSaving(true);
    try {
      const res = await apiClient.put(`/classes/${editingClass.id}`, {
        name: editingClass.name,
        code: editingClass.code,
        academic_year: editingClass.academic_year || '',
        department_id: editingClass.department_id
      });
      if (res.data?.success) {
        showMsg('ok', `Class '${editingClass.name}' updated.`);
        setEditingClass(null);
        fetchClasses();
        onDataChanged?.();
      }
    } catch (err) {
      showMsg('err', err.response?.data?.error || 'Failed to update class.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (cl) => {
    if (!window.confirm(`Archive class "${cl.name}" (${cl.code})? Its class channel will also be archived.`)) return;
    try {
      const res = await apiClient.delete(`/classes/${cl.id}`);
      if (res.data?.success) {
        showMsg('ok', `Class '${cl.name}' archived.`);
        fetchClasses();
        onDataChanged?.();
      }
    } catch (err) {
      showMsg('err', err.response?.data?.error || 'Failed to archive class.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-700 dark:text-indigo-400 flex-shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Faculty &amp; Staff Directory
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isAdmin ? 'Search colleagues, edit profiles, reset passwords & manage departments' : 'Search by name, department, office room, or payroll ID'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Admin Tabs */}
        {isAdmin && (
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 pt-2 text-xs">
            <div className="flex gap-4">
              <button
                onClick={() => setActiveTab('staff')}
                className={`pb-2 font-semibold border-b-2 transition-colors ${
                  activeTab === 'staff'
                    ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Directory ({results.length})
              </button>
              <button
                onClick={() => setActiveTab('classes')}
                className={`pb-2 font-semibold border-b-2 transition-colors ${
                  activeTab === 'classes'
                    ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Classes ({classesList.length})
              </button>
              <button
                onClick={() => setActiveTab('departments')}
                className={`pb-2 font-semibold border-b-2 transition-colors ${
                  activeTab === 'departments'
                    ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Departments ({departments.length})
              </button>
            </div>

            {activeTab === 'staff' && (
              <label className="pb-2 flex items-center space-x-1.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(e) => setIncludeInactive(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Show Suspended</span>
              </label>
            )}
          </div>
        )}

        {/* Feedback Banner */}
        {feedback && (
          <div className={`mx-4 mt-3 p-2.5 rounded-lg text-xs flex items-center space-x-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40'
          }`}>
            {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* TAB 1: STAFF DIRECTORY */}
        {activeTab === 'staff' ? (
          <>
            {/* Filters */}
            <div className="p-3 sm:p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 sm:gap-2.5 text-xs">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, room, payroll ID..."
                  className="w-full bg-zinc-50 dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-indigo-600"
                />
              </div>

              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="bg-zinc-50 dark:bg-slate-800 text-base sm:text-xs text-slate-800 dark:text-white px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-indigo-600"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={staffType}
                  onChange={(e) => setStaffType(e.target.value)}
                  className="bg-zinc-50 dark:bg-slate-800 text-base sm:text-xs text-slate-800 dark:text-white px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-indigo-600"
                >
                  <option value="">All Types</option>
                  <option value="Student">Student</option>
                  <option value="Teaching">Teaching / Tutor</option>
                  <option value="Non-Teaching">Non-Teaching</option>
                  <option value="Adjunct">Adjunct</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-zinc-50 dark:bg-slate-800 text-base sm:text-xs text-slate-800 dark:text-white px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-indigo-600"
                >
                  <option value="">Any Status</option>
                  <option value="Online">Online</option>
                  <option value="In Lecture">In Lecture</option>
                  <option value="In Meeting">In Meeting</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>
            </div>

            {/* Inline Staff Edit Form */}
            {editingStaff && (
              <form onSubmit={handleSaveStaffEdit} className="p-3.5 bg-indigo-50/70 dark:bg-slate-800/80 border-b border-indigo-200 dark:border-slate-700 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-indigo-900 dark:text-indigo-300">
                    Editing Staff: {editingStaff.first_name} {editingStaff.last_name} ({editingStaff.payroll_number})
                  </span>
                  <button type="button" onClick={() => setEditingStaff(null)} className="text-slate-500 hover:text-slate-800">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    value={editingStaff.first_name}
                    onChange={(e) => setEditingStaff({ ...editingStaff, first_name: e.target.value })}
                    placeholder="First Name"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={editingStaff.last_name}
                    onChange={(e) => setEditingStaff({ ...editingStaff, last_name: e.target.value })}
                    placeholder="Last Name"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={editingStaff.user_role}
                    onChange={(e) => setEditingStaff({ ...editingStaff, user_role: e.target.value })}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  >
                    <option value="STUDENT">Student</option>
                    <option value="LECTURER">Lecturer / Tutor</option>
                    <option value="HOD">HOD</option>
                    <option value="DEAN">Dean</option>
                    <option value="REGISTRAR">Registrar</option>
                    <option value="SECURITY_DESK">Security Desk</option>
                    <option value="SUPER_ADMIN">SuperAdmin</option>
                  </select>
                  <select
                    value={editingStaff.department_id || ''}
                    onChange={(e) => setEditingStaff({ ...editingStaff, department_id: e.target.value })}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">No Department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={editingStaff.designation || ''}
                    onChange={(e) => setEditingStaff({ ...editingStaff, designation: e.target.value })}
                    placeholder="Designation / Title"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={editingStaff.office_room || ''}
                    onChange={(e) => setEditingStaff({ ...editingStaff, office_room: e.target.value })}
                    placeholder="Office Room"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={editingStaff.phone || ''}
                    onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })}
                    placeholder="Phone / Ext"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex justify-end space-x-2">
                  <button type="button" onClick={() => setEditingStaff(null)} className="px-3 py-1.5 rounded-md bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="px-3.5 py-1.5 rounded-md bg-indigo-700 hover:bg-indigo-800 text-white font-bold">
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}

            {/* Inline Reset Password Form */}
            {resettingStaff && (
              <form onSubmit={handleResetPassword} className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-500/40 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  Reset password for <strong>{resettingStaff.first_name} {resettingStaff.last_name}</strong> ({resettingStaff.payroll_number}):
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    placeholder="New password (6+ chars)"
                    className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-500/40 rounded-md px-2.5 py-1.5 text-base sm:text-xs font-mono text-slate-900 dark:text-white"
                  />
                  <button type="submit" disabled={saving} className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-bold">
                    {saving ? '...' : 'Reset'}
                  </button>
                  <button type="button" onClick={() => setResettingStaff(null)} className="p-1 text-slate-500 hover:text-slate-800">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {/* Results Grid */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-zinc-50/60 dark:bg-slate-950/40">
              {loading ? (
                <div className="text-center py-12 text-xs text-slate-500">Searching faculty records...</div>
              ) : results.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-500">
                  No staff members match the selected criteria.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {results.map((person) => {
                    const isSelf = person.id === currentStaff?.id;
                    const dotColor = STATUS_DOT[person.status] || 'bg-slate-400';

                    return (
                      <div
                        key={person.id}
                        className={`p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border transition-all shadow-sm flex flex-col justify-between gap-3 ${
                          person.is_active === false
                            ? 'border-rose-200 dark:border-rose-800 opacity-75'
                            : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start space-x-3 min-w-0">
                            <div className="relative flex-shrink-0">
                              <img
                                src={person.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                                alt=""
                                className="w-11 h-11 rounded-full object-cover ring-2 ring-slate-200 dark:ring-slate-700"
                              />
                              <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ${dotColor} ring-2 ring-white dark:ring-slate-900`} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center space-x-1.5 flex-wrap">
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {person.first_name} {person.last_name}
                                </h4>
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                  {person.payroll_number}
                                </span>
                                {person.class_code && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30">
                                    Class: {person.class_code}
                                  </span>
                                )}
                                {person.is_active === false && (
                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                                    Suspended
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-indigo-700 dark:text-indigo-400 font-medium truncate">
                                {person.designation}
                              </p>
                              <div className="flex items-center space-x-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="inline-flex items-center">
                                  <Building2 className="w-3 h-3 mr-1" />
                                  {person.department_code || 'UNIV'}
                                </span>
                                <span>•</span>
                                <span>{person.user_role}</span>
                                <span>•</span>
                                <span className="font-medium text-slate-700 dark:text-slate-300">{person.status}</span>
                              </div>
                            </div>
                          </div>

                          {!isSelf && person.is_active !== false && (
                            <button
                              onClick={() => {
                                onStartDM(person);
                                onClose();
                              }}
                              className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors flex-shrink-0"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Message</span>
                            </button>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                          <div className="flex items-center space-x-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            <span className="truncate">{person.office_room || 'Campus Office'}</span>
                          </div>
                          <div className="flex items-center space-x-1.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            <span className="font-mono">{person.phone || 'N/A'}</span>
                          </div>
                          <div className="flex items-center space-x-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            <span className="truncate">{person.consultation_hours || 'By appointment'}</span>
                          </div>
                          {person.teaching_units && (
                            <div className="flex items-start space-x-1.5 pt-0.5">
                              <BookOpen className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
                              <span className="text-slate-500 dark:text-slate-400 line-clamp-2">{person.teaching_units}</span>
                            </div>
                          )}
                        </div>

                        {/* Admin Staff Management Controls */}
                        {isAdmin && !isSelf && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => { setResettingStaff(null); setEditingStaff({ ...person }); }}
                              className="flex items-center space-x-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStaff(null);
                                setResettingStaff(person);
                                setNewTempPassword(`Campus@${Math.floor(1000 + Math.random() * 9000)}`);
                              }}
                              className="flex items-center space-x-1 px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-semibold"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>Reset Password</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(person)}
                              className={`flex items-center space-x-1 px-2 py-1 rounded-md text-[11px] font-semibold ml-auto ${
                                person.is_active === false
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                              }`}
                            >
                              {person.is_active === false ? <UserCheck className="w-3 h-3" /> : <UserX className="w-3 h-3" />}
                              <span>{person.is_active === false ? 'Reactivate' : 'Suspend'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : activeTab === 'classes' ? (
          /* TAB 2: MANAGE STUDENT CLASSES UNDER DEPARTMENTS */
          <div className="flex-1 overflow-y-auto p-4 bg-zinc-50/60 dark:bg-slate-950/40 space-y-3 text-xs">
            {editingClass && (
              <form onSubmit={handleSaveClassEdit} className="p-3.5 rounded-xl bg-teal-50/80 dark:bg-slate-800 border border-teal-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between font-bold text-teal-900 dark:text-teal-300">
                  <span>Edit Class: {editingClass.code}</span>
                  <button type="button" onClick={() => setEditingClass(null)}><X className="w-4 h-4" /></button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={editingClass.name}
                    onChange={(e) => setEditingClass({ ...editingClass, name: e.target.value })}
                    placeholder="Class Name"
                    className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={editingClass.code}
                    onChange={(e) => setEditingClass({ ...editingClass, code: e.target.value.toUpperCase() })}
                    placeholder="Code"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-base sm:text-xs font-mono uppercase text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={editingClass.department_id}
                    onChange={(e) => setEditingClass({ ...editingClass, department_id: e.target.value })}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={editingClass.academic_year || ''}
                    onChange={(e) => setEditingClass({ ...editingClass, academic_year: e.target.value })}
                    placeholder="Academic Year (e.g. 2026/2027)"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex justify-end space-x-2">
                  <button type="button" onClick={() => setEditingClass(null)} className="px-3 py-1.5 rounded-md bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600">Cancel</button>
                  <button type="submit" disabled={saving} className="px-3.5 py-1.5 rounded-md bg-teal-700 hover:bg-teal-800 text-white font-bold">
                    {saving ? 'Saving...' : 'Save Class'}
                  </button>
                </div>
              </form>
            )}

            {classesList.length === 0 ? (
              <div className="text-center py-12 text-slate-500">
                No student classes created yet. Use <strong>Add Staff → Add Class</strong> to create a class under any department.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {classesList.map((cl) => (
                  <div key={cl.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
                    <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 flex items-center space-x-1">
                        <GraduationCap className="w-3 h-3" />
                        <span>{cl.code}</span>
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        Dept: {cl.department_code}
                      </span>
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm">{cl.name}</h4>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {cl.department_name} {cl.academic_year ? `• ${cl.academic_year}` : ''}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span><strong>{cl.student_count}</strong> student(s)</span>
                      <span><strong>{cl.tutor_count}</strong> assigned tutor(s)</span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingClass({ ...cl })}
                        className="flex items-center space-x-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-teal-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit Class</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClass(cl)}
                        className="flex items-center space-x-1 px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 text-[11px] font-semibold ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Archive</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* TAB 3: MANAGE DEPARTMENTS */
          <div className="flex-1 overflow-y-auto p-4 bg-zinc-50/60 dark:bg-slate-950/40 space-y-3 text-xs">
            {editingDept && (
              <form onSubmit={handleSaveDeptEdit} className="p-3.5 rounded-xl bg-indigo-50/80 dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between font-bold text-indigo-900 dark:text-indigo-300">
                  <span>Edit Department: {editingDept.code}</span>
                  <button type="button" onClick={() => setEditingDept(null)}><X className="w-4 h-4" /></button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={editingDept.name}
                    onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
                    placeholder="Department Name"
                    className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={editingDept.code}
                    onChange={(e) => setEditingDept({ ...editingDept, code: e.target.value.toUpperCase() })}
                    placeholder="Code"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-base sm:text-xs font-mono uppercase text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={editingDept.description || ''}
                    onChange={(e) => setEditingDept({ ...editingDept, description: e.target.value })}
                    placeholder="Description"
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={editingDept.hod_id || ''}
                    onChange={(e) => setEditingDept({ ...editingDept, hod_id: e.target.value })}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">Assign Head of Department (HOD)...</option>
                    {results.filter((s) => s.is_active !== false).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.first_name} {s.last_name} ({s.payroll_number})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end space-x-2">
                  <button type="button" onClick={() => setEditingDept(null)} className="px-3 py-1.5 rounded-md bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600">Cancel</button>
                  <button type="submit" disabled={saving} className="px-3.5 py-1.5 rounded-md bg-indigo-700 hover:bg-indigo-800 text-white font-bold">
                    {saving ? 'Saving...' : 'Save Department'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {departments.map((d) => (
                <div key={d.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300">
                          {d.code}
                        </span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          d.department_type === 'STUDENT_COHORT'
                            ? 'bg-teal-50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}>
                          {d.department_type === 'STUDENT_COHORT' ? 'Student Cohort' : 'Staff Dept'}
                        </span>
                        <h4 className="font-bold text-slate-900 dark:text-white text-sm">{d.name}</h4>
                      </div>
                      {d.description && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{d.description}</p>}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span>
                      HOD: <strong className="text-slate-800 dark:text-slate-200">{d.hod_first_name ? `${d.hod_first_name} ${d.hod_last_name}` : 'Unassigned'}</strong>
                    </span>
                    <span><strong>{d.staff_count || 0}</strong> active staff</span>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingDept({ ...d })}
                      className="flex items-center space-x-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit / Assign HOD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDept(d)}
                      className="flex items-center space-x-1 px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 text-[11px] font-semibold ml-auto"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
