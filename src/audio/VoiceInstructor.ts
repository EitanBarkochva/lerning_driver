/**
 * VoiceInstructor — הקול של הבוחן (Web Speech API, בעברית).
 *
 * • מחפש קול עברי (he-IL). אם אין — עדיין מנסה עם lang=he-IL (הדפדפן יבחר).
 * • משפטים נכנסים לתור. משפט דחוף ("עצירת חירום!") קוטע את כל מה שמדבר/ממתין.
 * • אם אין תמיכה בדפדפן — supported = false, וההוראות מוצגות רק כטקסט.
 */
export class VoiceInstructor {
  readonly supported: boolean;
  private voice: SpeechSynthesisVoice | null = null;
  private enabled = true;

  constructor() {
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    if (!this.supported) return;
    const pick = () => {
      const voices = speechSynthesis.getVoices();
      this.voice = voices.find((v) => v.lang.toLowerCase().startsWith('he')) ?? voices.find((v) => v.lang.toLowerCase().startsWith('iw')) ?? null;
    };
    pick();
    speechSynthesis.addEventListener?.('voiceschanged', pick);
  }

  /** יש קול עברי אמיתי במכשיר */
  get hasHebrewVoice(): boolean {
    return !!this.voice;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.stop();
  }

  say(text: string, urgent = false): void {
    if (!this.supported || !this.enabled) return;
    // אימוג'י וסימנים לא מוקראים
    const clean = text.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').trim();
    if (!clean) return;
    if (urgent) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = this.voice?.lang ?? 'he-IL';
    if (this.voice) u.voice = this.voice;
    u.rate = 1.02;
    speechSynthesis.speak(u);
  }

  stop(): void {
    if (this.supported) speechSynthesis.cancel();
  }
}
