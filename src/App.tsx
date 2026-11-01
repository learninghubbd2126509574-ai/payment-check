import { useState, useEffect, useRef } from 'react';
import { UniversalPayment } from './types';
import { mfsStorage } from './services/storage';
import { Keypad } from './components/Keypad';
import { PaymentDisplay } from './components/PaymentDisplay';
import { AdminModal } from './components/AdminModal';
import {
  Lock,
  ShieldCheck,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export default function App() {
  const [payments, setPayments] = useState<UniversalPayment[]>(mfsStorage.getPayments());
  const [digits, setDigits] = useState<string>('');
  const [searchResults, setSearchResults] = useState<UniversalPayment[]>([]);
  const [selectedPayment, setSelectedPayment] = useState<UniversalPayment | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [isKeypadOpen, setIsKeypadOpen] = useState(true);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  const hiddenInputRef = useRef<HTMLInputElement>(null);

  // Sync with storage updates
  useEffect(() => {
    const unsubscribe = mfsStorage.subscribe(() => {
      setPayments(mfsStorage.getPayments());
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
  };

  // Keyboard support for desktop users
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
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
  }, [digits]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col selection:bg-emerald-600 selection:text-white">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="w-full h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-40">
        <div className="max-w-5xl h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#verify-workspace"
            onClick={(e) => {
              e.preventDefault();
              handleClearAllDigits();
            }}
            className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Unity Earning
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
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
            <button
              type="button"
              onClick={() => setIsAdminOpen(true)}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              অ্যাডমিন পোর্টাল
            </button>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              id="admin-login-btn"
              onClick={() => setIsAdminOpen(true)}
              className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                isAdminAuthenticated
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                  : 'bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{isAdminAuthenticated ? 'অ্যাডমিন প্যানেল' : 'অ্যাডমিন লগইন'}</span>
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

            {/* Mobile-Only Result Slot (Right above Keypad for instant visibility on phones) */}
            {hasSearched && digits.length === 3 && (
              <div className="lg:hidden">
                <PaymentDisplay
                  searchedDigits={digits}
                  results={searchResults}
                  selectedPayment={selectedPayment}
                  onSelectPayment={(p) => setSelectedPayment(p)}
                  onClearSearch={handleClearAllDigits}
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

      {/* Admin Login & Clearance Modal */}
      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        payments={payments}
        isAdminAuthenticated={isAdminAuthenticated}
        setIsAdminAuthenticated={setIsAdminAuthenticated}
      />

      {/* Clean Minimal Footer */}
      <footer className="mt-auto border-t border-slate-200/80 bg-white py-4 text-xs text-slate-500">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            © {new Date().getFullYear()} <strong className="font-semibold text-slate-800">Unity Earning</strong> · সর্বস্বত্ব সংরক্ষিত।
          </span>
          <span className="text-slate-400">
            MFS &amp; QR Payment Verification Portal
          </span>
        </div>
      </footer>
    </div>
  );
}
