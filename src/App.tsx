import { useState, useEffect, useRef } from 'react';
import {
  UniversalPayment,
  AppSettings,
  SubmittedNumberRecord,
  MemberAccount,
} from './types';
import { mfsStorage } from './services/storage';
import { Keypad } from './components/Keypad';
import { PaymentDisplay } from './components/PaymentDisplay';
import { AdminModal } from './components/AdminModal';
import { UserPortalModal } from './components/UserPortalModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { copyToClipboard } from './utils/clipboard';
import {
  getAdminNotificationPref,
  setAdminNotificationPref,
  getMemberNotificationPref,
  setMemberNotificationPref,
  registerBackgroundSyncPermission,
  loadSeenSubmissionIds,
  saveSeenSubmissionIds,
  showLocalNotification,
  playNotificationChime,
} from './utils/notifications';
import {
  Lock,
  User,
  ShieldCheck,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  BellRing,
  Copy,
  Check,
  X,
} from 'lucide-react';

interface LiveAlertBanner {
  id: string;
  submittedNumber: string;
  title: string;
  subtitle: string;
  target: 'admin' | 'member';
}

export default function App() {
  const [payments, setPayments] = useState<UniversalPayment[]>(mfsStorage.getPayments());
  const [appSettings, setAppSettings] = useState<AppSettings>(mfsStorage.getAppSettings());
  const [memberAccounts, setMemberAccounts] = useState<MemberAccount[]>(
    mfsStorage.getMemberAccounts()
  );
  const [submittedNumbers, setSubmittedNumbers] = useState<SubmittedNumberRecord[]>(
    mfsStorage.getSubmittedNumbers()
  );
  const [loggedInMember, setLoggedInMember] = useState<MemberAccount | null>(null);

  const [digits, setDigits] = useState<string>('');
  const [searchResults, setSearchResults] = useState<UniversalPayment[]>([]);
  const [selectedPayment, setSelectedPayment] = useState<UniversalPayment | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [isKeypadOpen, setIsKeypadOpen] = useState(true);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isUserPortalOpen, setIsUserPortalOpen] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  const [adminNotifEnabled, setAdminNotifEnabled] = useState<boolean>(() =>
    getAdminNotificationPref()
  );
  const [memberNotifEnabled, setMemberNotifEnabled] = useState<boolean>(true);
  const [liveAlert, setLiveAlert] = useState<LiveAlertBanner | null>(null);
  const [copiedLiveAlert, setCopiedLiveAlert] = useState(false);

  const hiddenInputRef = useRef<HTMLInputElement>(null);
  const seenSubmissionIdsRef = useRef<Set<string> | null>(null);
  const liveAlertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync with storage updates
  useEffect(() => {
    const unsubscribe = mfsStorage.subscribe(() => {
      setPayments(mfsStorage.getPayments());
      setAppSettings(mfsStorage.getAppSettings());
      const nextAccounts = mfsStorage.getMemberAccounts();
      setMemberAccounts(nextAccounts);
      setSubmittedNumbers(mfsStorage.getSubmittedNumbers());

      // Keep logged-in session synced or sign out if account was deleted by admin
      setLoggedInMember((prev) => {
        if (!prev) return null;
        return nextAccounts.find((a) => a.id === prev.id) || null;
      });

      if (digits.length === 3) {
        const matches = mfsStorage.searchByLast3Digits(digits);
        setSearchResults(matches);
      }
    });
    return unsubscribe;
  }, [digits]);

  const triggerVerification = (targetDigits: string = digits) => {
    if (targetDigits.length < 3) return;
    const matches = mfsStorage.searchByLast3Digits(targetDigits);
    setSearchResults(matches);
    setSelectedPayment(null);
    setHasSearched(true);
    setIsKeypadOpen(false);
  };

  // Handle digit input (from keypad or typing)
  const handleAddDigit = (digit: string) => {
    if (digits.length >= 3) {
      const newDigits = digit;
      setDigits(newDigits);
      setSelectedPayment(null);
      setHasSearched(false);
      return;
    }

    const nextDigits = digits + digit;
    setDigits(nextDigits);
    setSelectedPayment(null);

    if (nextDigits.length === 3) {
      triggerVerification(nextDigits);
    }
  };

  const handleDeleteDigit = () => {
    if (digits.length > 0) {
      const nextDigits = digits.slice(0, -1);
      setDigits(nextDigits);
      setHasSearched(false);
      setSelectedPayment(null);
      setSearchResults([]);
    }
  };

  const handleClearAllDigits = () => {
    setDigits('');
    setHasSearched(false);
    setSelectedPayment(null);
    setSearchResults([]);
    setIsKeypadOpen(true);
  };

  // Keyboard support for desktop users
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        isAdminOpen ||
        isUserPortalOpen ||
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'SELECT'
      ) {
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleAddDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteDigit();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (digits.length === 3) {
          triggerVerification(digits);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClearAllDigits();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [digits, isAdminOpen, isUserPortalOpen]);

  // Load per-account notification preference whenever a member logs in or out
  useEffect(() => {
    if (loggedInMember) {
      setMemberNotifEnabled(getMemberNotificationPref(loggedInMember.id));
    } else {
      setMemberNotifEnabled(true);
    }
  }, [loggedInMember]);

  // Listen for Service Worker notification taps to open the appropriate portal
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'UNITY_NOTIFICATION_CLICK') {
        const target = event.data?.data?.target;
        if (target === 'admin') {
          setIsAdminOpen(true);
        } else if (target === 'member') {
          setIsUserPortalOpen(true);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, []);

  // Trigger real-time & catch-up notifications for newly uploaded numbers (after initial cloud sync)
  useEffect(() => {
    if (!mfsStorage.hasSyncedSubmittedNumbers()) return;

    if (seenSubmissionIdsRef.current === null) {
      const persistedSeen = loadSeenSubmissionIds();
      if (persistedSeen === null) {
        // First visit on this device: silently record current IDs so we never spam history
        const seeded = new Set<string>(submittedNumbers.map((r) => r.id));
        seenSubmissionIdsRef.current = seeded;
        saveSeenSubmissionIds(seeded);
        return;
      }
      seenSubmissionIdsRef.current = persistedSeen;
    }

    const newRecords = submittedNumbers.filter((r) => !seenSubmissionIdsRef.current!.has(r.id));
    if (newRecords.length === 0) return;

    submittedNumbers.forEach((r) => seenSubmissionIdsRef.current!.add(r.id));
    saveSeenSubmissionIds(seenSubmissionIdsRef.current!);

    const assignedNewRecords = loggedInMember
      ? newRecords.filter(
          (r) =>
            r.assignedLeaderId === loggedInMember.id ||
            r.assignedTrainerId === loggedInMember.id
        )
      : [];

    const notifyAdmin = isAdminAuthenticated && adminNotifEnabled;
    const notifyMember = Boolean(
      loggedInMember && memberNotifEnabled && assignedNewRecords.length > 0
    );

    if (!notifyAdmin && !notifyMember) return;

    playNotificationChime();

    if (notifyMember) {
      const latest = assignedNewRecords[0];
      const count = assignedNewRecords.length;
      const leaderText = latest.assignedLeaderName || latest.teamLeaderName || '';
      const trainerText = latest.assignedTrainerName || '';
      const assignInfo = [leaderText && `লিডার: ${leaderText}`, trainerText && `ট্রেইনার: ${trainerText}`]
        .filter(Boolean)
        .join(' · ');

      const title =
        count > 1
          ? `Unity Earning · ${count}টি নতুন নাম্বার এসেছে!`
          : 'Unity Earning · নতুন নাম্বার এসেছে!';
      const body =
        count > 1
          ? `সর্বশেষ: ${latest.submittedNumber} · ${latest.provider} ৳${latest.amount.toFixed(0)} — দেখতে ট্যাপ করুন`
          : `${latest.submittedNumber} · ${latest.provider} ৳${latest.amount.toFixed(0)} — কপি করতে ট্যাপ করুন`;

      showLocalNotification({
        title,
        body,
        tag: `member-sub-${latest.id}`,
        data: { target: 'member', submissionId: latest.id },
      });
      setLiveAlert({
        id: latest.id,
        submittedNumber: latest.submittedNumber,
        title: count > 1 ? `${count}টি নতুন নাম্বার এসেছে!` : 'নতুন নাম্বার এসেছে!',
        subtitle: `${latest.provider} · ৳${latest.amount.toFixed(0)}${assignInfo ? ` · ${assignInfo}` : ''}`,
        target: 'member',
      });
    } else if (notifyAdmin) {
      const latest = newRecords[0];
      const count = newRecords.length;
      const leaderText = latest.assignedLeaderName || latest.teamLeaderName || '';
      const trainerText = latest.assignedTrainerName || '';
      const assignInfo = [leaderText && `লিডার: ${leaderText}`, trainerText && `ট্রেইনার: ${trainerText}`]
        .filter(Boolean)
        .join(' · ');

      const title =
        count > 1
          ? `Unity Earning · ${count}টি নতুন নাম্বার আপলোড হয়েছে`
          : 'Unity Earning · নতুন নাম্বার আপলোড হয়েছে';
      const body = `${latest.submittedNumber} · ${latest.provider} ৳${latest.amount.toFixed(0)}${assignInfo ? ` (${assignInfo})` : ''}`;

      showLocalNotification({
        title,
        body,
        tag: `admin-sub-${latest.id}`,
        data: { target: 'admin', submissionId: latest.id },
      });
      setLiveAlert({
        id: latest.id,
        submittedNumber: latest.submittedNumber,
        title: count > 1 ? `${count}টি নতুন নাম্বার আপলোড হয়েছে` : 'নতুন নাম্বার আপলোড হয়েছে',
        subtitle: `${latest.provider} · ৳${latest.amount.toFixed(0)}${assignInfo ? ` · ${assignInfo}` : ''}`,
        target: 'admin',
      });
    }

    setCopiedLiveAlert(false);
    if (liveAlertTimerRef.current) clearTimeout(liveAlertTimerRef.current);
    liveAlertTimerRef.current = setTimeout(() => setLiveAlert(null), 9000);
  }, [submittedNumbers, isAdminAuthenticated, adminNotifEnabled, loggedInMember, memberNotifEnabled]);

  // Register background periodic sync when notifications are already granted
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      registerBackgroundSyncPermission().catch(() => {});
    }
  }, []);

  useEffect(() => {
    return () => {
      if (liveAlertTimerRef.current) clearTimeout(liveAlertTimerRef.current);
    };
  }, []);

  const handleAdminNotifChange = (enabled: boolean) => {
    setAdminNotifEnabled(enabled);
    setAdminNotificationPref(enabled);
  };

  const handleMemberNotifChange = (enabled: boolean) => {
    setMemberNotifEnabled(enabled);
    if (loggedInMember) {
      setMemberNotificationPref(loggedInMember.id, enabled);
    }
  };

  const handleCopyLiveAlert = async (num: string) => {
    const ok = await copyToClipboard(num);
    if (ok) {
      setCopiedLiveAlert(true);
      setTimeout(() => setCopiedLiveAlert(false), 1800);
    }
  };

  // Lock background scroll while a modal is open on mobile/desktop
  useEffect(() => {
    if (!isAdminOpen && !isUserPortalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isAdminOpen, isUserPortalOpen]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col selection:bg-emerald-600 selection:text-white">
      {/* Top Navigation Bar */}
      <header className="w-full h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-40">
        <div className="max-w-5xl h-full mx-auto px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-6">
          {/* Brand Wordmark */}
          <a
            href="#verify-workspace"
            onClick={(e) => {
              e.preventDefault();
              handleClearAllDigits();
            }}
            className="text-sm sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Unity Earning
          </a>

          {/* Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#verify-workspace"
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              পেমেন্ট যাচাই
            </a>
            <button
              type="button"
              onClick={() => setIsKeypadOpen((prev) => !prev)}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ডিজিটাল কিপ্যাড
            </button>
            <a
              href="#supported-methods"
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              সাপোর্টেড মেথড
            </a>
          </nav>

          {/* Install, User Login & Admin Login Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              id="user-login-btn"
              onClick={() => setIsUserPortalOpen(true)}
              aria-label={loggedInMember ? 'মেম্বার পিকিং' : 'ইউজার লগইন'}
              title={loggedInMember ? 'মেম্বার পিকিং' : 'ইউজার লগইন'}
              className={`w-[38px] h-[38px] rounded-xl transition-colors flex items-center justify-center cursor-pointer shrink-0 border ${
                loggedInMember
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100 active:bg-slate-200'
              }`}
            >
              <User className="w-4 h-4 text-emerald-600 shrink-0" />
            </button>

            <button
              type="button"
              id="admin-login-btn"
              onClick={() => setIsAdminOpen(true)}
              aria-label={isAdminAuthenticated ? 'অ্যাডমিন প্যানেল' : 'অ্যাডমিন লগইন'}
              title={isAdminAuthenticated ? 'অ্যাডমিন প্যানেল' : 'অ্যাডমিন লগইন'}
              className={`w-[38px] h-[38px] rounded-xl transition-colors flex items-center justify-center cursor-pointer shrink-0 ${
                isAdminAuthenticated
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                  : 'bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950'
              }`}
            >
              <Lock
                className={`w-4 h-4 shrink-0 ${
                  isAdminAuthenticated ? 'text-emerald-700' : 'text-emerald-400'
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Top Executive Hero Band */}
      <section className="w-full bg-white border-b border-slate-200/70">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 text-center">
          <p className="text-xs font-semibold text-emerald-700 mb-1.5">
            তাৎক্ষণিক পেমেন্ট ভেরিফিকেশন সিস্টেম
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight max-w-xl mx-auto text-balance">
            দ্রুত ও নির্ভুল পেমেন্ট যাচাইকরণ
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-2 max-w-lg mx-auto leading-relaxed">
            প্রেরকের মোবাইল নম্বরের শেষ ৩টি সংখ্যা প্রদান করে তাৎক্ষণিকভাবে পেমেন্টের তথ্য নিশ্চিত করুন।
          </p>

          {/* Unboxed Supported Methods Metadata */}
          <div
            id="supported-methods"
            className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 mt-4 text-xs font-medium text-slate-500"
          >
            <span className="text-pink-700 font-semibold">bKash</span>
            <span aria-hidden="true">·</span>
            <span className="text-orange-700 font-semibold">Nagad</span>
            <span aria-hidden="true">·</span>
            <span className="text-purple-700 font-semibold">Rocket</span>
            <span aria-hidden="true">·</span>
            <span className="text-blue-700 font-semibold">Upay</span>
            <span aria-hidden="true">·</span>
            <span className="text-teal-700 font-semibold">QR Payment</span>
          </div>
        </div>
      </section>

      {/* Main Verification Workspace */}
      <main
        id="verify-workspace"
        className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left / Primary Column: 3-Digit Verification Input + Keypad */}
          <div className="lg:col-span-5 space-y-4 max-w-md mx-auto w-full lg:max-w-none">
            {/* 3-Digit OTP Input Card */}
            <div
              id="search-bar-box"
              onClick={() => {
                setIsKeypadOpen(true);
                hiddenInputRef.current?.focus();
              }}
              className={`w-full bg-white rounded-2xl border transition-colors p-5 sm:p-6 shadow-xs cursor-pointer ${
                digits.length === 3
                  ? 'border-emerald-600/60'
                  : 'border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">
                  শেষ ৩ ডিজিট সার্চ করুন
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {digits.length}/3 ডিজিট
                </span>
              </div>

              {/* Spacious 3-Digit Slots */}
              <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-[252px] mx-auto my-5">
                {[0, 1, 2].map((idx) => {
                  const hasChar = digits.length > idx;
                  const isCurrentSlot = digits.length === idx;
                  const char = hasChar ? digits[idx] : null;

                  return (
                    <div
                      key={idx}
                      className={`h-16 sm:h-[68px] rounded-xl flex items-center justify-center font-mono tabular-nums text-2xl sm:text-3xl font-bold transition-all duration-150 ${
                        hasChar
                          ? 'bg-slate-900 text-white border border-slate-900 shadow-xs'
                          : isCurrentSlot
                          ? 'bg-emerald-50/50 text-emerald-700 border-2 border-emerald-600 ring-4 ring-emerald-600/10'
                          : 'bg-slate-50 text-slate-300 border border-slate-200'
                      }`}
                    >
                      {hasChar ? char : isCurrentSlot ? '_' : '–'}
                    </div>
                  );
                })}
              </div>

              {/* Controls Row inside Input Card */}
              <div
                className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setIsKeypadOpen(!isKeypadOpen)}
                  className="min-h-[38px] px-2.5 -ml-2.5 rounded-lg flex items-center gap-1 text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{isKeypadOpen ? 'কিপ্যাড লুকান' : 'কিপ্যাড খুলুন'}</span>
                  {isKeypadOpen ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {digits.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleClearAllDigits}
                    className="min-h-[38px] px-2.5 -mr-2.5 rounded-lg flex items-center gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>রিসেট করুন</span>
                  </button>
                ) : (
                  <span className="text-slate-400">৩য় সংখ্যা দিলে অটো-যাচাই</span>
                )}
              </div>
            </div>

            {/* Hidden input for mobile/desktop native keyboard fallback */}
            <input
              ref={hiddenInputRef}
              type="text"
              inputMode="numeric"
              maxLength={3}
              value={digits}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, '').slice(0, 3);
                setDigits(val);
                if (val.length === 3) triggerVerification(val);
              }}
              className="sr-only"
              aria-hidden="true"
            />

            {/* Mobile-Only Result Slot */}
            {hasSearched && digits.length === 3 && (
              <div className="lg:hidden">
                <PaymentDisplay
                  searchedDigits={digits}
                  results={searchResults}
                  selectedPayment={selectedPayment}
                  onSelectPayment={(p) => setSelectedPayment(p)}
                  onClearSearch={handleClearAllDigits}
                  numberSubmissionEnabled={appSettings.numberSubmissionEnabled}
                  submittedNumbers={submittedNumbers}
                />
              </div>
            )}

            {/* Tactile Numeric Keypad */}
            {isKeypadOpen && (
              <div>
                <Keypad
                  onDigit={handleAddDigit}
                  onDelete={handleDeleteDigit}
                  onClear={handleClearAllDigits}
                  onSubmit={() => triggerVerification(digits)}
                />
              </div>
            )}
          </div>

          {/* Right Column (Desktop Live Receipt & Verification Guide Panel) */}
          <div className="hidden lg:block lg:col-span-7">
            {hasSearched && digits.length === 3 ? (
              <PaymentDisplay
                searchedDigits={digits}
                results={searchResults}
                selectedPayment={selectedPayment}
                onSelectPayment={(p) => setSelectedPayment(p)}
                onClearSearch={handleClearAllDigits}
                numberSubmissionEnabled={appSettings.numberSubmissionEnabled}
                submittedNumbers={submittedNumbers}
              />
            ) : (
              <div className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-xs p-8">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-5">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                  পেমেন্ট রিসিপ্ট এখানে প্রদর্শিত হবে
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-lg">
                  বাম পাশের ডিজিট বক্সে বা কীবোর্ড ব্যবহার করে প্রেরকের মোবাইল নম্বরের শেষ ৩টি সংখ্যা টাইপ করুন। সংখ্যা পূর্ণ হলেই স্বয়ংক্রিয়ভাবে রিয়েল-টাইম ডাটাবেস থেকে পেমেন্টের বিস্তারিত তথ্য দেখাবে।
                </p>

                <div className="mt-8 pt-6 border-t border-slate-100 grid grid-cols-3 gap-6 text-left">
                  <div>
                    <div className="text-xs font-mono font-bold text-emerald-700 mb-1">
                      01. ইনপুট দিন
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      নম্বরের শেষ ৩টি সংখ্যা দিন (যেমন: 049 বা 617)।
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-mono font-bold text-emerald-700 mb-1">
                      02. তাৎক্ষণিক ম্যাচিং
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      bKash, Nagad, Rocket, Upay ও QR Payment যাচাই হবে।
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-mono font-bold text-emerald-700 mb-1">
                      03. ডিজিটাল রিসিপ্ট
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      টাকার পরিমাণ, পেমেন্ট মেথড ও TrxID সাথে সাথে নিশ্চিত করুন।
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* User Login / Member Picking Portal Modal */}
      <UserPortalModal
        isOpen={isUserPortalOpen}
        onClose={() => setIsUserPortalOpen(false)}
        submittedNumbers={submittedNumbers}
        loggedInMember={loggedInMember}
        setLoggedInMember={setLoggedInMember}
        memberNotifEnabled={memberNotifEnabled}
        onMemberNotifChange={handleMemberNotifChange}
      />

      {/* Admin Login & Management Modal */}
      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        payments={payments}
        appSettings={appSettings}
        memberAccounts={memberAccounts}
        submittedNumbers={submittedNumbers}
        isAdminAuthenticated={isAdminAuthenticated}
        setIsAdminAuthenticated={setIsAdminAuthenticated}
        adminNotifEnabled={adminNotifEnabled}
        onAdminNotifChange={handleAdminNotifChange}
      />

      {/* Real-time Floating In-App Alert Banner with One-Tap Copy */}
      {liveAlert && (
        <div
          role="alert"
          className="fixed top-[calc(4rem+env(safe-area-inset-top))] left-3 right-3 sm:left-auto sm:right-5 sm:w-96 z-50 bg-slate-900 text-white rounded-2xl shadow-xl border border-slate-700 p-3.5 flex items-start gap-3"
        >
          <button
            type="button"
            onClick={() => {
              if (liveAlert.target === 'admin') {
                setIsAdminOpen(true);
              } else {
                setIsUserPortalOpen(true);
              }
              setLiveAlert(null);
            }}
            className="flex items-start gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{liveAlert.title}</p>
              <p className="text-sm font-mono font-bold text-emerald-400 tabular-nums truncate">
                {liveAlert.submittedNumber}
              </p>
              <p className="text-[11px] text-slate-300 truncate">{liveAlert.subtitle}</p>
            </div>
          </button>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              aria-label="বন্ধ করুন"
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleCopyLiveAlert(liveAlert.submittedNumber)}
              className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {copiedLiveAlert ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>কপি</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>কপি</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Clean Minimal Footer */}
      <footer className="mt-auto border-t border-slate-200/80 bg-white pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-xs text-slate-500">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            © {new Date().getFullYear()} <strong className="font-semibold text-slate-800">Unity Earning</strong> · সর্বস্বত্ব সংরক্ষিত।
          </span>
          <span className="text-slate-400">
            MFS &amp; QR Payment Verification Portal
          </span>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
