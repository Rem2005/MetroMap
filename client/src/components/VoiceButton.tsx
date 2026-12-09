import { useEffect, useRef, useState } from 'react';
import type { Language } from '../utils/offline';
import { strings } from '../utils/i18n';

interface RecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

const speechLanguages: Record<Language, string> = { en: 'en-IN', mr: 'mr-IN', hi: 'hi-IN' };

interface Props {
  language: Language;
  text: string;
  disabled: boolean;
  onTranscript: (text: string) => void;
}

export default function VoiceButton({ language, text, disabled, onTranscript }: Props) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<Recognition | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const mountedRef = useRef(true);
  const s = strings(language);
  const browser = window as SpeechWindow;
  const RecognitionClass = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

  const stopRecognition = () => {
    const active = recognitionRef.current;
    if (!active) return;
    active.onresult = null;
    active.onerror = null;
    active.onend = null;
    try {
      if (active.abort) {
        active.abort();
      } else {
        active.stop();
      }
    } catch {
      // Ignore already-stopped recognition errors
    }
    recognitionRef.current = null;
  };

  useEffect(() => {
    mountedRef.current = true;
    const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
    const updateVoices = () => {
      if (synth) {
        voicesRef.current = synth.getVoices();
      }
    };
    updateVoices();
    synth?.addEventListener?.('voiceschanged', updateVoices);

    return () => {
      mountedRef.current = false;
      stopRecognition();
      synth?.removeEventListener?.('voiceschanged', updateVoices);
      synth?.cancel();
    };
  }, []);

  const listen = () => {
    if (!RecognitionClass) return;
    if (listening && recognitionRef.current) {
      stopRecognition();
      setListening(false);
      return;
    }

    stopRecognition();
    const recognition = new RecognitionClass();
    recognition.lang = speechLanguages[language];
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript && mountedRef.current) {
        onTranscript(transcript);
      }
    };
    recognition.onerror = () => {
      if (mountedRef.current) setListening(false);
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      if (mountedRef.current) setListening(false);
      recognitionRef.current = null;
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch {
      stopRecognition();
      setListening(false);
    }
  };

  const speak = () => {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLanguages[language];
    const voices = voicesRef.current.length
      ? voicesRef.current
      : window.speechSynthesis.getVoices();
    const voice =
      voices.find((item) => item.lang.toLowerCase() === utterance.lang.toLowerCase()) ??
      voices.find((item) => item.lang.toLowerCase().startsWith(language));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        onClick={listen}
        disabled={!RecognitionClass || disabled}
        title={RecognitionClass ? undefined : s.voiceUnsupported}
        className="min-h-[44px] rounded-xl border border-edge bg-card px-4 py-3 text-sm font-bold text-ink focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-40"
      >
        {listening ? s.listening : s.speak}
      </button>
      <button
        type="button"
        onClick={speak}
        disabled={!text}
        className="min-h-[44px] rounded-xl border border-edge bg-card px-4 py-3 text-sm font-bold text-ink focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-40"
      >
        {s.readAloud}
      </button>
      {!RecognitionClass && (
        <p className="col-span-2 text-xs text-slate-500">{s.voiceUnsupported}</p>
      )}
    </div>
  );
}
