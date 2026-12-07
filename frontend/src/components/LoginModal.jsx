import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api';
import { Building2, UserCheck, AlertCircle, CheckCircle2, KeyRound, ArrowLeft } from 'lucide-react';

export default function LoginModal({ isOpen, onClose }) {
  const { loginWithPayroll, demoAccounts } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'forgot' | 'confirm'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleLogin = async (e) => {
    e?.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');

    const res = await loginWithPayroll(identifier, password);
    setLoading(false);
    if (res.success) {
      if (onClose) onClose();
    } else {
      setError(res.error);
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const res = await apiClient.post('/auth/forgot-password', { identifier: identifier.trim() });
      setInfo(res.data?.message || 'Reset code requested.');
      setMode('confirm');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not process password reset request.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const res = await apiClient.post('/auth/reset-password-confirm', {
        identifier: identifier.trim(),
        code: resetCode.trim(),
        new_password: newPassword
      });
      if (res.data?.success) {
        setInfo(res.data.message || 'Password updated! Sign in with your new password.');
        setPassword('');
        setResetCode('');
        setNewPassword('');
        setMode('login');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid or expired reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSelect = (payroll) => {
    setIdentifier(payroll);
    setPassword('campus123');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 dark:bg-slate-950/90 backdrop-blur-md">
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-5 sm:p-6 text-xs text-slate-700 dark:text-slate-300">
        
        <div className="text-center mb-5">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-700 to-indigo-700 mx-auto flex items-center justify-center text-white shadow-md mb-3">
            {mode === 'login' ? <Building2 className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {mode === 'login' ? 'CampusConnect Portal' : 'Reset Your Password'}
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            {mode === 'login'
              ? 'Academic Staff, Tutors & Student Portal'
              : 'Enter your payroll/admission number or email to receive a 6-digit code'}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="mb-4 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{info}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Payroll / Admission Number or Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. 2629, ADM-2026-001, or email"
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-base sm:text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold">Password</label>
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}
                  className="text-[11px] font-semibold text-indigo-700 dark:text-blue-400 hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold transition-colors shadow-sm"
            >
              {loading ? 'Authenticating...' : 'Sign In to Portal'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleRequestReset} className="space-y-3">
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Payroll Number or Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter your payroll ID or email"
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-base sm:text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold shadow-sm"
            >
              {loading ? 'Sending Reset Code...' : 'Send 6-Digit Reset Code'}
            </button>
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className="w-full py-2 flex items-center justify-center space-x-1 text-slate-600 dark:text-slate-400 hover:text-indigo-700 font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          </form>
        )}

        {mode === 'confirm' && (
          <form onSubmit={handleConfirmReset} className="space-y-3">
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">6-Digit Reset Code</label>
              <input
                type="text"
                required
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                placeholder="e.g. 482910"
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-base sm:text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">New Password (6+ chars)</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold shadow-sm"
            >
              {loading ? 'Updating Password...' : 'Confirm New Password'}
            </button>
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className="w-full py-2 flex items-center justify-center space-x-1 text-slate-600 dark:text-slate-400 hover:text-indigo-700 font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          </form>
        )}

        {/* Demo Fast Selector (automatically hidden when no demo accounts exist) */}
        {mode === 'login' && demoAccounts.length > 0 && (
          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center">
              <UserCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-blue-400 mr-1" />
              <span>Quick Faculty Personas</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {demoAccounts.slice(0, 6).map((acc) => (
                <button
                  key={acc.payroll_number}
                  type="button"
                  onClick={() => handleQuickSelect(acc.payroll_number)}
                  className={`p-2 rounded-lg border text-left transition-colors ${
                    identifier === acc.payroll_number
                      ? 'bg-indigo-50 dark:bg-blue-900/40 border-indigo-600 dark:border-blue-500'
                      : 'bg-zinc-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="font-semibold text-[11px] text-slate-900 dark:text-white truncate">{acc.first_name} {acc.last_name}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{acc.user_role} ({acc.payroll_number})</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
