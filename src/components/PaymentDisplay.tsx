import { useState, useEffect, FormEvent } from 'react';
import { UniversalPayment, SubmittedNumberRecord } from '../types';
import { mfsStorage } from '../services/storage';
import { copyToClipboard } from '../utils/clipboard';
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Copy,
  Check,
  ChevronRight,
  ArrowLeft,
  Send,
} from 'lucide-react';

interface PaymentDisplayProps {
  searchedDigits: string;
  results: UniversalPayment[];
  selectedPayment: UniversalPayment | null;
  onSelectPayment: (payment: UniversalPayment | null) => void;
  onClearSearch: () => void;
  numberSubmissionEnabled: boolean;
  submittedNumbers: SubmittedNumberRecord[];
}

function toBengaliDigits(value: number | string): string {
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(value).replace(/\d/g, (d) => bn[Number(d)]);
}

function findMatchingSubmissionsForPayment(
  payment: UniversalPayment,
  submittedNumbers: SubmittedNumberRecord[]
): SubmittedNumberRecord[] {
  const txn = (payment.transactionId || '').trim().toLowerCase();
  const pid = (payment.id || '').trim();
  const last3 = (payment.last3Digits || '').trim();
  return submittedNumbers
    .filter((r) => {
      const rTxn = (r.transactionId || '').trim().toLowerCase();
      const rPid = (r.paymentId || '').trim();
      const rLast3 = (r.last3Digits || '').trim();
      if (txn && rTxn && rTxn === txn) return true;
      if (pid && rPid && rPid === pid) return true;
      if (last3 && rLast3 && rLast3 === last3) return true;
      return false;
    })
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

function findExactPaymentSubmissions(
  payment: UniversalPayment,
  submittedNumbers: SubmittedNumberRecord[]
): SubmittedNumberRecord[] {
  const txn = (payment.transactionId || '').trim().toLowerCase();
  const pid = (payment.id || '').trim();
  return submittedNumbers
    .filter((r) => {
      const rTxn = (r.transactionId || '').trim().toLowerCase();
      const rPid = (r.paymentId || '').trim();
      if (txn && rTxn && rTxn === txn) return true;
      if (pid && rPid && rPid === pid) return true;
      return false;
    })
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export function PaymentDisplay({
  searchedDigits,
  results,
  selectedPayment,
  onSelectPayment,
  onClearSearch,
  numberSubmissionEnabled,
  submittedNumbers,
}: PaymentDisplayProps) {
  const [copiedTxn, setCopiedTxn] = useState(false);
  const [submitNumberInput, setSubmitNumberInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [justSubmittedRecord, setJustSubmittedRecord] = useState<SubmittedNumberRecord | null>(
    null
  );

  const activePayment = results.length === 1 ? results[0] : selectedPayment;
  const activePaymentKey = activePayment
    ? `${activePayment.id || ''}-${activePayment.transactionId}`
    : '';

  useEffect(() => {
    setSubmitNumberInput('');
    setSubmitError('');
    setJustSubmittedRecord(null);
  }, [activePaymentKey, searchedDigits]);

  if (!searchedDigits || searchedDigits.length < 3) {
    return null;
  }

  const handleCopy = async (text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedTxn(true);
      setTimeout(() => setCopiedTxn(false), 2000);
    }
  };

  const getProviderTextColor = (provider: string) => {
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
        return 'text-slate-800';
    }
  };

  const handleSubmitNumber = async (e: FormEvent, payment: UniversalPayment) => {
    e.preventDefault();
    const trimmed = submitNumberInput.trim();
    if (!trimmed) {
      setSubmitError('অনুগ্রহ করে একটি নাম্বার লিখুন।');
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');
    try {
      const saved = await mfsStorage.submitNumberForPayment(payment, trimmed);
      if (saved) {
        setJustSubmittedRecord(saved);
        setSubmitNumberInput('');
      } else {
        setSubmitError('সঠিক নাম্বার দিন এবং আবার চেষ্টা করুন।');
      }
    } catch {
      setSubmitError('সাবমিট করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Case 1: NOT FOUND
  if (results.length === 0) {
    return (
      <div className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden transition-all duration-150">
        <div className="bg-red-50/80 border-b border-red-100 px-6 py-5 text-center">
          <div className="w-12 h-12 bg-white text-red-600 border border-red-100 rounded-full flex items-center justify-center mx-auto mb-3 shadow-2xs">
            <XCircle className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-red-700 tracking-tight">
            পেমেন্ট পাওয়া যায়নি
          </h3>
          <p className="text-xs text-red-600/80 mt-0.5 font-medium">
            Payment Not Received
          </p>
        </div>

        <div className="p-6 text-center space-y-4">
          <div className="py-3 px-4 bg-slate-50 rounded-xl border border-slate-200/70 flex items-center justify-between text-sm">
            <span className="text-slate-600">অনুসন্ধানকৃত শেষ ৩ ডিজিট</span>
            <span className="font-mono tabular-nums font-bold text-slate-900 text-base">
              {searchedDigits}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            এই নম্বরের শেষ ৩ ডিজিট দিয়ে কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি। প্রেরকের সঠিক নম্বর মিলিয়ে দেখুন অথবা কিছুক্ষণ অপেক্ষা করে পুনরায় যাচাই করুন।
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={onClearSearch}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              নতুন অনুসন্ধান করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: MULTIPLE PAYMENTS FOUND
  if (results.length > 1 && !selectedPayment) {
    return (
      <div className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden transition-all duration-150">
        <div className="bg-amber-50/80 px-6 py-4 border-b border-amber-200/70 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                একাধিক পেমেন্ট পাওয়া গেছে
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                শেষ ৩ ডিজিট{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {searchedDigits}
                </span>{' '}
                · মোট{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {results.length}
                </span>
                টি রেকর্ড
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50/70 text-xs text-slate-600 border-b border-slate-100">
          নিচের তালিকা থেকে নির্দিষ্ট পেমেন্টটি নির্বাচন করুন (সর্বশেষ পেমেন্ট উপরে রয়েছে):
        </div>

        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {results.map((item, idx) => {
            const exactCount = findExactPaymentSubmissions(item, submittedNumbers).length;
            return (
              <button
                key={`${item.id || item.transactionId}-${idx}`}
                type="button"
                onClick={() => onSelectPayment(item)}
                className="w-full min-h-[68px] text-left px-6 py-4 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 group cursor-pointer"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-sm flex-wrap">
                    <span className={`font-bold ${getProviderTextColor(item.provider)}`}>
                      {item.provider}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums font-bold text-emerald-700">
                      ৳{item.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 font-mono tabular-nums truncate">
                    {item.phoneNumber} · TrxID: {item.transactionId}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums flex-wrap">
                    <span>
                      {item.date} · {item.time}
                    </span>
                    {exactCount > 0 && (
                      <span className="font-sans text-[11px] font-semibold text-amber-700">
                        · {toBengaliDigits(exactCount)}টি নাম্বার সাবমিট আছে
                      </span>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            );
          })}
        </div>

        <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClearSearch}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            নতুন অনুসন্ধান
          </button>
        </div>
      </div>
    );
  }

  // Case 3: VERIFIED PAYMENT RECEIPT
  const payment = selectedPayment || results[0];
  const allMatchingSubmissions = findMatchingSubmissionsForPayment(payment, submittedNumbers);
  const priorSubmissions = justSubmittedRecord
    ? allMatchingSubmissions.filter((r) => r.id !== justSubmittedRecord.id)
    : allMatchingSubmissions;
  const priorCount = priorSubmissions.length;

  return (
    <div className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden transition-all duration-150">
      {/* Status Header */}
      <div className="bg-emerald-600 text-white px-6 py-5 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-6 h-6 text-white" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-bold tracking-tight">
            পেমেন্ট সফলভাবে গ্রহণ করা হয়েছে
          </h3>
          <p className="text-xs text-emerald-100 mt-0.5">
            Payment Verified · তাৎক্ষণিক যাচাইকৃত রিসিপ্ট
          </p>
        </div>
      </div>

      {/* Amount Hero */}
      <div className="px-6 py-6 text-center bg-slate-50/60 border-b border-slate-100">
        <p className="text-xs font-medium text-slate-500">
          প্রাপ্ত পরিমাণ (Received Amount)
        </p>
        <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-slate-900 tracking-tight mt-1">
          ৳{payment.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
        </div>
        <div className="flex items-center justify-center gap-2 mt-2 text-xs text-slate-500">
          <span className={`font-bold ${getProviderTextColor(payment.provider)}`}>
            {payment.provider}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">TrxID: {payment.transactionId}</span>
        </div>
      </div>

      {/* Structured Receipt Details */}
      <div className="px-6 py-2 divide-y divide-slate-100 text-sm">
        <div className="py-3 flex items-center justify-between gap-4">
          <span className="text-slate-500">পেমেন্ট মেথড</span>
          <span className={`font-bold ${getProviderTextColor(payment.provider)}`}>
            {payment.provider}
          </span>
        </div>

        <div className="py-3 flex items-center justify-between gap-4">
          <span className="text-slate-500">প্রেরকের নম্বর</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {payment.phoneNumber}
          </span>
        </div>

        <div className="py-3 flex items-center justify-between gap-4">
          <span className="text-slate-500">লাস্ট ৩ ডিজিট</span>
          <span className="font-mono tabular-nums font-bold text-emerald-700">
            {payment.last3Digits}
          </span>
        </div>

        <div className="py-2.5 flex items-center justify-between gap-4">
          <span className="text-slate-500">ট্রানজেকশন আইডি</span>
          <div className="flex items-center gap-1.5 font-mono tabular-nums font-semibold text-slate-900">
            <span>{payment.transactionId}</span>
            <button
              type="button"
              onClick={() => handleCopy(payment.transactionId)}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="TrxID কপি করুন"
              aria-label="TrxID কপি করুন"
            >
              {copiedTxn ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <div className="py-3 flex items-center justify-between gap-4">
          <span className="text-slate-500">তারিখ ও সময়</span>
          <span className="font-mono tabular-nums text-slate-800 text-xs sm:text-sm">
            {payment.date} · {payment.time}
          </span>
        </div>

        {payment.reference && (
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-slate-500">রেফারেন্স</span>
            <span className="font-mono tabular-nums text-slate-800">
              {payment.reference}
            </span>
          </div>
        )}
      </div>

      {/* Number Upload Section (Allows multiple submissions with prior-upload warning) */}
      {(numberSubmissionEnabled || allMatchingSubmissions.length > 0 || justSubmittedRecord) && (
        <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 space-y-3.5">
          {/* Warning banner showing previously submitted numbers for this payment / last 3 digits */}
          {priorCount > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200/90 px-4 py-3 space-y-2">
              <div className="flex items-start gap-2.5 text-sm">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-amber-900">
                    {priorCount === 1
                      ? 'সতর্কতা: এই ডিজিটে অলরেডি ১টি নাম্বার সাবমিট করা হয়েছে'
                      : `সতর্কতা: এই ডিজিটে আগে থেকে ${toBengaliDigits(priorCount)}টি নাম্বার সাবমিট রয়েছে`}
                  </p>
                  <p className="text-[11px] sm:text-xs text-amber-800/90 mt-0.5 leading-relaxed">
                    শেষ ৩ ডিজিট{' '}
                    <span className="font-mono font-bold">{payment.last3Digits}</span>{' '}
                    এর বিপরীতে আগে থেকেই নাম্বার জমা আছে। একই ডিজিট থেকে নতুন পেমেন্ট হয়ে থাকলে নিচে আবার নাম্বার সাবমিট করতে পারবেন।
                  </p>
                </div>
              </div>

              <div className="divide-y divide-amber-200/60 max-h-36 overflow-y-auto pl-6">
                {priorSubmissions.map((sub) => {
                  const isSameTxn =
                    Boolean(sub.transactionId && payment.transactionId) &&
                    sub.transactionId.toLowerCase() === payment.transactionId.toLowerCase();
                  return (
                    <div key={sub.id} className="py-1.5 text-[11px] text-amber-950/90 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {sub.submittedNumber}
                        </span>
                        <span className="text-[10px] font-medium text-amber-800">
                          {isSameTxn ? 'একই TrxID' : `ভিন্ন TrxID: ${sub.transactionId}`}
                        </span>
                      </div>
                      <div className="text-[10px] text-amber-900/75 font-mono tabular-nums">
                        {sub.displayDate}
                        {sub.displayTime ? ` · ${sub.displayTime}` : ''}
                        {(sub.assignedLeaderName || sub.teamLeaderName) && (
                          <span className="font-sans">
                            {' '}· লিডার: {sub.assignedLeaderName || sub.teamLeaderName}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Confirmation right after submitting, with option to submit another */}
          {justSubmittedRecord ? (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2.5 text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-bold text-emerald-800">
                    নাম্বার সফলভাবে আপলোড হয়েছে
                  </p>
                  <p className="text-xs text-slate-700 mt-1 font-mono tabular-nums">
                    আপলোডকৃত নাম্বার:{' '}
                    <strong className="text-slate-900">
                      {justSubmittedRecord.submittedNumber}
                    </strong>
                  </p>
                  {(justSubmittedRecord.assignedLeaderName ||
                    justSubmittedRecord.teamLeaderName ||
                    justSubmittedRecord.assignedTrainerName) && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      {justSubmittedRecord.assignedLeaderName ||
                      justSubmittedRecord.teamLeaderName ? (
                        <span>
                          টিম লিডার:{' '}
                          <strong className="text-slate-800">
                            {justSubmittedRecord.assignedLeaderName ||
                              justSubmittedRecord.teamLeaderName}
                          </strong>
                        </span>
                      ) : null}
                      {(justSubmittedRecord.assignedLeaderName ||
                        justSubmittedRecord.teamLeaderName) &&
                      justSubmittedRecord.assignedTrainerName ? (
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                      ) : null}
                      {justSubmittedRecord.assignedTrainerName ? (
                        <span>
                          ট্রেইনার:{' '}
                          <strong className="text-slate-800">
                            {justSubmittedRecord.assignedTrainerName}
                          </strong>
                        </span>
                      ) : null}
                    </p>
                  )}
                </div>
              </div>

              {numberSubmissionEnabled && (
                <button
                  type="button"
                  onClick={() => setJustSubmittedRecord(null)}
                  className="min-h-[38px] text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  আরেকটি নাম্বার সাবমিট করুন
                </button>
              )}
            </div>
          ) : (
            numberSubmissionEnabled && (
              <form
                onSubmit={(e) => handleSubmitNumber(e, payment)}
                className="space-y-2.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="submit-user-number"
                    className="text-xs font-bold text-slate-900"
                  >
                    নাম্বার দিন (আপলোড করুন)
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {priorCount > 0 ? 'সতর্কতা সহ সাবমিটযোগ্য' : 'ঐচ্ছিক'}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="submit-user-number"
                    type="text"
                    inputMode="tel"
                    maxLength={60}
                    value={submitNumberInput}
                    onChange={(e) => {
                      setSubmitNumberInput(e.target.value);
                      if (submitError) setSubmitError('');
                    }}
                    placeholder="নাম্বার লিখুন (যেমন: 017XXXXXXXX)"
                    className="flex-1 h-11 px-3.5 text-base sm:text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting || !submitNumberInput.trim()}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'আপলোড হচ্ছে...' : 'আপলোড করুন'}</span>
                  </button>
                </div>

                {submitError && (
                  <p className="text-xs text-red-600 font-medium">{submitError}</p>
                )}
              </form>
            )
          )}
        </div>
      )}

      {/* Footer Actions */}
      <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-3">
        {results.length > 1 && selectedPayment ? (
          <button
            type="button"
            onClick={() => onSelectPayment(null)}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>সব ফলাফল ({results.length})</span>
          </button>
        ) : (
          <span className="text-xs text-slate-400">যাচাই সম্পন্ন</span>
        )}

        <button
          type="button"
          onClick={onClearSearch}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          নতুন অনুসন্ধান
        </button>
      </div>
    </div>
  );
}
