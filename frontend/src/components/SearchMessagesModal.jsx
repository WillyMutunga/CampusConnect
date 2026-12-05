import React, { useState, useEffect, useRef } from 'react';
import { apiClient } from '../api';
import { useAuth } from '../context/AuthContext';
import { Search, X, Hash, MessageSquare, Scroll, Clock } from 'lucide-react';

export default function SearchMessagesModal({ isOpen, onClose, onJumpToResult }) {
  const { staff } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
      setResults([]);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || query.trim().length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(() => {
      setLoading(true);
      apiClient.get(`/messages/search?q=${encodeURIComponent(query.trim())}`)
        .then((res) => {
          if (res.data?.success) {
            setResults(res.data.results || []);
          }
        })
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 200);

    return () => clearTimeout(timer);
  }, [isOpen, query]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-4 sm:pt-16 p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88dvh] sm:max-h-[75vh]">
        {/* Search Input Header */}
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center space-x-2.5 bg-zinc-50 dark:bg-slate-950">
          <Search className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages, circulars, or memo ref..."
            className="flex-1 bg-transparent text-base sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {query.trim().length < 2 ? (
            <div className="text-center py-10 text-xs text-slate-500">
              Type at least 2 characters to search across your accessible channels &amp; direct messages.
            </div>
          ) : loading ? (
            <div className="text-center py-10 text-xs text-slate-500">Searching messages...</div>
          ) : results.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500">
              No messages matched "{query}".
            </div>
          ) : (
            results.map((item) => {
              const isChannel = Boolean(item.channel_id);
              const peerId = item.sender_id === staff?.id ? item.recipient_id : item.sender_id;
              const peerName = item.sender_id === staff?.id ? item.recipient_name : item.sender_name;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onJumpToResult(
                      isChannel
                        ? { type: 'channel', id: item.channel_id }
                        : { type: 'dm', id: peerId }
                    );
                    onClose();
                  }}
                  className="w-full text-left p-3 rounded-xl bg-zinc-50 hover:bg-indigo-50/70 dark:bg-slate-950/60 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center space-x-1.5 font-bold text-indigo-700 dark:text-indigo-400">
                      {item.is_official_memo ? (
                        <Scroll className="w-3.5 h-3.5 text-amber-600" />
                      ) : isChannel ? (
                        <Hash className="w-3.5 h-3.5" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5" />
                      )}
                      <span>{isChannel ? `#${item.channel_name}` : `DM with ${peerName}`}</span>
                      {item.memo_reference_no && (
                        <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                          {item.memo_reference_no}
                        </span>
                      )}
                    </div>
                    <span className="text-slate-400 flex items-center space-x-1 text-[10px]">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(item.created_at).toLocaleDateString()}</span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 dark:text-slate-200 line-clamp-2">
                    <strong className="text-slate-900 dark:text-white">{item.sender_name}:</strong> {item.content}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
