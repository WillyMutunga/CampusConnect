import React, { useRef, useEffect, useState } from 'react';
import { 
  Pin, 
  FileText, 
  FileSpreadsheet, 
  Download, 
  Smile, 
  ShieldAlert, 
  Building2, 
  Scroll, 
  Users,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  UserPlus,
  UserMinus,
  History
} from 'lucide-react';

const COMMON_EMOJIS = ['👍', '👏', '🎓', '📌', '💡', '✅', '🏛️'];

export default function MessageStream({
  target,
  messages = [],
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onTogglePin,
  onToggleReaction,
  onOpenPinnedDrawer,
  pinnedCount = 0,
  isRightPanelOpen = true,
  onToggleRightPanel,
  onJoinChannel,
  onLeaveChannel
}) {
  const bottomRef = useRef(null);
  const prevLenRef = useRef(0);
  const [activeEmojiPickerMsgId, setActiveEmojiPickerMsgId] = useState(null);

  // Auto-scroll to bottom only when new messages arrive at the end (not when loading older history)
  useEffect(() => {
    if (!loadingMore && messages.length >= prevLenRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevLenRef.current = messages.length;
  }, [messages.length, loadingMore]);

  const getFileIcon = (mimeType = '', fileName = '') => {
    if (mimeType.includes('pdf') || fileName.toLowerCase().endsWith('.pdf')) {
      return <FileText className="w-5 h-5 text-rose-600 dark:text-rose-400" />;
    }
    if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || fileName.toLowerCase().endsWith('.xlsx') || fileName.toLowerCase().endsWith('.csv')) {
      return <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />;
    }
    return <FileText className="w-5 h-5 text-indigo-600 dark:text-blue-400" />;
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '12 KB';
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  };

  const formatTimestamp = (isoDate) => {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' • ' +
           date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const isChannel = target?.type === 'channel';
  const channelData = isChannel ? target?.data : null;

  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-900 overflow-hidden">
      
      {/* 1. Channel / DM Header Bar */}
      <div className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 px-4 flex items-center justify-between flex-shrink-0 z-10">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-slate-800 flex items-center justify-center border border-indigo-100 dark:border-slate-700 text-indigo-700 dark:text-blue-400 flex-shrink-0">
            {isChannel ? (
              channelData?.type === 'CAMPUS_BROADCAST' ? (
                <Scroll className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              ) : channelData?.type === 'COMMITTEE_PRIVATE' ? (
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              ) : (
                <Building2 className="w-4 h-4" />
              )
            ) : (
              <img
                src={target?.data?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                alt=""
                className="w-9 h-9 rounded-lg object-cover"
              />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {isChannel ? `#${channelData?.name}` : `${target?.data?.first_name} ${target?.data?.last_name}`}
              </h2>
              {isChannel && channelData?.type === 'CAMPUS_BROADCAST' && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                  Official Broadcast
                </span>
              )}
              {isChannel && channelData?.member_count !== undefined && (
                <span className="hidden md:inline-flex items-center space-x-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <Users className="w-3 h-3" />
                  <span>{channelData.member_count}</span>
                </span>
              )}
              {!isChannel && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  {target?.data?.payroll_number}
                </span>
              )}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-lg">
              {isChannel
                ? (channelData?.description || 'Departmental communication stream')
                : `${target?.data?.designation || ''} • ${target?.data?.office_room || 'Campus Office'}`}
            </p>
          </div>
        </div>

        {/* Header Action Controls */}
        <div className="flex items-center space-x-2 flex-shrink-0">
          {isChannel && channelData?.type === 'DEPT_PUBLIC' && (
            channelData.is_member === false ? (
              <button
                onClick={() => onJoinChannel?.(channelData.id)}
                className="flex items-center space-x-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Join</span>
              </button>
            ) : (
              <button
                onClick={() => onLeaveChannel?.(channelData.id)}
                title="Leave department channel"
                className="hidden sm:flex items-center space-x-1 px-2 py-1.5 rounded-md text-xs font-medium bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 transition-colors"
              >
                <UserMinus className="w-3.5 h-3.5" />
                <span>Leave</span>
              </button>
            )
          )}

          {isChannel && (
            <button
              onClick={onOpenPinnedDrawer}
              className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                pinnedCount > 0
                  ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              <span>Pinned ({pinnedCount})</span>
            </button>
          )}

          <button
            onClick={onToggleRightPanel}
            title={isRightPanelOpen ? 'Collapse Context Panel' : 'Expand Context Panel'}
            className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors"
          >
            {isRightPanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 2. Messages Stream */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-zinc-50/40 dark:bg-slate-900">
        
        {/* Cursor Pagination Button */}
        {hasMore && (
          <div className="flex justify-center pb-2">
            <button
              onClick={onLoadMore}
              disabled={loadingMore}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-indigo-700 dark:text-indigo-300 border border-slate-200 dark:border-slate-700 shadow-sm transition-colors disabled:opacity-50"
            >
              <History className="w-3.5 h-3.5" />
              <span>{loadingMore ? 'Loading earlier messages...' : 'Load earlier messages'}</span>
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
              <Building2 className="w-6 h-6 text-slate-400" />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Messages Yet</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              This academic communication stream is ready. Start the discussion or publish official notices below.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOfficial = Boolean(msg.is_official_memo);
            const isGateAlert = msg.message_type === 'GATE_ALERT';

            // System Visitor Notification Card (Gate Desk)
            if (isGateAlert) {
              return (
                <div
                  key={msg.id}
                  className="rounded-xl p-4 bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-500/40 shadow-sm"
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-amber-200/80 dark:border-amber-500/20">
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 rounded-md bg-amber-500 text-white flex items-center justify-center">
                        <ShieldAlert className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                        Campus Security Gate Desk — Visitor Arrival Notice
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      {msg.memo_reference_no && (
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40">
                          {msg.memo_reference_no}
                        </span>
                      )}
                      <span className="text-[11px] text-amber-800/70 dark:text-slate-400">
                        {formatTimestamp(msg.created_at)}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-900 dark:text-amber-50 font-medium leading-relaxed whitespace-pre-wrap">
                    {msg.content}
                  </p>
                  <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">
                    Logged by: <strong className="text-slate-800 dark:text-slate-200">{msg.sender_first_name} {msg.sender_last_name}</strong> ({msg.sender_designation})
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`group relative rounded-xl transition-all ${
                  isOfficial
                    ? 'p-4 bg-gradient-to-br from-amber-50/90 via-white to-indigo-50/40 dark:from-amber-950/25 dark:via-slate-900 dark:to-indigo-950/20 border-2 border-amber-400/80 dark:border-amber-500/50 shadow-sm'
                    : 'p-3 bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800/80'
                }`}
              >
                {/* Official Circular Seal Banner */}
                {isOfficial && (
                  <div className="flex items-center justify-between flex-wrap gap-2 pb-2.5 mb-2.5 border-b border-amber-200 dark:border-amber-500/30">
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 rounded bg-indigo-700 text-white flex items-center justify-center shadow-sm">
                        <Scroll className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-950 dark:text-amber-400">
                        Official University Administration Circular
                      </span>
                    </div>

                    <div className="flex items-center space-x-2">
                      {msg.memo_priority === 'URGENT' && (
                        <span className="text-[10px] uppercase font-extrabold px-2 py-0.5 rounded bg-rose-600 text-white">
                          Urgent
                        </span>
                      )}
                      {msg.memo_priority === 'HIGH' && (
                        <span className="text-[10px] uppercase font-extrabold px-2 py-0.5 rounded bg-amber-600 text-white">
                          High Priority
                        </span>
                      )}
                      {msg.memo_reference_no && (
                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-white dark:bg-slate-950 text-indigo-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40">
                          {msg.memo_reference_no}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Sender Info & Content */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start space-x-3 min-w-0 flex-1">
                    <img
                      src={msg.sender_avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                      alt=""
                      className="w-9 h-9 rounded-full object-cover flex-shrink-0 ring-2 ring-slate-200 dark:ring-slate-700"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-2 flex-wrap gap-y-0.5">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {msg.sender_first_name} {msg.sender_last_name}
                        </span>

                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-blue-400 border border-indigo-100 dark:border-slate-700">
                          {msg.sender_designation}
                        </span>

                        {msg.sender_department_code && (
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            [{msg.sender_department_code}]
                          </span>
                        )}

                        {msg.is_pinned && (
                          <span className="inline-flex items-center text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                            <Pin className="w-2.5 h-2.5 mr-0.5" /> Pinned
                          </span>
                        )}

                        <span className="text-[11px] text-slate-400">
                          {formatTimestamp(msg.created_at)}
                        </span>
                      </div>

                      {/* Message Content (safe text rendering, preserves multiline formatting) */}
                      <div
                        className={`mt-1.5 text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 leading-relaxed break-words whitespace-pre-wrap ${
                          isOfficial
                            ? 'font-serif text-slate-900 dark:text-amber-50/95 bg-white/80 dark:bg-slate-950/50 p-3.5 rounded-lg border border-amber-200/80 dark:border-amber-500/20'
                            : ''
                        }`}
                      >
                        {msg.content}
                      </div>

                      {/* File Attachments */}
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {msg.attachments.map((file) => (
                            <a
                              key={file.id}
                              href={file.file_url}
                              target="_blank"
                              rel="noreferrer"
                              download={file.file_name}
                              className="flex items-center space-x-2.5 p-2 rounded-lg bg-zinc-50 hover:bg-indigo-50/60 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 text-xs transition-all group/file max-w-xs"
                            >
                              <div className="w-8 h-8 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center flex-shrink-0">
                                {getFileIcon(file.mime_type, file.file_name)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate group-hover/file:text-indigo-700 dark:group-hover/file:text-blue-400">
                                  {file.file_name}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {formatFileSize(file.file_size)}
                                </div>
                              </div>
                              <Download className="w-3.5 h-3.5 text-slate-400 group-hover/file:text-indigo-700 dark:group-hover/file:text-white flex-shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}

                      {/* Emoji Reaction Pills */}
                      <div className="mt-2.5 flex items-center flex-wrap gap-1.5">
                        {msg.reactions && msg.reactions.map((rx) => (
                          <button
                            key={rx.emoji}
                            onClick={() => onToggleReaction(msg.id, rx.emoji)}
                            title={rx.reactors ? `Reacted by: ${rx.reactors}` : ''}
                            className={`flex items-center space-x-1 px-2 py-0.5 rounded-full text-xs transition-colors border ${
                              rx.user_reacted
                                ? 'bg-indigo-50 dark:bg-indigo-600/30 text-indigo-800 dark:text-indigo-200 border-indigo-300 dark:border-indigo-500/60 font-semibold'
                                : 'bg-zinc-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            <span>{rx.emoji}</span>
                            <span className="text-[11px] font-bold">{rx.count}</span>
                          </button>
                        ))}

                        {/* Add reaction trigger */}
                        <div className="relative">
                          <button
                            onClick={() => setActiveEmojiPickerMsgId(activeEmojiPickerMsgId === msg.id ? null : msg.id)}
                            className="p-1 rounded-full bg-zinc-50 hover:bg-slate-200/70 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors border border-slate-200 dark:border-slate-700"
                            title="Add reaction"
                          >
                            <Smile className="w-3.5 h-3.5" />
                          </button>

                          {activeEmojiPickerMsgId === msg.id && (
                            <div className="absolute left-0 bottom-full mb-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-1 flex items-center space-x-1 z-30">
                              {COMMON_EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  onClick={() => {
                                    onToggleReaction(msg.id, emoji);
                                    setActiveEmojiPickerMsgId(null);
                                  }}
                                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-sm transition-transform hover:scale-125"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Pin Action */}
                  {isChannel && (
                    <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                      <button
                        onClick={() => onTogglePin(msg.id)}
                        title={msg.is_pinned ? 'Unpin message' : 'Pin message to channel'}
                        className={`p-1.5 rounded-md transition-colors ${
                          msg.is_pinned
                            ? 'text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-500/20'
                            : 'text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
