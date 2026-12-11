import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  SOUND_SETTINGS_EVENT,
  soundFx,
} from '../utils/soundFx';

interface SoundToggleProps {
  compact?: boolean;
}

export function SoundToggle({ compact = false }: SoundToggleProps) {
  const [enabled, setEnabled] = useState(soundFx.enabled);

  useEffect(() => {
    const syncPreference = () => setEnabled(soundFx.enabled);

    window.addEventListener(SOUND_SETTINGS_EVENT, syncPreference);
    return () => {
      window.removeEventListener(SOUND_SETTINGS_EVENT, syncPreference);
    };
  }, []);

  const label = enabled ? 'Sound On' : 'Sound Off';

  return (
    <button
      type="button"
      onClick={() => soundFx.setEnabled(!soundFx.enabled)}
      aria-label={`Sound effects ${enabled ? 'on' : 'off'}`}
      aria-pressed={enabled}
      className={`inline-flex min-h-[40px] touch-manipulation items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
        enabled
          ? 'border-[#39FF14]/35 bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/15 focus-visible:ring-[#39FF14]'
          : 'border-purple-500/30 bg-[#120D1C] text-zinc-300 hover:border-[#FF3030]/50 hover:text-white focus-visible:ring-[#FF3030]'
      } ${compact ? 'w-10 px-0 sm:w-auto sm:px-3' : ''}`}
    >
      {enabled ? (
        <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <VolumeX className="h-4 w-4 shrink-0 text-[#FF3030]" aria-hidden="true" />
      )}
      <span className={compact ? 'hidden sm:inline' : ''}>{label}</span>
    </button>
  );
}
