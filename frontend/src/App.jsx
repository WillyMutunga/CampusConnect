import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './context/AuthContext';
import { apiClient, RealtimeStream } from './api';
import Sidebar from './components/Sidebar';
import MessageStream from './components/MessageStream';
import MessageComposer from './components/MessageComposer';
import RightPanel from './components/RightPanel';
import VisitorCheckInModal from './components/VisitorCheckInModal';
import PinnedMemosModal from './components/PinnedMemosModal';
import CreateChannelModal from './components/CreateChannelModal';
import DirectoryModal from './components/DirectoryModal';
import AddStaffModal from './components/AddStaffModal';
import ProfileSettingsModal from './components/ProfileSettingsModal';
import SearchMessagesModal from './components/SearchMessagesModal';
import ForwardMessageModal from './components/ForwardMessageModal';
import LoginModal from './components/LoginModal';
import {
  initAudioUnlock,
  isSoundEnabled,
  setSoundEnabled as persistSoundEnabled,
  playNotificationSound,
  getNotificationPermission,
  isIosBrowserNotStandalone,
  enableNotificationsFlow,
  syncPushSubscriptionIfGranted,
  notifyIncomingAlert,
  updateUnreadIndicators
} from './utils/notifications';
import { ShieldAlert, Bell, BellRing, X } from 'lucide-react';

export default function App() {
  const { staff, token, permissions, signedOut } = useAuth();

  // Theme state (default: crisp Academic Light mode)
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('campus_theme') === 'dark');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('campus_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Workspace state (strictly populated from the authenticated user's scoped data)
  const [channels, setChannels] = useState([]);
  const [staffDirectory, setStaffDirectory] = useState([]);
  const [activeTarget, setActiveTarget] = useState(null);
  const [messages, setMessages] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [channelMembers, setChannelMembers] = useState([]);
  const [gateAlerts, setGateAlerts] = useState([]);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  // WhatsApp/Slack Mobile 2-screen navigation ('list' = full-screen Chats/Channels, 'chat' = full-screen Conversation)
  const [mobileView, setMobileView] = useState('list');
  const [replyingTo, setReplyingTo] = useState(null);
  const [filesRefreshKey, setFilesRefreshKey] = useState(0);

  // Modals state
  const [isGateModalOpen, setIsGateModalOpen] = useState(false);
  const [isPinnedDrawerOpen, setIsPinnedDrawerOpen] = useState(false);
  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [forwardingMessage, setForwardingMessage] = useState(null);

  // Live typing indicator map: { [staffId]: { name, expiresAt } }
  const [typingMap, setTypingMap] = useState({});

  // Live toast notification
  const [activeToast, setActiveToast] = useState(null);

  // WhatsApp-style Notification, Sound & PWA Install state
  const [notificationPermission, setNotificationPermission] = useState(() => getNotificationPermission());
  const [soundEnabled, setSoundEnabled] = useState(() => isSoundEnabled());
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(() => window.__deferredInstallPrompt || null);
  const [isInstalledPwa, setIsInstalledPwa] = useState(() =>
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone === true)
  );
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState(false);
  const [pushBannerDismissed, setPushBannerDismissed] = useState(() => sessionStorage.getItem('campus_push_banner_dismissed') === '1');
  const isIosSafariHint = isIosBrowserNotStandalone();

  const activeTargetRef = useRef(activeTarget);
  const channelsRef = useRef(channels);
  const staffDirRef = useRef(staffDirectory);
  const hasAutoSelectedRef = useRef(false);
  useEffect(() => {
    activeTargetRef.current = activeTarget;
  }, [activeTarget]);
  useEffect(() => {
    channelsRef.current = channels;
  }, [channels]);
  useEffect(() => {
    staffDirRef.current = staffDirectory;
  }, [staffDirectory]);

  // Immediately wipe all previous user data when logging out or switching accounts
  useEffect(() => {
    hasAutoSelectedRef.current = false;
    setChannels([]);
    setStaffDirectory([]);
    setActiveTarget(null);
    setMessages([]);
    setChannelMembers([]);
    setGateAlerts([]);
    setNextCursor(null);
    setHasMore(false);
    setReplyingTo(null);
    setMobileView('list');
  }, [staff?.id, token]);

  // Clear reply quote & typing indicators when switching conversations
  useEffect(() => {
    setReplyingTo(null);
    setTypingMap({});
  }, [activeTarget?.id]);

  // Periodically prune expired typing indicators (> 4s old)
  useEffect(() => {
    const iv = setInterval(() => {
      const now = Date.now();
      setTypingMap((prev) => {
        const next = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (v.expiresAt > now) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 1500);
    return () => clearInterval(iv);
  }, []);

  // Auto-presence heartbeat (every 60s + tab visibility changes)
  useEffect(() => {
    if (!token) return;
    const sendBeat = (away = false) => {
      apiClient.post('/staff/heartbeat', { away }).catch(() => {});
    };
    sendBeat(false);
    const iv = setInterval(() => {
      if (document.visibilityState === 'visible') sendBeat(false);
    }, 60000);
    const onVis = () => sendBeat(document.visibilityState !== 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [token]);

  // Close the currently open conversation (used by Esc key and ← Back button)
  const handleCloseConversation = useCallback(() => {
    setActiveTarget(null);
    setMessages([]);
    setChannelMembers([]);
    setNextCursor(null);
    setHasMore(false);
    setReplyingTo(null);
    setMobileView('list');
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setIsRightPanelOpen(false);
    }
  }, []);

  // Global keyboard shortcuts: Ctrl+K (Search) and Esc (Close modal or close open conversation)
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((open) => !open);
        return;
      }

      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        if (isSearchOpen) { setIsSearchOpen(false); return; }
        if (isDirectoryOpen) { setIsDirectoryOpen(false); return; }
        if (isSettingsOpen) { setIsSettingsOpen(false); return; }
        if (isCreateChannelOpen) { setIsCreateChannelOpen(false); return; }
        if (isAddStaffOpen) { setIsAddStaffOpen(false); return; }
        if (isGateModalOpen) { setIsGateModalOpen(false); return; }
        if (isPinnedDrawerOpen) { setIsPinnedDrawerOpen(false); return; }
        if (forwardingMessage) { setForwardingMessage(null); return; }
        if (activeTargetRef.current) {
          handleCloseConversation();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isSearchOpen,
    isDirectoryOpen,
    isSettingsOpen,
    isCreateChannelOpen,
    isAddStaffOpen,
    isGateModalOpen,
    isPinnedDrawerOpen,
    forwardingMessage,
    handleCloseConversation
  ]);

  // Unlock Web Audio + capture PWA beforeinstallprompt + listen for Service Worker click navigation
  useEffect(() => {
    initAudioUnlock();

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      window.__deferredInstallPrompt = e;
      setDeferredInstallPrompt(e);
    };
    const handleInstallAvailable = () => {
      if (window.__deferredInstallPrompt) {
        setDeferredInstallPrompt(window.__deferredInstallPrompt);
      }
    };
    const handleAppInstalled = () => {
      window.__deferredInstallPrompt = null;
      setDeferredInstallPrompt(null);
      setIsInstalledPwa(true);
      setIsInstallGuideOpen(false);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('campus:install-available', handleInstallAvailable);
    window.addEventListener('appinstalled', handleAppInstalled);

    const handleSwMessage = (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'CAMPUS_PUSH_RECEIVED') {
        playNotificationSound(msg.payload?.urgent ? 'urgent' : 'message');
      } else if (msg.type === 'CAMPUS_OPEN_TARGET') {
        if (msg.target_type === 'channel' && msg.target_id) {
          const ch = channelsRef.current.find((c) => c.id === msg.target_id);
          if (ch) {
            setActiveTarget({ type: 'channel', id: ch.id, data: ch });
            setMobileView('chat');
          }
        } else if (msg.target_type === 'dm' && msg.target_id) {
          const person = staffDirRef.current.find((s) => s.id === msg.target_id);
          if (person) {
            setActiveTarget({ type: 'dm', id: person.id, data: person });
            setMobileView('chat');
          }
        }
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('campus:install-available', handleInstallAvailable);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  // Re-sync VAPID push subscription for the logged-in staff member whenever token changes
  useEffect(() => {
    if (!token) return;
    syncPushSubscriptionIfGranted();
  }, [token, staff?.id]);

  // Keep browser tab title "(N) CampusConnect" & OS app badge synced with total unread counts
  useEffect(() => {
    const channelUnread = channels.reduce((sum, c) => sum + (c.unread_count || 0), 0);
    const dmUnread = staffDirectory.reduce((sum, s) => sum + (s.unread_dm_count || 0), 0);
    updateUnreadIndicators(channelUnread + dmUnread);
  }, [channels, staffDirectory]);

  // Handle deep-link query params (/?channel=... or /?dm=...) when opened from a closed-browser push notification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const dmParam = params.get('dm');
    const chanParam = params.get('channel');

    if (dmParam && staffDirectory.length > 0) {
      const person = staffDirectory.find((s) => s.id === dmParam);
      if (person) {
        setActiveTarget({ type: 'dm', id: person.id, data: person });
        setMobileView('chat');
        window.history.replaceState({}, '', '/');
      }
    } else if (chanParam && channels.length > 0) {
      const ch = channels.find((c) => c.id === chanParam);
      if (ch) {
        setActiveTarget({ type: 'channel', id: ch.id, data: ch });
        setMobileView('chat');
        window.history.replaceState({}, '', '/');
      }
    }
  }, [channels, staffDirectory]);

  // 1. Load Channels, Directory & Gate Alerts whenever token / persona changes
  const loadInitialData = useCallback(async () => {
    if (!token) return;

    try {
      const [chanRes, staffRes, gateRes] = await Promise.allSettled([
        apiClient.get('/channels'),
        apiClient.get('/staff'),
        apiClient.get('/gate-alerts')
      ]);

      if (chanRes.status === 'fulfilled' && chanRes.value.data?.success) {
        const fetchedChannels = chanRes.value.data.channels || [];
        setChannels(fetchedChannels);

        // Keep activeTarget channel data fresh or select the first accessible channel once on initial load
        const cur = activeTargetRef.current;
        if (!cur && !hasAutoSelectedRef.current) {
          if (fetchedChannels.length > 0) {
            hasAutoSelectedRef.current = true;
            const def =
              fetchedChannels.find((c) => c.type === 'DEPT_PUBLIC') ||
              fetchedChannels.find((c) => c.code === 'senate-circulars') ||
              fetchedChannels[0];
            setActiveTarget({ type: 'channel', id: def.id, data: def });
          }
        } else if (cur?.type === 'channel') {
          const match = fetchedChannels.find((c) => c.id === cur.id);
          if (match) {
            setActiveTarget({ type: 'channel', id: match.id, data: match });
          } else {
            setActiveTarget(null);
          }
        }
      }

      if (staffRes.status === 'fulfilled' && staffRes.value.data?.success) {
        setStaffDirectory(staffRes.value.data.staff || []);
      }

      if (gateRes.status === 'fulfilled' && gateRes.value.data?.success) {
        setGateAlerts(gateRes.value.data.alerts || []);
      }
    } catch (err) {
      console.warn('Workspace sync warning:', err.message);
    }
  }, [token]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // 2. Load Messages for Active Target (Channel or DM)
  const loadMessages = useCallback(async (target) => {
    if (!target?.id || !token) return;

    try {
      if (target.type === 'channel') {
        const [msgRes, chanDetail] = await Promise.allSettled([
          apiClient.get(`/channels/${target.id}/messages?limit=30`),
          apiClient.get(`/channels/${target.id}`)
        ]);

        if (msgRes.status === 'fulfilled' && msgRes.value.data?.success) {
          setMessages(msgRes.value.data.messages || []);
          setNextCursor(msgRes.value.data.next_cursor || null);
          setHasMore(Boolean(msgRes.value.data.has_more));
        }
        if (chanDetail.status === 'fulfilled' && chanDetail.value.data?.success) {
          setChannelMembers(chanDetail.value.data.members || []);
        }

        // Clear unread count badge locally for this channel
        setChannels((prev) =>
          prev.map((c) => (c.id === target.id ? { ...c, unread_count: 0 } : c))
        );
      } else {
        const dmRes = await apiClient.get(`/direct-messages/${target.id}?limit=30`);
        if (dmRes.data?.success) {
          setMessages(dmRes.data.messages || []);
          setNextCursor(dmRes.data.next_cursor || null);
          setHasMore(Boolean(dmRes.data.has_more));
        }

        // Clear unread DM badge locally for this colleague
        setStaffDirectory((prev) =>
          prev.map((s) => (s.id === target.id ? { ...s, unread_dm_count: 0 } : s))
        );
      }
    } catch (err) {
      console.warn('Conversation load warning:', err.message);
    }
  }, [token]);

  useEffect(() => {
    if (activeTarget?.id && token) {
      loadMessages(activeTarget);
    }
  }, [activeTarget?.id, activeTarget?.type, token, loadMessages]);

  // Cursor pagination: load older messages
  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor || loadingMore || !activeTarget?.id) return;
    setLoadingMore(true);
    try {
      const endpoint =
        activeTarget.type === 'channel'
          ? `/channels/${activeTarget.id}/messages?limit=30&cursor=${encodeURIComponent(nextCursor)}`
          : `/direct-messages/${activeTarget.id}?limit=30&cursor=${encodeURIComponent(nextCursor)}`;

      const res = await apiClient.get(endpoint);
      if (res.data?.success) {
        const older = res.data.messages || [];
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const uniqueOlder = older.filter((m) => !existingIds.has(m.id));
          return [...uniqueOlder, ...prev];
        });
        setNextCursor(res.data.next_cursor || null);
        setHasMore(Boolean(res.data.has_more));
      }
    } catch (err) {
      console.error('Failed to load earlier messages:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  // 3. Real-Time Broadcast Stream
  useEffect(() => {
    if (!token) return;

    const stream = new RealtimeStream(
      token,
      (eventName, data) => {
        const curTarget = activeTargetRef.current;

        if (eventName === 'message.created') {
          const isForActiveChannel = curTarget?.type === 'channel' && data.channel_id === curTarget.id;
          const isForActiveDM =
            curTarget?.type === 'dm' &&
            !data.channel_id &&
            ((data.sender_id === curTarget.id && data.recipient_id === staff?.id) ||
              (data.sender_id === staff?.id && data.recipient_id === curTarget.id));

          if (isForActiveChannel || isForActiveDM) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === data.id)) return prev;
              return [...prev, data];
            });
            if (isForActiveChannel && data.attachments?.length > 0) {
              setFilesRefreshKey((k) => k + 1);
            }
          } else if (data.channel_id && data.sender_id !== staff?.id) {
            // Increment unread badge on background channel
            setChannels((prev) =>
              prev.map((c) => (c.id === data.channel_id ? { ...c, unread_count: (c.unread_count || 0) + 1 } : c))
            );
          } else if (!data.channel_id && data.recipient_id === staff?.id && data.sender_id !== staff?.id) {
            // Increment unread DM badge and surface sender in Direct Messages list
            setStaffDirectory((prev) =>
              prev.map((s) =>
                s.id === data.sender_id
                  ? { ...s, unread_dm_count: (s.unread_dm_count || 0) + 1, has_dm_history: true, last_dm_at: data.created_at || new Date().toISOString() }
                  : s
              )
            );
          }

          if (isForActiveDM && !data.channel_id) {
            const peerId = data.sender_id === staff?.id ? data.recipient_id : data.sender_id;
            setStaffDirectory((prev) =>
              prev.map((s) =>
                s.id === peerId
                  ? { ...s, has_dm_history: true, last_dm_at: data.created_at || new Date().toISOString() }
                  : s
              )
            );
          }

          if (data.is_official_memo && data.memo_priority === 'URGENT' && data.sender_id !== staff?.id) {
            setActiveToast({
              title: `URGENT SENATE MEMO: ${data.memo_reference_no}`,
              message: data.content.slice(0, 120) + (data.content.length > 120 ? '...' : ''),
              type: 'memo'
            });
          }

          // Play sound chime & fire OS notification when outside app for any incoming message from others
          if (data.sender_id !== staff?.id) {
            const senderName = `${data.sender_first_name || ''} ${data.sender_last_name || ''}`.trim() || 'Colleague';
            const isDirect = !data.channel_id;
            if (isDirect && data.recipient_id === staff?.id) {
              notifyIncomingAlert({
                title: senderName,
                body: data.content || 'Sent an attachment',
                tag: `msg-${data.id}`,
                urgent: data.message_type === 'GATE_ALERT',
                onClick: () => {
                  const person = staffDirRef.current.find((s) => s.id === data.sender_id);
                  if (person) {
                    setActiveTarget({ type: 'dm', id: person.id, data: person });
                    setMobileView('chat');
                  }
                }
              });
            } else if (data.channel_id) {
              const ch = channelsRef.current.find((c) => c.id === data.channel_id);
              const lowerBody = (data.content || '').toLowerCase();
              const myFirstTag = staff?.first_name ? `@${staff.first_name.toLowerCase()}` : '';
              const myPayTag = staff?.payroll_number ? `@${staff.payroll_number.toLowerCase()}` : '';
              const isMentioned =
                lowerBody.includes('@all') ||
                lowerBody.includes('@channel') ||
                (myFirstTag && lowerBody.includes(myFirstTag)) ||
                (myPayTag && lowerBody.includes(myPayTag));

              if (isMentioned && !isForActiveChannel) {
                setActiveToast({
                  title: `${senderName} mentioned you in #${ch?.name || 'Channel'}`,
                  message: (data.content || '').slice(0, 120) + ((data.content || '').length > 120 ? '...' : ''),
                  type: 'memo'
                });
              }

              notifyIncomingAlert({
                title: isMentioned
                  ? `${senderName} mentioned you in #${ch?.name || 'Channel'}`
                  : data.is_official_memo
                  ? `Official Circular (${data.memo_reference_no || 'Senate'})`
                  : `#${ch?.name || 'Channel'} — ${senderName}`,
                body: data.content || 'Sent an attachment',
                tag: `msg-${data.id}`,
                urgent: Boolean(isMentioned || (data.is_official_memo && data.memo_priority === 'URGENT')),
                onClick: () => {
                  if (ch) {
                    setActiveTarget({ type: 'channel', id: ch.id, data: ch });
                    setMobileView('chat');
                  }
                }
              });
            }
          }
        }

        if (eventName === 'message.reaction') {
          setMessages((prev) =>
            prev.map((m) => (m.id === data.message_id ? { ...m, reactions: data.reactions } : m))
          );
        }

        if (eventName === 'message.pinned') {
          setMessages((prev) =>
            prev.map((m) => (m.id === data.message_id ? { ...m, is_pinned: data.is_pinned } : m))
          );
        }

        if (eventName === 'staff.status_updated') {
          setStaffDirectory((prev) =>
            prev.map((s) => (s.id === data.staff_id ? { ...s, status: data.status } : s))
          );
          if (curTarget?.type === 'dm' && curTarget.id === data.staff_id) {
            setActiveTarget((prev) => ({ ...prev, data: { ...prev.data, status: data.status } }));
          }
        }

        if (eventName === 'gate.visitor_alert') {
          setGateAlerts((prev) => {
            if (prev.some((a) => a.id === data.id)) return prev;
            return [data, ...prev];
          });
          if (data.host_staff_id === staff?.id) {
            setActiveToast({
              title: `Gate Desk: Visitor ${data.visitor_name}`,
              message: `Checked in at Main Gatehouse for ${data.host_office_room || 'your office'}. Badge #${data.badge_number}`,
              type: 'visitor'
            });
            notifyIncomingAlert({
              title: `Gate Desk: Visitor ${data.visitor_name}`,
              body: `Badge #${data.badge_number} at Main Gatehouse -> ${data.host_office_room || 'your office'}`,
              tag: `gate-${data.id}`,
              urgent: true
            });
          }
        }

        if (eventName === 'gate.visitor_checkout') {
          setGateAlerts((prev) =>
            prev.map((a) => (a.id === data.id ? { ...a, ...data, status: 'CHECKED_OUT' } : a))
          );
        }

        if (eventName === 'channel.members_updated') {
          loadInitialData();
          if (curTarget?.type === 'channel' && curTarget.id === data.channel_id) {
            apiClient.get(`/channels/${data.channel_id}`)
              .then((res) => {
                if (res.data?.success) setChannelMembers(res.data.members || []);
              })
              .catch(() => {});
          }
        }

        if (eventName === 'staff.created') {
          setStaffDirectory((prev) => {
            if (prev.some((s) => s.id === data.id)) return prev;
            return [...prev, data];
          });
        }

        if (eventName === 'message.updated') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === data.message_id ? { ...m, content: data.content, is_edited: true } : m
            )
          );
        }

        if (eventName === 'message.deleted') {
          setMessages((prev) => prev.filter((m) => m.id !== data.message_id));
        }

        if (eventName === 'memo.acknowledged') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === data.message_id
                ? {
                    ...m,
                    acknowledgments: {
                      count: data.count,
                      names: data.names,
                      user_acknowledged: m.acknowledgments?.user_acknowledged || data.acknowledged_by === staff?.id
                    }
                  }
                : m
            )
          );
        }

        if (eventName === 'dm.read') {
          if (curTarget?.type === 'dm' && curTarget.id === data.reader_id) {
            setMessages((prev) =>
              prev.map((m) => (m.sender_id === staff?.id ? { ...m, is_read: true } : m))
            );
          }
        }

        if (eventName === 'typing.indicator' && data.staff_id !== staff?.id) {
          const matchesChannel =
            data.target_type === 'channel' && curTarget?.type === 'channel' && data.channel_id === curTarget.id;
          const matchesDm =
            data.target_type === 'dm' && curTarget?.type === 'dm' && data.staff_id === curTarget.id;
          if (matchesChannel || matchesDm) {
            setTypingMap((prev) => ({
              ...prev,
              [data.staff_id]: { name: data.staff_name || 'Colleague', expiresAt: Date.now() + 4500 }
            }));
          }
        }

        if (eventName === 'channel.updated') {
          setChannels((prev) =>
            prev.map((c) =>
              c.id === data.channel_id ? { ...c, name: data.name, description: data.description } : c
            )
          );
          if (curTarget?.type === 'channel' && curTarget.id === data.channel_id) {
            setActiveTarget((prev) => ({
              ...prev,
              data: { ...prev.data, name: data.name, description: data.description }
            }));
          }
        }

        if (eventName === 'channel.deleted') {
          setChannels((prev) => prev.filter((c) => c.id !== data.channel_id));
          if (curTarget?.type === 'channel' && curTarget.id === data.channel_id) {
            handleCloseConversation();
          }
        }
      },
      () => {}
    );

    return () => stream.disconnect();
  }, [token, staff?.id, loadInitialData]);

  // Handlers
  const handleSendMessage = async (payload) => {
    if (!activeTarget) return;

    try {
      if (activeTarget.type === 'channel') {
        const res = await apiClient.post(`/channels/${activeTarget.id}/messages`, payload);
        if (res.data?.success) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === res.data.message.id)) return prev;
            return [...prev, res.data.message];
          });
          if (payload.attachments?.length > 0) {
            setFilesRefreshKey((k) => k + 1);
          }
        }
      } else {
        const res = await apiClient.post(`/direct-messages/${activeTarget.id}`, payload);
        if (res.data?.success) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === res.data.message.id)) return prev;
            return [...prev, res.data.message];
          });
          setStaffDirectory((prev) =>
            prev.map((s) =>
              s.id === activeTarget.id
                ? { ...s, has_dm_history: true, last_dm_at: res.data.message.created_at || new Date().toISOString() }
                : s
            )
          );
        }
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to send message');
    }
  };

  const handleTogglePin = async (messageId) => {
    try {
      const res = await apiClient.post(`/messages/${messageId}/pin`);
      if (res.data?.success) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, is_pinned: res.data.is_pinned } : m))
        );
      }
    } catch (err) {
      console.error('Failed to toggle pin', err);
    }
  };

  const handleToggleReaction = async (messageId, emoji) => {
    try {
      const res = await apiClient.post(`/messages/${messageId}/reactions`, { emoji });
      if (res.data?.success) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions: res.data.data.reactions } : m))
        );
      }
    } catch (err) {
      console.error('Failed to toggle reaction', err);
    }
  };

  const handleJoinChannel = async (channelId) => {
    try {
      const res = await apiClient.post(`/channels/${channelId}/join`);
      if (res.data?.success) {
        await loadInitialData();
        if (activeTarget?.id === channelId) {
          loadMessages(activeTarget);
        }
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Unable to join channel');
    }
  };

  const handleLeaveChannel = async (channelId) => {
    try {
      const res = await apiClient.post(`/channels/${channelId}/leave`);
      if (res.data?.success) {
        await loadInitialData();
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Unable to leave channel');
    }
  };

  const handleAddChannelMembers = async (channelId, staffIds) => {
    try {
      const res = await apiClient.post(`/channels/${channelId}/members`, { staff_ids: staffIds });
      if (res.data?.success) {
        setChannelMembers(res.data.members || []);
        await loadInitialData();
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Unable to add members to channel');
    }
  };

  const handleRemoveChannelMember = async (channelId, targetStaffId) => {
    try {
      const res = await apiClient.delete(`/channels/${channelId}/members/${targetStaffId}`);
      if (res.data?.success) {
        setChannelMembers((prev) => prev.filter((m) => m.id !== targetStaffId));
        await loadInitialData();
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Unable to remove member from channel');
    }
  };

  const handleUpdateChannel = async (channelId, payload) => {
    try {
      const res = await apiClient.put(`/channels/${channelId}`, payload);
      if (res.data?.success) {
        setChannels((prev) =>
          prev.map((c) => (c.id === channelId ? { ...c, ...payload } : c))
        );
        if (activeTarget?.type === 'channel' && activeTarget.id === channelId) {
          setActiveTarget((prev) => ({ ...prev, data: { ...prev.data, ...payload } }));
        }
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to update channel');
    }
  };

  const handleDeleteChannel = async (channelId) => {
    try {
      const res = await apiClient.delete(`/channels/${channelId}`);
      if (res.data?.success) {
        setChannels((prev) => prev.filter((c) => c.id !== channelId));
        if (activeTarget?.type === 'channel' && activeTarget.id === channelId) {
          handleCloseConversation();
        }
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to archive channel');
    }
  };

  const handleForwardMessage = async (messageId, targetType, targetId) => {
    try {
      const res = await apiClient.post(`/messages/${messageId}/forward`, {
        target_type: targetType,
        target_id: targetId
      });
      if (res.data?.success) {
        setActiveToast({
          title: 'Message Forwarded',
          message: 'The message has been forwarded successfully.',
          type: 'memo'
        });
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to forward message');
    }
  };

  const handleEmitTyping = () => {
    if (!activeTarget?.id || !token) return;
    apiClient.post('/typing', {
      target_type: activeTarget.type,
      target_id: activeTarget.id
    }).catch(() => {});
  };

  const handleChannelCreated = async (newChannelId) => {
    try {
      const res = await apiClient.get('/channels');
      if (res.data?.success) {
        const fetched = res.data.channels || [];
        setChannels(fetched);
        const created = fetched.find((c) => c.id === newChannelId);
        if (created) {
          setActiveTarget({ type: 'channel', id: created.id, data: created });
          setMobileView('chat');
        }
      }
    } catch {
      loadInitialData();
    }
  };

  const handleCheckoutVisitor = async (alertId) => {
    try {
      const res = await apiClient.post(`/gate-alerts/${alertId}/checkout`);
      if (res.data?.success) {
        setGateAlerts((prev) =>
          prev.map((a) => (a.id === alertId ? { ...a, status: 'CHECKED_OUT', departure_time: new Date().toISOString() } : a))
        );
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to record visitor checkout');
    }
  };

  const handleSelectStaffForDM = (member) => {
    const fullRecord = staffDirectory.find((s) => s.id === member.id) || member;
    setActiveTarget({ type: 'dm', id: fullRecord.id, data: fullRecord });
    setMobileView('chat');
  };

  const handleEnableNotifications = async () => {
    const res = await enableNotificationsFlow();
    setNotificationPermission(res.permission);
    if (res.permission === 'denied') {
      alert('Notifications are blocked in your browser settings. Please allow notifications for this site in the address bar lock icon.');
    } else if (res.permission === 'granted') {
      setActiveToast({
        title: res.pushSubscribed ? 'Background Push & Sound Enabled' : 'Desktop Alerts & Sound Enabled',
        message: res.pushSubscribed
          ? 'You will now receive instant alerts with sound even when CampusConnect is closed.'
          : 'Desktop alerts and sound chimes are active while CampusConnect is open.',
        type: 'memo'
      });
    }
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    persistSoundEnabled(next);
    if (next) {
      playNotificationSound('message');
    }
  };

  const handleInstallPwa = async () => {
    const promptEvent = deferredInstallPrompt || window.__deferredInstallPrompt;
    if (promptEvent) {
      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === 'accepted') {
          setIsInstalledPwa(true);
        }
        window.__deferredInstallPrompt = null;
        setDeferredInstallPrompt(null);
        return;
      } catch {
        // Fall through to manual install guide
      }
    }
    setIsInstallGuideOpen(true);
  };

  const handleEditMessage = async (messageId, newContent) => {
    try {
      const res = await apiClient.put(`/messages/${messageId}`, { content: newContent });
      if (res.data?.success) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, content: newContent, is_edited: true } : m))
        );
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to edit message');
    }
  };

  const handleDeleteMessage = async (messageId) => {
    try {
      const res = await apiClient.delete(`/messages/${messageId}`);
      if (res.data?.success) {
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete message');
    }
  };

  const handleAcknowledgeMemo = async (messageId) => {
    try {
      const res = await apiClient.post(`/messages/${messageId}/acknowledge`);
      if (res.data?.success) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, acknowledgments: res.data.acknowledgments } : m
          )
        );
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to acknowledge circular');
    }
  };

  const handleSelectTarget = (nextTarget) => {
    setActiveTarget(nextTarget);
    setMobileView('chat');
  };

  const handleJumpToSearchResult = (res) => {
    if (res.type === 'channel') {
      const ch = channels.find((c) => c.id === res.id);
      if (ch) handleSelectTarget({ type: 'channel', id: ch.id, data: ch });
    } else if (res.type === 'dm') {
      const person = staffDirectory.find((s) => s.id === res.id);
      if (person) handleSelectTarget({ type: 'dm', id: person.id, data: person });
    }
  };

  const currentPinnedCount = messages.filter((m) => m.is_pinned).length;
  const totalUnreadCount =
    channels.reduce((sum, c) => sum + (c.unread_count || 0), 0) +
    staffDirectory.reduce((sum, s) => sum + (s.unread_dm_count || 0), 0);
  const isChannel = activeTarget?.type === 'channel';
  const isBroadcastReadOnly =
    isChannel &&
    activeTarget?.data?.type === 'CAMPUS_BROADCAST' &&
    !permissions?.can_post_official_memo;

  const showPushBanner = Boolean(token) && !pushBannerDismissed && (notificationPermission === 'default' || isIosSafariHint);

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-zinc-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden font-sans relative">

      {/* Prominent Top Background Push Prompt Banner (so every staff/student enables background notifications) */}
      {showPushBanner && (
        <div className="bg-indigo-700 text-white px-3 py-2 flex items-center justify-between gap-2 text-xs flex-shrink-0 z-30 shadow-sm">
          <div className="flex items-center space-x-2 min-w-0">
            <BellRing className="w-4 h-4 text-amber-300 flex-shrink-0 animate-bounce" />
            <span className="truncate sm:whitespace-normal font-medium">
              {isIosSafariHint
                ? 'On iPhone: tap Share → "Add to Home Screen" and open CampusConnect to receive background notifications.'
                : 'Turn on notifications to get instant alerts even when CampusConnect is closed.'}
            </span>
          </div>
          <div className="flex items-center space-x-1.5 flex-shrink-0">
            {!isIosSafariHint && (
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="px-3 py-1 rounded-md bg-white text-indigo-800 hover:bg-indigo-50 font-bold text-[11px] shadow-sm whitespace-nowrap"
              >
                Enable Alerts
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPushBannerDismissed(true);
                sessionStorage.setItem('campus_push_banner_dismissed', '1');
              }}
              title="Dismiss for this session"
              className="p-1 rounded hover:bg-white/15 text-indigo-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 w-full overflow-hidden relative">
      
      {/* Real-time Toast Banner for Gate Visitors & Urgent Memos */}
      {activeToast && (
        <div className="fixed top-3 inset-x-3 sm:inset-x-auto sm:top-4 sm:right-4 z-50 sm:max-w-sm p-3.5 sm:p-4 rounded-xl bg-white dark:bg-slate-900 border-2 border-amber-500 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                {activeToast.type === 'visitor' ? <ShieldAlert className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">{activeToast.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-snug">{activeToast.message}</p>
              </div>
            </div>
            <button
              onClick={() => setActiveToast(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Pane 1: Left Navigation & Chats List (Full-screen on mobile when mobileView==='list'; docked left pane on lg+) */}
      <div className={`${mobileView === 'list' ? 'flex' : 'hidden'} lg:flex w-full lg:w-72 h-full flex-shrink-0`}>
        <Sidebar
          channels={channels}
          staffDirectory={staffDirectory}
          activeTarget={activeTarget}
          onSelectTarget={handleSelectTarget}
          onOpenCreateChannel={() => setIsCreateChannelOpen(true)}
          onOpenGateModal={() => {
            if (permissions?.is_security_desk) {
              setIsGateModalOpen(true);
            } else {
              setIsRightPanelOpen(true);
            }
          }}
          onOpenDirectory={() => setIsDirectoryOpen(true)}
          onOpenAddStaff={() => setIsAddStaffOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenSearch={() => setIsSearchOpen(true)}
          gateAlertCount={gateAlerts.filter((a) => a.status === 'CHECKED_IN').length}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
          notificationPermission={notificationPermission}
          soundEnabled={soundEnabled}
          onEnableNotifications={handleEnableNotifications}
          onToggleSound={handleToggleSound}
          canInstallPwa={!isInstalledPwa}
          onInstallPwa={handleInstallPwa}
        />
      </div>

      {/* Pane 2: Central Discussion & Message Stream (Full-screen on mobile when mobileView==='chat'; always visible on lg+) */}
      <main className={`${mobileView === 'chat' ? 'flex' : 'hidden'} lg:flex flex-1 flex-col h-full bg-white dark:bg-slate-900 overflow-hidden min-w-0`}>
        <MessageStream
          target={activeTarget}
          messages={messages}
          hasMore={hasMore}
          loadingMore={loadingMore}
          onLoadMore={handleLoadMore}
          onTogglePin={handleTogglePin}
          onToggleReaction={handleToggleReaction}
          onOpenPinnedDrawer={() => setIsPinnedDrawerOpen(true)}
          pinnedCount={currentPinnedCount}
          isRightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={() => setIsRightPanelOpen((o) => !o)}
          onJoinChannel={handleJoinChannel}
          onLeaveChannel={handleLeaveChannel}
          onBackToList={handleCloseConversation}
          totalUnreadCount={totalUnreadCount}
          onOpenSearch={() => setIsSearchOpen(true)}
          onReplyToMessage={(msg) => setReplyingTo(msg)}
          onEditMessage={handleEditMessage}
          onDeleteMessage={handleDeleteMessage}
          onAcknowledgeMemo={handleAcknowledgeMemo}
          onForwardMessage={(msg) => setForwardingMessage(msg)}
          typingUsers={Object.values(typingMap).map((v) => v.name)}
        />

        {activeTarget && (
          <MessageComposer
            onSendMessage={handleSendMessage}
            channelType={activeTarget?.data?.type}
            isChannel={isChannel}
            readOnly={isBroadcastReadOnly}
            disabled={!token || !activeTarget}
            replyingTo={replyingTo}
            onCancelReply={() => setReplyingTo(null)}
            mentionableStaff={isChannel ? (channelMembers.length > 0 ? channelMembers : staffDirectory) : []}
            onTyping={handleEmitTyping}
          />
        )}
      </main>

      {/* Pane 3: Right Context Panel (Full-screen overlay on mobile, slide-over on tablet, docked pane on xl+) */}
      {isRightPanelOpen && activeTarget && (
        <>
          <div
            onClick={() => setIsRightPanelOpen(false)}
            className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] xl:hidden"
          />
          <div className="fixed inset-0 sm:inset-y-0 sm:right-0 sm:left-auto z-40 shadow-2xl xl:static xl:shadow-none">
            <RightPanel
              target={activeTarget}
              gateAlerts={gateAlerts}
              onOpenGateModal={() => {
                if (permissions?.is_security_desk) {
                  setIsGateModalOpen(true);
                } else {
                  setIsRightPanelOpen(true);
                }
              }}
              onCheckoutVisitor={handleCheckoutVisitor}
              onSelectStaff={(m) => {
                handleSelectStaffForDM(m);
                if (window.innerWidth < 1280) setIsRightPanelOpen(false);
              }}
              onAddChannelMembers={handleAddChannelMembers}
              onRemoveChannelMember={handleRemoveChannelMember}
              onUpdateChannel={handleUpdateChannel}
              onDeleteChannel={handleDeleteChannel}
              staffDirectory={staffDirectory}
              channelMembers={channelMembers}
              filesRefreshKey={filesRefreshKey}
              onClose={() => setIsRightPanelOpen(false)}
            />
          </div>
        </>
      )}

      {/* Mobile / Browser PWA Install Guide Modal (shown when native 1-tap prompt isn't available) */}
      {isInstallGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-900/65 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-4 bg-indigo-700 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <img src="/icon-192.png" alt="CampusConnect" className="w-8 h-8 rounded-lg bg-white p-0.5" />
                <div>
                  <h3 className="text-sm font-bold leading-tight">Install CampusConnect</h3>
                  <p className="text-[11px] text-indigo-100">Add to your phone Home Screen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsInstallGuideOpen(false)}
                className="p-1 rounded-md hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs text-slate-700 dark:text-slate-300">
              {isIosSafariHint ? (
                <div className="space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-white">On iPhone / iPad (Safari):</p>
                  <ol className="list-decimal pl-5 space-y-1.5">
                    <li>Tap the <strong>Share</strong> icon (<span className="font-mono">↑</span>) at the bottom of Safari.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> in the top-right corner, then open CampusConnect from your Home Screen.</li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-white">On Android (Chrome / Edge / Samsung Internet):</p>
                  <ol className="list-decimal pl-5 space-y-1.5">
                    <li>Tap the <strong>browser menu</strong> (<strong>⋮</strong> in the top-right corner).</li>
                    <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                    <li>Confirm <strong>Install</strong> to place CampusConnect on your Home Screen with full-screen &amp; push alerts.</li>
                  </ol>
                </div>
              )}
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsInstallGuideOpen(false)}
                  className="px-4 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <VisitorCheckInModal
        isOpen={isGateModalOpen}
        onClose={() => setIsGateModalOpen(false)}
        staffList={staffDirectory}
        onSuccess={(newAlert) => {
          setGateAlerts((prev) => {
            if (prev.some((a) => a.id === newAlert.id)) return prev;
            return [newAlert, ...prev];
          });
        }}
      />

      <PinnedMemosModal
        isOpen={isPinnedDrawerOpen}
        onClose={() => setIsPinnedDrawerOpen(false)}
        channelId={activeTarget?.id}
        channelName={activeTarget?.data?.name || ''}
      />

      <CreateChannelModal
        isOpen={isCreateChannelOpen}
        onClose={() => setIsCreateChannelOpen(false)}
        onSuccess={handleChannelCreated}
        staffList={staffDirectory}
      />

      <DirectoryModal
        isOpen={isDirectoryOpen}
        onClose={() => setIsDirectoryOpen(false)}
        onStartDM={handleSelectStaffForDM}
        onDataChanged={loadInitialData}
      />

      <ForwardMessageModal
        isOpen={Boolean(forwardingMessage)}
        onClose={() => setForwardingMessage(null)}
        message={forwardingMessage}
        channels={channels}
        staffList={staffDirectory}
        currentStaffId={staff?.id}
        onForward={handleForwardMessage}
      />

      <AddStaffModal
        isOpen={isAddStaffOpen}
        onClose={() => setIsAddStaffOpen(false)}
        onStaffCreated={(newStaff) => {
          setStaffDirectory((prev) => {
            if (prev.some((s) => s.id === newStaff.id)) return prev;
            return [...prev, newStaff];
          });
          loadInitialData();
        }}
        onDepartmentCreated={loadInitialData}
        onStartDM={handleSelectStaffForDM}
      />

      <ProfileSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      <SearchMessagesModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onJumpToResult={handleJumpToSearchResult}
      />

      <LoginModal
        isOpen={signedOut}
        onClose={() => {}}
      />

      </div>
    </div>
  );
}
