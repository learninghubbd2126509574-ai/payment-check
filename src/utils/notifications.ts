/**
 * Browser & PWA OS notification utilities for Unity Earning.
 * Prefers ServiceWorkerRegistration.showNotification() so Android Chrome/PWA
 * displays real system notifications, with a desktop Notification fallback.
 * Also supports background periodic-sync registration and catch-up ID tracking.
 */

export type NotificationPermissionState = NotificationPermission | 'unsupported';

const ADMIN_NOTIF_PREF_KEY = 'unity_notif_admin_enabled';
const MEMBER_NOTIF_PREF_PREFIX = 'unity_notif_member_enabled_';
const SEEN_SUBMISSIONS_KEY = 'unity_seen_submission_ids_v1';
const MAX_SEEN_IDS = 500;

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission || 'denied';
  }
}

export async function registerBackgroundSyncPermission(): Promise<'registered' | 'unsupported' | 'denied'> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const periodicSync = (
      registration as ServiceWorkerRegistration & {
        periodicSync?: {
          register: (tag: string, options: { minInterval: number }) => Promise<void>;
        };
      }
    ).periodicSync;

    if (!periodicSync) {
      return 'unsupported';
    }

    if (navigator.permissions?.query) {
      try {
        const status = await navigator.permissions.query({
          name: 'periodic-background-sync' as PermissionName,
        });
        if (status.state === 'denied') return 'denied';
      } catch {
        // Browser doesn't support querying periodic-background-sync
      }
    }

    await periodicSync.register('unity-earning-bg-sync', {
      minInterval: 60 * 60 * 1000, // browser may throttle further on battery saver
    });
    return 'registered';
  } catch {
    return 'unsupported';
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Prepares Web Push subscription if a VAPID public key is configured via VITE_FCM_VAPID_KEY.
 * Safe no-op when unconfigured so no console errors appear.
 */
export async function subscribeToWebPushIfConfigured(): Promise<PushSubscription | null> {
  const vapidKey = import.meta.env.VITE_FCM_VAPID_KEY;
  if (!vapidKey || typeof vapidKey !== 'string' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!('PushManager' in window) || getNotificationPermission() !== 'granted') {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    if (existing) return existing;

    const appServerKey = urlBase64ToUint8Array(vapidKey.trim());
    return await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appServerKey.buffer as ArrayBuffer,
    });
  } catch {
    return null;
  }
}

export function loadSeenSubmissionIds(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN_SUBMISSIONS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return null;
  }
}

export function saveSeenSubmissionIds(ids: Set<string>): void {
  try {
    const arr = Array.from(ids);
    const trimmed = arr.length > MAX_SEEN_IDS ? arr.slice(arr.length - MAX_SEEN_IDS) : arr;
    localStorage.setItem(SEEN_SUBMISSIONS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export function getAdminNotificationPref(): boolean {
  try {
    const val = localStorage.getItem(ADMIN_NOTIF_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setAdminNotificationPref(enabled: boolean): void {
  try {
    localStorage.setItem(ADMIN_NOTIF_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage failures
  }
}

export function getMemberNotificationPref(memberId: string): boolean {
  if (!memberId) return true;
  try {
    const val = localStorage.getItem(`${MEMBER_NOTIF_PREF_PREFIX}${memberId}`);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setMemberNotificationPref(memberId: string, enabled: boolean): void {
  if (!memberId) return;
  try {
    localStorage.setItem(`${MEMBER_NOTIF_PREF_PREFIX}${memberId}`, enabled ? 'true' : 'false');
  } catch {
    // ignore storage failures
  }
}

export function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.34);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Audio playback may be blocked before user gesture
  }
}

export interface LocalNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  data?: Record<string, unknown>;
}

export async function showLocalNotification(payload: LocalNotificationPayload): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & { vibrate?: number[] } = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || `unity-earning-${Date.now()}`,
    vibrate: [200, 100, 200],
    data: {
      url: '/',
      ...(payload.data || {}),
    },
  };

  // Prefer Service Worker notification (required on Android Chrome / installed PWA)
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(payload.title, options);
        return true;
      }
    } catch {
      // Fall through to standard Notification constructor
    }
  }

  try {
    new Notification(payload.title, options);
    return true;
  } catch {
    return false;
  }
}
