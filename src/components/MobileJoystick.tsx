import React, { useEffect, useRef } from 'react';
import { retroAudio } from '../game/audio';

export interface JoystickVector {
  joyX: number;
  joyY: number;
  knobX: number;
  knobY: number;
}

const DEFAULT_DEADZONE = 0.12;
const FULL_SPEED_RATIO = 0.8;

/**
 * Maps a raw pointer offset (dx, dy) from a joystick center to a clamped knob
 * offset in pixels and an analog movement vector in [-1, 1] with deadzone and
 * comfortable full-speed reach at 80% deflection.
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = DEFAULT_DEADZONE
): JoystickVector {
  if (maxRadius <= 0) {
    return { joyX: 0, joyY: 0, knobX: 0, knobY: 0 };
  }
  const dist = Math.hypot(dx, dy);
  if (dist === 0) {
    return { joyX: 0, joyY: 0, knobX: 0, knobY: 0 };
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const clamped = Math.min(maxRadius, dist);
  const knobX = nx * clamped;
  const knobY = ny * clamped;
  const rawMag = clamped / maxRadius;

  if (rawMag <= deadzone) {
    return { joyX: 0, joyY: 0, knobX, knobY };
  }
  const span = Math.max(0.01, FULL_SPEED_RATIO - deadzone);
  const mag = Math.min(1, (rawMag - deadzone) / span);
  return {
    joyX: nx * mag,
    joyY: ny * mag,
    knobX,
    knobY,
  };
}

interface MobileJoystickProps {
  active: boolean;
  onChange: (joyX: number, joyY: number) => void;
}

const MAX_KNOB_RADIUS = 42;

export const MobileJoystick: React.FC<MobileJoystickProps> = ({ active, onChange }) => {
  const hitzoneRef = useRef<HTMLDivElement | null>(null);
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const setKnobTransform = (kx: number, ky: number, engaged: boolean) => {
    const knob = knobRef.current;
    if (!knob) return;
    knob.style.transform = `translate3d(${kx}px, ${ky}px, 0)`;
    knob.style.opacity = engaged ? '1' : '0.88';
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnobTransform(0, 0, false);
    onChangeRef.current(0, 0);
  };

  // Non-passive touchmove listener blocks scroll & pull-to-refresh without interfering with iOS WKWebView pointerdown
  useEffect(() => {
    if (!active) return;
    const el = hitzoneRef.current;
    if (!el) return;
    const blockScroll = (e: TouchEvent) => {
      e.preventDefault();
    };
    el.addEventListener('touchmove', blockScroll, { passive: false });
    return () => {
      el.removeEventListener('touchmove', blockScroll);
    };
  }, [active]);

  // Track active pointer across the entire window so sliding outside the ring keeps steering
  useEffect(() => {
    if (!active) {
      resetStick();
      return;
    }

    const handleWindowMove = (e: PointerEvent) => {
      if (pointerIdRef.current === null || e.pointerId !== pointerIdRef.current) return;
      const dx = e.clientX - centerRef.current.x;
      const dy = e.clientY - centerRef.current.y;
      const vec = computeJoystickVector(dx, dy, MAX_KNOB_RADIUS);
      setKnobTransform(vec.knobX, vec.knobY, true);
      onChangeRef.current(vec.joyX, vec.joyY);
    };

    const handleWindowUp = (e: PointerEvent) => {
      if (pointerIdRef.current === null || e.pointerId !== pointerIdRef.current) return;
      resetStick();
    };

    const handleBlur = () => {
      if (pointerIdRef.current !== null) {
        resetStick();
      }
    };

    window.addEventListener('pointermove', handleWindowMove);
    window.addEventListener('pointerup', handleWindowUp);
    window.addEventListener('pointercancel', handleWindowUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowUp);
      window.removeEventListener('pointercancel', handleWindowUp);
      window.removeEventListener('blur', handleBlur);
      resetStick();
    };
  }, [active]);

  if (!active) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    retroAudio.unlock();

    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    pointerIdRef.current = e.pointerId;
    centerRef.current = { x: cx, y: cy };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Window pointer listeners still track the drag if capture is unsupported
    }

    const vec = computeJoystickVector(e.clientX - cx, e.clientY - cy, MAX_KNOB_RADIUS);
    setKnobTransform(vec.knobX, vec.knobY, true);
    onChangeRef.current(vec.joyX, vec.joyY);
  };

  return (
    <div
      ref={hitzoneRef}
      onPointerDown={handlePointerDown}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Movement Joystick"
      role="application"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] z-30 flex h-36 w-36 items-center justify-center touch-none select-none"
    >
      <div
        ref={baseRef}
        className="relative flex h-28 w-28 items-center justify-center rounded-full border-[3px] border-[#ffe57f]/85 bg-[#1b110a]/60 shadow-[0_4px_0_#1b110a,0_6px_16px_rgba(0,0,0,0.45)] backdrop-blur-[1px]"
      >
        {/* Subtle 4-way directional arrows */}
        <span className="pointer-events-none absolute top-1.5 text-[10px] leading-none text-[#ffe57f]/65">▲</span>
        <span className="pointer-events-none absolute bottom-1.5 text-[10px] leading-none text-[#ffe57f]/65">▼</span>
        <span className="pointer-events-none absolute left-2 text-[10px] leading-none text-[#ffe57f]/65">◄</span>
        <span className="pointer-events-none absolute right-2 text-[10px] leading-none text-[#ffe57f]/65">►</span>

        {/* Thumbstick knob: centered via flex so translate3d never double-offsets */}
        <div
          ref={knobRef}
          className="pointer-events-none h-12 w-12 rounded-full border-[3px] border-[#1b110a] bg-gradient-to-b from-[#fff08a] to-[#f5a623] shadow-[0_3px_0_#1b110a] will-change-transform"
          style={{ transform: 'translate3d(0px, 0px, 0)', opacity: 0.88 }}
        />
      </div>
    </div>
  );
};
