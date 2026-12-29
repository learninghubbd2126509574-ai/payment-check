import { useState, useEffect } from 'react';
import { Bell, BellOff, BellRing, Send } from 'lucide-react';
import {
  getNotificationPermission,
  requestNotificationPermission,
  registerBackgroundSyncPermission,
  subscribeToWebPushIfConfigured,
  showLocalNotification,
  playNotificationChime,
  NotificationPermissionState,
} from '../utils/notifications';

interface NotificationToggleCardProps {
  enabled: boolean;
  onEnabledChange: (next: boolean) => void;
  title: string;
  description: string;
  testTitle: string;
  testBody: string;
}

export function NotificationToggleCard({
  enabled,
  onEnabledChange,
  title,
  description,
  testTitle,
  testBody,
}: NotificationToggleCardProps) {
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [bgSyncStatus, setBgSyncStatus] = useState<'registered' | 'unsupported' | 'denied' | null>(
    null
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  useEffect(() => {
    setPermission(getNotificationPermission());
  }, []);

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleEnable = async () => {
    const result = await requestNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      onEnabledChange(true);
      const bgStatus = await registerBackgroundSyncPermission();
      setBgSyncStatus(bgStatus);
      await subscribeToWebPushIfConfigured();
      playNotificationChime();
      await showLocalNotification({
        title: testTitle,
        body: 'নোটিফিকেশন ও ব্যাকগ্রাউন্ড সিঙ্ক চালু হয়েছে! নতুন নাম্বার এলে অ্যালার্ট পাবেন।',
        tag: 'unity-notif-enabled',
      });
      showTempFeedback(
        bgStatus === 'registered'
          ? 'নোটিফিকেশন ও ব্যাকগ্রাউন্ড পারমিশন চালু হয়েছে।'
          : 'নোটিফিকেশন চালু হয়েছে।'
      );
    } else if (result === 'denied') {
      onEnabledChange(false);
      showTempFeedback('ব্রাউজার থেকে নোটিফিকেশন ব্লক করা আছে।');
    } else {
      showTempFeedback('নোটিফিকেশন পারমিশন দেওয়া হয়নি।');
    }
  };

  const handleToggle = async () => {
    if (permission !== 'granted') {
      await handleEnable();
      return;
    }
    const next = !enabled;
    onEnabledChange(next);
    if (next) {
      const bgStatus = await registerBackgroundSyncPermission();
      setBgSyncStatus(bgStatus);
      await subscribeToWebPushIfConfigured();
    }
    showTempFeedback(next ? 'নোটিফিকেশন চালু করা হয়েছে।' : 'নোটিফিকেশন বন্ধ করা হয়েছে।');
  };

  const handleTest = async () => {
    setIsTesting(true);
    try {
      playNotificationChime();
      const sent = await showLocalNotification({
        title: testTitle,
        body: testBody,
        tag: `unity-notif-test-${Date.now()}`,
      });
      showTempFeedback(
        sent ? 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে!' : 'প্রথমে নোটিফিকেশন পারমিশন চালু করুন।'
      );
    } finally {
      setIsTesting(false);
    }
  };

  const isActive = permission === 'granted' && enabled;

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
        isActive
          ? 'bg-emerald-50/70 border-emerald-200/90'
          : permission === 'denied'
          ? 'bg-red-50/60 border-red-200/80'
          : 'bg-amber-50/70 border-amber-200/80'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isActive
                ? 'bg-emerald-100 text-emerald-700'
                : permission === 'denied'
                ? 'bg-red-100 text-red-700'
                : 'bg-amber-100 text-amber-700'
            }`}
          >
            {isActive ? (
              <BellRing className="w-4 h-4" />
            ) : permission === 'denied' ? (
              <BellOff className="w-4 h-4" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <h4 className="text-xs font-bold text-slate-900">{title}</h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">{description}</p>
          </div>
        </div>

        {permission === 'unsupported' ? (
          <span className="text-[11px] font-medium text-slate-500 shrink-0">সাপোর্টেড নয়</span>
        ) : permission === 'granted' ? (
          <button
            type="button"
            onClick={handleToggle}
            className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
              enabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-white border border-slate-300 hover:bg-slate-100 text-slate-700'
            }`}
          >
            {enabled ? 'চালু আছে' : 'চালু করুন'}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleEnable}
            className="min-h-[34px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            অনুমতি দিন
          </button>
        )}
      </div>

      {(isActive || permission === 'denied' || feedback) && (
        <div className="space-y-1.5 pt-1.5 border-t border-black/5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {permission === 'denied' ? (
              <p className="text-[11px] text-red-700 leading-relaxed">
                ফোনের ব্রাউজার সেটিংস → Site settings → Notifications থেকে এই সাইটের জন্য Allow করে দিন।
              </p>
            ) : feedback ? (
              <span className="text-[11px] font-semibold text-emerald-800">{feedback}</span>
            ) : (
              <span className="text-[11px] text-slate-600">
                {bgSyncStatus === 'registered'
                  ? 'নোটিফিকেশন ও ব্যাকগ্রাউন্ড সিঙ্ক চালু আছে।'
                  : 'নোটিফিকেশন চালু আছে — অ্যাপ খুললেই মিস হওয়া নাম্বারও জানাবে।'}
              </span>
            )}

            {isActive && (
              <button
                type="button"
                disabled={isTesting}
                onClick={handleTest}
                className="min-h-[30px] px-2.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3 h-3" />
                <span>টেস্ট নোটিফিকেশন</span>
              </button>
            )}
          </div>

          {isActive && (
            <p className="text-[10px] text-slate-500 leading-relaxed">
              ফোন টিপস: App Info → Battery থেকে <strong>Unrestricted / Background data</strong> চালু রাখুন। অ্যাপ পুরোপুরি বন্ধ (force-kill) থাকলেও সাথে সাথে পুশ পেতে হলে FCM/Web Push সার্ভার যুক্ত করতে হবে।
            </p>
          )}
        </div>
      )}
    </div>
  );
}
