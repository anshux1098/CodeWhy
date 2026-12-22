import React, { useEffect, useId, useRef } from 'react';

export interface StrataBackdropProps {
  variant?: 'hero' | 'app';
}

const GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220' viewBox='0 0 220 220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

const STRATA_BACKDROP_STYLES = `
@keyframes cwStrataDriftA {
  0%, 100% {
    transform: translate3d(0, 0, 0) scaleY(1);
  }
  50% {
    transform: translate3d(-1.4%, -1.1%, 0) scaleY(1.035);
  }
}

@keyframes cwStrataDriftB {
  0%, 100% {
    transform: translate3d(0, 0, 0) scaleY(1);
  }
  50% {
    transform: translate3d(1.6%, 0.9%, 0) scaleY(0.965);
  }
}

@keyframes cwStrataBreath {
  0%, 100% {
    opacity: 0.78;
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    opacity: 1;
    transform: translate3d(0, -1.2%, 0) scale(1.03);
  }
}

.cw-strata-drift-a {
  animation: cwStrataDriftA 28s ease-in-out infinite;
  transform-origin: center center;
  will-change: transform;
}

.cw-strata-drift-b {
  animation: cwStrataDriftB 38s ease-in-out infinite;
  transform-origin: center center;
  will-change: transform;
}

.cw-strata-breath {
  animation: cwStrataBreath 18s ease-in-out infinite;
  will-change: transform, opacity;
}

@media (prefers-reduced-motion: reduce) {
  .cw-strata-drift-a,
  .cw-strata-drift-b,
  .cw-strata-breath {
    animation: none !important;
    transform: none !important;
  }
}
`;

export const StrataBackdrop: React.FC<StrataBackdropProps> = ({ variant = 'app' }) => {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, '');
  const gridPatternId = `cw-strata-grid-${safeId}`;
  const isHero = variant === 'hero';

  const spotlightPrimaryRef = useRef<HTMLDivElement>(null);
  const spotlightSecondaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let targetX = width * 0.62;
    let targetY = height * 0.32;
    let currentX = targetX;
    let currentY = targetY;
    let secondaryX = width * 0.34;
    let secondaryY = height * 0.68;
    let rafId: number | null = null;
    let active = false;

    const applyTransforms = () => {
      const pEl = spotlightPrimaryRef.current;
      const sEl = spotlightSecondaryRef.current;
      if (pEl) {
        pEl.style.transform = `translate3d(${currentX - 360}px, ${currentY - 360}px, 0)`;
      }
      if (sEl) {
        sEl.style.transform = `translate3d(${secondaryX - 420}px, ${secondaryY - 420}px, 0)`;
      }
    };

    const tick = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.08;
      currentY += dy * 0.08;

      const sTargetX = width - targetX * 0.55 - width * 0.22;
      const sTargetY = height - targetY * 0.45 - height * 0.12;
      const sdx = sTargetX - secondaryX;
      const sdy = sTargetY - secondaryY;
      secondaryX += sdx * 0.045;
      secondaryY += sdy * 0.045;

      applyTransforms();

      if (Math.abs(dx) > 0.35 || Math.abs(dy) > 0.35 || Math.abs(sdx) > 0.35 || Math.abs(sdy) > 0.35) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
        active = false;
      }
    };

    const scheduleTick = () => {
      if (!active) {
        active = true;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      targetX = event.clientX;
      targetY = event.clientY;
      scheduleTick();
    };

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      scheduleTick();
    };

    applyTransforms();
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-strata-variant={variant}
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
      style={{
        backgroundColor: 'var(--canvas)',
        transition: 'background-color 360ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <style>{STRATA_BACKDROP_STYLES}</style>

      {/* Ambient horizon strata glow */}
      <div
        className="cw-strata-breath absolute -top-[18vh] -right-[10vw] h-[72vh] w-[68vw] rounded-full"
        style={{
          background:
            'radial-gradient(circle at center, var(--strata-glow-primary) 0%, transparent 66%)',
          opacity: isHero ? 0.92 : 0.48,
          filter: isHero ? 'blur(42px)' : 'blur(56px)',
        }}
      />
      <div
        className="cw-strata-breath absolute -bottom-[24vh] -left-[12vw] h-[74vh] w-[64vw] rounded-full"
        style={{
          background:
            'radial-gradient(circle at center, var(--strata-glow-secondary) 0%, transparent 68%)',
          opacity: isHero ? 0.85 : 0.42,
          filter: isHero ? 'blur(48px)' : 'blur(64px)',
          animationDelay: '-9s',
        }}
      />

      {/* Mouse-tracked excavation spotlight (GPU transform only, no React re-renders) */}
      <div
        ref={spotlightPrimaryRef}
        className="absolute top-0 left-0 h-[720px] w-[720px] rounded-full"
        style={{
          background:
            'radial-gradient(circle at center, var(--strata-glow-primary) 0%, transparent 62%)',
          opacity: isHero ? 0.72 : 0.36,
          willChange: 'transform',
        }}
      />
      <div
        ref={spotlightSecondaryRef}
        className="absolute top-0 left-0 h-[840px] w-[840px] rounded-full"
        style={{
          background:
            'radial-gradient(circle at center, var(--strata-glow-secondary) 0%, transparent 65%)',
          opacity: isHero ? 0.56 : 0.28,
          willChange: 'transform',
        }}
      />

      {/* Whisper-thin architectural drafting grid with + coordinate crosshairs */}
      <svg
        className="absolute inset-0 h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          opacity: isHero ? 0.92 : 0.68,
          maskImage: isHero
            ? 'radial-gradient(ellipse 88% 82% at 50% 42%, black 35%, transparent 100%)'
            : 'linear-gradient(180deg, black 0%, rgba(0,0,0,0.72) 55%, rgba(0,0,0,0.38) 100%)',
          WebkitMaskImage: isHero
            ? 'radial-gradient(ellipse 88% 82% at 50% 42%, black 35%, transparent 100%)'
            : 'linear-gradient(180deg, black 0%, rgba(0,0,0,0.72) 55%, rgba(0,0,0,0.38) 100%)',
        }}
      >
        <defs>
          <pattern
            id={gridPatternId}
            width="96"
            height="96"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 96 0 L 0 0 0 96"
              fill="none"
              stroke="var(--strata-grid)"
              strokeWidth="0.75"
            />
            <path
              d="M 48 0 L 48 96 M 0 48 L 96 48"
              fill="none"
              stroke="var(--strata-grid)"
              strokeWidth="0.4"
              strokeDasharray="2 6"
              opacity="0.55"
            />
            <path
              d="M -4 0 L 4 0 M 0 -4 L 0 4 M 92 0 L 100 0 M 96 -4 L 96 4 M -4 96 L 4 96 M 0 92 L 0 100"
              fill="none"
              stroke="var(--strata-line)"
              strokeWidth="0.8"
              opacity="0.52"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${gridPatternId})`} />
      </svg>

      {/* Multi-layered geological strata contour lines */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          opacity: isHero ? 0.96 : 0.44,
        }}
      >
        <g
          className="cw-strata-drift-a"
          fill="none"
          stroke="var(--strata-line)"
          strokeLinecap="round"
        >
          <path
            d="M -120 140 C 180 65, 360 220, 680 150 C 980 84, 1210 210, 1720 96"
            strokeWidth="1.05"
            opacity="0.42"
          />
          <path
            d="M -140 215 C 160 132, 410 296, 720 224 C 1030 152, 1260 278, 1740 168"
            strokeWidth="0.9"
            opacity="0.34"
          />
          <path
            d="M -120 296 C 210 220, 440 370, 770 302 C 1090 236, 1300 356, 1720 246"
            strokeWidth="1.15"
            opacity="0.46"
          />
          <path
            d="M -150 384 C 190 318, 490 458, 820 392 C 1140 326, 1340 432, 1750 338"
            strokeWidth="0.85"
            strokeDasharray="6 10"
            opacity="0.36"
          />
          <path
            d="M -120 478 C 230 418, 520 546, 860 474 C 1180 406, 1380 512, 1730 426"
            strokeWidth="1.0"
            opacity="0.3"
          />
        </g>

        <g
          className="cw-strata-drift-b"
          fill="none"
          stroke="var(--strata-line-alt)"
          strokeLinecap="round"
        >
          <path
            d="M -130 572 C 170 640, 470 502, 810 576 C 1120 644, 1330 520, 1740 604"
            strokeWidth="1.2"
            opacity="0.48"
          />
          <path
            d="M -140 656 C 210 732, 500 584, 845 660 C 1170 732, 1365 604, 1750 690"
            strokeWidth="0.9"
            opacity="0.38"
          />
          <path
            d="M -120 742 C 240 822, 540 676, 880 752 C 1210 826, 1390 698, 1730 784"
            strokeWidth="1.05"
            opacity="0.44"
          />
          <path
            d="M -160 828 C 260 908, 580 762, 920 842 C 1250 920, 1420 790, 1760 878"
            strokeWidth="0.8"
            strokeDasharray="3 8"
            opacity="0.32"
          />
          <path
            d="M -120 912 C 290 982, 620 854, 960 928 C 1290 998, 1450 882, 1740 956"
            strokeWidth="1.0"
            opacity="0.36"
          />
        </g>

        {/* Subtle topographic elevation rings */}
        {isHero && (
          <g fill="none" stroke="var(--strata-line)" opacity="0.28">
            <ellipse cx="1220" cy="270" rx="210" ry="120" strokeWidth="0.9" />
            <ellipse cx="1220" cy="270" rx="145" ry="82" strokeWidth="0.75" strokeDasharray="4 6" />
            <ellipse cx="1220" cy="270" rx="78" ry="44" strokeWidth="0.7" />
            <ellipse cx="320" cy="760" rx="185" ry="104" strokeWidth="0.85" />
            <ellipse cx="320" cy="760" rx="118" ry="66" strokeWidth="0.7" strokeDasharray="3 6" />
          </g>
        )}
      </svg>

      {/* Ultra-fine film / cotton paper grain texture */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: GRAIN_DATA_URI,
          backgroundRepeat: 'repeat',
          backgroundSize: '220px 220px',
          opacity: 'var(--grain-opacity)',
        }}
      />
    </div>
  );
};
