import { useState, useEffect, useRef, FormEvent } from 'react';
import { mfsStorage } from '../services/storage';
import { copyToClipboard as safeCopyText } from '../utils/clipboard';
import {
  UniversalPayment,
  AppSettings,
  SubmittedNumberRecord,
  MemberAccount,
  MemberRole,
} from '../types';
import {
  Lock,
  Unlock,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  X,
  Play,
  Database,
  Eye,
  EyeOff,
  Cloud,
  Smartphone,
  Copy,
  Check,
  ShieldAlert,
  Users,
  UserPlus,
  KeyRound,
  ListChecks,
} from 'lucide-react';
import { firebaseConfig, databaseId } from '../services/firebase';
import { NotificationToggleCard } from './NotificationToggleCard';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  payments: UniversalPayment[];
  appSettings: AppSettings;
  memberAccounts: MemberAccount[];
  submittedNumbers: SubmittedNumberRecord[];
  isAdminAuthenticated: boolean;
  setIsAdminAuthenticated: (val: boolean) => void;
  adminNotifEnabled: boolean;
  onAdminNotifChange: (enabled: boolean) => void;
}

export function AdminModal({
  isOpen,
  onClose,
  payments,
  appSettings,
  memberAccounts,
  submittedNumbers,
  isAdminAuthenticated,
  setIsAdminAuthenticated,
  adminNotifEnabled,
  onAdminNotifChange,
}: AdminModalProps) {
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showClearPickingConfirm, setShowClearPickingConfirm] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'success' | 'error'>('success');
  const [testSms, setTestSms] = useState('');
  const [smsFeedback, setSmsFeedback] = useState<string | null>(null);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [copiedSubmissionId, setCopiedSubmissionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'payments' | 'accounts' | 'picking' | 'logs' | 'setup'
  >('payments');

  // Create Account Form state
  const [newAccRole, setNewAccRole] = useState<MemberRole>('team_leader');
  const [newAccName, setNewAccName] = useState('');
  const [newAccPhone, setNewAccPhone] = useState('');
  const [newAccPassword, setNewAccPassword] = useState('');
  const [showNewAccPassword, setShowNewAccPassword] = useState(false);
  const [isCreatingAcc, setIsCreatingAcc] = useState(false);

  // Reset Password inline state
  const [resettingAccountId, setResettingAccountId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  // Dual Picking selection state (1 Team Leader + 1 Trainer)
  const [selectedLeaderId, setSelectedLeaderId] = useState<string>(
    appSettings.activeTeamLeaderId || ''
  );
  const [selectedTrainerId, setSelectedTrainerId] = useState<string>(
    appSettings.activeTrainerId || ''
  );

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSelectedLeaderId(appSettings.activeTeamLeaderId || '');
    setSelectedTrainerId(appSettings.activeTrainerId || '');
  }, [appSettings.activeTeamLeaderId, appSettings.activeTrainerId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const duplicateLogs = mfsStorage.getDuplicateLogs();
  const rawSmsLogs = mfsStorage.getRawSmsLogs();

  const leaderAccounts = memberAccounts.filter((a) => a.role === 'team_leader');
  const trainerAccounts = memberAccounts.filter((a) => a.role === 'trainer');

  const showToast = (msg: string, tone: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastTone(tone);
    setToastMsg(msg);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3800);
  };

  const handleLogin = (e: FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim() === '212650') {
      setIsAdminAuthenticated(true);
      setErrorMsg('');
      setPasswordInput('');
    } else {
      setErrorMsg('ভুল পাসওয়ার্ড! আবার চেষ্টা করুন');
    }
  };

  const handleLogout = () => {
    setIsAdminAuthenticated(false);
    setPasswordInput('');
    setErrorMsg('');
    setShowClearConfirm(false);
    setShowClearPickingConfirm(false);
    setResettingAccountId(null);
    setResetPasswordValue('');
    setToastMsg(null);
    setSmsFeedback(null);
  };

  const handleClearAllData = () => {
    mfsStorage.clearAll();
    setShowClearConfirm(false);
    showToast('সকল পেমেন্ট ডাটা সফলভাবে ক্লিয়ার করা হয়েছে।');
  };

  const handleClearAllPickingData = async () => {
    await mfsStorage.clearAllSubmittedNumbers();
    setShowClearPickingConfirm(false);
    showToast('পিকিং-এর সব নাম্বার সফলভাবে ক্লিয়ার করা হয়েছে।');
  };

  const handleIngestSms = () => {
    if (!testSms.trim()) return;
    const result = mfsStorage.processIncomingSms(testSms);
    if (result.success && result.payment) {
      setSmsFeedback(
        `SMS সফলভাবে যুক্ত ও ক্লাউডে সিঙ্ক হয়েছে · ${result.payment.provider} · TrxID: ${result.payment.transactionId} (৳${result.payment.amount})`
      );
      setTestSms('');
    } else if (result.duplicate) {
      setSmsFeedback(
        `ডুপ্লিকেট ট্রানজেকশন ID: ${result.error || 'ইতিমধ্যে সংরক্ষিত আছে'}`
      );
    } else {
      setSmsFeedback('পার্স করা যায়নি, মেসেজটি র-লগে সংরক্ষিত হয়েছে।');
    }
    setTimeout(() => setSmsFeedback(null), 4500);
  };

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setIsCreatingAcc(true);
    try {
      const res = await mfsStorage.createMemberAccount({
        name: newAccName,
        phoneNumber: newAccPhone,
        role: newAccRole,
        password: newAccPassword,
      });
      if (res.success && res.account) {
        const roleLabel = res.account.role === 'team_leader' ? 'টিম লিডার' : 'ট্রেইনার';
        showToast(`${roleLabel} অ্যাকাউন্ট "${res.account.name}" সফলভাবে তৈরি হয়েছে।`);
        setNewAccName('');
        setNewAccPhone('');
        setNewAccPassword('');
      } else {
        showToast(res.error || 'অ্যাকাউন্ট তৈরি করা যায়নি।', 'error');
      }
    } finally {
      setIsCreatingAcc(false);
    }
  };

  const handleResetPassword = async (accountId: string) => {
    const res = await mfsStorage.resetMemberAccountPassword(
      accountId,
      resetPasswordValue
    );
    if (res.success) {
      showToast('অ্যাকাউন্টের পাসওয়ার্ড সফলভাবে আপডেট করা হয়েছে।');
      setResettingAccountId(null);
      setResetPasswordValue('');
    } else {
      showToast(res.error || 'পাসওয়ার্ড আপডেট করা যায়নি।', 'error');
    }
  };

  const handleToggleNumberSubmission = async () => {
    const next = !appSettings.numberSubmissionEnabled;
    await mfsStorage.updateNumberSubmissionEnabled(next);
    showToast(
      next
        ? 'পেমেন্টের পর নাম্বার দেওয়ার অপশন চালু (ON) করা হয়েছে।'
        : 'পেমেন্টের পর নাম্বার দেওয়ার অপশন বন্ধ (OFF) করা হয়েছে।'
    );
  };

  const handleConfirmPicking = async () => {
    const chosenLeader = leaderAccounts.find((a) => a.id === selectedLeaderId) || null;
    const chosenTrainer = trainerAccounts.find((a) => a.id === selectedTrainerId) || null;
    await mfsStorage.confirmPickingAssignees(chosenLeader, chosenTrainer);

    if (!chosenLeader && !chosenTrainer) {
      showToast('পিকিং থেকে টিম লিডার ও ট্রেইনার সিলেকশন সরানো হয়েছে।');
    } else {
      const parts: string[] = [];
      if (chosenLeader) parts.push(`টিম লিডার: ${chosenLeader.name}`);
      if (chosenTrainer) parts.push(`ট্রেইনার: ${chosenTrainer.name}`);
      showToast(`পিকিং কনফার্ম করা হয়েছে — ${parts.join(' এবং ')}।`);
    }
  };

  const handleCopyNumber = async (id: string, num: string) => {
    const ok = await safeCopyText(num);
    if (ok) {
      setCopiedSubmissionId(id);
      setTimeout(() => setCopiedSubmissionId(null), 1800);
    }
  };

  const firestoreApiUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${databaseId || '(default)'}/documents/raw_sms`;

  const copyToClipboard = async (text: string) => {
    const ok = await safeCopyText(text);
    if (ok) {
      setCopiedEndpoint(true);
      setTimeout(() => setCopiedEndpoint(false), 2000);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="অ্যাডমিন পোর্টাল"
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
              {isAdminAuthenticated ? (
                <Unlock className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold tracking-tight truncate">
                Unity Earning · অ্যাডমিন পোর্টাল
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {isAdminAuthenticated
                  ? 'অনুমোদিত অ্যাডমিন সেশন সক্রিয়'
                  : 'সুরক্ষিত অ্যাডমিন এক্সেস'}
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

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {!isAdminAuthenticated ? (
            /* Login Form */
            <form onSubmit={handleLogin} className="space-y-5 max-w-sm mx-auto py-6">
              <div className="text-center space-y-1.5">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center text-slate-700 mb-3">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  অ্যাডমিন পাসওয়ার্ড দিন
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  পেমেন্ট ডাটাবেস, অ্যাকাউন্ট তৈরি এবং পিকিং পরিচালনা করতে পাসওয়ার্ড দিয়ে প্রবেশ করুন।
                </p>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    maxLength={64}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      setErrorMsg('');
                    }}
                    placeholder="পাসওয়ার্ড লিখুন..."
                    autoFocus
                    className="w-full h-12 px-4 pr-12 text-base sm:text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:bg-white font-mono transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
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

                {errorMsg && (
                  <p className="text-xs text-red-600 font-medium text-center">
                    {errorMsg}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full h-12 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                লগইন করুন
              </button>
            </form>
          ) : (
            /* Authenticated Admin Dashboard */
            <div className="space-y-5">
              {toastMsg && (
                <div
                  className={`text-xs px-4 py-3 rounded-xl flex items-center gap-2 border ${
                    toastTone === 'error'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {toastTone === 'error' ? (
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <span className="font-semibold">{toastMsg}</span>
                </div>
              )}

              {/* Cloud Sync Summary Bar */}
              <div className="bg-slate-50 border border-slate-200/90 p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      Firebase Firestore রিয়েল-টাইম সিঙ্ক সক্রিয়
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      {firebaseConfig.projectId}
                    </p>
                  </div>
                </div>
                <div className="text-xs text-slate-600 font-mono tabular-nums shrink-0">
                  অ্যাকাউন্ট: <strong className="text-slate-900">{memberAccounts.length}</strong> · পিকিং: <strong className="text-slate-900">{submittedNumbers.length}</strong>
                </div>
              </div>

              {/* Admin Real-Time Upload Notification Card */}
              <NotificationToggleCard
                enabled={adminNotifEnabled}
                onEnabledChange={onAdminNotifChange}
                title="অ্যাডমিন নোটিফিকেশন"
                description="কেউ নতুন নাম্বার আপলোড করলে সাথে সাথে Unity Earning থেকে ফোনে নোটিফিকেশন পাবেন।"
                testTitle="Unity Earning · অ্যাডমিন অ্যালার্ট"
                testBody="টেস্ট: নতুন একটি নাম্বার (017XXXXXXXX) আপলোড হয়েছে।"
              />

              {/* Segmented Tabs Navigation */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('payments')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'payments'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>পেমেন্ট ({payments.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('accounts')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'accounts'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>অ্যাকাউন্ট ({memberAccounts.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('picking')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'picking'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>পিকিং ({submittedNumbers.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('logs')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'logs'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>লগ ({duplicateLogs.length + rawSmsLogs.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'setup'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>সিঙ্ক</span>
                </button>
              </div>

              {/* TAB 1: PAYMENTS */}
              {activeTab === 'payments' && (
                <div className="space-y-4">
                  <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        ম্যানুয়াল SMS যোগ করুন
                      </span>
                      <span className="text-[11px] text-slate-500">
                        bKash · Nagad · Rocket · Upay · QR Payment
                      </span>
                    </div>

                    {smsFeedback && (
                      <div className="text-xs px-3 py-2 rounded-lg bg-slate-900 text-emerald-400 font-medium">
                        {smsFeedback}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-start">
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={testSms}
                        onChange={(e) => setTestSms(e.target.value)}
                        placeholder="পেমেন্ট SMS এখানে পেস্ট করুন (যেমন: bKash, Nagad বা TallyPay QR)..."
                        className="flex-1 p-2.5 text-base sm:text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 resize-y"
                      />
                      <button
                        type="button"
                        onClick={handleIngestSms}
                        disabled={!testSms.trim()}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>সেভ করুন</span>
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        সংরক্ষিত পেমেন্ট তালিকা ({payments.length})
                      </span>
                      <span className="text-slate-500">সর্বশেষ উপরে</span>
                    </div>

                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
                      {payments.length === 0 ? (
                        <div className="p-8 text-center text-slate-400">
                          কোনো পেমেন্ট রেকর্ড সংরক্ষিত নেই।
                        </div>
                      ) : (
                        payments.map((p, idx) => (
                          <div
                            key={`${p.id}-${idx}`}
                            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 font-mono tabular-nums">
                                <span className="font-sans font-bold text-slate-900">
                                  {p.provider}
                                </span>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span className="text-emerald-700 font-bold">
                                  ৳{p.amount.toFixed(2)}
                                </span>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span className="text-slate-600 truncate">
                                  {p.phoneNumber}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                শেষ ৩ ডিজিট: <strong className="text-slate-900">{p.last3Digits}</strong> · TrxID: {p.transactionId} · {p.time}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => mfsStorage.deletePayment(p.id)}
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                              title="ডিলিট করুন"
                              aria-label="পেমেন্ট ডিলিট করুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ACCOUNTS (Create Team Leader & Trainer Accounts with Phone + Password) */}
              {activeTab === 'accounts' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleCreateAccount}
                    className="bg-slate-50 border border-slate-200/90 rounded-xl p-4 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                          নতুন অ্যাকাউন্ট তৈরি করুন
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          এই নাম্বার ও পাসওয়ার্ড দিয়ে “ইউজার লগইন”-এ প্রবেশ করা যাবে।
                        </p>
                      </div>
                    </div>

                    {/* Role Segmented Selector */}
                    <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl max-w-xs">
                      <button
                        type="button"
                        onClick={() => setNewAccRole('team_leader')}
                        className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          newAccRole === 'team_leader'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        টিম লিডার
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewAccRole('trainer')}
                        className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          newAccRole === 'trainer'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        ট্রেইনার
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        maxLength={100}
                        required
                        value={newAccName}
                        onChange={(e) => setNewAccName(e.target.value)}
                        placeholder="নাম লিখুন"
                        className="h-10 px-3 text-base sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      />
                      <input
                        type="tel"
                        inputMode="tel"
                        maxLength={40}
                        required
                        value={newAccPhone}
                        onChange={(e) => setNewAccPhone(e.target.value)}
                        placeholder="নাম্বার (লগইন আইডি)"
                        className="h-10 px-3 text-base sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      />
                      <div className="relative">
                        <input
                          type={showNewAccPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          maxLength={64}
                          required
                          value={newAccPassword}
                          onChange={(e) => setNewAccPassword(e.target.value)}
                          placeholder="পাসওয়ার্ড (কমপক্ষে ৪)"
                          className="w-full h-10 pl-3 pr-9 text-base sm:text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewAccPassword((prev) => !prev)}
                          aria-label={showNewAccPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                          className="absolute right-1 top-1 min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showNewAccPassword ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={
                          isCreatingAcc ||
                          !newAccName.trim() ||
                          !newAccPhone.trim() ||
                          newAccPassword.length < 4
                        }
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{isCreatingAcc ? 'তৈরি হচ্ছে...' : 'অ্যাকাউন্ট তৈরি করুন'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Accounts List */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        তৈরিকৃত অ্যাকাউন্ট তালিকা ({memberAccounts.length})
                      </span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        লিডার: {leaderAccounts.length} · ট্রেইনার: {trainerAccounts.length}
                      </span>
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                      {memberAccounts.length === 0 ? (
                        <div className="p-8 text-center text-slate-400">
                          এখনো কোনো টিম লিডার বা ট্রেইনার অ্যাকাউন্ট তৈরি করা হয়নি।
                        </div>
                      ) : (
                        memberAccounts.map((acc) => {
                          const isLeader = acc.role === 'team_leader';
                          const isResetting = resettingAccountId === acc.id;
                          return (
                            <div key={acc.id} className="px-4 py-3 space-y-2.5">
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-2 text-sm">
                                    <span className="font-bold text-slate-900 truncate">
                                      {acc.name}
                                    </span>
                                    <span className="text-slate-300" aria-hidden="true">·</span>
                                    <span
                                      className={`text-xs font-semibold shrink-0 ${
                                        isLeader ? 'text-emerald-700' : 'text-blue-700'
                                      }`}
                                    >
                                      {isLeader ? 'টিম লিডার' : 'ট্রেইনার'}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                                    লগইন নাম্বার: <strong className="text-slate-800">{acc.phoneNumber}</strong>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResettingAccountId(isResetting ? null : acc.id);
                                      setResetPasswordValue('');
                                    }}
                                    title="পাসওয়ার্ড পরিবর্তন করুন"
                                    aria-label="পাসওয়ার্ড রিসেট করুন"
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <KeyRound className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => mfsStorage.deleteMemberAccount(acc.id)}
                                    title="অ্যাকাউন্ট ডিলিট করুন"
                                    aria-label="অ্যাকাউন্ট ডিলিট করুন"
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              {isResetting && (
                                <div className="flex items-center gap-2 pt-1">
                                  <input
                                    type="password"
                                    autoComplete="new-password"
                                    maxLength={64}
                                    value={resetPasswordValue}
                                    onChange={(e) => setResetPasswordValue(e.target.value)}
                                    placeholder="নতুন পাসওয়ার্ড দিন (কমপক্ষে ৪)..."
                                    className="flex-1 h-9 px-3 text-base sm:text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleResetPassword(acc.id)}
                                    disabled={resetPasswordValue.length < 4}
                                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    আপডেট
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResettingAccountId(null);
                                      setResetPasswordValue('');
                                    }}
                                    className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    বাতিল
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: PICKING (Permission Toggle + Select Leader & Trainer Together + Picking List + Clear Data) */}
              {activeTab === 'picking' && (
                <div className="space-y-5">
                  {/* 1. Number Submission Permission Toggle */}
                  <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4 flex items-center justify-between gap-4">
                    <div className="space-y-0.5 min-w-0">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                        নাম্বার দেওয়ার পারমিশন
                      </h4>
                      <p className="text-xs text-slate-600">
                        {appSettings.numberSubmissionEnabled
                          ? 'চালু (ON) — পেমেন্ট সফল হলে নিচে নাম্বার আপলোডের অপশন দেখাবে।'
                          : 'বন্ধ (OFF) — পেমেন্ট সফল হলে শুধু রিসিপ্ট দেখাবে, নাম্বার দেওয়ার অপশন আসবে না।'}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={appSettings.numberSubmissionEnabled}
                      onClick={handleToggleNumberSubmission}
                      className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${
                        appSettings.numberSubmissionEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span className="sr-only">নাম্বার দেওয়ার অপশন চালু বা বন্ধ করুন</span>
                      <span
                        className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-xs transition duration-150 ${
                          appSettings.numberSubmissionEnabled ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* 2. Dual Picking Selector (Team Leader + Trainer simultaneously) */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-200">
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                        পিকিং অ্যাসাইন (টিম লিডার ও ট্রেইনার)
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        একসাথে একজন টিম লিডার ও একজন ট্রেইনার সিলেক্ট করে কনফার্ম করলে, ইউজারের আপলোড করা নাম্বার দুইজনেরই মেম্বার পিকিং-এ চলে যাবে।
                      </p>
                    </div>

                    <div className="p-4 space-y-4">
                      {memberAccounts.length === 0 ? (
                        <div className="py-4 text-center text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl">
                          প্রথমে <strong>“অ্যাকাউন্ট”</strong> ট্যাব থেকে টিম লিডার ও ট্রেইনার অ্যাকাউন্ট তৈরি করুন।
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            {/* Team Leader Select */}
                            <div className="space-y-1.5">
                              <label
                                htmlFor="picking-leader-select"
                                className="block text-xs font-bold text-slate-800"
                              >
                                টিম লিডার সিলেক্ট করুন
                              </label>
                              <select
                                id="picking-leader-select"
                                value={selectedLeaderId}
                                onChange={(e) => setSelectedLeaderId(e.target.value)}
                                className="w-full h-11 px-3 text-base sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 cursor-pointer"
                              >
                                <option value="">— কেউ নির্বাচন করা হয়নি —</option>
                                {leaderAccounts.map((acc) => (
                                  <option key={acc.id} value={acc.id}>
                                    {acc.name} ({acc.phoneNumber})
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* Trainer Select */}
                            <div className="space-y-1.5">
                              <label
                                htmlFor="picking-trainer-select"
                                className="block text-xs font-bold text-slate-800"
                              >
                                ট্রেইনার সিলেক্ট করুন
                              </label>
                              <select
                                id="picking-trainer-select"
                                value={selectedTrainerId}
                                onChange={(e) => setSelectedTrainerId(e.target.value)}
                                className="w-full h-11 px-3 text-base sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 cursor-pointer"
                              >
                                <option value="">— কেউ নির্বাচন করা হয়নি —</option>
                                {trainerAccounts.map((acc) => (
                                  <option key={acc.id} value={acc.id}>
                                    {acc.name} ({acc.phoneNumber})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="text-xs text-slate-600 space-y-0.5">
                              <div>
                                সক্রিয় টিম লিডার:{' '}
                                <strong className={appSettings.activeTeamLeader ? 'text-emerald-700' : 'text-slate-400'}>
                                  {appSettings.activeTeamLeader || 'নেই'}
                                </strong>
                              </div>
                              <div>
                                সক্রিয় ট্রেইনার:{' '}
                                <strong className={appSettings.activeTrainer ? 'text-blue-700' : 'text-slate-400'}>
                                  {appSettings.activeTrainer || 'নেই'}
                                </strong>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={handleConfirmPicking}
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Check className="w-4 h-4" />
                              <span>কনফার্ম করুন</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 3. Picking Numbers List + Clear Data Button */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">
                        পিকিং নাম্বার তালিকা ({submittedNumbers.length})
                      </span>
                      {submittedNumbers.length > 0 && !showClearPickingConfirm && (
                        <button
                          type="button"
                          onClick={() => setShowClearPickingConfirm(true)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ক্লিয়ার ডাটা</span>
                        </button>
                      )}
                    </div>

                    {showClearPickingConfirm && (
                      <div className="px-4 py-3 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-red-800">
                          পিকিং-এর সব নাম্বার স্থায়ীভাবে মুছে ফেলবেন?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleClearAllPickingData}
                            className="min-h-[34px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer whitespace-nowrap"
                          >
                            হ্যাঁ, ক্লিয়ার করুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowClearPickingConfirm(false)}
                            className="min-h-[34px] px-3 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer whitespace-nowrap"
                          >
                            বাতিল
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
                      {submittedNumbers.length === 0 ? (
                        <div className="p-8 text-center text-slate-400">
                          পিকিং-এ এখনো কোনো নাম্বার নেই।
                        </div>
                      ) : (
                        submittedNumbers.map((rec) => {
                          const leaderLabel = rec.assignedLeaderName || rec.teamLeaderName;
                          const trainerLabel = rec.assignedTrainerName;
                          return (
                            <div
                              key={rec.id}
                              className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="text-sm font-bold font-mono tabular-nums text-slate-900 break-all">
                                  {rec.submittedNumber}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold">
                                  <span className="text-emerald-700">
                                    টিম লিডার: {leaderLabel || 'নেই'}
                                  </span>
                                  <span className="text-slate-300" aria-hidden="true">·</span>
                                  <span className="text-blue-700">
                                    ট্রেইনার: {trainerLabel || 'নেই'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                  {rec.displayDate} · {rec.displayTime} · {rec.provider} · ৳{rec.amount.toFixed(2)} · TrxID: {rec.transactionId}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCopyNumber(rec.id, rec.submittedNumber)}
                                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                  title="নাম্বার কপি করুন"
                                  aria-label="নাম্বার কপি করুন"
                                >
                                  {copiedSubmissionId === rec.id ? (
                                    <Check className="w-4 h-4 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-4 h-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => mfsStorage.deleteSubmittedNumber(rec.id)}
                                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                  title="ডিলিট করুন"
                                  aria-label="নাম্বার ডিলিট করুন"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: LOGS & DUPLICATES */}
              {activeTab === 'logs' && (
                <div className="space-y-4">
                  <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-4 text-xs text-amber-950 space-y-1">
                    <div className="flex items-center gap-2 font-bold">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>ডুপ্লিকেট ট্রানজেকশন সুরক্ষা</span>
                    </div>
                    <p className="leading-relaxed text-amber-900/80">
                      একই TrxID দ্বিতীয়বার ব্যবহৃত হলে সিস্টেম তা স্বয়ংক্রিয়ভাবে ব্লক করে রাখে যাতে ডাবল পেমেন্ট ক্লেইম না হয়।
                    </p>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold text-slate-900">
                      ব্লককৃত ডুপ্লিকেট চেষ্টার তালিকা ({duplicateLogs.length})
                    </div>

                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
                      {duplicateLogs.length === 0 ? (
                        <div className="p-6 text-center text-slate-400">
                          কোনো ডুপ্লিকেট পেমেন্ট চেষ্টার রেকর্ড নেই।
                        </div>
                      ) : (
                        duplicateLogs.map((dup) => (
                          <div key={dup.id} className="px-4 py-3 bg-red-50/30 space-y-1">
                            <div className="flex items-center justify-between text-red-900 font-mono tabular-nums font-bold">
                              <span>TrxID: {dup.transactionId}</span>
                              <span className="text-[11px] text-slate-500 font-normal">
                                {new Date(dup.attemptedAt).toLocaleTimeString()}
                              </span>
                            </div>
                            <p className="text-[11px] text-red-700">{dup.reason}</p>
                            <p className="text-[11px] text-slate-500 font-mono truncate">
                              {dup.rawSms}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {rawSmsLogs.length > 0 && (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold text-slate-900">
                        অন্যান্য মেসেজ লগ ({rawSmsLogs.length})
                      </div>
                      <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs">
                        {rawSmsLogs.map((log) => (
                          <div key={log.id} className="px-4 py-2.5 text-slate-600 font-mono text-[11px] break-words">
                            {log.rawSms}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: SETUP & CLEAR PAYMENTS */}
              {activeTab === 'setup' && (
                <div className="space-y-4">
                  <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-slate-900 font-bold text-xs">
                      <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
                      <h4>মোবাইল MacroDroid কনফিগারেশন এন্ডপয়েন্ট</h4>
                    </div>

                    <div className="bg-white p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2 font-mono text-[11px] text-slate-700">
                      <span className="truncate">{firestoreApiUrl}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(firestoreApiUrl)}
                        className="min-h-[34px] px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg font-sans text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        {copiedEndpoint ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedEndpoint ? 'কপি হয়েছে' : 'কপি করুন'}</span>
                      </button>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      ফোনে বিকাশ, নগদ বা QR পেমেন্টের SMS এলে MacroDroid এই URL-এ POST রিকোয়েস্ট পাঠিয়ে স্বয়ংক্রিয়ভাবে ডাটাবেসে যুক্ত করবে।
                    </p>
                  </div>

                  <div className="bg-red-50/60 border border-red-200/80 rounded-xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                          <h4 className="text-xs font-bold text-red-900">
                            সকল পেমেন্ট ডাটা মুছুন
                          </h4>
                        </div>
                        <p className="text-xs text-red-700/90 leading-relaxed">
                          লোকাল স্টোরেজ ও ক্লাউড ডাটাবেস থেকে সকল পেমেন্ট ও পুরনো মেসেজ স্থায়ীভাবে মুছে ফেলুন। (তৈরিকৃত অ্যাকাউন্ট ও পিকিং ডাটা সুরক্ষিত থাকবে)
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 shrink-0">
                        {payments.length}টি রেকর্ড
                      </span>
                    </div>

                    {!showClearConfirm ? (
                      <button
                        type="button"
                        onClick={() => setShowClearConfirm(true)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>অল ক্লিয়ার করুন</span>
                      </button>
                    ) : (
                      <div className="bg-white p-3.5 rounded-xl border border-red-200 space-y-3">
                        <p className="text-xs font-bold text-red-700">
                          আপনি কি নিশ্চিত যে সকল পেমেন্ট ডাটা স্থায়ীভাবে মুছে ফেলতে চান?
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleClearAllData}
                            className="min-h-[38px] px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            হ্যাঁ, সব মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowClearConfirm(false)}
                            className="min-h-[38px] px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            বাতিল
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Logout Action */}
              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[36px] px-2 text-xs text-slate-500 hover:text-slate-900 font-medium cursor-pointer whitespace-nowrap"
                >
                  অ্যাডমিন লগআউট করুন
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
