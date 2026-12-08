import React from 'react';

interface VolumeControlProps {
  volume: number; // 0..100
  muted: boolean;
  onVolumeChange: (nextVolume: number) => void;
  onToggleMute: () => void;
}

export const VolumeControl: React.FC<VolumeControlProps> = ({
  volume,
  muted,
  onVolumeChange,
  onToggleMute,
}) => {
  const effectiveVolume = muted ? 0 : volume;

  const stopCanvasEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      onPointerDown={stopCanvasEvent}
      onPointerMove={stopCanvasEvent}
      onPointerUp={stopCanvasEvent}
      onPointerCancel={stopCanvasEvent}
      onMouseDown={stopCanvasEvent}
      onTouchStart={stopCanvasEvent}
      onClick={stopCanvasEvent}
      className="pointer-events-auto flex items-center gap-1 sm:gap-2 rounded-full border-2 border-[#f5c76b]/55 bg-[#1b110a]/85 px-1.5 sm:px-2.5 py-1 sm:py-1.5 shadow-[0_3px_0_#1b110a] backdrop-blur-[2px] select-none"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleMute();
          e.currentTarget.blur();
        }}
        title={muted || volume === 0 ? 'Unmute Audio' : 'Mute Audio'}
        aria-label={muted || volume === 0 ? 'Unmute Audio' : 'Mute Audio'}
        className="flex h-7 w-7 sm:h-6 sm:w-6 items-center justify-center rounded-full text-[#ffd875] transition hover:bg-[#f5c76b]/20 hover:text-[#fff2b2] active:scale-95 cursor-pointer"
      >
        {effectiveVolume === 0 ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5L6 9H2v6h4l5 4V5z" />
            <line x1="22" y1="9" x2="16" y2="15" />
            <line x1="16" y1="9" x2="22" y2="15" />
          </svg>
        ) : effectiveVolume < 50 ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5L6 9H2v6h4l5 4V5z" />
            <path d="M15.54 8.46a5 5 0 010 7.07" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-4.5 sm:w-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5L6 9H2v6h4l5 4V5z" />
            <path d="M15.54 8.46a5 5 0 010 7.07" />
            <path d="M19.07 4.93a10 10 0 010 14.14" />
          </svg>
        )}
      </button>

      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={effectiveVolume}
        aria-label="Master Volume"
        onPointerDown={stopCanvasEvent}
        onPointerUp={(e) => {
          e.stopPropagation();
          e.currentTarget.blur();
        }}
        onMouseDown={stopCanvasEvent}
        onTouchStart={stopCanvasEvent}
        onKeyDown={stopCanvasEvent}
        onChange={(e) => {
          e.stopPropagation();
          onVolumeChange(Number(e.target.value));
        }}
        style={{
          background: `linear-gradient(to right, #f5b038 0%, #ffe066 ${effectiveVolume}%, rgba(255, 232, 179, 0.2) ${effectiveVolume}%, rgba(255, 232, 179, 0.2) 100%)`,
        }}
        className="volume-slider hidden sm:block w-16 md:w-20 cursor-pointer appearance-none rounded-full h-1.5 outline-none"
      />

      <span className="hidden sm:inline-block w-7 text-right text-[10px] font-bold tabular-nums text-[#ffe5a8]/90">
        {effectiveVolume}%
      </span>
    </div>
  );
};
