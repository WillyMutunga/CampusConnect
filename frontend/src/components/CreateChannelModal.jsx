import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api';
import { Hash, Lock, Building2, X, AlertCircle, UserPlus, Check, Search } from 'lucide-react';

export default function CreateChannelModal({ isOpen, onClose, onSuccess, staffList = [] }) {
  const { staff } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('DEPT_PUBLIC');
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const eligibleStaff = staffList.filter((s) => s.id !== staff?.id);
  const filteredStaff = eligibleStaff.filter((s) => {
    if (!memberSearch.trim()) return true;
    const q = memberSearch.toLowerCase();
    return (
      `${s.first_name} ${s.last_name}`.toLowerCase().includes(q) ||
      (s.department_code && s.department_code.toLowerCase().includes(q)) ||
      (s.designation && s.designation.toLowerCase().includes(q))
    );
  });

  const toggleMember = (id) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectDepartmentColleagues = () => {
    const deptIds = eligibleStaff
      .filter((s) => s.department_id === staff?.department_id)
      .map((s) => s.id);
    setSelectedMemberIds((prev) => Array.from(new Set([...prev, ...deptIds])));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Channel name is required.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const res = await apiClient.post('/channels', {
        name: name.trim(),
        description: description.trim(),
        type,
        department_id: staff?.department_id,
        member_ids: selectedMemberIds
      });

      if (res.data?.success) {
        if (onSuccess) onSuccess(res.data.channel_id);
        onClose();
        setName('');
        setDescription('');
        setSelectedMemberIds([]);
        setMemberSearch('');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create channel');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2">
            <Building2 className="w-5 h-5 text-indigo-700 dark:text-blue-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Create Academic Channel</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-3.5 text-xs overflow-y-auto">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Channel Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Research Grants & Ethics"
              className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600"
            />
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Channel Visibility
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('DEPT_PUBLIC')}
                className={`p-2.5 rounded-lg border text-left flex items-start space-x-2 transition-all ${
                  type === 'DEPT_PUBLIC'
                    ? 'bg-indigo-50 dark:bg-blue-600/20 border-indigo-600 dark:border-blue-500'
                    : 'bg-zinc-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Hash className="w-4 h-4 text-indigo-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">Department Public</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Visible to dept staff; anyone can join</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setType('COMMITTEE_PRIVATE')}
                className={`p-2.5 rounded-lg border text-left flex items-start space-x-2 transition-all ${
                  type === 'COMMITTEE_PRIVATE'
                    ? 'bg-indigo-50 dark:bg-blue-600/20 border-indigo-600 dark:border-blue-500'
                    : 'bg-zinc-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">Committee Private</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Invite-only; hidden from non-members</div>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="State the purpose and scope of this academic collaboration stream..."
              className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600 resize-none"
            />
          </div>

          {/* Add Initial Members Picker */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-slate-700 dark:text-slate-300 font-semibold flex items-center space-x-1">
                <UserPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-blue-400" />
                <span>Add Members ({selectedMemberIds.length} selected)</span>
              </label>
              <button
                type="button"
                onClick={selectDepartmentColleagues}
                className="text-[11px] font-semibold text-indigo-700 dark:text-blue-400 hover:underline"
              >
                + Select my department
              </button>
            </div>

            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search faculty by name or dept..."
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 bg-zinc-50/50 dark:bg-slate-950/40">
              {filteredStaff.length === 0 ? (
                <div className="p-3 text-center text-[11px] text-slate-500">No matching colleagues</div>
              ) : (
                filteredStaff.map((person) => {
                  const checked = selectedMemberIds.includes(person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => toggleMember(person.id)}
                      className={`w-full flex items-center justify-between p-2 text-left transition-colors ${
                        checked
                          ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center space-x-2 min-w-0">
                        <img src={person.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {person.first_name} {person.last_name}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {person.designation} • {person.department_code}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border flex-shrink-0 ${
                          checked
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold transition-colors shadow-sm"
            >
              {submitting ? 'Creating...' : 'Create Channel'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
