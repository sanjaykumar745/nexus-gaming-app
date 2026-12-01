import { useEffect, useRef, useState } from 'react';
import {
  CircleHelp,
  Mic,
  MicOff,
  Radio,
  Send,
  Trash2,
} from 'lucide-react';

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

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

type AssistantPhase = 'standby' | 'listening' | 'thinking' | 'speaking';

interface LocalReply {
  response: string;
  target?: string;
}

interface VoiceCommand {
  label: string;
  phrases: string[];
  target: string;
  response: string;
}

const HISTORY_STORAGE_KEY = 'nexus-jarvis-conversation-v1';
const MAX_SAVED_MESSAGES = 24;
const MAX_CONTEXT_MESSAGES = 12;

const VOICE_COMMANDS: VoiceCommand[] = [
  { label: 'Open Home', phrases: ['open home', 'go home'], target: 'home', response: 'Opening Home.' },
  { label: 'Open Games', phrases: ['open games', 'show games'], target: 'games', response: 'Opening Games.' },
  {
    label: 'Open Play Games',
    phrases: ['open play games', 'show play games', 'open arcade'],
    target: 'play-games',
    response: 'Opening Play Games.',
  },
  {
    label: 'Open Free Fire',
    phrases: ['open free fire', 'show free fire'],
    target: 'free-fire',
    response: 'Opening Free Fire.',
  },
  { label: 'Open BGMI', phrases: ['open bgmi', 'show bgmi'], target: 'bgmi', response: 'Opening BGMI.' },
  {
    label: 'Show Tournaments',
    phrases: ['show tournaments', 'open tournaments', 'open tournament schedule'],
    target: 'schedule',
    response: 'Showing tournaments.',
  },
  {
    label: 'Open Registration',
    phrases: ['open registration', 'show registration', 'open register'],
    target: 'register',
    response: 'Opening Registration.',
  },
  { label: 'Open News', phrases: ['open news', 'show news'], target: 'news', response: 'Opening News.' },
  {
    label: 'Open Leaderboard',
    phrases: ['open leaderboard', 'show leaderboard'],
    target: 'leaderboard',
    response: 'Opening the leaderboard.',
  },
  {
    label: 'Open Contact',
    phrases: ['open contact', 'show contact'],
    target: 'contact',
    response: 'Opening Contact.',
  },
];

const PHASE_LABELS: Record<AssistantPhase, string> = {
  standby: 'STANDBY',
  listening: 'LISTENING',
  thinking: 'THINKING',
  speaking: 'SPEAKING',
};

function normalizeTranscript(transcript: string): string {
  return transcript.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function makeMessage(role: AssistantMessage['role'], content: string): AssistantMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    role,
    content,
  };
}

function loadConversation(): AssistantMessage[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(HISTORY_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];

    return saved
      .filter(
        (message): message is AssistantMessage =>
          typeof message === 'object' &&
          message !== null &&
          'id' in message &&
          typeof message.id === 'string' &&
          'role' in message &&
          (message.role === 'user' || message.role === 'assistant') &&
          'content' in message &&
          typeof message.content === 'string'
      )
      .slice(-MAX_SAVED_MESSAGES);
  } catch {
    return [];
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getLocalReply(transcript: string): LocalReply | null {
  const normalized = normalizeTranscript(transcript);
  const command = VOICE_COMMANDS.find(({ phrases }) =>
    phrases.some((phrase) => normalized.includes(phrase))
  );
  if (command) {
    return { response: command.response, target: command.target };
  }

  if (/\b(help|show commands|available commands)\b/.test(normalized)) {
    return {
      response:
        'Help mode is open. I can navigate to Home, Games, Play Games, Free Fire, BGMI, Tournaments, Registration, News, Leaderboard, and Contact. You can also ask me general questions.',
    };
  }

  if (/\bgood morning\b/.test(normalized)) {
    return {
      response: 'Good morning! I hope your day starts with focus, confidence, and a winning plan.',
    };
  }

  if (/\bgood night\b/.test(normalized)) {
    return {
      response: 'Good night! Rest well and recharge. I’ll be here when you need me.',
    };
  }

  if (/\bhow are you\b/.test(normalized)) {
    return { response: "I'm functioning perfectly. Ready to assist you!" };
  }

  if (/\b(tell|give|share).{0,24}\bjoke\b|\bjoke\b/.test(normalized)) {
    return {
      response:
        'Why did the gamer bring a ladder to the tournament? They heard the competition was on another level!',
    };
  }

  if (/\b(motivate|motivation|inspire|encourage)\b/.test(normalized)) {
    return {
      response:
        'You’ve got this. Every great player started with one more practice round. Stay focused, trust your progress, and make your next move count!',
    };
  }

  if (/\b(thank you|thanks|appreciate it)\b/.test(normalized)) {
    return { response: "You're welcome! Always ready to help." };
  }

  if (/\bwhat can you do\b|\bwhat are you able to do\b|\bhow can you help\b/.test(normalized)) {
    return {
      response:
        'I can take you to every website section, answer general questions, remember this chat for your current session, or tell you a joke. Tap Help for my voice commands.',
    };
  }

  if (/\b(hello|hi|hey|greetings)\b/.test(normalized)) {
    return {
      response: 'Hello darling! JARVIS is online. How can I help you today?',
    };
  }

  return null;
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
  const [phase, setPhase] = useState<AssistantPhase>('standby');
  const [status, setStatus] = useState('Tap the microphone or type a message to talk to JARVIS.');
  const [messages, setMessages] = useState<AssistantMessage[]>(loadConversation);
  const [input, setInput] = useState('');
  const [helpMode, setHelpMode] = useState(false);
  const [historyNotice, setHistoryNotice] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const sendLockRef = useRef(false);
  const speechSequenceRef = useRef(0);
  const chatRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages, helpMode]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify(messages.slice(-MAX_SAVED_MESSAGES))
      );
      setHistoryNotice('');
    } catch {
      setHistoryNotice('Chat history will only remain until this page is closed.');
    }
  }, [messages]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      speechSequenceRef.current += 1;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const appendMessage = (message: AssistantMessage) => {
    setMessages((current) => [...current, message].slice(-MAX_SAVED_MESSAGES));
  };

  const speak = (response: string) => {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      setPhase('standby');
      setStatus('JARVIS replied in chat. Spoken replies are unavailable in this browser.');
      return;
    }

    window.speechSynthesis.cancel();
    const sequence = ++speechSequenceRef.current;
    const utterance = new SpeechSynthesisUtterance(response);
    utterance.lang = 'en-US';
    utterance.rate = 1;
    utterance.pitch = 1.05;
    utterance.onend = () => {
      if (speechSequenceRef.current === sequence) {
        setPhase('standby');
        setStatus('Ready when you are.');
      }
    };
    utterance.onerror = () => {
      if (speechSequenceRef.current === sequence) {
        setPhase('standby');
        setStatus('JARVIS replied in chat, but speech playback failed.');
      }
    };

    setPhase('speaking');
    setStatus('JARVIS is speaking.');
    window.speechSynthesis.speak(utterance);
  };

  const submitMessage = async (rawMessage: string) => {
    const message = rawMessage.trim();
    if (!message || sendLockRef.current) return;

    sendLockRef.current = true;
    setInput('');
    appendMessage(makeMessage('user', message));
    const normalized = normalizeTranscript(message);
    if (/\b(help|show commands|available commands)\b/.test(normalized)) {
      setHelpMode(true);
    }

    const localReply = getLocalReply(message);
    if (localReply) {
      if (localReply.target) {
        const destination = document.getElementById(localReply.target);
        if (destination) {
          destination.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          const errorMessage = `I couldn't find the ${localReply.target} section.`;
          appendMessage(makeMessage('assistant', errorMessage));
          setStatus(errorMessage);
          setPhase('standby');
          sendLockRef.current = false;
          return;
        }
      }
      appendMessage(makeMessage('assistant', localReply.response));
      speak(localReply.response);
      sendLockRef.current = false;
      return;
    }

    setPhase('thinking');
    setStatus('JARVIS is thinking.');
    const history = messages.slice(-MAX_CONTEXT_MESSAGES).map(({ role, content }) => ({
      role,
      content,
    }));

    try {
      const response = await fetch('/api/jarvis/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history }),
      });
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const errorMessage =
          isRecord(payload) && typeof payload.error === 'string'
            ? payload.error
            : 'JARVIS could not answer right now. Please try again.';
        throw new Error(errorMessage);
      }
      if (!isRecord(payload) || typeof payload.reply !== 'string' || !payload.reply.trim()) {
        throw new Error('JARVIS returned an invalid response. Please try again.');
      }

      const reply = payload.reply.trim();
      appendMessage(makeMessage('assistant', reply));
      speak(reply);
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'JARVIS could not answer right now. Please try again.';
      appendMessage(makeMessage('assistant', errorMessage));
      setStatus(errorMessage);
      setPhase('standby');
    } finally {
      sendLockRef.current = false;
    }
  };

  const startListening = () => {
    if (phase === 'listening') {
      recognitionRef.current?.stop();
      setPhase('standby');
      setStatus('Listening stopped. Tap the microphone when you are ready.');
      return;
    }
    if (phase !== 'standby') return;

    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setStatus('Voice recognition is not supported in this browser. You can type instead.');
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
        void submitMessage(result[0].transcript);
      }
    };
    recognition.onerror = (event) => {
      setStatus(getRecognitionError(event.error));
      setPhase('standby');
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      setPhase((current) => (current === 'listening' ? 'standby' : current));
    };

    setStatus('Listening now. Speak a command or ask a question.');
    setPhase('listening');
    try {
      recognition.start();
    } catch (error) {
      recognitionRef.current = null;
      setPhase('standby');
      setStatus(
        error instanceof Error
          ? `Could not start voice recognition: ${error.message}`
          : 'Could not start voice recognition. Tap the microphone to try again.'
      );
    }
  };

  const clearHistory = () => {
    setMessages([]);
    setStatus('Conversation cleared. Ready when you are.');
    setPhase('standby');
    setHelpMode(false);
  };

  const isBusy = phase === 'thinking' || phase === 'speaking';

  return (
    <aside
      className={`nexus-assistant nexus-assistant--${phase}`}
      aria-label="JARVIS voice assistant"
    >
      <div className="nexus-assistant__header">
        <span className="inline-flex items-center gap-2">
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          JARVIS // VOICE LINK
        </span>
        <span className="nexus-assistant__online" aria-live="polite">
          {PHASE_LABELS[phase]}
        </span>
      </div>
      <div className="nexus-assistant__body">
        <p className="nexus-assistant__status" role="status" aria-live="polite">
          {status}
        </p>

        <div
          ref={chatRef}
          className="nexus-assistant__chat"
          role="log"
          aria-label="Conversation history"
        >
          {messages.length === 0 ? (
            <p className="nexus-assistant__empty">
              Say hello, ask a question, or use a voice command.
            </p>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={`nexus-assistant__message nexus-assistant__message--${message.role}`}
              >
                <span className="nexus-assistant__message-label">
                  {message.role === 'assistant' ? 'JARVIS' : 'YOU'}
                </span>
                <p>{message.content}</p>
              </div>
            ))
          )}
        </div>

        {helpMode && (
          <div className="nexus-assistant__help" role="region" aria-label="Available voice commands">
            <div className="nexus-assistant__help-title">AVAILABLE COMMANDS</div>
            <ul>
              {VOICE_COMMANDS.map(({ label }) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
            <p>Ask a general question or say “tell me a joke” to chat.</p>
          </div>
        )}

        <form
          className="nexus-assistant__form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitMessage(input);
          }}
        >
          <input
            type="text"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            maxLength={2_000}
            aria-label="Message JARVIS"
            placeholder="Ask JARVIS anything..."
            disabled={isBusy}
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={!input.trim() || isBusy}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <div className="nexus-assistant__controls">
          <button
            type="button"
            onClick={startListening}
            aria-label={phase === 'listening' ? 'Stop listening' : 'Start voice command'}
            aria-pressed={phase === 'listening'}
            disabled={isBusy}
            className={`nexus-assistant__button ${
              phase === 'listening'
                ? 'nexus-assistant__button--listening nexus-assistant__pulse'
                : ''
            }`}
          >
            {phase === 'listening' ? (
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
          <button
            type="button"
            className="nexus-assistant__tool"
            aria-label={helpMode ? 'Hide voice commands' : 'Show voice commands'}
            aria-expanded={helpMode}
            onClick={() => setHelpMode((current) => !current)}
          >
            <CircleHelp className="h-4 w-4" aria-hidden="true" />
            Help
          </button>
          <button
            type="button"
            className="nexus-assistant__tool"
            aria-label="Clear conversation history"
            disabled={messages.length === 0}
            onClick={clearHistory}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear
          </button>
        </div>
        <p className="nexus-assistant__hint">
          Microphone activates only when tapped. {historyNotice || 'Chat memory lasts for this browser session.'}
        </p>
      </div>
    </aside>
  );
}
