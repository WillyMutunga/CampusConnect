import React, { useState, useEffect } from 'react';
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
  MessageSquare
} from 'lucide-react';

const STATUS_DOT = {
  'Online': 'bg-emerald-500',
  'In Lecture': 'bg-amber-500',
  'In Meeting': 'bg-indigo-500',
  'On Leave': 'bg-slate-400',
  'Offline': 'bg-slate-400'
};

export default function DirectoryModal({ isOpen, onClose, onStartDM }) {
  const { staff: currentStaff } = useAuth();
  const [query, setQuery] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [staffType, setStaffType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departments, setDepartments] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    apiClient.get('/departments')
      .then((res) => {
        if (res.data?.success) setDepartments(res.data.departments || []);
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams();
      if (query.trim()) params.append('q', query.trim());
      if (departmentId) params.append('department_id', departmentId);
      if (staffType) params.append('staff_type', staffType);
      if (statusFilter) params.append('status', statusFilter);

      apiClient.get(`/staff?${params.toString()}`)
        .then((res) => {
          if (res.data?.success) setResults(res.data.staff || []);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 150);

    return () => clearTimeout(timer);
  }, [isOpen, query, departmentId, staffType, statusFilter]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-700 dark:text-indigo-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                University Faculty & Staff Directory
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Search by name, department, office room, payroll number, or teaching unit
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

        {/* Filters */}
        <div className="p-3 sm:p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 sm:gap-2.5 text-xs">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, room 204, CS 402, PAY-1001..."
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
              <option value="Teaching">Teaching</option>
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

        {/* Results Grid */}
        <div className="flex-1 overflow-y-auto p-4 bg-zinc-50/60 dark:bg-slate-950/40">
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
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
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
                          <div className="flex items-center space-x-2">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {person.first_name} {person.last_name}
                            </h4>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {person.payroll_number}
                            </span>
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
                            <span>{person.staff_type}</span>
                            <span>•</span>
                            <span className="font-medium text-slate-700 dark:text-slate-300">{person.status}</span>
                          </div>
                        </div>
                      </div>

                      {!isSelf && (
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

                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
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
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
