import React from 'react';

interface CountdownOverlayProps {
  value: number; // 3, 2, 1, 0
}

export const CountdownOverlay: React.FC<CountdownOverlayProps> = ({ value }) => {
  const label = value > 0 ? String(value) : 'CRASH!';
  const isGo = value === 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
      <div
        key={label}
        className="animate-countdown-pop flex flex-col items-center text-center"
      >
        <div
          className={`font-display font-black tracking-wider drop-shadow-[0_10px_40px_rgba(0,0,0,0.65)] ${
            isGo
              ? 'bg-gradient-to-r from-amber-300 via-white to-cyan-300 bg-clip-text text-6xl text-transparent sm:text-8xl'
              : 'text-8xl text-white sm:text-9xl'
          }`}
          style={{
            textShadow: isGo
              ? '0 0 42px rgba(0,245,255,0.65)'
              : '0 0 36px rgba(255,120,79,0.75)',
          }}
        >
          {label}
        </div>
        {!isGo && (
          <div className="mt-2 rounded-full border border-white/15 bg-[#120b28]/70 px-4 py-1 text-xs font-semibold tracking-[0.25em] text-cyan-200 uppercase backdrop-blur-md">
            Engines Ready
          </div>
        )}
      </div>
    </div>
  );
};
