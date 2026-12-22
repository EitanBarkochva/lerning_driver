import { Check, FileText, Pencil, Plus, Trash2, UserCheck, X } from 'lucide-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { examHistory } from '../../theory/ExamHistory';
import { tutor } from '../../theory/Tutor';
import { StudentReport, type Report } from '../../students/StudentReport';
import { AVATARS, StudentRegistry, students, type Student } from '../../students/StudentRegistry';
import { ScreenShell } from '../common/ui';

/**
 * StudentsScreen — כל התלמידים במכשיר: הוספה, החלפה, עריכה ומחיקה,
 * וטבלת השוואה (בחינות, ממוצע, אחוז מעבר, נושא חלש, פעילות אחרונה).
 */
export function StudentsScreen({ onExit, onReport }: { onExit: () => void; onReport: (id: string) => void }) {
  const reg = useSyncExternalStore(students.subscribe, () => students.state);
  const p = useSyncExternalStore(tutor.subscribe, () => tutor.progress);
  const recs = useSyncExternalStore(examHistory.subscribe, () => examHistory.records);
  const reports = useMemo(() => new Map(reg.students.map((s) => [s.id, StudentReport.build(StudentRegistry.loadData(s.id))])), [reg, p, recs]);
  const [adding, setAdding] = useState(false);

  return (
    <ScreenShell
      title="תלמידים"
      subtitle={`${reg.students.length} תלמידים · לכל תלמיד נשמרים בחינות, התקדמות, תמרורים וקריירה בנפרד`}
      onBack={onExit}
      actions={
        <button className="btn btn-primary text-sm" onClick={() => setAdding(true)}>
          <Plus size={16} /> תלמיד חדש
        </button>
      }
    >
      {adding && <AddStudent onDone={() => setAdding(false)} />}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {reg.students.map((s) => (
          <StudentCard key={s.id} s={s} r={reports.get(s.id)!} active={s.id === reg.activeId} canDelete={reg.students.length > 1} onReport={() => onReport(s.id)} />
        ))}
      </div>

      <section className="card p-5">
        <div className="mb-3 text-sm font-bold text-slate-300">השוואה בין תלמידים</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500">
              <tr className="border-b border-white/5 text-right">
                <th className="py-2 font-normal">תלמיד</th>
                <th className="font-normal">בחינות</th>
                <th className="font-normal">ציון ממוצע</th>
                <th className="font-normal">ממוצע מלא</th>
                <th className="font-normal">אחוז מעבר</th>
                <th className="font-normal">נושא חלש</th>
                <th className="font-normal">מגמה</th>
                <th className="font-normal">פעילות אחרונה</th>
              </tr>
            </thead>
            <tbody>
              {reg.students.map((s) => {
                const r = reports.get(s.id)!;
                return (
                  <tr key={s.id} className="cursor-pointer border-b border-white/5 text-slate-300 hover:bg-white/[0.03]" onClick={() => onReport(s.id)}>
                    <td className="py-2 font-semibold text-white">{s.avatar} {s.name}</td>
                    <td className="num">{r.examsTaken}</td>
                    <td className="num">{pctText(r.avgScore)}</td>
                    <td className="num">{pctText(r.avgFull)}</td>
                    <td className="num">{pctText(r.passRate)}</td>
                    <td className="text-xs">{r.weakTopics[0] ? `${r.weakTopics[0].labelHe} (${r.weakTopics[0].success}%)` : '—'}</td>
                    <td className="num text-xs">{trendText(r)}</td>
                    <td className="num text-xs">{r.lastActivity ? new Date(r.lastActivity).toLocaleDateString('he-IL') : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </ScreenShell>
  );
}

const pctText = (v: number | null) => (v === null ? '—' : `${v}%`);
const trendText = (r: Report) => (r.improvement === null ? '—' : r.improvement >= 5 ? `▲ ${r.improvement}` : r.improvement <= -5 ? `▼ ${-r.improvement}` : 'יציב');

function StudentCard({ s, r, active, canDelete, onReport }: { s: Student; r: Report; active: boolean; canDelete: boolean; onReport: () => void }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(s.name);
  const [avatar, setAvatar] = useState(s.avatar);

  const save = () => {
    students.rename(s.id, name);
    students.setAvatar(s.id, avatar);
    setEdit(false);
  };

  return (
    <div className={`card p-4 ${active ? 'border-brand/60 bg-brand/[0.06]' : ''}`}>
      {edit ? (
        <div>
          <input className="mb-2 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white outline-none focus:border-brand" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} autoFocus aria-label="שם התלמיד" />
          <AvatarPicker value={avatar} onChange={setAvatar} />
          <div className="mt-3 flex gap-2">
            <button className="btn btn-primary flex-1 text-sm" onClick={save}><Check size={16} /> שמור</button>
            <button className="btn btn-ghost text-sm" onClick={() => setEdit(false)}><X size={16} /></button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <span className="text-4xl">{s.avatar}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold text-white">{s.name}</div>
              {active ? <span className="chip bg-brand/20 text-xs text-brand">פעיל עכשיו</span> : <span className="text-xs text-slate-500">{r.lastActivity ? `פעיל ב-${new Date(r.lastActivity).toLocaleDateString('he-IL')}` : 'עוד לא התחיל'}</span>}
            </div>
            <button className="btn btn-ghost !p-2" onClick={() => setEdit(true)} aria-label="עריכה"><Pencil size={15} /></button>
            {canDelete && (
              <button
                className="btn btn-ghost !p-2 text-rose-300"
                aria-label="מחיקה"
                onClick={() => {
                  if (confirm(`למחוק את ${s.name} וכל הנתונים שלו (בחינות, התקדמות, קריירה)? אי אפשר לבטל.`)) students.remove(s.id);
                }}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Mini label="בחינות" value={String(r.examsTaken)} />
            <Mini label="ממוצע" value={pctText(r.avgScore)} />
            <Mini label="נושאים חלשים" value={String(r.weakTopics.length)} />
          </div>
          <div className="mt-3 flex gap-2">
            <button className="btn btn-ghost flex-1 text-sm" onClick={onReport}><FileText size={15} /> דוח</button>
            {!active && <button className="btn btn-primary flex-1 text-sm" onClick={() => students.switchTo(s.id)}><UserCheck size={15} /> בחר</button>}
          </div>
        </>
      )}
    </div>
  );
}

function AddStudent({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[students.students.length % AVATARS.length]);
  const add = () => {
    students.add(name, avatar);
    onDone();
  };
  return (
    <section className="card mb-5 border-brand/40 p-5">
      <div className="mb-3 font-bold text-white">תלמיד חדש</div>
      <div className="flex flex-wrap items-start gap-3">
        <input className="min-w-48 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-white outline-none focus:border-brand" placeholder="שם" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} autoFocus aria-label="שם התלמיד החדש" />
        <button className="btn btn-primary" onClick={add}><Plus size={16} /> הוסף ועבור אליו</button>
        <button className="btn btn-ghost" onClick={onDone}>ביטול</button>
      </div>
      <div className="mt-3"><AvatarPicker value={avatar} onChange={setAvatar} /></div>
      <p className="mt-2 text-xs text-slate-500">התלמיד החדש מתחיל מאפס: בלי בחינות, עם קריירה חדשה.</p>
    </section>
  );
}

function AvatarPicker({ value, onChange }: { value: string; onChange: (a: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {AVATARS.map((a) => (
        <button key={a} onClick={() => onChange(a)} className={`rounded-lg p-1.5 text-xl transition ${a === value ? 'bg-brand/25 ring-1 ring-brand' : 'hover:bg-white/10'}`} aria-label={`אווטאר ${a}`}>
          {a}
        </button>
      ))}
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.04] p-2">
      <div className="num font-bold text-white">{value}</div>
      <div className="text-[11px] text-slate-400">{label}</div>
    </div>
  );
}
