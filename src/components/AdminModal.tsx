import { useState, FormEvent } from 'react';
import { mfsStorage } from '../services/storage';
import { UniversalPayment } from '../types';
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
} from 'lucide-react';
import { firebaseConfig, databaseId } from '../services/firebase';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  payments: UniversalPayment[];
  isAdminAuthenticated: boolean;
  setIsAdminAuthenticated: (val: boolean) => void;
}

export function AdminModal({
  isOpen,
  onClose,
  payments,
  isAdminAuthenticated,
  setIsAdminAuthenticated,
}: AdminModalProps) {
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearSuccessMsg, setClearSuccessMsg] = useState('');
  const [testSms, setTestSms] = useState('');
  const [smsFeedback, setSmsFeedback] = useState<string | null>(null);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [activeTab, setActiveTab] = useState<'payments' | 'logs' | 'setup'>('payments');

  if (!isOpen) return null;

  const duplicateLogs = mfsStorage.getDuplicateLogs();
  const rawSmsLogs = mfsStorage.getRawSmsLogs();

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
  };

  const handleClearAllData = () => {
    mfsStorage.clearAll();
    setShowClearConfirm(false);
    setClearSuccessMsg('সকল ডাটা সফলভাবে ক্লিয়ার করা হয়েছে।');
    setTimeout(() => setClearSuccessMsg(''), 3500);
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

  const firestoreApiUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${databaseId || '(default)'}/documents/raw_sms`;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedEndpoint(true);
    setTimeout(() => setCopiedEndpoint(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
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
                  পেমেন্ট ডাটাবেস, মেসেজ লগ এবং ক্লাউড সিঙ্ক পরিচালনা করতে পাসওয়ার্ড দিয়ে প্রবেশ করুন।
                </p>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      setErrorMsg('');
                    }}
                    placeholder="পাসওয়ার্ড লিখুন..."
                    autoFocus
                    className="w-full h-12 px-4 pr-12 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:bg-white font-mono transition-colors"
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
              {clearSuccessMsg && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-3 rounded-xl flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold">{clearSuccessMsg}</span>
                </div>
              )}

              {/* Cloud Sync Summary Bar */}
              <div className="bg-slate-50 border border-slate-200/90 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      Firebase Firestore রিয়েল-টাইম সিঙ্ক সক্রিয়
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      Project: {firebaseConfig.projectId}
                    </p>
                  </div>
                </div>
                <div className="text-xs text-slate-600 font-mono tabular-nums shrink-0">
                  মোট রেকর্ড: <span className="font-bold text-slate-900">{payments.length}</span>
                </div>
              </div>

              {/* Segmented Tabs Navigation */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('payments')}
                  className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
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
                  onClick={() => setActiveTab('logs')}
                  className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'logs'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>লগ ও ডুপ্লিকেট ({duplicateLogs.length + rawSmsLogs.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === 'setup'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>অটো-সিঙ্ক ও ক্লিয়ার</span>
                </button>
              </div>

              {/* TAB 1: PAYMENTS */}
              {activeTab === 'payments' && (
                <div className="space-y-4">
                  {/* Manual SMS Ingestion */}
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
                        value={testSms}
                        onChange={(e) => setTestSms(e.target.value)}
                        placeholder="পেমেন্ট SMS এখানে পেস্ট করুন (যেমন: bKash, Nagad বা TallyPay QR)..."
                        className="flex-1 p-2.5 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 resize-y"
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

                  {/* Saved Payments List */}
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

              {/* TAB 2: LOGS & DUPLICATES */}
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

              {/* TAB 3: SETUP & CLEAR */}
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

                  {/* All Clear Data Action */}
                  <div className="bg-red-50/60 border border-red-200/80 rounded-xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                          <h4 className="text-xs font-bold text-red-900">
                            সকল ডাটা মুছুন (Clear All Data)
                          </h4>
                        </div>
                        <p className="text-xs text-red-700/90 leading-relaxed">
                          লোকাল স্টোরেজ ও ক্লাউড ডাটাবেস থেকে সকল পেমেন্ট ও পুরনো মেসেজ স্থায়ীভাবে মুছে ফেলতে নিচের অপশনটি ব্যবহার করুন।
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
