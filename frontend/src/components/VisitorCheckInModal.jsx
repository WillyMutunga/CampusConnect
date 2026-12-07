import React, { useState, useEffect } from 'react';
import { apiClient } from '../api';
import { ShieldCheck, X, AlertCircle } from 'lucide-react';

export default function VisitorCheckInModal({ isOpen, onClose, staffList = [], onSuccess }) {
  const [visitorName, setVisitorName] = useState('');
  const [visitorIdNo, setVisitorIdNo] = useState('');
  const [vehicleReg, setVehicleReg] = useState('');
  const [hostStaffId, setHostStaffId] = useState('');
  const [purpose, setPurpose] = useState('');
  const [badgeNumber, setBadgeNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Sync default host staff when staffList loads
  useEffect(() => {
    if (!hostStaffId && staffList.length > 0) {
      setHostStaffId(staffList[0].id);
    }
  }, [staffList, hostStaffId]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!visitorName.trim() || !visitorIdNo.trim() || !hostStaffId || !purpose.trim()) {
      setError('Please fill in all mandatory visitor identification fields.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const res = await apiClient.post('/gate-alerts', {
        visitor_name: visitorName.trim(),
        visitor_id_no: visitorIdNo.trim(),
        vehicle_reg: vehicleReg.trim() || null,
        host_staff_id: hostStaffId,
        purpose: purpose.trim(),
        badge_number: badgeNumber.trim() || `V-${Math.floor(100 + Math.random() * 900)}`
      });

      if (res.data?.success) {
        if (onSuccess) onSuccess(res.data.alert);
        onClose();
        setVisitorName('');
        setVisitorIdNo('');
        setVehicleReg('');
        setPurpose('');
        setBadgeNumber('');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to record visitor check-in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
        
        {/* Header */}
        <div className="p-3.5 sm:p-4 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/30 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Campus Gate Visitor Clearance</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Security Gate Log & Automated Host Dispatch</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-3.5 sm:p-4 space-y-3 text-xs overflow-y-auto">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Visitor Full Name *
            </label>
            <input
              type="text"
              required
              value={visitorName}
              onChange={(e) => setVisitorName(e.target.value)}
              placeholder="e.g. Dr. Arthur Sterling"
              className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                National ID / Passport *
              </label>
              <input
                type="text"
                required
                value={visitorIdNo}
                onChange={(e) => setVisitorIdNo(e.target.value)}
                placeholder="ID-31998421"
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Vehicle Reg (Optional)
              </label>
              <input
                type="text"
                value={vehicleReg}
                onChange={(e) => setVehicleReg(e.target.value)}
                placeholder="e.g. KDA 920X"
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600 font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Host Staff Member * (Dispatches instant system alert)
            </label>
            <select
              value={hostStaffId}
              onChange={(e) => setHostStaffId(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
            >
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.first_name} {s.last_name} — {s.designation} ({s.office_room || s.department_code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Purpose of Campus Visit *
            </label>
            <textarea
              rows={2}
              required
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. External Examination & Senate Consultation"
              className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600 resize-none"
            />
          </div>

          <div>
            <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Assigned Visitor Badge Number
            </label>
            <input
              type="text"
              value={badgeNumber}
              onChange={(e) => setBadgeNumber(e.target.value)}
              placeholder="e.g. V-108 (auto-generated if empty)"
              className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-600 font-mono"
            />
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
              className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold transition-colors shadow-sm"
            >
              {submitting ? 'Recording...' : 'Clear & Check-In Visitor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
