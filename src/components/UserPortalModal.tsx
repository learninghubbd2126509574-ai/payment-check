import { useState, useMemo, useEffect, FormEvent } from 'react';
import { MemberAccount, SubmittedNumberRecord } from '../types';
import { mfsStorage } from '../services/storage';
import { copyToClipboard } from '../utils/clipboard';
import {
  X,
  Search,
  Calendar,
  Copy,
  Check,
  User,
  Eye,
  EyeOff,
  LogOut,
  ListChecks,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { NotificationToggleCard } from './NotificationToggleCard';

interface UserPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  submittedNumbers: SubmittedNumberRecord[];
  loggedInMember: MemberAccount | null;
  setLoggedInMember: (member: MemberAccount | null) => void;
  memberNotifEnabled: boolean;
  onMemberNotifChange: (enabled: boolean) => void;
}

export function UserPortalModal({
  isOpen,
  onClose,
  submittedNumbers,
  loggedInMember,
  setLoggedInMember,
  memberNotifEnabled,
  onMemberNotifChange,
}: UserPortalModalProps) {
  // Login form state
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Logged-in dashboard state
  const [activeTab, setActiveTab] = useState<'picking' | 'password'>('picking');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdatingPwd, setIsUpdatingPwd] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  // Show only numbers assigned to this logged-in Team Leader or Trainer
  const myPickingNumbers = useMemo(() => {
    if (!loggedInMember) return [];
    return submittedNumbers.filter(
      (rec) =>
        rec.assignedLeaderId === loggedInMember.id ||
        rec.assignedTrainerId === loggedInMember.id
    );
  }, [submittedNumbers, loggedInMember]);

  const availableDates = useMemo(() => {
    const map = new Map<string, string>();
    myPickingNumbers.forEach((item) => {
      if (!map.has(item.dateKey)) {
        map.set(item.dateKey, item.displayDate || item.dateKey);
      }
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateKey, displayDate]) => ({ dateKey, displayDate }));
  }, [myPickingNumbers]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myPickingNumbers.filter((item) => {
      if (selectedDateKey !== 'all' && item.dateKey !== selectedDateKey) {
        return false;
      }
      if (!q) return true;
      return (
        item.submittedNumber.toLowerCase().includes(q) ||
        (item.transactionId || '').toLowerCase().includes(q) ||
        (item.provider || '').toLowerCase().includes(q) ||
        (item.assignedLeaderName || '').toLowerCase().includes(q) ||
        (item.assignedTrainerName || '').toLowerCase().includes(q)
      );
    });
  }, [myPickingNumbers, selectedDateKey, searchQuery]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<
      string,
      { dateKey: string; displayDate: string; items: SubmittedNumberRecord[] }
    >();
    filteredRecords.forEach((item) => {
      const existing = groups.get(item.dateKey);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(item.dateKey, {
          dateKey: item.dateKey,
          displayDate: item.displayDate || item.dateKey,
          items: [item],
        });
      }
    });
    return Array.from(groups.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );
  }, [filteredRecords]);

  if (!isOpen) return null;

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setLoginError('');
    try {
      const res = await mfsStorage.authenticateMember(phoneInput, passwordInput);
      if (res.success && res.account) {
        setLoggedInMember(res.account);
        setPhoneInput('');
        setPasswordInput('');
        setActiveTab('picking');
      } else {
        setLoginError(res.error || 'ভুল নাম্বার বা পাসওয়ার্ড!');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setLoggedInMember(null);
    setPhoneInput('');
    setPasswordInput('');
    setLoginError('');
    setSelectedDateKey('all');
    setSearchQuery('');
    setActiveTab('picking');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwdFeedback(null);
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!loggedInMember) return;
    setPwdFeedback(null);

    if (newPassword.length < 4) {
      setPwdFeedback({ text: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।', tone: 'err' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdFeedback({ text: 'নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মিলেনি।', tone: 'err' });
      return;
    }

    setIsUpdatingPwd(true);
    try {
      const authCheck = await mfsStorage.authenticateMember(
        loggedInMember.phoneNumber,
        currentPassword
      );
      if (!authCheck.success) {
        setPwdFeedback({ text: 'বর্তমান পাসওয়ার্ড সঠিক নয়।', tone: 'err' });
        return;
      }

      const updated = await mfsStorage.resetMemberAccountPassword(
        loggedInMember.id,
        newPassword
      );
      if (updated.success) {
        setPwdFeedback({ text: 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।', tone: 'ok' });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPwdFeedback({ text: updated.error || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।', tone: 'err' });
      }
    } finally {
      setIsUpdatingPwd(false);
    }
  };

  const handleCopyNumber = async (id: string, num: string) => {
    const ok = await copyToClipboard(num);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const getProviderColor = (provider: string) => {
    switch (provider) {
      case 'bKash':
        return 'text-pink-700';
      case 'Nagad':
        return 'text-orange-700';
      case 'Rocket':
        return 'text-purple-700';
      case 'Upay':
        return 'text-blue-700';
      case 'QR Payment':
        return 'text-teal-700';
      default:
        return 'text-slate-700';
    }
  };

  const roleLabel =
    loggedInMember?.role === 'team_leader' ? 'টিম লিডার' : 'ট্রেইনার';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ইউজার পোর্টাল"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 text-emerald-400 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold tracking-tight truncate">
                {loggedInMember ? `${loggedInMember.name} · ${roleLabel}` : 'Unity Earning · ইউজার লগইন'}
              </h2>
              <p className="text-xs text-slate-400 truncate font-mono tabular-nums">
                {loggedInMember
                  ? loggedInMember.phoneNumber
                  : 'টিম লিডার ও ট্রেইনার অ্যাকাউন্ট লগইন'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: Login Form vs Logged-in Account Portal */}
        {!loggedInMember ? (
          <div className="p-6 sm:p-8">
            <form onSubmit={handleLogin} className="space-y-4 max-w-sm mx-auto py-4">
              <div className="text-center space-y-1.5 mb-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center text-slate-700 mb-3">
                  <User className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  অ্যাকাউন্টে লগইন করুন
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  অ্যাডমিনের তৈরি করা আপনার নাম্বার এবং পাসওয়ার্ড দিয়ে প্রবেশ করুন।
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="member-login-phone"
                  className="block text-xs font-semibold text-slate-700"
                >
                  নাম্বার
                </label>
                <input
                  id="member-login-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={40}
                  required
                  autoFocus
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    setLoginError('');
                  }}
                  placeholder="01XXXXXXXXX"
                  className="w-full h-12 px-4 text-base sm:text-sm font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:bg-white transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="member-login-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  পাসওয়ার্ড
                </label>
                <div className="relative">
                  <input
                    id="member-login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={64}
                    required
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      setLoginError('');
                    }}
                    placeholder="পাসওয়ার্ড লিখুন..."
                    className="w-full h-12 px-4 pr-12 text-base sm:text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:bg-white transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-1.5 top-1.5 min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {loginError && (
                <p className="text-xs text-red-600 font-medium text-center">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full h-12 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {isLoggingIn ? 'যাচাই হচ্ছে...' : 'লগইন করুন'}
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Logged-in Segmented Tabs */}
            <div className="px-5 sm:px-6 pt-4 pb-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('picking')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'picking'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>মেম্বার পিকিং ({myPickingNumbers.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('password');
                    setPwdFeedback(null);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'password'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>চেঞ্জ পাসওয়ার্ড</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[36px] px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>লগআউট</span>
              </button>
            </div>

            {activeTab === 'picking' ? (
              <>
                {/* Notification Permission Card + Filters Toolbar */}
                <div className="px-5 sm:px-6 py-3.5 bg-white border-b border-slate-100 space-y-3">
                  <NotificationToggleCard
                    enabled={memberNotifEnabled}
                    onEnabledChange={onMemberNotifChange}
                    title="নতুন নাম্বার নোটিফিকেশন"
                    description="অ্যাডমিন পিকিং সেট করে রাখলে নতুন নাম্বার আসার সাথে সাথে Unity Earning থেকে ফোনে নোটিফিকেশন যাবে।"
                    testTitle="Unity Earning · নতুন নাম্বার এসেছে!"
                    testBody="টেস্ট: 017XXXXXXXX — অ্যাকাউন্টের ভেতর থেকে কপি করতে পারবেন।"
                  />

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="নাম্বার বা TrxID খুঁজুন..."
                        className="w-full h-10 pl-10 pr-3 text-base sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:bg-white transition-colors"
                      />
                    </div>

                    <div className="relative sm:w-44 shrink-0">
                      <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={selectedDateKey}
                        onChange={(e) => setSelectedDateKey(e.target.value)}
                        aria-label="তারিখ নির্বাচন করুন"
                        className="w-full h-10 pl-9 pr-3 text-base sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 cursor-pointer"
                      >
                        <option value="all">সব তারিখ ({myPickingNumbers.length})</option>
                        {availableDates.map((d) => (
                          <option key={d.dateKey} value={d.dateKey}>
                            {d.displayDate}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Date-Grouped Member Picking List */}
                <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                  {groupedByDate.length === 0 ? (
                    <div className="py-12 text-center space-y-2">
                      <p className="text-sm font-semibold text-slate-700">
                        আপনার মেম্বার পিকিং-এ এখনো কোনো নাম্বার নেই
                      </p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                        অ্যাডমিন পিকিং-এ আপনার নাম সিলেক্ট করে রাখলে পেমেন্ট ভেরিফিকেশনের পর আপলোড হওয়া নাম্বারগুলো এখানে তারিখ অনুযায়ী দেখা যাবে।
                      </p>
                    </div>
                  ) : (
                    groupedByDate.map((group) => (
                      <section key={group.dateKey} className="space-y-2">
                        <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                          <h3 className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                            {group.displayDate}
                          </h3>
                          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {group.items.length}টি নাম্বার
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl bg-white overflow-hidden">
                          {group.items.map((record) => (
                            <div
                              key={record.id}
                              className="px-4 py-3.5 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="text-base font-bold font-mono tabular-nums text-slate-900 break-all">
                                  {record.submittedNumber}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                                  {(record.assignedLeaderName || record.teamLeaderName) && (
                                    <span className="font-semibold text-emerald-700">
                                      টিম লিডার: {record.assignedLeaderName || record.teamLeaderName}
                                    </span>
                                  )}
                                  {(record.assignedLeaderName || record.teamLeaderName) &&
                                    record.assignedTrainerName && (
                                      <span className="text-slate-300" aria-hidden="true">·</span>
                                    )}
                                  {record.assignedTrainerName && (
                                    <span className="font-semibold text-blue-700">
                                      ট্রেইনার: {record.assignedTrainerName}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 font-mono tabular-nums pt-0.5">
                                  <span>{record.displayTime}</span>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`font-sans font-semibold ${getProviderColor(
                                      record.provider
                                    )}`}
                                  >
                                    {record.provider}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    ৳{record.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>TrxID: {record.transactionId}</span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyNumber(record.id, record.submittedNumber)
                                }
                                aria-label="নাম্বার কপি করুন"
                                title="নাম্বার কপি করুন"
                                className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                              >
                                {copiedId === record.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span className="text-emerald-700">কপি হয়েছে</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>কপি</span>
                                  </>
                                )}
                              </button>
                            </div>
                          ))}
                        </div>
                      </section>
                    ))
                  )}
                </div>
              </>
            ) : (
              /* Change Password View */
              <div className="p-6 sm:p-8 flex-1 overflow-y-auto">
                <form
                  onSubmit={handleChangePassword}
                  className="space-y-4 max-w-sm mx-auto"
                >
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-slate-900">
                      পাসওয়ার্ড পরিবর্তন করুন
                    </h3>
                    <p className="text-xs text-slate-500">
                      নিরাপত্তার জন্য বর্তমান পাসওয়ার্ড দিয়ে নতুন পাসওয়ার্ড সেট করুন।
                    </p>
                  </div>

                  {pwdFeedback && (
                    <div
                      className={`text-xs px-3.5 py-2.5 rounded-xl border flex items-center gap-2 ${
                        pwdFeedback.tone === 'ok'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      {pwdFeedback.tone === 'ok' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                      <span className="font-medium">{pwdFeedback.text}</span>
                    </div>
                  )}

                  <input
                    type="password"
                    autoComplete="current-password"
                    maxLength={64}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="বর্তমান পাসওয়ার্ড"
                    className="w-full h-11 px-3.5 text-base sm:text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    maxLength={64}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর)"
                    className="w-full h-11 px-3.5 text-base sm:text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    maxLength={64}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="নতুন পাসওয়ার্ড আবার লিখুন"
                    className="w-full h-11 px-3.5 text-base sm:text-sm font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />

                  <button
                    type="submit"
                    disabled={isUpdatingPwd}
                    className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {isUpdatingPwd ? 'আপডেট হচ্ছে...' : 'পাসওয়ার্ড আপডেট করুন'}
                  </button>
                </form>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
