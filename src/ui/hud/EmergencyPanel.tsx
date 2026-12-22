import { PRIVATE_RULES, RESPONDER_RULES } from '../../career/EmergencyRules';
import type { EmergencyStatus } from '../../types';

/**
 * EmergencyPanel — בשלב הבונוס: מי אני עכשיו (רכב ביטחון / נהג פרטי),
 * מה מותר לי ומה אסור. מדגיש בדיוק את ההבדל בין השניים.
 */
export function EmergencyPanel({ status }: { status: EmergencyStatus }) {
  const { role, siren, exempt, ambulance } = status;

  if (role === 'private') {
    const close = ambulance && ambulance.behind && ambulance.distanceM < 60;
    return (
      <div className={`glass w-72 rounded-2xl p-3 text-sm ${close ? 'border-rose-400/70' : ''}`}>
        <div className="flex items-center gap-2 font-bold text-white">
          <span className="text-xl">🚗</span> {PRIVATE_RULES.titleHe}
          <span className="mr-auto rounded-full bg-slate-500/25 px-2 text-[11px] font-semibold text-slate-300">אין פטור</span>
        </div>
        {ambulance ? (
          <div className={`mt-2 flex items-center gap-2 rounded-lg px-2 py-1 font-bold ${close ? 'animate-blink bg-rose-500/25 text-rose-100' : 'bg-white/5 text-slate-200'}`}>
            🚑 {ambulance.behind ? `אמבולנס מאחוריך · ${ambulance.distanceM} מ׳` : `האמבולנס לפניך · ${ambulance.distanceM} מ׳ — שמור מרחק`}
          </div>
        ) : (
          <div className="mt-1 text-xs text-slate-400">{PRIVATE_RULES.whenHe}:</div>
        )}
        <RuleList lines={PRIVATE_RULES.must} tone="ok" />
        <RuleList lines={PRIVATE_RULES.mayNot} tone="no" />
      </div>
    );
  }

  if (role === 'return') {
    return (
      <div className={`glass w-72 rounded-2xl p-3 text-sm ${siren ? 'border-amber-400/70' : ''}`}>
        <div className="flex items-center gap-2 font-bold text-white">
          <span className="text-xl">🚑</span> הקריאה הסתיימה
          <span className="mr-auto rounded-full bg-slate-500/25 px-2 text-[11px] font-semibold text-slate-300">אין פטור</span>
        </div>
        <div className={`mt-2 rounded-lg px-2 py-1 text-xs font-semibold ${siren ? 'animate-blink bg-amber-400/20 text-amber-100' : 'bg-emerald-500/15 text-emerald-200'}`}>
          {siren ? '🔕 כבה את הסירנה (V) — אין קריאה, אין סירנה' : '✓ סירנה כבויה: נוסעים כמו כל נהג, לפי כל החוקים'}
        </div>
      </div>
    );
  }

  // call — בדרך לקריאה ברכב ביטחון
  return (
    <div className={`glass w-72 rounded-2xl p-3 text-sm ${exempt ? 'border-rose-400/70' : ''}`}>
      <div className="flex items-center gap-2 font-bold text-white">
        <span className="text-xl">🚨</span> {RESPONDER_RULES.titleHe}
        <span className={`mr-auto rounded-full px-2 text-[11px] font-semibold ${exempt ? 'bg-rose-500/25 text-rose-100' : 'bg-slate-500/25 text-slate-300'}`}>
          {exempt ? 'פטור פעיל' : 'אין פטור'}
        </span>
      </div>
      <div className={`mt-2 rounded-lg px-2 py-1 text-xs font-semibold ${exempt ? 'bg-rose-500/15 text-rose-100' : 'animate-blink bg-amber-400/20 text-amber-100'}`}>
        {exempt ? '🔊 סירנה + אורות דולקים' : '🔇 סירנה כבויה — כל החוקים חלים עליך. הדלק: V'}
      </div>
      <div className={exempt ? '' : 'opacity-45'}>
        <div className="mt-2 text-[11px] font-semibold text-slate-400">מותר (רק {RESPONDER_RULES.whenHe.replace('רק ', '')}):</div>
        <RuleList lines={RESPONDER_RULES.may} tone="ok" />
      </div>
      <div className="mt-1 text-[11px] font-semibold text-slate-400">ותמיד:</div>
      <RuleList lines={RESPONDER_RULES.must.slice(0, 1)} tone="no" />
    </div>
  );
}

function RuleList({ lines, tone }: { lines: { icon: string; textHe: string }[]; tone: 'ok' | 'no' }) {
  return (
    <ul className="mt-1 space-y-0.5">
      {lines.map((l) => (
        <li key={l.textHe} className={`flex gap-1.5 text-xs leading-snug ${tone === 'ok' ? 'text-emerald-100/90' : 'text-rose-100/90'}`}>
          <span className="shrink-0">{l.icon}</span>
          <span>{l.textHe}</span>
        </li>
      ))}
    </ul>
  );
}
