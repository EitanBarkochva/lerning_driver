import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ISRAELI_ROAD_SIGNS, SIGN_CATEGORY_LABELS, SIGN_CATEGORY_ORDER, THEORY_CHEAT_SHEET, type IsraeliRoadSign, type SignCategoryId } from '../../data/roadSigns';
import { RoadSignVisual } from '../common/RoadSignVisual';
import { ScreenShell, Segmented } from '../common/ui';

/**
 * SignsScreen — ספריית תמרורים עם חיפוש, סינון לפי קטגוריה ו"דף עזר" למבחן.
 */
export function SignsScreen({ onExit }: { onExit: () => void }) {
  const [tab, setTab] = useState<'signs' | 'cheat'>('signs');
  const [category, setCategory] = useState<SignCategoryId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<IsraeliRoadSign | null>(null);

  const list = useMemo(() => {
    const q = query.trim();
    return ISRAELI_ROAD_SIGNS.filter((s) => (category === 'all' || s.category === category) && (!q || s.titleHe.includes(q) || s.code.includes(q) || s.summaryHe.includes(q)));
  }, [category, query]);

  return (
    <ScreenShell
      title="תמרורים ודף עזר"
      subtitle={`${ISRAELI_ROAD_SIGNS.length} תמרורים וסימונים`}
      onBack={onExit}
      actions={<Segmented size="sm" value={tab} options={[{ value: 'signs', label: 'תמרורים' }, { value: 'cheat', label: 'דף עזר' }]} onChange={setTab} />}
    >
      {tab === 'cheat' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {THEORY_CHEAT_SHEET.map((sec) => (
            <div key={sec.id} className="card p-5">
              <h3 className="mb-3 font-bold text-white">{sec.titleHe}</h3>
              <div className="space-y-2">
                {sec.items.map((it) => (
                  <div key={it.label} className="flex gap-3 rounded-xl bg-white/[0.03] p-2.5">
                    <span className="num shrink-0 rounded-lg bg-brand/15 px-2 py-1 text-sm font-bold text-brand">{it.metric}</span>
                    <div>
                      <div className="text-sm font-semibold text-slate-100">{it.label}</div>
                      <div className="text-xs text-slate-400">{it.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-3">
            <label className="flex min-w-60 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3">
              <Search size={16} className="text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש לפי שם או מספר תמרור..." className="w-full bg-transparent py-2.5 text-sm outline-none" />
            </label>
          </div>
          <div className="mb-5 flex flex-wrap gap-1.5">
            {SIGN_CATEGORY_ORDER.map((c) => (
              <button key={c} onClick={() => setCategory(c)} className={`chip transition ${category === c ? 'bg-brand text-ink-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>
                {SIGN_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {list.map((s) => (
              <button key={s.id} onClick={() => setSelected(s)} className="card flex flex-col items-center gap-2 p-4 text-center transition hover:border-brand/40">
                <RoadSignVisual signId={s.id} size={72} />
                <span className="num text-[11px] text-slate-500">{s.code}</span>
                <span className="text-sm font-semibold leading-snug text-slate-100">{s.titleHe}</span>
              </button>
            ))}
          </div>
          {list.length === 0 && <p className="text-center text-slate-400">לא נמצאו תמרורים</p>}
        </>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div className="card w-full max-w-md animate-pop p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center gap-4">
              <RoadSignVisual signId={selected.id} size={96} />
              <div>
                <div className="num text-xs text-slate-500">
                  תמרור {selected.code} · {selected.categoryHe}
                </div>
                <h3 className="font-display text-xl font-bold text-white">{selected.titleHe}</h3>
              </div>
            </div>
            <p className="mb-3 text-slate-200">{selected.summaryHe}</p>
            <p className="mb-3 text-sm leading-relaxed text-slate-400">{selected.ruleDetailHe}</p>
            <p className="rounded-xl bg-amber-400/10 p-3 text-sm text-amber-200">💡 {selected.examTipHe}</p>
            <button className="btn btn-ghost mt-4 w-full" onClick={() => setSelected(null)}>סגור</button>
          </div>
        </div>
      )}
    </ScreenShell>
  );
}
