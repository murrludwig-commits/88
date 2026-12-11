/**
 * Speech in and out for the assistant.
 * In:  the Claude viewer's `dictation` (inside claude.ai) → the browser's SpeechRecognition
 *      (Safari on iPad, Chrome) → no microphone: typing only.
 * Out: the Claude viewer's `tts` voice → the browser's speechSynthesis (German voice).
 */

interface ClaudeGlobal {
  use: (name: string) => Promise<unknown>;
}
const claudeUse = (name: string): Promise<unknown> => {
  const c = (window as unknown as { claude?: ClaudeGlobal }).claude;
  return c?.use ? c.use(name).catch(() => null) : Promise.resolve(null);
};

/* ------------------------------------------------------------------ input */

export interface Listener {
  stop: () => void;
}
export interface ListenHandlers {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onEnd: (error?: string) => void;
}

interface Dictation {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  onPartial: (cb: (e: { text: string }) => void) => unknown;
  onFinal: (cb: (e: { text: string }) => void) => unknown;
  onState: (cb: (e: { state: string; reason?: string }) => void) => unknown;
}

let dictation: Dictation | null = null;
let dictationReady = false;
/** resolve the viewer's dictation early, because start() must be called straight from a tap */
export function prepareVoice() {
  if (dictationReady) return;
  dictationReady = true;
  void claudeUse('dictation').then((d) => {
    dictation = (d as Dictation | null) ?? null;
  });
  void claudeUse('tts').then((t) => {
    tts = (t as Tts | null) ?? null;
  });
}

type SR = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const SRClass = (): (new () => SR) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const canListen = () => !!dictation || !!SRClass();

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'Mikrofon nicht erlaubt',
  'service-not-allowed': 'Spracherkennung nicht erlaubt',
  not_granted: 'Mikrofon nicht erlaubt',
  'no-speech': 'Ich habe nichts gehört',
  'audio-capture': 'Kein Mikrofon gefunden',
  network: 'Spracherkennung braucht Internet',
};

/** Must be called synchronously from a tap/click. */
export function listen(h: ListenHandlers): Listener | null {
  if (dictation) {
    const d = dictation;
    let ended = false;
    let finalText = '';
    const end = (err?: string) => {
      if (ended) return;
      ended = true;
      h.onEnd(err);
    };
    d.onPartial(({ text }) => !ended && h.onPartial((finalText + ' ' + text).trim()));
    d.onFinal(({ text }) => {
      if (ended) return;
      finalText = (finalText + ' ' + text).trim();
      h.onFinal(finalText);
    });
    d.onState(({ state, reason }) => {
      if (state === 'idle') end(reason && !['stopped', 'viewer_stopped', 'completed'].includes(reason) ? reason : undefined);
    });
    d.start().catch((e: { code?: string }) => end(MIC_ERRORS[e?.code ?? ''] ?? 'Diktat nicht verfügbar'));
    return { stop: () => void d.stop().catch(() => end()) };
  }
  const C = SRClass();
  if (!C) return null;
  const r = new C();
  r.lang = 'de-DE';
  r.interimResults = true;
  r.continuous = false;
  let finalText = '';
  let error: string | undefined;
  r.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) finalText = (finalText + ' ' + res[0].transcript).trim();
      else interim += res[0].transcript;
    }
    h.onPartial((finalText + ' ' + interim).trim());
    if (finalText) h.onFinal(finalText);
  };
  r.onerror = (e) => {
    if (e.error !== 'aborted') error = MIC_ERRORS[e.error] ?? 'Spracherkennung fehlgeschlagen';
  };
  r.onend = () => h.onEnd(error);
  try {
    r.start();
  } catch {
    return null;
  }
  return { stop: () => r.stop() };
}

/* ----------------------------------------------------------------- output */

interface Tts {
  speak: (text: string, opts?: { rate?: number; language?: string }) => Promise<void>;
  stop: () => void;
}
let tts: Tts | null = null;

/** strip anything that sounds bad when read aloud */
const speakable = (t: string) =>
  t
    .replace(/[*_#`>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1900);

export function speak(text: string, rate = 1): Promise<void> {
  const s = speakable(text);
  if (!s) return Promise.resolve();
  if (tts) return tts.speak(s, { rate, language: 'de' }).catch(() => undefined);
  if (!('speechSynthesis' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(s);
    u.lang = 'de-DE';
    u.rate = rate;
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('de'));
    u.voice = voices.find((v) => /premium|enhanced|anna|helena|petra/i.test(v.name)) ?? voices[0] ?? null;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  tts?.stop();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
