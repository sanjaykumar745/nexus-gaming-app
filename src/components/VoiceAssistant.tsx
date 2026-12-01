import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Radio } from 'lucide-react';

interface RecognitionAlternativeLike {
  readonly transcript: string;
}

interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: RecognitionAlternativeLike;
}

interface RecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResultLike>;
}

interface RecognitionErrorEventLike extends Event {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

type VoiceCommand = {
  phrase: string;
  target: string;
  response: string;
};

const VOICE_COMMANDS: VoiceCommand[] = [
  { phrase: 'open home', target: 'home', response: 'Opening Home.' },
  { phrase: 'open free fire', target: 'free-fire', response: 'Opening Free Fire.' },
  { phrase: 'open bgmi', target: 'bgmi', response: 'Opening BGMI.' },
  { phrase: 'show tournaments', target: 'schedule', response: 'Showing tournaments.' },
  { phrase: 'open leaderboard', target: 'leaderboard', response: 'Opening the leaderboard.' },
  { phrase: 'open contact', target: 'contact', response: 'Opening Contact.' },
];

function normalizeTranscript(transcript: string): string {
  return transcript.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function getReply(transcript: string): { response: string; target?: string } {
  const normalized = normalizeTranscript(transcript);
  const command = VOICE_COMMANDS.find(
    ({ phrase }) => normalized === phrase || normalized.includes(phrase)
  );
  if (command) {
    return { response: command.response, target: command.target };
  }

  if (/\b(hello|hi|hey)\s+jarvis\b/.test(normalized)) {
    return {
      response: 'Hello darling! JARVIS is online. How can I help you today?',
    };
  }

  if (/\bhow are you\b/.test(normalized)) {
    return { response: "I'm functioning perfectly. Ready to assist you!" };
  }

  if (/\b(thank you|thanks)\b/.test(normalized)) {
    return { response: "You're welcome! Always ready to help." };
  }

  return {
    response: "I didn't catch that command. Try Home, Free Fire, BGMI, tournaments, leaderboard, or contact.",
  };
}

function getRecognitionError(error: string): string {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied. Allow microphone access in your browser to talk to JARVIS.';
    case 'audio-capture':
      return 'No microphone was found. Connect a microphone and try again.';
    case 'no-speech':
      return 'I did not hear anything. Tap the microphone to try again.';
    case 'network':
      return 'Speech recognition could not connect. Check your connection and try again.';
    default:
      return 'Speech recognition stopped unexpectedly. Tap the microphone to try again.';
  }
}

export function VoiceAssistant() {
  const [isListening, setIsListening] = useState(false);
  const [status, setStatus] = useState('Tap the microphone to talk to JARVIS.');
  const [transcript, setTranscript] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speak = (response: string) => {
    setStatus(response);
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      setStatus(`${response} Spoken replies are not supported in this browser.`);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(response);
    utterance.lang = 'en-US';
    utterance.rate = 1;
    utterance.pitch = 1.05;
    window.speechSynthesis.speak(utterance);
  };

  const handleTranscript = (recognizedText: string) => {
    const cleanTranscript = recognizedText.trim();
    if (!cleanTranscript) {
      setStatus('I did not hear anything. Tap the microphone to try again.');
      return;
    }

    setTranscript(cleanTranscript);
    const { response, target } = getReply(cleanTranscript);
    if (target) {
      const destination = document.getElementById(target);
      if (destination) {
        destination.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        setStatus(`I couldn't find the ${target} section.`);
        return;
      }
    }
    speak(response);
  };

  const startListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setStatus('Listening stopped. Tap the microphone when you are ready.');
      return;
    }

    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setStatus('Voice recognition is not supported in this browser. Try a supported browser.');
      return;
    }

    const recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      const result = event.results[event.resultIndex];
      if (result?.isFinal && result[0]) {
        handleTranscript(result[0].transcript);
      }
    };
    recognition.onerror = (event) => {
      setStatus(getRecognitionError(event.error));
      setIsListening(false);
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      setIsListening(false);
    };

    setTranscript('');
    setStatus('Listening now. Speak a command or say hello.');
    setIsListening(true);
    try {
      recognition.start();
    } catch (error) {
      recognitionRef.current = null;
      setIsListening(false);
      setStatus(
        error instanceof Error
          ? `Could not start voice recognition: ${error.message}`
          : 'Could not start voice recognition. Tap the microphone to try again.'
      );
    }
  };

  return (
    <aside className="nexus-assistant" aria-label="JARVIS voice assistant">
      <div className="nexus-assistant__header">
        <span className="inline-flex items-center gap-2">
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          JARVIS // VOICE LINK
        </span>
        <span className="nexus-assistant__online">READY</span>
      </div>
      <div className="nexus-assistant__body">
        <p className="nexus-assistant__status" aria-live="polite" role="status">
          {status}
        </p>
        {transcript && (
          <p className="nexus-assistant__transcript">
            &gt; You said: “{transcript}”
          </p>
        )}
        <div className="nexus-assistant__controls">
          <button
            type="button"
            onClick={startListening}
            aria-label={isListening ? 'Stop listening' : 'Start voice command'}
            aria-pressed={isListening}
            className={`nexus-assistant__button ${
              isListening ? 'nexus-assistant__button--listening nexus-assistant__pulse' : ''
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="h-4 w-4" aria-hidden="true" />
                Stop listening
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" aria-hidden="true" />
                Tap to talk
              </>
            )}
          </button>
        </div>
        <p className="nexus-assistant__hint">
          Mic activates only when tapped. Try “Hello Jarvis” or “Show tournaments”.
        </p>
      </div>
    </aside>
  );
}
