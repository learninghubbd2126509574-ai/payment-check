import { UniversalPayment } from '../types';
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Copy,
  Check,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';
import { useState } from 'react';

interface PaymentDisplayProps {
  searchedDigits: string;
  results: UniversalPayment[];
  selectedPayment: UniversalPayment | null;
  onSelectPayment: (payment: UniversalPayment | null) => void;
  onClearSearch: () => void;
}

export function PaymentDisplay({
  searchedDigits,
  results,
  selectedPayment,
  onSelectPayment,
  onClearSearch,
}: PaymentDisplayProps) {
  const [copiedTxn, setCopiedTxn] = useState(false);

  if (!searchedDigits || searchedDigits.length < 3) {
    return null;
  }

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedTxn(true);
    setTimeout(() => setCopiedTxn(false), 2000);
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
                শেষ ৩ ডিজিট <span className="font-mono tabular-nums font-semibold text-slate-900">{searchedDigits}</span> · মোট <span className="font-mono tabular-nums font-semibold text-slate-900">{results.length}</span>টি রেকর্ড
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50/70 text-xs text-slate-600 border-b border-slate-100">
          নিচের তালিকা থেকে নির্দিষ্ট পেমেন্টটি নির্বাচন করুন (সর্বশেষ পেমেন্ট উপরে রয়েছে):
        </div>

        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {results.map((item, idx) => (
            <button
              key={`${item.id || item.transactionId}-${idx}`}
              type="button"
              onClick={() => onSelectPayment(item)}
              className="w-full min-h-[68px] text-left px-6 py-4 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 group cursor-pointer"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-sm">
                  <span className={`font-bold ${getProviderTextColor(item.provider)}`}>
                    {item.provider}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-bold text-emerald-700">
                    ৳{item.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="text-xs text-slate-600 font-mono tabular-nums truncate">
                  {item.phoneNumber} · TrxID: {item.transactionId}
                </div>
                <div className="text-xs text-slate-400 font-mono tabular-nums">
                  {item.date} · {item.time}
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          ))}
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
