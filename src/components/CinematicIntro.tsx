import { useRef, useState } from 'react';

import './CinematicIntro.css';

interface CinematicIntroProps {
  onComplete: () => void;
}

const INTRO_VIDEO = '/nexus-intro.mp4';
const PLAYBACK_ERROR =
  'This browser could not play the intro. The video uses HEVC (H.265), which is not supported in every browser. An H.264 (AVC) MP4 is needed for broader compatibility.';

export function CinematicIntro({ onComplete }: CinematicIntroProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasCompleted = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [playbackError, setPlaybackError] = useState('');

  const completeIntro = () => {
    if (hasCompleted.current) return;
    hasCompleted.current = true;
    setIsComplete(true);
    onComplete();
  };

  const playIntro = async () => {
    const video = videoRef.current;
    if (!video) {
      setPlaybackError(PLAYBACK_ERROR);
      return;
    }

    setPlaybackError('');
    try {
      await video.play();
      setIsPlaying(true);
    } catch (error) {
      console.error('Unable to play the Nexus Gaming intro video.', error);
      setIsPlaying(false);
      setPlaybackError(PLAYBACK_ERROR);
    }
  };

  const handleVideoError = () => {
    setIsPlaying(false);
    setPlaybackError(PLAYBACK_ERROR);
  };

  if (isComplete) return null;

  return (
    <div
      className="nexus-cinematic-intro"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nexus-cinematic-intro-title"
    >
      <div className="nexus-cinematic-intro__backdrop" aria-hidden="true">
        <div className="nexus-cinematic-intro__grid" />
        <div className="nexus-cinematic-intro__orbit nexus-cinematic-intro__orbit--outer" />
        <div className="nexus-cinematic-intro__orbit nexus-cinematic-intro__orbit--inner" />
        <div className="nexus-cinematic-intro__scanline" />
      </div>

      <video
        ref={videoRef}
        className={`nexus-cinematic-intro__video${isPlaying ? ' nexus-cinematic-intro__video--visible' : ''}`}
        src={INTRO_VIDEO}
        playsInline
        preload="metadata"
        aria-label="Nexus Gaming cinematic intro video"
        onEnded={completeIntro}
        onError={handleVideoError}
      />

      <button
        className="nexus-cinematic-intro__skip"
        type="button"
        onClick={completeIntro}
      >
        Skip Intro
        <span aria-hidden="true">→</span>
      </button>

      <div
        className={`nexus-cinematic-intro__welcome${isPlaying ? ' nexus-cinematic-intro__welcome--hidden' : ''}`}
        aria-hidden={isPlaying}
      >
        <p className="nexus-cinematic-intro__eyebrow">
          <span className="nexus-cinematic-intro__indicator" aria-hidden="true" />
          NEXUS COMMAND SYSTEM // ONLINE
        </p>
        <h1 className="nexus-cinematic-intro__title" id="nexus-cinematic-intro-title">
          <span>WELCOME TO</span>
          <strong>NEXUS GAMING</strong>
        </h1>
        <p className="nexus-cinematic-intro__subtitle">
          YOUR ARENA IS READY
        </p>
        <button
          className="nexus-cinematic-intro__play"
          type="button"
          onClick={playIntro}
        >
          <span className="nexus-cinematic-intro__play-icon" aria-hidden="true">▶</span>
          Play Intro
        </button>
        {playbackError && (
          <p className="nexus-cinematic-intro__error" role="alert">
            {playbackError}
          </p>
        )}
      </div>
    </div>
  );
}
