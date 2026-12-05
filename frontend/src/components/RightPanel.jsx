import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api';
import { 
  Building2, 
  Phone, 
  MapPin, 
  Clock, 
  BookOpen, 
  FileText, 
  ShieldAlert, 
  Download, 
  Plus,
  LogOut as CheckoutIcon,
  MessageSquare,
  UserPlus,
  X,
  Search,
  Pencil,
  Trash2
} from 'lucide-react';

export default function RightPanel({
  target,
  gateAlerts = [],
  onOpenGateModal,
  onCheckoutVisitor,
  onSelectStaff,
  onAddChannelMembers,
  onRemoveChannelMember,
  onUpdateChannel,
  onDeleteChannel,
  staffDirectory = [],
  channelMembers = [],
  filesRefreshKey = 0,
  onClose
}) {
  const { staff, token, permissions } = useAuth();
  const [channelFiles, setChannelFiles] = useState([]);
  const [activeTab, setActiveTab] = useState('context'); // 'context' | 'alerts' | 'files'
  const [checkingOutId, setCheckingOutId] = useState(null);
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [addingMemberId, setAddingMemberId] = useState(null);
  const [isEditingChannel, setIsEditingChannel] = useState(false);
  const [editChanName, setEditChanName] = useState('');
  const [editChanDesc, setEditChanDesc] = useState('');
  const [savingChan, setSavingChan] = useState(false);

  const isChannel = target?.type === 'channel';
  const isSecurityDesk = permissions?.is_security_desk;

  const myChannelMember = channelMembers.find((m) => m.id === staff?.id);
  const canManageMembers =
    isChannel &&
    (['ADMIN', 'MODERATOR'].includes(myChannelMember?.role) ||
      ['SUPER_ADMIN', 'DEAN', 'HOD'].includes(staff?.user_role) ||
      target?.data?.created_by === staff?.id);

  const enrolledIds = new Set(channelMembers.map((m) => m.id));
  const addableStaff = staffDirectory.filter((s) => {
    if (enrolledIds.has(s.id)) return false;
    if (!memberSearch.trim()) return true;
    const q = memberSearch.toLowerCase();
    return (
      `${s.first_name} ${s.last_name}`.toLowerCase().includes(q) ||
      (s.department_code && s.department_code.toLowerCase().includes(q)) ||
      (s.designation && s.designation.toLowerCase().includes(q))
    );
  });

  // Reset inline picker & edit mode when switching channels
  useEffect(() => {
    setShowAddMembers(false);
    setMemberSearch('');
    setIsEditingChannel(false);
  }, [target?.id]);

  // Reset to context tab if switching from channel to DM while on 'files'
  useEffect(() => {
    if (!isChannel && activeTab === 'files') {
      setActiveTab('context');
    }
  }, [isChannel, activeTab]);

  // Fetch shared files for active channel
  useEffect(() => {
    if (isChannel && target?.id) {
      apiClient.get(`/channels/${target.id}/files`)
        .then((res) => {
          if (res.data?.success) {
            setChannelFiles(res.data.files || []);
          }
        })
        .catch(() => setChannelFiles([]));
    }
  }, [isChannel, target?.id, filesRefreshKey]);

  const activeStaffContext = isChannel ? null : target?.data;
  const activeVisitorsCount = gateAlerts.filter((a) => a.status === 'CHECKED_IN').length;

  const handleCheckout = async (alertId) => {
    if (!onCheckoutVisitor) return;
    setCheckingOutId(alertId);
    try {
      await onCheckoutVisitor(alertId);
    } finally {
      setCheckingOutId(null);
    }
  };

  return (
    <aside className="w-full sm:w-80 sm:border-l border-slate-200 dark:border-slate-800 bg-zinc-50 dark:bg-slate-950 flex flex-col h-full overflow-hidden text-slate-700 dark:text-slate-300 flex-shrink-0">
      
      {/* 1. Header Tabs + Mobile/Tablet Close Button */}
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-2 sm:p-1.5 gap-1">
        <button
          onClick={() => setActiveTab('context')}
          className={`flex-1 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors ${
            activeTab === 'context'
              ? 'bg-indigo-50 dark:bg-slate-800 text-indigo-800 dark:text-white border border-indigo-200/80 dark:border-slate-700'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          {isChannel ? 'Overview' : 'Profile'}
        </button>
        <button
          onClick={() => setActiveTab('alerts')}
          className={`flex-1 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors relative ${
            activeTab === 'alerts'
              ? 'bg-indigo-50 dark:bg-slate-800 text-indigo-800 dark:text-white border border-indigo-200/80 dark:border-slate-700'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          Gate Log
          {activeVisitorsCount > 0 && (
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30">
              {activeVisitorsCount}
            </span>
          )}
        </button>
        {isChannel && (
          <button
            onClick={() => setActiveTab('files')}
            className={`flex-1 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'files'
                ? 'bg-indigo-50 dark:bg-slate-800 text-indigo-800 dark:text-white border border-indigo-200/80 dark:border-slate-700'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Files ({channelFiles.length})
          </button>
        )}
        {onClose && (
          <button
            onClick={onClose}
            title="Close details panel"
            className="xl:hidden p-2 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 2. Tab Contents */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        
        {/* TAB 1: Profile / Channel Overview */}
        {activeTab === 'context' && (
          <>
            {isChannel ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center space-x-2 text-indigo-700 dark:text-blue-400">
                      <Building2 className="w-4 h-4" />
                      <span className="text-[11px] uppercase font-bold tracking-wider">Channel Context</span>
                    </div>
                    {canManageMembers && !isEditingChannel && (
                      <div className="flex items-center space-x-1">
                        <button
                          type="button"
                          title="Edit channel name & description"
                          onClick={() => {
                            setEditChanName(target?.data?.name || '');
                            setEditChanDesc(target?.data?.description || '');
                            setIsEditingChannel(true);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Archive / delete channel"
                          onClick={() => {
                            if (window.confirm(`Archive channel "#${target?.data?.name}"? It will be hidden from all members.`)) {
                              onDeleteChannel?.(target.id);
                            }
                          }}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditingChannel ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!editChanName.trim() || !onUpdateChannel) return;
                        setSavingChan(true);
                        try {
                          await onUpdateChannel(target.id, {
                            name: editChanName.trim(),
                            description: editChanDesc.trim()
                          });
                          setIsEditingChannel(false);
                        } finally {
                          setSavingChan(false);
                        }
                      }}
                      className="space-y-2 mt-2"
                    >
                      <input
                        type="text"
                        required
                        value={editChanName}
                        onChange={(e) => setEditChanName(e.target.value)}
                        placeholder="Channel name"
                        className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                      />
                      <textarea
                        rows={2}
                        value={editChanDesc}
                        onChange={(e) => setEditChanDesc(e.target.value)}
                        placeholder="Channel description..."
                        className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 resize-none"
                      />
                      <div className="flex justify-end space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setIsEditingChannel(false)}
                          className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingChan}
                          className="px-2.5 py-1 rounded bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold"
                        >
                          {savingChan ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">#{target?.data?.name}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {target?.data?.description}
                      </p>
                    </>
                  )}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Type: <strong className="text-slate-800 dark:text-slate-200">{target?.data?.type}</strong></span>
                    <span>Members: <strong className="text-slate-800 dark:text-slate-200">{channelMembers.length || target?.data?.member_count || 0}</strong></span>
                  </div>
                </div>

                {/* Member Roster */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                      Enrolled Members ({channelMembers.length})
                    </span>
                    {canManageMembers && (
                      <button
                        onClick={() => setShowAddMembers((v) => !v)}
                        className="flex items-center space-x-1 px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition-colors"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span>{showAddMembers ? 'Done' : 'Add'}</span>
                      </button>
                    )}
                  </div>

                  {/* Inline Add Members Picker */}
                  {showAddMembers && canManageMembers && (
                    <div className="mb-3 p-2.5 rounded-xl bg-indigo-50/70 dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700/60 space-y-2">
                      <div className="relative">
                        <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={memberSearch}
                          onChange={(e) => setMemberSearch(e.target.value)}
                          placeholder="Find staff to invite..."
                          className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md pl-7 pr-2.5 py-2 sm:py-1 text-base sm:text-[11px] text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                        />
                      </div>

                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {addableStaff.length === 0 ? (
                          <div className="text-[11px] text-slate-500 text-center py-2">
                            All matching staff are already in this channel.
                          </div>
                        ) : (
                          addableStaff.map((person) => (
                            <div
                              key={person.id}
                              className="flex items-center justify-between p-1.5 rounded-md bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-[11px]"
                            >
                              <div className="flex items-center space-x-2 min-w-0">
                                <img src={person.avatar_url} alt="" className="w-5 h-5 rounded-full object-cover flex-shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                                    {person.first_name} {person.last_name}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate">{person.department_code} • {person.user_role}</div>
                                </div>
                              </div>
                              <button
                                disabled={addingMemberId === person.id}
                                onClick={async () => {
                                  if (!onAddChannelMembers) return;
                                  setAddingMemberId(person.id);
                                  try {
                                    await onAddChannelMembers(target.id, [person.id]);
                                  } finally {
                                    setAddingMemberId(null);
                                  }
                                }}
                                className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[10px] flex-shrink-0 ml-1 disabled:opacity-50"
                              >
                                {addingMemberId === person.id ? '...' : '+ Add'}
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {channelMembers.map((m) => {
                      const isSelf = m.id === staff?.id;
                      const canRemove =
                        !isSelf &&
                        (myChannelMember?.role === 'ADMIN' || ['SUPER_ADMIN', 'DEAN'].includes(staff?.user_role));

                      return (
                        <div
                          key={m.id}
                          onClick={() => !isSelf && onSelectStaff?.(m)}
                          className={`group flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs transition-colors ${
                            !isSelf ? 'cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700' : ''
                          }`}
                        >
                          <div className="flex items-center space-x-2 min-w-0">
                            <img src={m.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover flex-shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-200 truncate">
                                {m.first_name} {m.last_name} {isSelf && '(You)'}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{m.designation}</div>
                            </div>
                          </div>
                          <div className="flex items-center space-x-1 flex-shrink-0 ml-1">
                            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-blue-400 border border-slate-200 dark:border-slate-700">
                              {m.role}
                            </span>
                            {canRemove && (
                              <button
                                title={`Remove ${m.first_name} from channel`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveChannelMember?.(target.id, m.id);
                                }}
                                className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1 sm:p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                            {!isSelf && <MessageSquare className="w-3 h-3 text-slate-400" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* Staff Profile Card (Direct Message Context) */
              <div className="space-y-4">
                <div className="text-center p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="relative inline-block mx-auto mb-2.5">
                    <img
                      src={activeStaffContext?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200'}
                      alt=""
                      className="w-20 h-20 rounded-full object-cover ring-4 ring-slate-100 dark:ring-slate-800 shadow-md"
                    />
                    <span className={`absolute bottom-1 right-1 w-4 h-4 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                      activeStaffContext?.status === 'Online' ? 'bg-emerald-500' :
                      activeStaffContext?.status === 'In Lecture' ? 'bg-amber-500' :
                      activeStaffContext?.status === 'In Meeting' ? 'bg-indigo-500' : 'bg-slate-400'
                    }`} />
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {activeStaffContext?.first_name} {activeStaffContext?.last_name}
                  </h3>
                  <p className="text-xs text-indigo-700 dark:text-blue-400 font-semibold mt-0.5">
                    {activeStaffContext?.designation}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-1">
                    {activeStaffContext?.payroll_number} • {activeStaffContext?.status}
                  </p>
                </div>

                {/* Staff Metadata Card */}
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3 text-xs shadow-sm">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center mb-0.5">
                      <Building2 className="w-3 h-3 text-indigo-600 dark:text-blue-400 mr-1" />
                      Department
                    </span>
                    <p className="text-slate-900 dark:text-slate-200 font-medium">
                      {activeStaffContext?.department_name || 'Academic Faculty'}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center mb-0.5">
                      <MapPin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 mr-1" />
                      Office Room
                    </span>
                    <p className="text-slate-900 dark:text-slate-200 font-mono text-[11px]">
                      {activeStaffContext?.office_room || 'Faculty Office'}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center mb-0.5">
                      <Phone className="w-3 h-3 text-indigo-600 dark:text-indigo-400 mr-1" />
                      Extension / Phone
                    </span>
                    <p className="text-slate-900 dark:text-slate-200 font-mono text-[11px]">
                      {activeStaffContext?.phone || 'N/A'}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center mb-0.5">
                      <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 mr-1" />
                      Consultation Hours
                    </span>
                    <p className="text-slate-800 dark:text-slate-200 text-[11px] leading-relaxed">
                      {activeStaffContext?.consultation_hours || 'By appointment'}
                    </p>
                  </div>

                  {activeStaffContext?.teaching_units && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 flex items-center mb-1">
                        <BookOpen className="w-3 h-3 text-rose-600 dark:text-rose-400 mr-1" />
                        Teaching Units / Portfolio
                      </span>
                      <p className="text-slate-800 dark:text-slate-200 text-[11px] leading-relaxed bg-zinc-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                        {activeStaffContext.teaching_units}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: Campus Security Gate Alerts Log */}
        {activeTab === 'alerts' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center">
                <ShieldAlert className="w-3.5 h-3.5 mr-1" />
                Gate Visitor Logs
              </span>

              {isSecurityDesk && (
                <button
                  onClick={onOpenGateModal}
                  className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center space-x-1 transition-colors shadow-sm"
                >
                  <Plus className="w-3 h-3" />
                  <span>Check-In</span>
                </button>
              )}
            </div>

            {gateAlerts.length === 0 ? (
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                No visitor clearance logs recorded for your account.
              </div>
            ) : (
              gateAlerts.map((alert) => {
                const isCheckedIn = alert.status === 'CHECKED_IN';
                return (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-xl border text-xs space-y-2 transition-all shadow-sm ${
                      isCheckedIn
                        ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-500/40'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 opacity-80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white text-xs truncate">
                        {alert.visitor_name}
                      </span>
                      <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded flex-shrink-0 ${
                        isCheckedIn
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                      }`}>
                        #{alert.badge_number}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-snug">
                      <strong>Purpose:</strong> {alert.purpose}
                    </p>

                    {alert.vehicle_reg && (
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        Vehicle: {alert.vehicle_reg} • ID: {alert.visitor_id_no}
                      </div>
                    )}

                    <div className="text-[10px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-1">
                      <span className="truncate">
                        Host: <strong className="text-slate-700 dark:text-slate-300">{alert.host_first_name} {alert.host_last_name}</strong>
                      </span>
                      <span className={`font-mono font-bold flex-shrink-0 ${isCheckedIn ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
                        {alert.status}
                      </span>
                    </div>

                    {isSecurityDesk && isCheckedIn && (
                      <button
                        onClick={() => handleCheckout(alert.id)}
                        disabled={checkingOutId === alert.id}
                        className="w-full mt-1 py-1.5 px-2 rounded-md bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-amber-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-semibold flex items-center justify-center space-x-1 transition-colors disabled:opacity-50"
                      >
                        <CheckoutIcon className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                        <span>{checkingOutId === alert.id ? 'Recording Departure...' : 'Record Visitor Check-Out'}</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: Shared Channel Documents & Media */}
        {activeTab === 'files' && isChannel && (
          <div className="space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center">
              <FileText className="w-3.5 h-3.5 mr-1 text-indigo-600 dark:text-blue-400" />
              Shared Documents ({channelFiles.length})
            </span>

            {channelFiles.length === 0 ? (
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                No documents or circular attachments uploaded to this channel yet.
              </div>
            ) : (
              channelFiles.map((file) => {
                const secureHref = file.download_url
                  ? `${file.download_url}?token=${encodeURIComponent(token || '')}&download=1`
                  : file.file_url;
                return (
                <a
                  key={file.id}
                  href={secureHref}
                  target="_blank"
                  rel="noreferrer"
                  download={file.file_name}
                  className="block p-3 rounded-xl bg-white hover:bg-indigo-50/50 dark:bg-slate-900 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs transition-colors group shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 dark:text-white truncate group-hover:text-indigo-700 dark:group-hover:text-blue-400">
                        {file.file_name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Uploaded by {file.uploaded_by_name}
                      </div>
                    </div>
                    <Download className="w-4 h-4 text-slate-400 group-hover:text-indigo-700 dark:group-hover:text-white flex-shrink-0" />
                  </div>
                </a>
                );
              })
            )}
          </div>
        )}

      </div>
    </aside>
  );
}
