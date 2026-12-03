import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";

const BARS = 22;

export function AudioPlayer({
  src,
  autoPlay = false,
}: {
  src: string;
  autoPlay?: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    // The browser may refuse to play without a click first: then it waits for the play button
    if (autoPlay) audio.current?.play().catch(() => undefined);
  }, [autoPlay, src]);

  const toggle = () => {
    const element = audio.current;
    if (!element) return;
    if (element.paused) void element.play();
    else element.pause();
  };

  return (
    <div className={`audio ${playing ? "audio-on" : ""}`}>
      <button
        className="audio-button"
        onClick={toggle}
        aria-label={playing ? "Pause" : "Read aloud"}
      >
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <div className="audio-wave" aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <span
            key={i}
            className={i / BARS < progress ? "audio-bar-done" : ""}
            style={{ "--i": i } as CSSProperties}
          />
        ))}
      </div>
      <audio
        ref={audio}
        src={src}
        preload={autoPlay ? "auto" : "none"}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onTimeUpdate={(event) => {
          const element = event.currentTarget;
          if (element.duration)
            setProgress(element.currentTime / element.duration);
        }}
      />
    </div>
  );
}
