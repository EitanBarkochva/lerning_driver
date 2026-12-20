import { ChevronLeft } from 'lucide-react';
import type { Recommendation } from '../../theory/MistakeAnalyzer';
import type { TheoryGo } from './TheoryGo';

/** רשימת המלצות — כל המלצה היא כפתור שלוקח ישר לתרגול המתאים */
export function Recommendations({ list, go }: { list: Recommendation[]; go: (g: TheoryGo) => void }) {
  return (
    <div className="grid gap-2">
      {list.map((r, i) => (
        <button
          key={i}
          onClick={() => go(r.action)}
          className={`flex items-center gap-3 rounded-xl border p-3 text-right transition hover:border-white/30 ${i === 0 ? 'border-brand/50 bg-brand/10' : 'border-white/10 bg-white/[0.03]'}`}
        >
          <span className="text-2xl">{r.icon}</span>
          <span className="flex-1">
            <span className="block font-bold text-white">{r.titleHe}</span>
            <span className="block text-xs leading-relaxed text-slate-400">{r.whyHe}</span>
          </span>
          <ChevronLeft size={18} className="text-slate-500" />
        </button>
      ))}
    </div>
  );
}
