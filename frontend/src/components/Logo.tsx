import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  showTagline?: boolean;
  className?: string;
  variant?: 'default' | 'landing';
}

export const Logo: React.FC<LogoProps> = ({
  size = 'md',
  showText = true,
  showTagline = true,
  className = '',
}) => {
  const sizeMap = {
    sm: { box: 26, mark: 11, text: 16, sub: 8, dot: 5, rx: 6 },
    md: { box: 32, mark: 12.5, text: 19, sub: 8.5, dot: 5.5, rx: 7 },
    lg: { box: 44, mark: 17, text: 27, sub: 10, dot: 7, rx: 10 },
    xl: { box: 56, mark: 21, text: 35, sub: 11.5, dot: 8.5, rx: 12 },
  };
  const { box, mark, text, sub, dot, rx } = sizeMap[size];

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      {/* Typographic Stamp Mark */}
      <div
        className="relative shrink-0 flex items-center justify-center font-bold transition-transform duration-150 hover:-translate-y-[1px]"
        style={{
          width: box,
          height: box,
          borderRadius: rx,
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border-strong)',
          color: 'var(--text)',
          fontFamily: 'var(--font-display)',
          fontSize: mark,
          letterSpacing: '-0.05em',
          boxShadow: 'var(--shadow-card)',
        }}
        aria-hidden="true"
      >
        <span>Cw</span>
        <span
          className="absolute rounded-full"
          style={{
            width: dot,
            height: dot,
            right: Math.max(3, Math.round(box * 0.14)),
            bottom: Math.max(3, Math.round(box * 0.16)),
            backgroundColor: 'var(--primary)',
          }}
        />
      </div>

      {/* Wordmark: Space Grotesk + Instrument Serif italic */}
      {showText && (
        <div className="flex flex-col justify-center leading-none text-left">
          <div
            className="flex items-baseline"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: text,
              fontWeight: 700,
              letterSpacing: '-0.04em',
              lineHeight: 1.02,
            }}
          >
            <span style={{ color: 'var(--text)' }}>Code</span>
            <span
              style={{
                fontFamily: 'var(--font-serif)',
                fontStyle: 'italic',
                fontWeight: 400,
                letterSpacing: '-0.01em',
                color: 'var(--primary)',
                fontSize: '1.14em',
                marginLeft: '1px',
              }}
            >
              Why
            </span>
          </div>
          {showTagline && (
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: sub,
                fontWeight: 500,
                color: 'var(--text-subtle)',
                marginTop: '3px',
                letterSpacing: '0.16em',
                lineHeight: 1,
                textTransform: 'uppercase',
              }}
            >
              Decision Intelligence
            </span>
          )}
        </div>
      )}
    </div>
  );
};
