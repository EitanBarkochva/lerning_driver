import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * רכיבי ממשק קטנים שחוזרים בכל המסכים.
 */

/** מסגרת מסך: כותרת עם כפתור "חזרה" ותוכן נגלל */
export function ScreenShell(props: { title: string; subtitle?: string; onBack: () => void; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto scroll-thin bg-[radial-gradient(ellipse_at_top,#14213a_0%,#05070d_60%)]">
      <header className="sticky top-0 z-10 border-b border-white/5 bg-ink-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <button className="btn btn-ghost !px-3" onClick={props.onBack} aria-label="חזרה">
            <ArrowRight size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-xl font-bold text-white">{props.title}</h1>
            {props.subtitle && <p className="truncate text-sm text-slate-400">{props.subtitle}</p>}
          </div>
          {props.actions}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{props.children}</main>
    </div>
  );
}

/** בורר אפשרויות (כמו כפתורי רדיו, אבל יפה) */
export function Segmented<T extends string>(props: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode; disabled?: boolean; hint?: string }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-2xl bg-black/30 p-1.5">
      {props.options.map((o) => {
        const active = o.value === props.value;
        return (
          <button
            key={o.value}
            disabled={o.disabled}
            title={o.hint}
            onClick={() => !o.disabled && props.onChange(o.value)}
            className={`flex disabled:cursor-not-allowed disabled:opacity-35 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 font-semibold transition ${
              props.size === 'sm' ? 'py-1.5 text-xs' : 'py-2 text-sm'
            } ${active ? 'bg-brand text-ink-950 shadow-lg shadow-cyan-500/20' : 'text-slate-300 hover:bg-white/5'}`}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** פס התקדמות */
export function Bar(props: { value: number; max?: number; color?: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, (props.value / (props.max ?? 100)) * 100));
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-white/8 ${props.className ?? ''}`}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: props.color ?? 'linear-gradient(90deg,#22d3ee,#3b82f6)' }} />
    </div>
  );
}

/** צבע לפי אחוז שליטה */
export function masteryColor(m: number): string {
  if (m >= 75) return '#34d399';
  if (m >= 50) return '#fbbf24';
  return '#f87171';
}

/** תווית קטנה מעל שדה */
export function Label(props: { children: ReactNode }) {
  return <div className="mb-2 text-xs font-bold tracking-wide text-slate-400">{props.children}</div>;
}
