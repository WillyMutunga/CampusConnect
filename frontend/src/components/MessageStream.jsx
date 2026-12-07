import React, { useRef, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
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
  History,
  ArrowLeft,
  Search,
  Reply,
  Pencil,
  Trash2,
  Check,
  CheckCheck,
  CheckCircle2,
  X,
  Forward,
  Mic
} from 'lucide-react';

const COMMON_EMOJIS = ['👍', '❤️', '😂', '🙏', '👏', '🔥', '✅', '🎉', '🎓', '📌', '💡', '👀'];

function isImageAttachment(mimeType = '', fileName = '') {
  if (mimeType.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif)$/i.test(fileName);
}

function isAudioAttachment(mimeType = '', fileName = '') {
  if (mimeType.startsWith('audio/')) return true;
  return /\.(webm|ogg|mp3|m4a|wav)$/i.test(fileName);
}

function getDateDividerLabel(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  const now = new Date();
  const todayStr = now.toDateString();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (d.toDateString() === todayStr) return 'Today';
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}

function renderFormattedText(text = '') {
  if (!text) return null;
  const parts = text.split(/(@[A-Za-z0-9_.-]+)/g);
  return parts.map((part, idx) => {
    if (/^@[A-Za-z0-9_.-]+$/.test(part)) {
      return (
        <span
          key={idx}
          className="px-1 py-0.5 rounded bg-indigo-100 dark:bg-indigo-500/25 text-indigo-800 dark:text-indigo-200 font-semibold"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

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
  onLeaveChannel,
  onBackToList,
  totalUnreadCount = 0,
  onOpenSearch,
  onReplyToMessage,
  onEditMessage,
  onDeleteMessage,
  onAcknowledgeMemo,
  onForwardMessage,
  typingUsers = []
}) {
  const { staff, token } = useAuth();
  const bottomRef = useRef(null);
  const prevLenRef = useRef(0);
  const [activeEmojiPickerMsgId, setActiveEmojiPickerMsgId] = useState(null);
  const [selectedMsgId, setSelectedMsgId] = useState(null);
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [lightboxImage, setLightboxImage] = useState(null);

  useEffect(() => {
    setSelectedMsgId(null);
    setActiveEmojiPickerMsgId(null);
    setEditingMsgId(null);
  }, [target?.id]);

  // Allow Esc to dismiss lightbox, inline edit, emoji picker, or mobile action bar before closing the conversation
  useEffect(() => {
    const onLocalEsc = (e) => {
      if (e.key !== 'Escape') return;
      if (lightboxImage) {
        e.preventDefault();
        setLightboxImage(null);
      } else if (editingMsgId) {
        e.preventDefault();
        setEditingMsgId(null);
        setEditDraft('');
      } else if (activeEmojiPickerMsgId) {
        e.preventDefault();
        setActiveEmojiPickerMsgId(null);
      } else if (selectedMsgId) {
        e.preventDefault();
        setSelectedMsgId(null);
      }
    };
    window.addEventListener('keydown', onLocalEsc, true);
    return () => window.removeEventListener('keydown', onLocalEsc, true);
  }, [lightboxImage, editingMsgId, activeEmojiPickerMsgId, selectedMsgId]);

  useEffect(() => {
    if (!loadingMore && messages.length > prevLenRef.current) {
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

  const startEdit = (msg) => {
    setEditingMsgId(msg.id);
    setEditDraft(msg.content || '');
  };

  const saveEdit = async (msgId) => {
    if (!editDraft.trim()) return;
    await onEditMessage?.(msgId, editDraft.trim());
    setEditingMsgId(null);
    setEditDraft('');
  };

  const getSecureFileUrl = (file, forceDownload = false) => {
    if (file?.download_url && token) {
      return `${file.download_url}?token=${encodeURIComponent(token)}${forceDownload ? '&download=1' : ''}`;
    }
    return file?.file_url || '#';
  };

  const isChannel = target?.type === 'channel';
  const channelData = isChannel ? target?.data : null;

  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-900 overflow-hidden">
      
      {/* Lightbox for inline images */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
        >
          <div className="w-full max-w-4xl flex items-center justify-between mb-3 text-white text-xs">
            <span className="font-semibold truncate">{lightboxImage.file_name}</span>
            <div className="flex items-center space-x-2">
              <a
                href={getSecureFileUrl(lightboxImage, true)}
                download={lightboxImage.file_name}
                onClick={(e) => e.stopPropagation()}
                className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 flex items-center space-x-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
              <button
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded bg-white/15 hover:bg-white/25"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <img
            src={getSecureFileUrl(lightboxImage, false)}
            alt={lightboxImage.file_name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-xl shadow-2xl object-contain"
          />
        </div>
      )}

      {/* 1. Channel / DM Header Bar */}
      {target && (
        <div className="h-12 sm:h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/95 px-2 sm:px-4 flex items-center justify-between flex-shrink-0 z-10 gap-1.5 sm:gap-2">
          <div className="flex items-center space-x-1.5 sm:space-x-3 min-w-0 flex-1">
            {/* Back / Close Conversation Button (Works on both Mobile & Desktop; shortcut: Esc) */}
            <button
              onClick={onBackToList}
              title="Close conversation (Esc)"
              className="relative flex items-center justify-center p-1.5 -ml-0.5 rounded-full hover:bg-slate-100 active:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex-shrink-0 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
              {totalUnreadCount > 0 && (
                <span className="lg:hidden absolute top-0 right-0 min-w-[15px] h-3.5 px-1 rounded-full bg-indigo-600 text-white text-[9px] font-bold flex items-center justify-center">
                  {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                </span>
              )}
            </button>

            <div
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                  onToggleRightPanel?.();
                }
              }}
              className="flex items-center space-x-2 sm:space-x-3 min-w-0 flex-1 cursor-pointer xl:cursor-default"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full sm:rounded-lg bg-indigo-50 dark:bg-slate-800 flex items-center justify-center border border-indigo-100 dark:border-slate-700 text-indigo-700 dark:text-blue-400 flex-shrink-0">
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
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full sm:rounded-lg object-cover"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center space-x-2">
                  <h2 className="text-[13px] sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                    {isChannel ? `#${channelData?.name}` : `${target?.data?.first_name} ${target?.data?.last_name}`}
                  </h2>
                  {isChannel && channelData?.type === 'CAMPUS_BROADCAST' && (
                    <span className="hidden sm:inline text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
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
                    <span className="hidden sm:inline text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {target?.data?.payroll_number}
                    </span>
                  )}
                </div>

                <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                  {isChannel
                    ? (channelData?.description || 'Tap for channel info & members')
                    : `${target?.data?.status || 'Online'} • ${target?.data?.office_room || target?.data?.designation || 'Campus Office'}`}
                </p>
              </div>
            </div>
          </div>

          {/* Header Action Controls */}
          <div className="flex items-center space-x-1 sm:space-x-2 flex-shrink-0">
            {/* Global Scoped Message Search */}
            <button
              onClick={onOpenSearch}
              title="Search messages & circulars (Ctrl+K)"
              className="p-1.5 rounded-lg sm:rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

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
                  className="hidden md:flex items-center space-x-1 px-2 py-1.5 rounded-md text-xs font-medium bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 transition-colors"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  <span>Leave</span>
                </button>
              )
            )}

            {isChannel && (
              <button
                onClick={onOpenPinnedDrawer}
                className={`flex items-center space-x-1 px-2 sm:px-2.5 py-1.5 rounded-lg sm:rounded-md text-xs font-semibold border transition-colors ${
                  pinnedCount > 0
                    ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pinned</span>
                <span>{pinnedCount > 0 ? `(${pinnedCount})` : ''}</span>
              </button>
            )}

            <button
              onClick={onToggleRightPanel}
              title={isRightPanelOpen ? 'Collapse Context Panel' : 'Expand Context Panel'}
              className="p-1.5 rounded-lg sm:rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors"
            >
              {isRightPanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* 2. Messages Stream */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3.5 bg-zinc-50/40 dark:bg-slate-900">
        
        {/* Cursor Pagination */}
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
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {target ? 'No Messages Yet' : 'Welcome to CampusConnect'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              {target
                ? 'Start the conversation below — attach documents, reply to messages, or publish official notices.'
                : 'Select a channel or direct message from the sidebar to begin.'}
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prevMsg = idx > 0 ? messages[idx - 1] : null;
            const curDay = msg.created_at ? new Date(msg.created_at).toDateString() : '';
            const prevDay = prevMsg?.created_at ? new Date(prevMsg.created_at).toDateString() : '';
            const showDateDivider = curDay && curDay !== prevDay;
            const dateDivider = showDateDivider ? (
              <div className="flex items-center justify-center my-2">
                <span className="px-3 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shadow-sm">
                  {getDateDividerLabel(msg.created_at)}
                </span>
              </div>
            ) : null;

            const isOfficial = Boolean(msg.is_official_memo);
            const isGateAlert = msg.message_type === 'GATE_ALERT';
            const isMine = msg.sender_id === staff?.id;
            const canDelete = isMine || staff?.user_role === 'SUPER_ADMIN' || channelData?.my_role === 'ADMIN';
            const isEditing = editingMsgId === msg.id;

            // System Visitor Notification Card (Gate Desk)
            if (isGateAlert) {
              return (
                <React.Fragment key={msg.id}>
                {dateDivider}
                <div
                  className="rounded-xl p-4 bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-500/40 shadow-sm"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2 pb-2 mb-2 border-b border-amber-200/80 dark:border-amber-500/20">
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 rounded-md bg-amber-500 text-white flex items-center justify-center">
                        <ShieldAlert className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                        Campus Security Gate Desk — Visitor Arrival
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
                </React.Fragment>
              );
            }

            const imageFiles = (msg.attachments || []).filter((f) => isImageAttachment(f.mime_type, f.file_name));
            const audioFiles = (msg.attachments || []).filter((f) => isAudioAttachment(f.mime_type, f.file_name));
            const docFiles = (msg.attachments || []).filter((f) => !isImageAttachment(f.mime_type, f.file_name) && !isAudioAttachment(f.mime_type, f.file_name));
            const isMobileSelected = selectedMsgId === msg.id;

            // Detect if this channel/committee message specifically mentions the logged-in user
            const lowerBody = (msg.content || '').toLowerCase();
            const myFirstTag = staff?.first_name ? `@${staff.first_name.toLowerCase()}` : '';
            const myPayTag = staff?.payroll_number ? `@${staff.payroll_number.toLowerCase()}` : '';
            const mentionsMe =
              isChannel &&
              !isMine &&
              (lowerBody.includes('@all') ||
                lowerBody.includes('@channel') ||
                (myFirstTag && lowerBody.includes(myFirstTag)) ||
                (myPayTag && lowerBody.includes(myPayTag)));

            const handleMessageTap = (e) => {
              if (e.target.closest('button, a, textarea, input, audio')) return;
              if (typeof window !== 'undefined' && window.innerWidth < 640) {
                setSelectedMsgId((prev) => (prev === msg.id ? null : msg.id));
              }
            };

            return (
              <React.Fragment key={msg.id}>
              {dateDivider}
              <div
                onClick={handleMessageTap}
                className={`group relative rounded-xl transition-all ${
                  isOfficial
                    ? 'p-3.5 sm:p-4 bg-gradient-to-br from-amber-50/90 via-white to-indigo-50/40 dark:from-amber-950/25 dark:via-slate-900 dark:to-indigo-950/20 border-2 border-amber-400/80 dark:border-amber-500/50 shadow-sm'
                    : isMobileSelected
                    ? 'p-3 bg-indigo-50/60 dark:bg-slate-800/80 border border-indigo-300 dark:border-indigo-700 shadow-sm'
                    : mentionsMe
                    ? 'p-3 bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-300 dark:border-indigo-500/50 border-l-4 border-l-indigo-600 shadow-sm'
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
                  <div className="flex items-start space-x-2.5 sm:space-x-3 min-w-0 flex-1">
                    <img
                      src={msg.sender_avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                      alt=""
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover flex-shrink-0 ring-2 ring-slate-200 dark:ring-slate-700"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-1.5 sm:space-x-2 flex-wrap gap-y-0.5">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {msg.sender_first_name} {msg.sender_last_name}
                        </span>

                        {msg.sender_designation && (
                          <span className="inline-block max-w-[140px] sm:max-w-none truncate text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-blue-400 border border-indigo-100 dark:border-slate-700">
                            {msg.sender_designation}
                          </span>
                        )}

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

                        {mentionsMe && (
                          <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                            @ Mentioned you
                          </span>
                        )}

                        <span className="text-[11px] text-slate-400">
                          {formatTimestamp(msg.created_at)}
                        </span>

                        {msg.is_edited && (
                          <span className="text-[10px] italic text-slate-400">(edited)</span>
                        )}

                        {/* DM Delivery / Read Receipt Ticks (WhatsApp style) */}
                        {!isChannel && isMine && (
                          <span
                            title={msg.is_read ? 'Read' : 'Delivered'}
                            className={`inline-flex items-center ${msg.is_read ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`}
                          >
                            {msg.is_read ? <CheckCheck className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                          </span>
                        )}
                      </div>

                      {/* Quoted Reply Reference */}
                      {msg.reply_to && (
                        <div className="mt-1.5 mb-1 pl-2.5 py-1 pr-2 rounded-md bg-slate-100/90 dark:bg-slate-800/80 border-l-2 border-indigo-600 text-[11px] text-slate-600 dark:text-slate-300">
                          <div className="font-bold text-indigo-700 dark:text-indigo-400 text-[10px]">
                            Replying to {msg.reply_to.sender_name}
                          </div>
                          <div className="truncate">{msg.reply_to.content}</div>
                        </div>
                      )}

                      {/* Inline Editor OR Message Text */}
                      {isEditing ? (
                        <div className="mt-1.5 space-y-2">
                          <textarea
                            rows={2}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            className="w-full bg-zinc-50 dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white p-2.5 sm:p-2 rounded-lg border border-indigo-500 focus:outline-none resize-none"
                          />
                          <div className="flex items-center space-x-2 text-xs sm:text-[11px]">
                            <button
                              onClick={() => saveEdit(msg.id)}
                              className="px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-md bg-indigo-700 hover:bg-indigo-800 text-white font-semibold"
                            >
                              Save Changes
                            </button>
                            <button
                              onClick={() => setEditingMsgId(null)}
                              className="px-3 sm:px-2.5 py-1.5 sm:py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`mt-1.5 text-[14px] sm:text-[13px] text-slate-800 dark:text-slate-200 leading-relaxed break-words whitespace-pre-wrap ${
                            isOfficial
                              ? 'font-serif text-slate-900 dark:text-amber-50/95 bg-white/80 dark:bg-slate-950/50 p-3 sm:p-3.5 rounded-lg border border-amber-200/80 dark:border-amber-500/20'
                              : ''
                          }`}
                        >
                          {renderFormattedText(msg.content)}
                        </div>
                      )}

                      {/* Inline Voice Notes / Audio Clips */}
                      {audioFiles.length > 0 && (
                        <div className="mt-2.5 space-y-1.5">
                          {audioFiles.map((aud) => (
                            <div
                              key={aud.id}
                              className="flex items-center space-x-2 p-2 rounded-xl bg-indigo-50/70 dark:bg-slate-800/80 border border-indigo-200/80 dark:border-slate-700 w-full max-w-full sm:max-w-sm"
                            >
                              <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center flex-shrink-0">
                                <Mic className="w-3.5 h-3.5" />
                              </div>
                              <audio
                                controls
                                preload="metadata"
                                src={getSecureFileUrl(aud, false)}
                                className="h-8 flex-1 min-w-0 max-w-full"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Inline Image Thumbnails */}
                      {imageFiles.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {imageFiles.map((img) => (
                            <button
                              key={img.id}
                              type="button"
                              onClick={() => setLightboxImage(img)}
                              className="group/img relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 max-w-full sm:max-w-xs hover:ring-2 hover:ring-indigo-500 transition-all"
                            >
                              <img
                                src={getSecureFileUrl(img, false)}
                                alt={img.file_name}
                                className="max-h-52 max-w-full object-cover bg-slate-100 dark:bg-slate-800"
                              />
                              <div className="absolute bottom-0 inset-x-0 bg-slate-950/60 text-white text-[10px] px-2 py-1 truncate opacity-0 group-hover/img:opacity-100 transition-opacity">
                                {img.file_name}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Document Attachments */}
                      {docFiles.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {docFiles.map((file) => (
                            <a
                              key={file.id}
                              href={getSecureFileUrl(file, true)}
                              target="_blank"
                              rel="noreferrer"
                              download={file.file_name}
                              className="flex items-center space-x-2.5 p-2 rounded-lg bg-zinc-50 hover:bg-indigo-50/60 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 text-xs transition-all group/file w-full max-w-full sm:w-auto sm:max-w-xs"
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

                      {/* Official Circular Read Acknowledgment Bar */}
                      {isOfficial && (
                        <div className="mt-3 pt-2.5 border-t border-amber-200/70 dark:border-amber-500/20 flex items-center justify-between flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={msg.acknowledgments?.user_acknowledged}
                            onClick={() => onAcknowledgeMemo?.(msg.id)}
                            className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors border ${
                              msg.acknowledgments?.user_acknowledged
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40 cursor-default'
                                : 'bg-indigo-700 hover:bg-indigo-800 text-white border-indigo-700 shadow-sm'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{msg.acknowledgments?.user_acknowledged ? 'Circular Acknowledged' : 'Acknowledge Receipt'}</span>
                          </button>

                          <span
                            title={msg.acknowledgments?.names ? `Acknowledged by: ${msg.acknowledgments.names}` : 'No acknowledgments yet'}
                            className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
                          >
                            {msg.acknowledgments?.count || 0} staff acknowledged
                            {msg.acknowledgments?.names ? ` (${msg.acknowledgments.names})` : ''}
                          </span>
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
                            <div className="absolute left-0 bottom-full mb-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-1 flex flex-wrap sm:flex-nowrap items-center gap-0.5 sm:space-x-1 w-[240px] sm:w-auto z-30">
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

                  {/* Desktop Message Hover Actions (Hidden on mobile so message text gets 100% width) */}
                  <div className="hidden sm:flex items-center space-x-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                    <button
                      onClick={() => onReplyToMessage?.(msg)}
                      title="Reply to message"
                      className="p-1.5 rounded-md text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => onForwardMessage?.(msg)}
                      title="Forward message"
                      className="p-1.5 rounded-md text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Forward className="w-3.5 h-3.5" />
                    </button>

                    {isMine && !isEditing && (
                      <button
                        onClick={() => startEdit(msg)}
                        title="Edit message"
                        className="p-1.5 rounded-md text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {canDelete && (
                      <button
                        onClick={() => {
                          if (window.confirm('Delete this message permanently?')) {
                            onDeleteMessage?.(msg.id);
                          }
                        }}
                        title="Delete message"
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {isChannel && (
                      <button
                        onClick={() => onTogglePin(msg.id)}
                        title={msg.is_pinned ? 'Unpin message' : 'Pin message'}
                        className={`p-1.5 rounded-md transition-colors ${
                          msg.is_pinned
                            ? 'text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-500/20'
                            : 'text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Mobile Tap-to-Reveal Action Strip (Clean wrapping horizontal bar below message) */}
                {isMobileSelected && !isEditing && (
                  <div className="sm:hidden mt-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-around gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onReplyToMessage?.(msg);
                        setSelectedMsgId(null);
                      }}
                      className="flex-1 flex items-center justify-center space-x-1 py-1.5 px-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <Reply className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Reply</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onForwardMessage?.(msg);
                        setSelectedMsgId(null);
                      }}
                      className="flex-1 flex items-center justify-center space-x-1 py-1.5 px-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <Forward className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Forward</span>
                    </button>

                    {isMine && (
                      <button
                        type="button"
                        onClick={() => {
                          startEdit(msg);
                          setSelectedMsgId(null);
                        }}
                        className="flex-1 flex items-center justify-center space-x-1 py-1.5 px-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <Pencil className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>Edit</span>
                      </button>
                    )}

                    {isChannel && (
                      <button
                        type="button"
                        onClick={() => {
                          onTogglePin(msg.id);
                          setSelectedMsgId(null);
                        }}
                        className={`flex-1 flex items-center justify-center space-x-1 py-1.5 px-2 rounded-lg text-xs font-semibold border ${
                          msg.is_pinned
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                        <span>{msg.is_pinned ? 'Unpin' : 'Pin'}</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMsgId(null);
                          if (window.confirm('Delete this message permanently?')) {
                            onDeleteMessage?.(msg.id);
                          }
                        }}
                        className="flex-1 flex items-center justify-center space-x-1 py-1.5 px-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
              </React.Fragment>
            );
          })
        )}

        {/* Live Typing Indicator Strip */}
        {typingUsers.length > 0 && (
          <div className="flex items-center space-x-2 px-2 py-1 text-xs text-indigo-700 dark:text-indigo-400 font-medium animate-pulse">
            <span className="inline-flex space-x-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 opacity-75" />
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 opacity-50" />
            </span>
            <span>
              {typingUsers.length === 1
                ? `${typingUsers[0]} is typing...`
                : `${typingUsers.slice(0, 2).join(', ')} are typing...`}
            </span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
