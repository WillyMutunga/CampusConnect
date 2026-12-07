import { apiClient } from '../api';

let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

/**
 * Unlock Web Audio on first user interaction (required by Chrome/Safari autoplay rules)
 */
export function initAudioUnlock() {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

export function isSoundEnabled() {
  return localStorage.getItem('campus_sound_enabled') !== 'false';
}

export function setSoundEnabled(enabled) {
  localStorage.setItem('campus_sound_enabled', enabled ? 'true' : 'false');
}

/**
 * Synthesize crisp WhatsApp-style notification chimes with Web Audio API
 * @param {'message' | 'urgent'} kind
 */
export function playNotificationSound(kind = 'message') {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes =
      kind === 'urgent'
        ? [
            { freq: 784, start: 0.0, dur: 0.14, gain: 0.18 },   // G5
            { freq: 1046.5, start: 0.13, dur: 0.14, gain: 0.2 }, // C6
            { freq: 1318.5, start: 0.26, dur: 0.24, gain: 0.18 } // E6
          ]
        : [
            { freq: 880, start: 0.0, dur: 0.11, gain: 0.14 },    // A5
            { freq: 1174.6, start: 0.09, dur: 0.18, gain: 0.15 } // D6
          ];

    notes.forEach(({ freq, start, dur, gain }) => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);

      gainNode.gain.setValueAtTime(0.0001, now + start);
      gainNode.gain.exponentialRampToValueAtTime(gain, now + start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  } catch {
    // Ignore audio errors if device blocks audio before gesture
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

export function isIosBrowserNotStandalone() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;
  return isIos && !isStandalone;
}

/**
 * Register /sw.js and subscribe browser/phone to VAPID Web Push
 */
export async function subscribeToWebPush() {
  if (!('serviceWorker' in navigator)) {
    return { ok: false, reason: 'Service Workers are not supported in this browser.' };
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;

    if (!('PushManager' in window)) {
      return { ok: true, pushSupported: false, registration };
    }

    const keyRes = await apiClient.get('/push/vapid-public-key');
    const vapidPublicKey = keyRes.data?.public_key;
    if (!vapidPublicKey) {
      return { ok: false, reason: 'Could not retrieve server VAPID public key.' };
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
      });
    }

    const subJson = subscription.toJSON();
    await apiClient.post('/push/subscribe', {
      endpoint: subJson.endpoint,
      keys: subJson.keys
    });

    return { ok: true, pushSupported: true, subscription, registration };
  } catch (err) {
    return {
      ok: false,
      reason: err?.message || 'Failed to subscribe to background push notifications.'
    };
  }
}

/**
 * User-initiated flow: ask browser permission, subscribe to VAPID Push, and play chime
 */
export async function enableNotificationsFlow() {
  if (!('Notification' in window)) {
    return { permission: 'unsupported', pushSubscribed: false };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return { permission, pushSubscribed: false };
  }

  playNotificationSound('message');
  const pushResult = await subscribeToWebPush();

  // Send a live test push so the user sees & hears it immediately
  if (pushResult.ok && pushResult.pushSupported) {
    apiClient.post('/push/test').catch(() => {});
  } else {
    try {
      new Notification('CampusConnect Alerts Active', {
        body: 'Desktop notifications and sound chimes are enabled.',
        icon: '/icon-192.png',
        tag: 'campus-alerts-enabled'
      });
    } catch {
      // ignore if constructor restricted
    }
  }

  return {
    permission,
    pushSubscribed: Boolean(pushResult.ok && pushResult.pushSupported),
    reason: pushResult.reason
  };
}

/**
 * Silent re-sync on login/persona switch if user already granted Notification permission
 */
export async function syncPushSubscriptionIfGranted() {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  const res = await subscribeToWebPush();
  return Boolean(res.ok && res.pushSupported);
}

/**
 * Trigger chime + native OS notification when a new message/circular/gate alert arrives
 */
export function notifyIncomingAlert({ title, body, tag, urgent = false, onClick }) {
  playNotificationSound(urgent ? 'urgent' : 'message');

  // Only fire foreground OS notification if user is in another tab/window or minimized
  const isOutsideApp = document.hidden || !document.hasFocus();
  if (!isOutsideApp && !urgent) return;

  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification(title, {
        body: (body || '').slice(0, 140),
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: tag || 'campus-alert',
        renotify: true,
        requireInteraction: Boolean(urgent)
      });
      n.onclick = () => {
        window.focus();
        n.close();
        if (onClick) onClick();
      };
    } catch {
      // Mobile Chrome requires ServiceWorker showNotification (handled via Web Push)
    }
  }
}

/**
 * Update browser tab title & OS app icon unread badge
 */
export function updateUnreadIndicators(totalUnread) {
  const baseTitle = 'CampusConnect | Academic Staff Portal';
  document.title = totalUnread > 0 ? `(${totalUnread}) ${baseTitle}` : baseTitle;

  if ('setAppBadge' in navigator) {
    try {
      if (totalUnread > 0) {
        navigator.setAppBadge(totalUnread);
      } else if ('clearAppBadge' in navigator) {
        navigator.clearAppBadge();
      }
    } catch {
      // ignore unsupported platform error
    }
  }
}
