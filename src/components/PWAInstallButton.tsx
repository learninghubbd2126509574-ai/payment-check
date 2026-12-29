import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X, Smartphone, Share, MoreVertical } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide automatically once running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        id="install-app-btn"
        onClick={handleClick}
        aria-label="অ্যাপ ইন্সটল করুন"
        title="ফোন বা কম্পিউটারে অ্যাপ হিসেবে ইন্সটল করুন"
        className="min-h-[38px] px-2.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 transition-colors flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>ইন্সটল</span>
      </button>

      {showGuide &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white/10 text-emerald-400 flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold truncate">
                    Unity Earning অ্যাপ ইন্সটল
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="বন্ধ করুন"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-sm text-slate-700">
                {isIOS ? (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      আপনার iPhone বা iPad-এ সরাসরি হোম স্ক্রিনে অ্যাপ হিসেবে রাখতে নিচের ধাপগুলো অনুসরণ করুন:
                    </p>
                    <ol className="space-y-2.5 text-xs sm:text-sm text-slate-800 list-decimal list-inside">
                      <li className="leading-relaxed">
                        Safari ব্রাউজারের নিচে{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <Share className="w-3.5 h-3.5 text-emerald-600" />
                          Share
                        </span>{' '}
                        বাটনে ট্যাপ করুন।
                      </li>
                      <li className="leading-relaxed">
                        নিচে স্ক্রল করে <strong>Add to Home Screen</strong> সিলেক্ট করুন।
                      </li>
                      <li className="leading-relaxed">
                        উপরে <strong>Add</strong> বাটনে ক্লিক করলেই অ্যাপটি ফোনে যুক্ত হয়ে যাবে।
                      </li>
                    </ol>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {isAndroid
                        ? 'আপনার অ্যান্ড্রয়েড ফোনে সরাসরি অ্যাপ হিসেবে ইন্সটল করতে Chrome ব্রাউজারে এই লিংকটি খুলে নিচের ধাপ অনুসরণ করুন:'
                        : 'এই অ্যাপটি আপনার ফোন বা কম্পিউটারে সরাসরি ইন্সটল করতে নিচের ধাপ অনুসরণ করুন:'}
                    </p>
                    <ol className="space-y-2.5 text-xs sm:text-sm text-slate-800 list-decimal list-inside">
                      <li className="leading-relaxed">
                        ব্রাউজারের উপরের ডান কোণায়{' '}
                        <span className="inline-flex items-center gap-0.5 font-semibold text-slate-900">
                          <MoreVertical className="w-3.5 h-3.5 text-emerald-600" />
                          মেনু (⋮)
                        </span>{' '}
                        আইকনে ট্যাপ করুন।
                      </li>
                      <li className="leading-relaxed">
                        <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> অপশনে ক্লিক করুন।
                      </li>
                      <li className="leading-relaxed">
                        <strong>Install</strong> কনফার্ম করলেই Unity Earning আপনার ফোনে অ্যাপ আকারে ইন্সটল হয়ে যাবে।
                      </li>
                    </ol>
                    <p className="text-[11px] text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
                      টিপস: Google Chrome ব্রাউজার দিয়ে সরাসরি ওয়েবসাইটের মূল লিংক ওপেন করলে “ইন্সটল” বাটনে এক ক্লিকেই পপ-আপ চলে আসবে।
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  বুঝেছি
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
