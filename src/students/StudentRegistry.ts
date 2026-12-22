import { career, Career, type CareerState } from '../career/Career';
import { STORAGE_KEYS, STUDENT_DATA_KEYS, Storage } from '../game/core/Storage';
import { ExamHistory, examHistory, type ExamRecord } from '../theory/ExamHistory';
import { SignTrainer, signTrainer, type SignStat } from '../theory/SignTrainer';
import { Tutor, tutor } from '../theory/Tutor';
import type { LearnerProgress } from '../types';

/** תלמיד אחד */
export interface Student {
  id: string;
  name: string;
  avatar: string;
  createdAt: number;
}

/** כל מה שנשמר לתלמיד — מספיק כדי לבנות לו דוח */
export interface StudentData {
  progress: LearnerProgress;
  records: ExamRecord[];
  signStats: Record<string, SignStat>;
  career: CareerState;
}

interface RegistryState {
  students: Student[];
  activeId: string;
}

export const AVATARS = ['🧑‍🎓', '👩‍🎓', '👨‍🎓', '🧒', '👧', '👦', '🦊', '🐯', '🐼', '🦁', '🚗', '🏍️'] as const;

const FIRST: Student = { id: 'default', name: 'תלמיד 1', avatar: '🧑‍🎓', createdAt: 0 };

/**
 * StudentRegistry — רשימת התלמידים ומי פעיל עכשיו.
 *
 * כל תלמיד שומר לעצמו: היסטוריית בחינות, התקדמות בתרגול (כולל יומן יומי),
 * תמרורים, קריירה ושיאים. החלפת תלמיד = טעינה מחדש של כל האובייקטים
 * (tutor, examHistory, signTrainer, career) מהמפתחות שלו.
 */
export class StudentRegistry {
  private listeners = new Set<() => void>();
  state: RegistryState;

  constructor() {
    const saved = Storage.load<RegistryState>(STORAGE_KEYS.students, { students: [FIRST], activeId: 'default' });
    const students = saved.students?.length ? saved.students : [FIRST];
    const activeId = students.some((s) => s.id === saved.activeId) ? saved.activeId : students[0].id;
    this.state = { students, activeId };
    if (Storage.student !== activeId) this.load(activeId);
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  get students(): Student[] {
    return this.state.students;
  }

  get active(): Student {
    return this.state.students.find((s) => s.id === this.state.activeId) ?? this.state.students[0];
  }

  byId(id: string): Student | undefined {
    return this.state.students.find((s) => s.id === id);
  }

  /** מוסיף תלמיד חדש ועובר אליו */
  add(name: string, avatar: string = AVATARS[this.state.students.length % AVATARS.length]): Student {
    const s: Student = { id: `s${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, name: StudentRegistry.cleanName(name) || `תלמיד ${this.state.students.length + 1}`, avatar, createdAt: Date.now() };
    this.commit({ students: [...this.state.students, s], activeId: this.state.activeId });
    this.switchTo(s.id);
    return s;
  }

  rename(id: string, name: string): void {
    const clean = StudentRegistry.cleanName(name);
    if (!clean) return;
    this.commit({ ...this.state, students: this.state.students.map((s) => (s.id === id ? { ...s, name: clean } : s)) });
  }

  setAvatar(id: string, avatar: string): void {
    this.commit({ ...this.state, students: this.state.students.map((s) => (s.id === id ? { ...s, avatar } : s)) });
  }

  /** מוחק תלמיד וכל הנתונים שלו. את התלמיד האחרון אי אפשר למחוק */
  remove(id: string): boolean {
    if (this.state.students.length <= 1 || !this.byId(id)) return false;
    for (const key of STUDENT_DATA_KEYS) Storage.remove(Storage.studentKey(key, id));
    const students = this.state.students.filter((s) => s.id !== id);
    const wasActive = this.state.activeId === id;
    this.commit({ students, activeId: wasActive ? students[0].id : this.state.activeId });
    if (wasActive) this.load(students[0].id);
    return true;
  }

  /** מחליף את התלמיד הפעיל — כל המסכים מתעדכנים */
  switchTo(id: string): void {
    if (!this.byId(id) || id === this.state.activeId) return;
    this.commit({ ...this.state, activeId: id });
    this.load(id);
  }

  /** קורא את הנתונים של כל תלמיד (גם לא פעיל) — להשוואה בין תלמידים */
  static loadData(id: string): StudentData {
    return { progress: Tutor.load(id), records: ExamHistory.load(id), signStats: SignTrainer.load(id), career: Career.load(id) };
  }

  static cleanName(name: string): string {
    return name.replace(/\s+/g, ' ').trim().slice(0, 24);
  }

  private load(id: string): void {
    Storage.setStudent(id);
    tutor.reload();
    examHistory.reload();
    signTrainer.reload();
    career.reload();
  }

  private commit(next: RegistryState): void {
    this.state = next;
    Storage.save(STORAGE_KEYS.students, next);
    this.listeners.forEach((fn) => fn());
  }
}

export const students = new StudentRegistry();
