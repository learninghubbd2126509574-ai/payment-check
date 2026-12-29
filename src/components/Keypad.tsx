import { Delete, Check } from 'lucide-react';

interface KeypadProps {
  onDigit: (digit: string) => void;
  onDelete: () => void;
  onClear: () => void;
  onSubmit: () => void;
  disabled?: boolean;
}

export function Keypad({
  onDigit,
  onDelete,
  onClear,
  onSubmit,
  disabled = false,
}: KeypadProps) {
  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="w-full bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs select-none touch-manipulation">
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {digits.map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => onDigit(digit)}
            className="h-14 min-h-[48px] rounded-xl font-mono tabular-nums text-xl font-semibold text-slate-900 bg-slate-50/90 hover:bg-slate-100 active:bg-slate-200/80 border border-slate-200/80 transition-all duration-150 flex items-center justify-center active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-50 cursor-pointer touch-manipulation"
          >
            {digit}
          </button>
        ))}

        {/* Backspace / Clear */}
        <button
          type="button"
          disabled={disabled}
          onClick={onDelete}
          onDoubleClick={onClear}
          aria-label="একটি সংখ্যা মুছুন"
          title="মুছুন (ডাবল ক্লিক করলে সব মুছবে)"
          className="h-14 min-h-[48px] rounded-xl text-slate-600 hover:text-red-600 bg-slate-100/70 hover:bg-red-50 active:bg-red-100/80 border border-slate-200/80 hover:border-red-200 transition-all duration-150 flex items-center justify-center gap-1.5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50 cursor-pointer whitespace-nowrap touch-manipulation"
        >
          <Delete className="w-5 h-5" />
          <span className="text-xs font-semibold">মুছুন</span>
        </button>

        {/* Digit 0 */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onDigit('0')}
          className="h-14 min-h-[48px] rounded-xl font-mono tabular-nums text-xl font-semibold text-slate-900 bg-slate-50/90 hover:bg-slate-100 active:bg-slate-200/80 border border-slate-200/80 transition-all duration-150 flex items-center justify-center active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-50 cursor-pointer touch-manipulation"
        >
          0
        </button>

        {/* Confirm / Verify */}
        <button
          type="button"
          disabled={disabled}
          onClick={onSubmit}
          aria-label="পেমেন্ট যাচাই করুন"
          className="h-14 min-h-[48px] rounded-xl text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 border border-emerald-600 shadow-xs transition-all duration-150 flex items-center justify-center gap-1.5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:opacity-50 cursor-pointer whitespace-nowrap touch-manipulation"
        >
          <Check className="w-5 h-5 stroke-[2.5]" />
          <span className="text-xs font-semibold">যাচাই</span>
        </button>
      </div>
    </div>
  );
}
