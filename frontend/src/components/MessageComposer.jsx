import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Send, 
  Paperclip, 
  Scroll, 
  X, 
  FileText, 
  Lock,
  AlertCircle,
  Reply,
  Mic,
  Square,
  Smile,
  AtSign,
  Plus
} from 'lucide-react';

const EMOJI_CATEGORIES = {
  'Smileys': ['😀','😃','😄','😁','😅','😂','🤣','😊','😇','🙂','😉','😍','🥰','😘','😋','😎','🤩','🥳','🤔','🤨','😐','🙄','😮','😢','😭','😤','😡','🤯','😴','🤒','🙏','🤝'],
  'Gestures': ['👍','👎','👏','🙌','👐','🤲','✊','👊','✌️','🤞','👌','🤌','👋','🤙','💪','✍️','🫶','❤️','🧡','💛','💚','💙','💜','💯','🔥','✨','🎉','🎊','⭐','🌟','⚡','💡'],
  'Campus': ['🎓','📚','📖','📝','✏️','🖊️','📌','📎','📂','📅','📆','⏰','🏛️','🏫','🔬','💻','🖥️','📊','📈','✅','❌','⚠️','📢','🔔','📞','📧','☕','🏆','🥇','🎯','🚀','🌍']
};

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'png', 'jpg', 'jpeg', 'webp', 'webm', 'ogg', 'mp3', 'm4a', 'wav'];

export default function MessageComposer({
  onSendMessage,
  disabled = false,
  readOnly = false,
  channelType,
  isChannel = true,
  replyingTo = null,
  onCancelReply,
  mentionableStaff = [],
  onTyping
}) {
  const { staff, permissions } = useAuth();
  const [content, setContent] = useState('');
  const [isOfficialMemo, setIsOfficialMemo] = useState(false);
  const [memoRefNo, setMemoRefNo] = useState('');
  const [memoPriority, setMemoPriority] = useState('NORMAL');
  const [attachments, setAttachments] = useState([]);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef(null);
  const mobileTextareaRef = useRef(null);
  const lastTypingEmitRef = useRef(0);

  // Emoji, Mention & Mobile Tools state
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showMobileTools, setShowMobileTools] = useState(false);
  const [emojiCategory, setEmojiCategory] = useState('Smileys');
  const [mentionIndex, setMentionIndex] = useState(0);
  const desktopTextareaRef = useRef(null);

  // Voice Note Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const cancelRecordingRef = useRef(false);

  const canPostOfficial = permissions?.can_post_official_memo && isChannel;

  // Detect @mention query at end of content (in channels & committees)
  const mentionMatch = isChannel ? content.match(/(?:^|\s)@([A-Za-z0-9_.-]{0,24})$/) : null;
  const mentionQuery = mentionMatch ? mentionMatch[1].toLowerCase() : null;
  const mentionSuggestions = mentionQuery !== null
    ? [
        ...('all'.startsWith(mentionQuery) ? [{ id: 'all', tag: 'all', label: 'Everyone in channel', sub: 'Notify all committee/channel members', avatar: null }] : []),
        ...mentionableStaff
          .filter((s) => s.id !== staff?.id)
          .filter(
            (s) =>
              `${s.first_name} ${s.last_name}`.toLowerCase().includes(mentionQuery) ||
              (s.payroll_number || '').toLowerCase().includes(mentionQuery)
          )
          .slice(0, 8)
          .map((s) => ({
            id: s.id,
            tag: s.first_name,
            label: `${s.first_name} ${s.last_name}`,
            sub: s.designation || s.department_code || '',
            avatar: s.avatar_url || null
          }))
      ]
    : [];

  useEffect(() => {
    setMentionIndex(0);
  }, [mentionQuery]);

  const handleInsertMention = (tag) => {
    setContent((prev) => prev.replace(/@([A-Za-z0-9_.-]{0,24})$/, `@${tag} `));
    setTimeout(() => {
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        mobileTextareaRef.current?.focus();
      } else {
        desktopTextareaRef.current?.focus();
      }
    }, 10);
  };

  const handleTriggerMentionButton = () => {
    setShowEmojiPicker(false);
    setContent((prev) => {
      if (/(?:^|\s)@$/.test(prev)) return prev;
      return prev.length === 0 || /\s$/.test(prev) ? `${prev}@` : `${prev} @`;
    });
    setTimeout(() => {
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        mobileTextareaRef.current?.focus();
      } else {
        desktopTextareaRef.current?.focus();
      }
    }, 10);
  };

  const handleContentChange = (val) => {
    setContent(val);
    const now = Date.now();
    if (onTyping && val.trim() && now - lastTypingEmitRef.current > 3000) {
      lastTypingEmitRef.current = now;
      onTyping();
    }
  };

  const startVoiceRecording = async () => {
    setUploadError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setUploadError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : 'audio/ogg';
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(recordTimerRef.current);
        setIsRecording(false);
        setRecordSeconds(0);
        if (cancelRecordingRef.current || audioChunksRef.current.length === 0) return;

        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onload = () => {
          const base64Data = String(reader.result || '').split(',')[1];
          if (!base64Data) return;
          onSendMessage({
            content: '🎙️ Voice note',
            reply_to_id: replyingTo?.id || null,
            is_official_memo: false,
            attachments: [
              {
                file_name: `voice_note_${Date.now()}.${ext}`,
                file_size: blob.size,
                mime_type: mimeType,
                base64_data: base64Data
              }
            ]
          });
          if (onCancelReply) onCancelReply();
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setUploadError('Microphone permission denied. Please allow microphone access to send voice notes.');
    }
  };

  const stopVoiceRecording = (cancel = false) => {
    cancelRecordingRef.current = cancel;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const formatDuration = (secs) => {
    const m = Math.floor(secs / 60);
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  // Auto-grow compact mobile textarea smoothly up to 112px
  useEffect(() => {
    const el = mobileTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 112) + 'px';
  }, [content]);

  if (readOnly) {
    return (
      <div className="border-t border-slate-200 dark:border-slate-800 bg-zinc-50 dark:bg-slate-950 px-3 sm:px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3.5">
        <div className="flex items-center justify-center space-x-2 text-xs text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-2.5 px-3">
          <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
          <span>
            <strong>Read-Only Official Broadcast Channel:</strong> Only Deans, Heads of Department, and the Academic Registrar may publish notices here.
          </span>
        </div>
      </div>
    );
  }

  const handleToggleOfficial = () => {
    const nextState = !isOfficialMemo;
    setIsOfficialMemo(nextState);
    if (nextState && !memoRefNo) {
      const deptCode = staff?.department_code || 'UNIV';
      const year = new Date().getFullYear();
      const rand = Math.floor(100 + Math.random() * 900);
      setMemoRefNo(`REF: ${deptCode}/SEN/${year}/CIR-${rand}`);
    }
  };

  const handleFileChange = (e) => {
    setUploadError('');
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (attachments.length + files.length > 5) {
      setUploadError('You can attach at most 5 files per message.');
      e.target.value = '';
      return;
    }

    files.forEach((file) => {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!ALLOWED_EXTS.includes(ext)) {
        setUploadError(`Unsupported file format (.${ext}). Allowed: PDF, DOCX, XLSX, PPTX, CSV, TXT, PNG, JPG.`);
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setUploadError(`"${file.name}" exceeds the 10 MB upload limit.`);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const base64Data = reader.result.split(',')[1];
        setAttachments((prev) => [
          ...prev,
          {
            file_name: file.name,
            file_size: file.size,
            mime_type: file.type || 'application/octet-stream',
            base64_data: base64Data,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });

    e.target.value = '';
  };

  const removeAttachment = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (!content.trim() && attachments.length === 0) return;

    onSendMessage({
      content: content.trim(),
      reply_to_id: replyingTo?.id || null,
      is_official_memo: isChannel ? isOfficialMemo : false,
      memo_reference_no: isChannel && isOfficialMemo ? memoRefNo : null,
      memo_priority: isChannel && isOfficialMemo ? memoPriority : 'NORMAL',
      attachments,
    });

    setContent('');
    setIsOfficialMemo(false);
    setMemoRefNo('');
    setMemoPriority('NORMAL');
    setAttachments([]);
    setUploadError('');
    setShowEmojiPicker(false);
    if (onCancelReply) onCancelReply();
  };

  const handleKeyDown = (e) => {
    // Keyboard navigation when @mention dropdown is open
    if (mentionSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((i) => (i + 1) % mentionSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((i) => (i - 1 + mentionSuggestions.length) % mentionSuggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = mentionSuggestions[mentionIndex] || mentionSuggestions[0];
        if (chosen) handleInsertMention(chosen.tag);
        return;
      }
    }

    // On desktop, Enter sends (Shift+Enter adds newline). On mobile keyboards, Enter adds newline and users tap Send.
    if (e.key === 'Enter' && !e.shiftKey && typeof window !== 'undefined' && window.innerWidth >= 640) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const isSendDisabled = (!content.trim() && attachments.length === 0) || disabled;

  return (
    <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2.5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3 flex-shrink-0">
      
      {/* Hidden Shared File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp"
        multiple
        className="hidden"
      />

      {/* Reply Quote Preview Banner */}
      {replyingTo && (
        <div className="mb-2 px-3 py-2 rounded-lg bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-700/60 flex items-center justify-between text-xs gap-2">
          <div className="flex items-start space-x-2 min-w-0">
            <Reply className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-indigo-800 dark:text-indigo-300 text-[11px]">
                Replying to {replyingTo.sender_first_name} {replyingTo.sender_last_name}
              </div>
              <div className="text-slate-600 dark:text-slate-300 truncate">{replyingTo.content}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="p-1.5 sm:p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white flex-shrink-0"
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
      )}

      {/* Upload Error Alert */}
      {uploadError && (
        <div className="mb-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button onClick={() => setUploadError('')} className="p-0.5 hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. Official Memo Configuration Bar */}
      {isOfficialMemo && isChannel && (
        <div className="mb-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-amber-900 dark:text-amber-300 font-bold">
              <Scroll className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <span>Official Circular Mode</span>
            </div>
            <button
              type="button"
              onClick={handleToggleOfficial}
              className="sm:hidden p-1 text-amber-700 dark:text-amber-300"
              title="Exit Official Circular Mode"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="text"
              value={memoRefNo}
              onChange={(e) => setMemoRefNo(e.target.value)}
              placeholder="REF: UNIV/SEN/2026/CIR-..."
              className="flex-1 sm:flex-none bg-white dark:bg-slate-900 text-slate-900 dark:text-amber-200 font-mono text-base sm:text-[11px] px-2.5 sm:px-2 py-1.5 sm:py-1 rounded border border-amber-300 dark:border-amber-500/40 focus:outline-none focus:border-indigo-600"
            />
            <select
              value={memoPriority}
              onChange={(e) => setMemoPriority(e.target.value)}
              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-base sm:text-[11px] px-2 py-1.5 sm:py-1 rounded border border-slate-300 dark:border-slate-700 focus:outline-none"
            >
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High Priority</option>
              <option value="URGENT">Urgent Notice</option>
            </select>
          </div>
        </div>
      )}

      {/* 2. Attachment Chips Preview */}
      {attachments.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {attachments.map((att, idx) => (
            <div
              key={idx}
              className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full sm:rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 max-w-[220px]"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-blue-400 flex-shrink-0" />
              <span className="truncate font-medium">{att.file_name}</span>
              <button
                type="button"
                onClick={() => removeAttachment(idx)}
                className="text-slate-400 hover:text-rose-600 dark:hover:text-white flex-shrink-0"
              >
                <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Emoji Picker Popover */}
      {showEmojiPicker && (
        <div className="mb-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between px-2.5 py-1.5 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center space-x-1">
              {Object.keys(EMOJI_CATEGORIES).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEmojiCategory(cat)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    emojiCategory === cat
                      ? 'bg-indigo-100 dark:bg-indigo-600/30 text-indigo-800 dark:text-indigo-200'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowEmojiPicker(false)}
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="p-2 grid grid-cols-8 sm:grid-cols-10 gap-1 max-h-44 overflow-y-auto">
            {EMOJI_CATEGORIES[emojiCategory].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleContentChange(content + emoji)}
                className="p-1.5 text-lg sm:text-base rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-110 transition-transform flex items-center justify-center"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* @Mention Autocomplete Popover */}
      {mentionSuggestions.length > 0 && (
        <div className="mb-2 p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-xl max-h-52 overflow-y-auto space-y-0.5">
          <div className="px-2 py-1 text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 flex items-center justify-between">
            <span>Mention a Colleague</span>
            <span className="hidden sm:inline text-slate-400 font-normal">↑↓ to select • Enter to insert</span>
          </div>
          {mentionSuggestions.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleInsertMention(m.tag)}
              className={`w-full text-left px-2.5 py-2 sm:py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                idx === mentionIndex
                  ? 'bg-indigo-50 dark:bg-indigo-600/30 text-indigo-900 dark:text-white'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center space-x-2 min-w-0">
                {m.avatar ? (
                  <img src={m.avatar} alt="" className="w-6 h-6 rounded-full object-cover flex-shrink-0" />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-500/30 text-indigo-700 dark:text-indigo-300 flex items-center justify-center flex-shrink-0">
                    <AtSign className="w-3.5 h-3.5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">{m.label}</div>
                  {m.sub && <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{m.sub}</div>}
                </div>
              </div>
              <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-300 flex-shrink-0">
                @{m.tag}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Voice Note Recording Banner */}
      {isRecording && (
        <div className="mb-2 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/40 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2 text-rose-700 dark:text-rose-300 font-bold">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
            <span>Recording Voice Note... {formatDuration(recordSeconds)}</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <button
              type="button"
              onClick={() => stopVoiceRecording(true)}
              className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => stopVoiceRecording(false)}
              className="flex items-center space-x-1 px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Send Voice</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Expanded Quick-Tools Bar (Attach, @Mention, Official Circular — full labels, zero crowding!) */}
      {showMobileTools && (
        <div className="sm:hidden mb-2 p-2 rounded-xl bg-zinc-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center flex-wrap gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => { setShowMobileTools(false); fileInputRef.current?.click(); }}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
          >
            <Paperclip className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Attach File</span>
          </button>
          {isChannel && (
            <button
              type="button"
              onClick={() => { setShowMobileTools(false); handleTriggerMentionButton(); }}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
            >
              <AtSign className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Mention Colleague</span>
            </button>
          )}
          {canPostOfficial && (
            <button
              type="button"
              onClick={() => { setShowMobileTools(false); handleToggleOfficial(); }}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border font-semibold ${
                isOfficialMemo
                  ? 'bg-amber-500 text-white border-amber-600'
                  : 'bg-amber-50 dark:bg-slate-800 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
              }`}
            >
              <Scroll className="w-3.5 h-3.5" />
              <span>{isOfficialMemo ? 'Exit Circular' : 'Official Circular'}</span>
            </button>
          )}
        </div>
      )}

      {/* 3A. Mobile Compact Single-Row WhatsApp-style Composer (< sm) */}
      <form onSubmit={handleSubmit} className="flex sm:hidden items-end gap-1.5">
        <button
          type="button"
          onClick={() => { setShowEmojiPicker(false); setShowMobileTools((v) => !v); }}
          className={`w-10 h-10 rounded-full border flex items-center justify-center flex-shrink-0 transition-all ${
            showMobileTools
              ? 'bg-indigo-600 text-white border-indigo-600 rotate-45'
              : 'bg-slate-100 active:bg-slate-200 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
          }`}
          title="Attach file, @mention, or official circular"
        >
          <Plus className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => { setShowMobileTools(false); setShowEmojiPicker((v) => !v); }}
          className={`w-10 h-10 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${
            showEmojiPicker
              ? 'bg-indigo-100 dark:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-500/40'
              : 'bg-slate-100 active:bg-slate-200 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
          }`}
          title="Insert emoji"
        >
          <Smile className="w-5 h-5" />
        </button>

        <textarea
          ref={mobileTextareaRef}
          rows={1}
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          disabled={disabled || isRecording}
          placeholder={
            isOfficialMemo
              ? 'Draft official circular...'
              : isChannel
              ? 'Message channel (@ to mention)...'
              : 'Message...'
          }
          className={`flex-1 bg-zinc-100 dark:bg-slate-900 text-base leading-5 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 py-2.5 px-3.5 rounded-2xl border focus:outline-none resize-none max-h-28 overflow-y-auto transition-colors ${
            isOfficialMemo
              ? 'border-amber-400 dark:border-amber-500/60 bg-amber-50/40 dark:bg-slate-900 font-serif'
              : 'border-slate-200 dark:border-slate-800 focus:border-indigo-600'
          }`}
        />

        {isSendDisabled && !isRecording ? (
          <button
            type="button"
            disabled={disabled}
            onClick={startVoiceRecording}
            title="Record voice note"
            className="w-10 h-10 rounded-full bg-indigo-50 active:bg-indigo-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-slate-700 flex items-center justify-center flex-shrink-0"
          >
            <Mic className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={isSendDisabled}
            title={isOfficialMemo ? 'Publish Circular' : 'Send message'}
            className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
              isSendDisabled
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                : isOfficialMemo
                ? 'bg-amber-600 active:bg-amber-700 text-white shadow-sm'
                : 'bg-indigo-700 active:bg-indigo-800 text-white shadow-sm'
            }`}
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </form>

      {/* 3B. Desktop Full Multiline Composer (sm+) */}
      <form onSubmit={handleSubmit} className="hidden sm:flex flex-col space-y-2">
        <textarea
          ref={desktopTextareaRef}
          rows={isOfficialMemo ? 3 : 2}
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled || isRecording}
          placeholder={
            isOfficialMemo
              ? "Draft official campus circular or administrative memorandum... (Supports multiline; Press Enter to broadcast)"
              : isChannel
              ? "Message faculty colleagues, type @ to mention someone, or attach documents... (Shift+Enter for newline)"
              : "Write a direct message..."
          }
          className={`w-full bg-zinc-50 dark:bg-slate-900 text-[13px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 p-2.5 rounded-lg border focus:outline-none resize-none transition-colors ${
            isOfficialMemo
              ? 'border-amber-400 dark:border-amber-500/50 focus:border-amber-600 font-serif bg-amber-50/30 dark:bg-slate-900'
              : 'border-slate-200 dark:border-slate-800 focus:border-indigo-600 dark:focus:border-blue-500'
          }`}
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setShowEmojiPicker((v) => !v)}
              className={`p-1.5 rounded-md border transition-colors ${
                showEmojiPicker
                  ? 'bg-indigo-100 dark:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-500/40'
                  : 'bg-zinc-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-white border-slate-200 dark:border-slate-800'
              }`}
              title="Insert emoji"
            >
              <Smile className="w-4 h-4" />
            </button>

            {isChannel && (
              <button
                type="button"
                onClick={handleTriggerMentionButton}
                className={`p-1.5 rounded-md border transition-colors ${
                  mentionSuggestions.length > 0
                    ? 'bg-indigo-100 dark:bg-indigo-600/30 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-500/40'
                    : 'bg-zinc-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-white border-slate-200 dark:border-slate-800'
                }`}
                title="Mention a colleague in this channel (@)"
              >
                <AtSign className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 rounded-md bg-zinc-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-white transition-colors border border-slate-200 dark:border-slate-800"
              title="Attach PDF, Word, Excel, or image (max 10MB)"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => (isRecording ? stopVoiceRecording(false) : startVoiceRecording())}
              className={`p-1.5 rounded-md border transition-colors ${
                isRecording
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-zinc-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-white border-slate-200 dark:border-slate-800'
              }`}
              title={isRecording ? 'Stop & send voice note' : 'Record voice note'}
            >
              {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
            </button>

            {canPostOfficial && (
              <button
                type="button"
                onClick={handleToggleOfficial}
                className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-all ${
                  isOfficialMemo
                    ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                    : 'bg-amber-50 hover:bg-amber-100 dark:bg-slate-900 dark:hover:bg-amber-950/30 text-amber-800 dark:text-amber-400 border-amber-300 dark:border-amber-500/30'
                }`}
              >
                <Scroll className="w-3.5 h-3.5" />
                <span>Broadcast as Official Circular</span>
              </button>
            )}
          </div>

          <div className="flex items-center space-x-2">
            <span className="text-[10px] text-slate-400">
              Enter ↵ to send
            </span>
            <button
              type="submit"
              disabled={isSendDisabled}
              className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                isSendDisabled
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  : isOfficialMemo
                  ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm'
                  : 'bg-indigo-700 hover:bg-indigo-800 text-white shadow-sm'
              }`}
            >
              <span>{isOfficialMemo ? 'Publish Circular' : 'Send'}</span>
              <Send className="w-3 h-3" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
