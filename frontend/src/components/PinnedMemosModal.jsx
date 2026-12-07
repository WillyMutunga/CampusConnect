import React, { useState, useEffect } from 'react';
import { apiClient } from '../api';
import { Pin, X, Scroll, Calendar } from 'lucide-react';

export default function PinnedMemosModal({ isOpen, onClose, channelId, channelName }) {
  const [pinnedList, setPinnedList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isOpen && channelId) {
      setLoading(true);
      apiClient.get(`/channels/${channelId}/pinned`)
        .then((res) => {
          if (res.data?.success) {
            setPinnedList(res.data.pinned_messages || []);
          }
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen, channelId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-500/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[85vh]">
        
        {/* Header */}
        <div className="p-4 bg-amber-50/70 dark:bg-slate-950 border-b border-amber-200 dark:border-amber-500/30 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-400">
              <Pin className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pinned Notices & Official Circulars</h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">Archived pinned items in #{channelName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Memos List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-zinc-50/50 dark:bg-slate-900">
          {loading ? (
            <div className="text-center py-8 text-xs text-slate-500">Loading pinned memos...</div>
          ) : pinnedList.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No pinned notices found in this channel.
            </div>
          ) : (
            pinnedList.map((memo) => (
              <div
                key={memo.id}
                className="p-4 rounded-xl bg-white dark:bg-slate-950/80 border border-amber-200 dark:border-amber-500/30 space-y-2.5 text-xs shadow-sm"
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center space-x-2">
                    <Scroll className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span className="font-mono text-indigo-900 dark:text-amber-300 font-bold">
                      {memo.memo_reference_no || 'PINNED NOTICE'}
                    </span>
                  </div>
                  <div className="flex items-center space-x-1.5 text-slate-500 dark:text-slate-400 text-[10px]">
                    <Calendar className="w-3 h-3" />
                    <span>{new Date(memo.created_at).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="font-serif leading-relaxed text-slate-900 dark:text-slate-100 text-[13px] whitespace-pre-wrap">
                  {memo.content}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex items-center space-x-2 min-w-0">
                    <img src={memo.avatar_url} alt="" className="w-5 h-5 rounded-full object-cover flex-shrink-0" />
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{memo.first_name} {memo.last_name} ({memo.designation})</span>
                  </div>
                  <span className="font-mono text-[10px] text-indigo-700 dark:text-blue-400 font-bold">
                    {memo.department_code}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
