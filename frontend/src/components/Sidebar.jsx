import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Building2, 
  Scroll, 
  Hash, 
  Lock, 
  MessageSquare, 
  Search, 
  Plus, 
  ShieldAlert, 
  ChevronDown, 
  CheckCircle2, 
  UserCheck, 
  LogOut, 
  Users,
  UserPlus,
  Sun,
  Moon,
  Eye,
  Bell,
  BellRing,
  Volume2,
  VolumeX,
  Download,
  Settings,
  X,
  GraduationCap
} from 'lucide-react';

const STATUS_CONFIG = {
  'Online': { label: 'Online', color: 'bg-emerald-500' },
  'In Lecture': { label: 'In Lecture / Lab', color: 'bg-amber-500' },
  'In Meeting': { label: 'In Meeting', color: 'bg-indigo-500' },
  'On Leave': { label: 'On Official Leave', color: 'bg-slate-400' },
  'Offline': { label: 'Offline', color: 'bg-slate-400' }
};

export default function Sidebar({
  channels = [],
  staffDirectory = [],
  activeTarget,
  onSelectTarget,
  onOpenCreateChannel,
  onOpenGateModal,
  onOpenDirectory,
  onOpenAddStaff,
  gateAlertCount = 0,
  darkMode = false,
  onToggleTheme,
  notificationPermission = 'default',
  soundEnabled = true,
  onEnableNotifications,
  onToggleSound,
  canInstallPwa = false,
  onInstallPwa,
  onOpenSettings,
  onOpenSearch
}) {
  const { staff, permissions, demoAccounts, switchPersona, logout, updateStatus } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showPersonaDropdown, setShowPersonaDropdown] = useState(false);

  const DEMO_PAYROLLS = ['PAY-1000', 'PAY-1001', 'PAY-1002', 'PAY-1003', 'PAY-1004', 'PAY-9001'];
  const isDemoUser = DEMO_PAYROLLS.includes(staff?.payroll_number);
  const isSecurityDesk = Boolean(permissions?.is_security_desk);

  const broadcasts = channels.filter(c => c.type === 'CAMPUS_BROADCAST');
  const deptChannels = channels.filter(c => c.type === 'DEPT_PUBLIC');
  const studentClassChannels = channels.filter(c => c.type === 'STUDENT_CLASS');
  const committeeChannels = channels.filter(c => c.type === 'COMMITTEE_PRIVATE');

  const filterList = (list) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(item =>
      (item.name && item.name.toLowerCase().includes(q)) ||
      (item.description && item.description.toLowerCase().includes(q))
    );
  };

  // Direct Messages: show ONLY colleagues with whom the user has an active conversation (or matches search)
  const filteredStaff = staffDirectory
    .filter(s => {
      if (s.id === staff?.id) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          `${s.first_name} ${s.last_name}`.toLowerCase().includes(q) ||
          (s.designation && s.designation.toLowerCase().includes(q)) ||
          (s.office_room && s.office_room.toLowerCase().includes(q)) ||
          (s.department_code && s.department_code.toLowerCase().includes(q)) ||
          (s.teaching_units && s.teaching_units.toLowerCase().includes(q))
        );
      }
      return Boolean(
        s.has_dm_history ||
        (s.unread_dm_count || 0) > 0 ||
        (activeTarget?.type === 'dm' && activeTarget?.id === s.id)
      );
    })
    .sort((a, b) => {
      const ta = a.last_dm_at ? new Date(a.last_dm_at).getTime() : 0;
      const tb = b.last_dm_at ? new Date(b.last_dm_at).getTime() : 0;
      return tb - ta;
    });

  const visibleBroadcasts = filterList(broadcasts);
  const visibleDeptChannels = filterList(deptChannels);
  const visibleStudentClasses = filterList(studentClassChannels);
  const visibleCommittees = filterList(committeeChannels);

  const currentStatus = STATUS_CONFIG[staff?.status] || STATUS_CONFIG['Online'];

  return (
    <aside className="w-full lg:w-72 bg-zinc-50 dark:bg-slate-950 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col h-full select-none text-slate-700 dark:text-slate-300 flex-shrink-0">
      
      {/* 1A. Mobile Ultra-Compact Header (< lg): 1 sleek bar + 1 slim filter input (~94px total) */}
      <div className="lg:hidden bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
        <div className="px-3 py-2 flex items-center justify-between gap-2 relative">
          {/* Left: Avatar (tap for status & role menu) + Brand */}
          <button
            type="button"
            onClick={() => setShowStatusDropdown((v) => !v)}
            className="flex items-center space-x-2.5 min-w-0 text-left"
          >
            <div className="relative flex-shrink-0">
              <img
                src={staff?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                alt={staff?.first_name || 'Staff'}
                className="w-8 h-8 rounded-full object-cover ring-2 ring-indigo-100 dark:ring-slate-700"
              />
              <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ${currentStatus.color} ring-2 ring-white dark:ring-slate-950`} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1">
                <span className="font-bold text-slate-900 dark:text-white text-[15px] leading-tight tracking-tight truncate">
                  CampusConnect
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                {staff ? `${staff.first_name} • ${currentStatus.label}` : 'Connecting...'}
              </p>
            </div>
          </button>

          {/* Right: Compact Icon Actions */}
          <div className="flex items-center space-x-1 flex-shrink-0">
            {onOpenSearch && (
              <button
                onClick={onOpenSearch}
                title="Search messages & circulars"
                className="p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onOpenDirectory}
              title="Staff Directory"
              className="p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 transition-colors"
            >
              <Users className="w-4 h-4" />
            </button>
            {permissions?.can_post_official_memo && (
              <button
                onClick={onOpenAddStaff}
                title="Add Staff Member"
                className="p-2 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 active:bg-indigo-200 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
              </button>
            )}
            {(isSecurityDesk || gateAlertCount > 0) && (
              <button
                onClick={onOpenGateModal}
                title={isSecurityDesk ? 'Gate Visitor Check-In' : `${gateAlertCount} visitor(s) waiting`}
                className="relative p-2 rounded-full text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ShieldAlert className="w-4 h-4" />
                {gateAlertCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {gateAlertCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Mobile Profile, Status & Demo Switcher Popover */}
          {showStatusDropdown && (
            <div className="absolute top-full left-3 right-3 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl py-2 z-50 max-h-[70dvh] overflow-y-auto">
              <div className="px-3 pb-2 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {staff ? `${staff.first_name} ${staff.last_name}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {staff?.user_role} • {staff?.payroll_number} {staff?.department_code ? `• ${staff.department_code}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStatusDropdown(false)}
                  className="p-1 rounded text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-3 py-1 text-[10px] uppercase font-bold text-slate-400">
                Presence Status
              </div>
              {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                <button
                  key={key}
                  onClick={() => {
                    updateStatus(key);
                    setShowStatusDropdown(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs flex items-center space-x-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${cfg.color}`} />
                  <span>{cfg.label}</span>
                  {staff?.status === key && <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 ml-auto" />}
                </button>
              ))}

              {isDemoUser && demoAccounts.length > 0 && (
                <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 px-2">
                  <div className="px-1.5 py-1 text-[10px] uppercase font-bold text-slate-400">
                    Switch Demo Persona
                  </div>
                  {demoAccounts.map(acc => (
                    <button
                      key={acc.payroll_number}
                      onClick={() => {
                        switchPersona(acc.payroll_number);
                        setShowStatusDropdown(false);
                      }}
                      className={`w-full text-left p-1.5 rounded-lg flex items-center space-x-2 text-xs ${
                        staff?.payroll_number === acc.payroll_number
                          ? 'bg-indigo-50 dark:bg-indigo-600/30 text-indigo-900 dark:text-white font-semibold'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <img src={acc.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{acc.first_name} {acc.last_name}</div>
                        <div className="text-[10px] text-slate-500 truncate">{acc.user_role} • {acc.payroll_number}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Slim Mobile Filter Input */}
        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter channels or staff..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-100 dark:bg-slate-900 text-base text-slate-900 dark:text-white placeholder-slate-400 pl-8 pr-8 py-1.5 rounded-full border border-transparent focus:bg-white dark:focus:bg-slate-900 focus:border-indigo-500 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 1B. Desktop Portal Brand & Presence Header (lg+) */}
      <div className="hidden lg:block p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center space-x-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-700 to-indigo-700 flex items-center justify-center shadow-sm flex-shrink-0">
              <Building2 className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-slate-900 dark:text-white text-sm tracking-tight">CampusConnect</span>
                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                  ACAD
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                {staff?.department_name || 'Academic Intranet Portal'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1 flex-shrink-0">
            {/* Gate Alert Quick Trigger */}
            {(isSecurityDesk || gateAlertCount > 0) && (
              <button
                onClick={onOpenGateModal}
                title={isSecurityDesk ? 'Campus Gate Visitor Check-In' : `${gateAlertCount} visitor(s) waiting for you`}
                className="relative p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-amber-600 dark:text-amber-400 border border-slate-200 dark:border-slate-700 transition-colors"
              >
                <ShieldAlert className="w-4 h-4" />
                {gateAlertCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {gateAlertCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Active Staff Profile Card & Status Dropdown */}
        <div className="relative">
          <div
            onClick={() => setShowStatusDropdown(!showStatusDropdown)}
            className="flex items-center justify-between p-2 rounded-lg bg-zinc-50 hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 cursor-pointer transition-all"
          >
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="relative flex-shrink-0">
                <img
                  src={staff?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                  alt={staff?.first_name || 'Staff'}
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-slate-200 dark:ring-slate-700"
                />
                <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ${currentStatus.color} ring-2 ring-white dark:ring-slate-900`} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {staff ? `${staff.first_name} ${staff.last_name}` : 'Connecting...'}
                </div>
                <div className="flex items-center space-x-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className={`w-1.5 h-1.5 rounded-full ${currentStatus.color}`} />
                  <span className="truncate">{currentStatus.label}</span>
                </div>
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          </div>

          {showStatusDropdown && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl py-1 z-50">
              <div className="px-3 py-1.5 text-[10px] uppercase font-bold text-slate-400 border-b border-slate-100 dark:border-slate-800">
                Update Presence Status
              </div>
              {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                <button
                  key={key}
                  onClick={() => {
                    updateStatus(key);
                    setShowStatusDropdown(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs flex items-center space-x-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors"
                >
                  <span className={`w-2 h-2 rounded-full ${cfg.color}`} />
                  <span>{cfg.label}</span>
                  {staff?.status === key && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 ml-auto" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Role Badge (Demo Persona Switcher only shown for demo accounts; real staff see a clean role pill) */}
        <div className="relative mt-2">
          {isDemoUser ? (
            <>
              <button
                onClick={() => setShowPersonaDropdown(!showPersonaDropdown)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-indigo-50 hover:bg-indigo-100/80 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/50 border border-indigo-200 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-300 text-[11px] font-medium transition-colors"
              >
                <div className="flex items-center space-x-1.5 truncate">
                  <UserCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                  <span className="truncate">
                    Role: <strong className="text-indigo-950 dark:text-white">{staff?.user_role || '...'}</strong> ({staff?.payroll_number || '—'})
                  </span>
                </div>
                <ChevronDown className="w-3 h-3 text-indigo-500 flex-shrink-0" />
              </button>

              {showPersonaDropdown && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-indigo-700/60 rounded-lg shadow-xl p-1.5 z-50 max-h-64 overflow-y-auto">
                  <div className="px-2 py-1 text-[10px] uppercase font-bold text-slate-400 border-b border-slate-100 dark:border-slate-800 mb-1">
                    Switch Demo Persona
                  </div>
                  {demoAccounts.map(acc => (
                    <button
                      key={acc.payroll_number}
                      onClick={() => {
                        switchPersona(acc.payroll_number);
                        setShowPersonaDropdown(false);
                      }}
                      className={`w-full text-left p-1.5 rounded-md flex items-center space-x-2 text-xs transition-colors ${
                        staff?.payroll_number === acc.payroll_number
                          ? 'bg-indigo-50 dark:bg-indigo-600/30 text-indigo-900 dark:text-white font-semibold'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <img src={acc.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">{acc.first_name} {acc.last_name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{acc.user_role} • {acc.payroll_number}</div>
                      </div>
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setShowPersonaDropdown(false);
                      logout();
                    }}
                    className="w-full mt-1 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-center text-[11px] font-semibold text-indigo-700 dark:text-blue-400 hover:underline py-1"
                  >
                    Sign In with Custom Account...
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium">
              <div className="flex items-center space-x-1.5 truncate">
                <UserCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                <span className="truncate">
                  <strong className="text-slate-900 dark:text-white">{staff?.user_role || '...'}</strong> • {staff?.payroll_number || '—'}
                </span>
              </div>
              {staff?.department_code && (
                <span className="text-[10px] font-mono text-indigo-700 dark:text-indigo-400 font-bold">{staff.department_code}</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Desktop Search & Directory Actions (lg+) */}
      <div className="hidden lg:block p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filter channels, staff, room..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder-slate-400 pl-8 pr-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-indigo-600 transition-colors"
          />
        </div>
        <div className={`grid gap-1.5 ${permissions?.can_post_official_memo ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <button
            onClick={onOpenDirectory}
            className="flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-md bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Users className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Directory</span>
          </button>
          {permissions?.can_post_official_memo && (
            <button
              onClick={onOpenAddStaff}
              className="flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-md bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold transition-colors shadow-sm"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Staff</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Multi-Tier Channel Streams & Direct Messages */}
      <div className="flex-1 overflow-y-auto px-2.5 lg:px-2 py-3 space-y-5 lg:space-y-4">
        
        {/* Tier 1: Campus Circulars & Senate Announcements */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5 lg:mb-1">
            <span className="text-[11px] lg:text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center">
              <Scroll className="w-3.5 h-3.5 lg:w-3 lg:h-3 mr-1" />
              Circulars & Senate
            </span>
            <span className="text-[9px] bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-500/20 font-bold uppercase">
              Official
            </span>
          </div>

          <div className="space-y-1 lg:space-y-0.5">
            {visibleBroadcasts.map(channel => {
              const isActive = activeTarget?.type === 'channel' && activeTarget?.id === channel.id;
              const isReadOnly = channel.can_post === false;
              return (
                <button
                  key={channel.id}
                  onClick={() => onSelectTarget({ type: 'channel', id: channel.id, data: channel })}
                  className={`w-full flex items-center justify-between px-3 lg:px-2.5 py-3 lg:py-1.5 rounded-xl lg:rounded-md text-sm lg:text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-indigo-700 text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white active:bg-slate-200 dark:active:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center space-x-2.5 lg:space-x-2 truncate min-w-0">
                    <Scroll className={`w-4 h-4 lg:w-3.5 lg:h-3.5 flex-shrink-0 ${isActive ? 'text-amber-300' : 'text-amber-600 dark:text-amber-400'}`} />
                    <span className="truncate">{channel.name}</span>
                  </div>
                  <div className="flex items-center space-x-1.5 lg:space-x-1 flex-shrink-0 ml-1">
                    {isReadOnly && (
                      <Eye className={`w-3.5 h-3.5 lg:w-3 lg:h-3 ${isActive ? 'text-indigo-200' : 'text-slate-400'}`} title="Read-only for regular lecturers" />
                    )}
                    {channel.unread_count > 0 && !isActive && (
                      <span className="px-2 lg:px-1.5 py-0.5 lg:py-0.2 rounded-full text-[11px] lg:text-[10px] font-bold bg-indigo-600 text-white">
                        {channel.unread_count}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tier 2: Department Channels (Staff-only — hidden from Students) */}
        {staff?.user_role !== 'STUDENT' && (
          <div>
            <div className="flex items-center justify-between px-2 mb-1.5 lg:mb-1">
              <span className="text-[11px] lg:text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center">
                <Building2 className="w-3.5 h-3.5 lg:w-3 lg:h-3 mr-1" />
                Departments
              </span>
              <button
                onClick={onOpenCreateChannel}
                title="Create New Channel"
                className="p-1 lg:p-0.5 rounded text-slate-500 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              >
                <Plus className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
              </button>
            </div>

            <div className="space-y-1 lg:space-y-0.5">
              {visibleDeptChannels.map(channel => {
                const isActive = activeTarget?.type === 'channel' && activeTarget?.id === channel.id;
                return (
                  <button
                    key={channel.id}
                    onClick={() => onSelectTarget({ type: 'channel', id: channel.id, data: channel })}
                    className={`w-full flex items-center justify-between px-3 lg:px-2.5 py-3 lg:py-1.5 rounded-xl lg:rounded-md text-sm lg:text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-indigo-700 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white active:bg-slate-200 dark:active:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 lg:space-x-2 truncate">
                      <Hash className={`w-4 h-4 lg:w-3.5 lg:h-3.5 flex-shrink-0 ${isActive ? 'text-indigo-200' : 'text-slate-400'}`} />
                      <span className="truncate">{channel.name}</span>
                    </div>
                    {channel.unread_count > 0 && !isActive ? (
                      <span className="px-2 lg:px-1.5 py-0.5 lg:py-0.2 rounded-full text-[11px] lg:text-[10px] font-bold bg-indigo-600 text-white">
                        {channel.unread_count}
                      </span>
                    ) : (
                      <span className={`text-xs lg:text-[10px] ${isActive ? 'text-indigo-200' : 'text-slate-400'}`}>
                        {channel.member_count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tier 2B: Student Classes / Cohorts (My Class for Students; Student Classes for Tutors/Admins) */}
        {visibleStudentClasses.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-2 mb-1.5 lg:mb-1">
              <span className="text-[11px] lg:text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 flex items-center">
                <GraduationCap className="w-3.5 h-3.5 lg:w-3 lg:h-3 mr-1" />
                {staff?.user_role === 'STUDENT' ? 'My Class' : 'Student Classes'}
              </span>
            </div>

            <div className="space-y-1 lg:space-y-0.5">
              {visibleStudentClasses.map(channel => {
                const isActive = activeTarget?.type === 'channel' && activeTarget?.id === channel.id;
                return (
                  <button
                    key={channel.id}
                    onClick={() => onSelectTarget({ type: 'channel', id: channel.id, data: channel })}
                    className={`w-full flex items-center justify-between px-3 lg:px-2.5 py-3 lg:py-1.5 rounded-xl lg:rounded-md text-sm lg:text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-teal-700 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white active:bg-teal-100 dark:active:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 lg:space-x-2 truncate">
                      <GraduationCap className={`w-4 h-4 lg:w-3.5 lg:h-3.5 flex-shrink-0 ${isActive ? 'text-teal-200' : 'text-teal-600 dark:text-teal-400'}`} />
                      <span className="truncate">{channel.name}</span>
                    </div>
                    {channel.unread_count > 0 && !isActive ? (
                      <span className="px-2 lg:px-1.5 py-0.5 lg:py-0.2 rounded-full text-[11px] lg:text-[10px] font-bold bg-teal-600 text-white">
                        {channel.unread_count}
                      </span>
                    ) : (
                      <span className={`text-xs lg:text-[10px] ${isActive ? 'text-teal-200' : 'text-slate-400'}`}>
                        {channel.member_count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tier 3: Committees (Private — shown only if user is enrolled in at least one) */}
        {visibleCommittees.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-2 mb-1.5 lg:mb-1">
              <span className="text-[11px] lg:text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center">
                <Lock className="w-3.5 h-3.5 lg:w-3 lg:h-3 mr-1" />
                My Committees
              </span>
            </div>

            <div className="space-y-1 lg:space-y-0.5">
              {visibleCommittees.map(channel => {
                const isActive = activeTarget?.type === 'channel' && activeTarget?.id === channel.id;
                return (
                  <button
                    key={channel.id}
                    onClick={() => onSelectTarget({ type: 'channel', id: channel.id, data: channel })}
                    className={`w-full flex items-center justify-between px-3 lg:px-2.5 py-3 lg:py-1.5 rounded-xl lg:rounded-md text-sm lg:text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-indigo-700 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white active:bg-slate-200 dark:active:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 lg:space-x-2 truncate">
                      <Lock className={`w-4 h-4 lg:w-3 lg:h-3 flex-shrink-0 ${isActive ? 'text-amber-300' : 'text-amber-600 dark:text-amber-500/80'}`} />
                      <span className="truncate">{channel.name}</span>
                    </div>
                    {channel.unread_count > 0 && !isActive ? (
                      <span className="px-2 lg:px-1.5 py-0.5 lg:py-0.2 rounded-full text-[11px] lg:text-[10px] font-bold bg-indigo-600 text-white">
                        {channel.unread_count}
                      </span>
                    ) : (
                      <span className={`text-xs lg:text-[10px] ${isActive ? 'text-indigo-200' : 'text-slate-400'}`}>
                        {channel.member_count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tier 4: Direct Staff Messaging (Only active conversations; click + to start a new chat) */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5 lg:mb-1">
            <span className="text-[11px] lg:text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center">
              <MessageSquare className="w-3.5 h-3.5 lg:w-3 lg:h-3 mr-1" />
              Direct Messages
            </span>
            <button
              onClick={onOpenDirectory}
              title="Start a new Direct Message"
              className="p-1 lg:p-0.5 rounded text-slate-500 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
            </button>
          </div>

          <div className="space-y-1 lg:space-y-0.5">
            {filteredStaff.length === 0 ? (
              <button
                onClick={onOpenDirectory}
                className="w-full text-left px-3 lg:px-2.5 py-3 lg:py-2 rounded-xl lg:rounded-md text-xs lg:text-[11px] text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              >
                {searchQuery.trim()
                  ? 'No matching colleagues found.'
                  : 'No direct chats yet. Tap + or Directory to message a colleague.'}
              </button>
            ) : (
              filteredStaff.map(colleague => {
                const isActive = activeTarget?.type === 'dm' && activeTarget?.id === colleague.id;
                const colStatus = STATUS_CONFIG[colleague.status] || STATUS_CONFIG['Offline'];
                const unread = colleague.unread_dm_count || 0;

                return (
                  <button
                    key={colleague.id}
                    onClick={() => onSelectTarget({ type: 'dm', id: colleague.id, data: colleague })}
                    className={`w-full flex items-center justify-between px-3 lg:px-2.5 py-2.5 lg:py-1.5 rounded-xl lg:rounded-md text-sm lg:text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-indigo-700 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white active:bg-slate-200 dark:active:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center space-x-3 lg:space-x-2 truncate min-w-0">
                      <div className="relative flex-shrink-0">
                        <img
                          src={colleague.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                          alt=""
                          className="w-9 h-9 lg:w-5 lg:h-5 rounded-full object-cover"
                        />
                        <span className={`absolute bottom-0 right-0 lg:-bottom-0.5 lg:-right-0.5 w-2.5 h-2.5 lg:w-2 lg:h-2 rounded-full ${colStatus.color} ring-2 lg:ring-1 ring-white dark:ring-slate-900`} />
                      </div>
                      <div className="min-w-0 text-left">
                        <div className={`truncate ${unread > 0 && !isActive ? 'font-bold text-slate-900 dark:text-white' : ''}`}>
                          {colleague.first_name} {colleague.last_name}
                        </div>
                        <div className={`lg:hidden text-[11px] truncate ${isActive ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                          {colleague.designation || colleague.status}
                        </div>
                      </div>
                    </div>

                    {unread > 0 && !isActive ? (
                      <span className="px-2 lg:px-1.5 py-0.5 lg:py-0.2 rounded-full text-[11px] lg:text-[10px] font-bold bg-indigo-600 text-white ml-1 flex-shrink-0">
                        {unread}
                      </span>
                    ) : (
                      <span className={`text-[11px] lg:text-[10px] font-mono ml-1 flex-shrink-0 ${isActive ? 'text-indigo-200' : 'text-slate-400'}`}>
                        {colleague.department_code}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

      </div>

      {/* 4. Notification Enable Prompt + PWA Install Prompt */}
      {(notificationPermission === 'default' || canInstallPwa) && (
        <div className="px-3 lg:px-2.5 py-2.5 lg:py-2 border-t border-slate-200 dark:border-slate-800 bg-indigo-50/70 dark:bg-indigo-950/30 space-y-2 lg:space-y-1.5">
          {notificationPermission === 'default' && (
            <button
              onClick={onEnableNotifications}
              className="w-full flex items-center justify-center space-x-1.5 py-2.5 lg:py-1.5 px-3 lg:px-2.5 rounded-lg lg:rounded-md bg-indigo-700 hover:bg-indigo-800 text-white text-xs lg:text-[11px] font-bold transition-colors shadow-sm"
            >
              <BellRing className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
              <span>Enable Push &amp; Sound Alerts</span>
            </button>
          )}
          {canInstallPwa && (
            <button
              onClick={onInstallPwa}
              className="w-full flex items-center justify-center space-x-1.5 py-2.5 lg:py-1.5 px-3 lg:px-2.5 rounded-lg lg:rounded-md bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-indigo-800 dark:text-indigo-300 text-xs lg:text-[11px] font-semibold transition-colors"
            >
              <Download className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
              <span>Install CampusConnect App</span>
            </button>
          )}
        </div>
      )}

      {/* 5. Footer Bar */}
      <div className="px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center space-x-1.5 text-xs lg:text-[11px]">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="font-medium text-slate-700 dark:text-slate-300">Live Sync</span>
        </div>

        <div className="flex items-center space-x-1 lg:space-x-0.5">
          <button
            onClick={onEnableNotifications}
            title={
              notificationPermission === 'granted'
                ? 'Background Push Active (Click to send test alert)'
                : notificationPermission === 'denied'
                ? 'Notifications blocked in browser settings'
                : 'Enable Background Push & Desktop Alerts'
            }
            className={`p-2 lg:p-1.5 rounded-lg lg:rounded-md transition-colors ${
              notificationPermission === 'granted'
                ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-800'
                : notificationPermission === 'denied'
                ? 'text-rose-500 hover:bg-rose-50 dark:hover:bg-slate-800'
                : 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-slate-800'
            }`}
          >
            {notificationPermission === 'granted' ? <BellRing className="w-4 h-4 lg:w-3.5 lg:h-3.5" /> : <Bell className="w-4 h-4 lg:w-3.5 lg:h-3.5" />}
          </button>

          <button
            onClick={onToggleSound}
            title={soundEnabled ? 'Notification Sound On (Click to mute)' : 'Notification Sound Muted (Click to unmute)'}
            className={`p-2 lg:p-1.5 rounded-lg lg:rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
              soundEnabled ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" /> : <VolumeX className="w-4 h-4 lg:w-3.5 lg:h-3.5" />}
          </button>

          <button
            onClick={onOpenSettings}
            title="Account & Profile Settings"
            className="p-2 lg:p-1.5 rounded-lg lg:rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
          >
            <Settings className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          </button>

          <button
            onClick={onToggleTheme}
            title={darkMode ? 'Switch to Academic Light Theme' : 'Switch to Dark Theme'}
            className="p-2 lg:p-1.5 rounded-lg lg:rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-amber-300 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4 lg:w-3.5 lg:h-3.5" /> : <Moon className="w-4 h-4 lg:w-3.5 lg:h-3.5" />}
          </button>
          <button
            onClick={logout}
            title="Sign Out"
            className="p-2 lg:p-1.5 rounded-lg lg:rounded-md hover:bg-rose-50 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            <LogOut className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          </button>
        </div>
      </div>

    </aside>
  );
}
