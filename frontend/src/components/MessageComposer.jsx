import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Send, 
  Paperclip, 
  Scroll, 
  X, 
  FileText, 
  Lock,
  AlertCircle,
  Reply
} from 'lucide-react';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'png', 'jpg', 'jpeg', 'webp'];

export default function MessageComposer({
  onSendMessage,
  disabled = false,
  readOnly = false,
  channelType,
  isChannel = true,
  replyingTo = null,
  onCancelReply
}) {
  const { staff, permissions } = useAuth();
  const [content, setContent] = useState('');
  const [isOfficialMemo, setIsOfficialMemo] = useState(false);
  const [memoRefNo, setMemoRefNo] = useState('');
  const [memoPriority, setMemoPriority] = useState('NORMAL');
  const [attachments, setAttachments] = useState([]);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef(null);

  const canPostOfficial = permissions?.can_post_official_memo && isChannel;

  if (readOnly) {
    return (
      <div className="border-t border-slate-200 dark:border-slate-800 bg-zinc-50 dark:bg-slate-950 px-4 py-3.5">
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
    if (onCancelReply) onCancelReply();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3">
      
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
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white flex-shrink-0"
          >
            <X className="w-3.5 h-3.5" />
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
        <div className="mb-2.5 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 flex items-center justify-between flex-wrap gap-2 text-xs">
          <div className="flex items-center space-x-2 text-amber-900 dark:text-amber-300 font-bold">
            <Scroll className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Publishing Official University / Departmental Circular</span>
          </div>

          <div className="flex items-center space-x-2 flex-wrap">
            <div className="flex items-center space-x-1">
              <span className="text-slate-600 dark:text-slate-400 text-[11px] font-medium">Ref:</span>
              <input
                type="text"
                value={memoRefNo}
                onChange={(e) => setMemoRefNo(e.target.value)}
                placeholder="REF: UNIV/SEN/2026/CIR-..."
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-amber-200 font-mono text-[11px] px-2 py-1 rounded border border-amber-300 dark:border-amber-500/40 focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div className="flex items-center space-x-1">
              <span className="text-slate-600 dark:text-slate-400 text-[11px] font-medium">Priority:</span>
              <select
                value={memoPriority}
                onChange={(e) => setMemoPriority(e.target.value)}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[11px] px-2 py-1 rounded border border-slate-300 dark:border-slate-700 focus:outline-none"
              >
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High Priority</option>
                <option value="URGENT">Urgent Senate Notice</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* 2. Attachment Chips Preview */}
      {attachments.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {attachments.map((att, idx) => (
            <div
              key={idx}
              className="flex items-center space-x-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-blue-400" />
              <span className="truncate max-w-xs font-medium">{att.file_name}</span>
              <button
                type="button"
                onClick={() => removeAttachment(idx)}
                className="text-slate-400 hover:text-rose-600 dark:hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 3. Text Input & Actions Form */}
      <form onSubmit={handleSubmit} className="flex flex-col space-y-2">
        <textarea
          rows={isOfficialMemo ? 3 : 2}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={
            isOfficialMemo
              ? "Draft official campus circular or administrative memorandum... (Supports multiline; Press Enter to broadcast)"
              : isChannel
              ? "Message faculty colleagues or attach departmental documents... (Shift+Enter for newline)"
              : "Write a direct message..."
          }
          className={`w-full bg-zinc-50 dark:bg-slate-900 text-xs sm:text-[13px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 p-2.5 rounded-lg border focus:outline-none resize-none transition-colors ${
            isOfficialMemo
              ? 'border-amber-400 dark:border-amber-500/50 focus:border-amber-600 font-serif bg-amber-50/30 dark:bg-slate-900'
              : 'border-slate-200 dark:border-slate-800 focus:border-indigo-600 dark:focus:border-blue-500'
          }`}
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            
            {/* File Attachment Trigger */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp"
              multiple
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 rounded-md bg-zinc-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-white transition-colors border border-slate-200 dark:border-slate-800"
              title="Attach PDF, Word, Excel, or image (max 10MB)"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            {/* Official Circular Toggle (Deans, HODs, Registrar, SuperAdmin only) */}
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

          {/* Send Button */}
          <div className="flex items-center space-x-2">
            <span className="text-[10px] text-slate-400 hidden sm:inline">
              Enter ↵ to send
            </span>
            <button
              type="submit"
              disabled={(!content.trim() && attachments.length === 0) || disabled}
              className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                (!content.trim() && attachments.length === 0) || disabled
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
