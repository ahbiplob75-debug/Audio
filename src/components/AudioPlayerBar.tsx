import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw } from 'lucide-react';
import { formatDuration } from '../utils/storyParser';

interface AudioPlayerBarProps {
  audioUrl: string;
  filename: string;
  title: string;
  sampleRate: number;
  modeLabel: string;
  sizeBytes: number;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  audioUrl,
  filename,
  title,
  sampleRate,
  modeLabel,
  sizeBytes,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleRestart = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setCurrentTime(0);
    void audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <section
      aria-label="তৈরি অডিও প্লেয়ার ও ডাউনলোড"
      className="rounded-xl border border-[#0F5132]/25 bg-white p-5 shadow-sm"
    >
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration)) setDuration(el.duration);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h3 className="font-display truncate text-lg font-semibold text-[#141816]">
            {title}
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#56615B]">
            <span>{modeLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{(sampleRate / 1000).toFixed(0)} kHz WAV</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{sizeMb} MB</span>
          </p>
        </div>

        <a
          href={audioUrl}
          download={filename}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3D25] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] whitespace-nowrap shrink-0"
          aria-label={`${filename} সরাসরি ডাউনলোড করুন`}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>WAV ডাউনলোড করুন</span>
        </a>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'অডিও থামান' : 'অডিও চালান'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#141816] text-white transition-colors hover:bg-[#0F5132] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
        >
          {isPlaying ? (
            <Pause className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={handleRestart}
          aria-label="শুরু থেকে চালান"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#DFE4DE] text-[#56615B] transition-colors hover:bg-[#EFF2EE] hover:text-[#141816] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex min-w-[180px] flex-1 items-center gap-3">
          <span className="font-mono-tabular w-11 text-right text-xs text-[#56615B]">
            {formatDuration(currentTime)}
          </span>
          <div className="relative flex flex-1 items-center">
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(currentTime, duration || 1)}
              onChange={handleSeek}
              aria-label="অডিও টাইমলাইন"
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[#DFE4DE] accent-[#0F5132]"
              style={{
                background: `linear-gradient(to right, #0F5132 ${progress}%, #DFE4DE ${progress}%)`,
              }}
            />
          </div>
          <span className="font-mono-tabular w-11 text-xs text-[#56615B]">
            {formatDuration(duration)}
          </span>
        </div>

        <label className="flex items-center gap-1.5 text-xs text-[#56615B]">
          <span className="sr-only">প্লেব্যাক গতি</span>
          <select
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            aria-label="প্লেব্যাক গতি"
            className="h-9 rounded-lg border border-[#DFE4DE] bg-[#F6F7F5] px-2.5 text-xs font-medium text-[#141816] focus-visible:outline-2 focus-visible:outline-[#0F5132]"
          >
            <option value={0.8}>0.8x ধীর</option>
            <option value={0.9}>0.9x</option>
            <option value={1}>1.0x স্বাভাবিক</option>
            <option value={1.15}>1.15x দ্রুত</option>
          </select>
        </label>
      </div>
    </section>
  );
};
