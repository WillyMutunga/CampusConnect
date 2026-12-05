import React, { useState } from 'react';
import { X, Forward, Hash, Lock, Scroll, Search } from 'lucide-react';

export default function ForwardMessageModal({
  isOpen,
  onClose,
  message,
  channels = [],
  staffList = [],
  currentStaffId,
  onForward
}) {
  const [search, setSearch] = useState('');
  const [sendingTo, setSendingTo] = useState(null);

  if (!isOpen || !message) return null;

  const q = search.trim().toLowerCase();
  const filteredChannels = channels.filter(
    (c) => c.can_post !== false && (!q || c.name.toLowerCase().includes(q))
  );
  const filteredStaff = staffList.filter(
    (s) =>
      s.id !== currentStaffId &&
      (!q || `${s.first_name} ${s.last_name}`.toLowerCase().includes(q) || (s.department_code || '').toLowerCase().includes(q))
  );

  const handleSend = async (targetType, targetId) => {
    setSendingTo(`${targetType}:${targetId}`);
    try {
      await onForward(message.id, targetType, targetId);
      onClose();
    } finally {
      setSendingTo(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]">
        <div className="p-3.5 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Forward className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Forward Message</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message Preview */}
        <div className="px-3.5 py-2.5 bg-indigo-50/60 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
          <div className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-400 mb-0.5">
            From {message.sender_first_name} {message.sender_last_name}
          </div>
          <p className="line-clamp-2">{message.content || 'Attachment'}</p>
        </div>

        {/* Search */}
        <div className="p-3 border-b border-slate-200 dark:border-slate-800">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search channel or colleague..."
              className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
            />
          </div>
        </div>

        {/* Targets List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
          {filteredChannels.length > 0 && (
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 px-1 mb-1">Channels</div>
              <div className="space-y-1">
                {filteredChannels.map((c) => {
                  const busy = sendingTo === `channel:${c.id}`;
                  return (
                    <button
                      key={c.id}
                      disabled={Boolean(sendingTo)}
                      onClick={() => handleSend('channel', c.id)}
                      className="w-full flex items-center justify-between p-2 rounded-lg bg-zinc-50 hover:bg-indigo-50 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition-colors"
                    >
                      <div className="flex items-center space-x-2 truncate">
                        {c.type === 'CAMPUS_BROADCAST' ? (
                          <Scroll className="w-3.5 h-3.5 text-amber-600" />
                        ) : c.type === 'COMMITTEE_PRIVATE' ? (
                          <Lock className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <Hash className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span className="font-semibold text-slate-900 dark:text-white truncate">{c.name}</span>
                      </div>
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        {busy ? 'Sending...' : 'Send'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {filteredStaff.length > 0 && (
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 px-1 mb-1">Direct Messages</div>
              <div className="space-y-1">
                {filteredStaff.map((s) => {
                  const busy = sendingTo === `dm:${s.id}`;
                  return (
                    <button
                      key={s.id}
                      disabled={Boolean(sendingTo)}
                      onClick={() => handleSend('dm', s.id)}
                      className="w-full flex items-center justify-between p-2 rounded-lg bg-zinc-50 hover:bg-indigo-50 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 transition-colors"
                    >
                      <div className="flex items-center space-x-2 truncate">
                        <img
                          src={s.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                          alt=""
                          className="w-6 h-6 rounded-full object-cover flex-shrink-0"
                        />
                        <div className="text-left min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {s.first_name} {s.last_name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">{s.department_code} • {s.designation}</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        {busy ? 'Sending...' : 'Send'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
