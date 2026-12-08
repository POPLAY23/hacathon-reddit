import React, { useEffect, useRef } from 'react';
import { retroAudio } from '../game/audio';
import { GameEngine } from '../game/engine';
import {
  BossId,
  EngineStateSnapshot,
  GameMode,
  RunResult,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from '../game/types';
import { computeJoystickVector } from './MobileJoystick';

interface GameCanvasProps {
  active: boolean;
  preview: boolean;
  mode: GameMode;
  bossId: BossId;
  runNonce: number;
  onHudUpdate: (snapshot: EngineStateSnapshot) => void;
  onRunComplete: (result: RunResult) => void;
  onEngineReady: (engine: GameEngine | null) => void;
}

const CANVAS_JOY_MAX_R = 46;

export const GameCanvas: React.FC<GameCanvasProps> = ({
  active,
  preview,
  mode,
  bossId,
  runNonce,
  onHudUpdate,
  onRunComplete,
  onEngineReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const callbacksRef = useRef({ onHudUpdate, onRunComplete, onEngineReady });
  callbacksRef.current = { onHudUpdate, onRunComplete, onEngineReady };

  // Ref-driven floating touch joystick when player drags directly on the canvas
  const touchJoyPointerIdRef = useRef<number | null>(null);
  const touchJoyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const floatRingRef = useRef<HTMLDivElement | null>(null);
  const floatKnobRef = useRef<HTMLDivElement | null>(null);

  const hideFloatingJoy = () => {
    touchJoyPointerIdRef.current = null;
    if (floatRingRef.current) {
      floatRingRef.current.style.opacity = '0';
    }
    if (floatKnobRef.current) {
      floatKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  // Initialize engine once (StrictMode-safe cleanup destroys rAF & audio wind cleanly)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(
      canvas,
      {
        onHudUpdate: (snap) => callbacksRef.current.onHudUpdate(snap),
        onRunComplete: (res) => callbacksRef.current.onRunComplete(res),
      },
      bossId
    );
    engineRef.current = engine;
    callbacksRef.current.onEngineReady(engine);

    return () => {
      engine.destroy();
      engineRef.current = null;
      callbacksRef.current.onEngineReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preview boss cleanly ONLY when on the menu screen (never overwrite victory/defeat frame on gameover)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (preview) {
      engine.previewBoss(bossId);
    }
  }, [bossId, preview]);

  // Clear stuck inputs & floating joystick whenever gameplay becomes inactive
  useEffect(() => {
    if (!active) {
      hideFloatingJoy();
      engineRef.current?.resetInput();
    }
  }, [active]);

  // Non-passive touchmove listener on canvas prevents browser scroll / pull-to-refresh while dragging
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blockTouchScroll = (e: TouchEvent) => {
      if (activeRef.current) {
        e.preventDefault();
      }
    };
    canvas.addEventListener('touchmove', blockTouchScroll, { passive: false });
    return () => {
      canvas.removeEventListener('touchmove', blockTouchScroll);
    };
  }, []);

  // Start / restart game whenever runNonce increments while active
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !active || runNonce === 0) return;
    engine.start(mode, bossId);
  }, [active, mode, bossId, runNonce]);

  // Keyboard, blur, and visibilitychange bindings (attached once, reads activeRef so listeners never churn)
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || isTypingTarget(e.target)) return;

      retroAudio.unlock();
      const isActive = activeRef.current;
      const code = e.code;

      if (
        isActive &&
        (code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'ArrowLeft' ||
          code === 'ArrowRight' ||
          code === 'Space')
      ) {
        e.preventDefault();
      }

      if (!isActive) return;

      if (code === 'KeyW' || code === 'ArrowUp') engine.input.up = true;
      if (code === 'KeyS' || code === 'ArrowDown') engine.input.down = true;
      if (code === 'KeyA' || code === 'ArrowLeft') engine.input.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') engine.input.right = true;
      if (code === 'Space') engine.input.fire = true;
      if ((code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') && !e.repeat) {
        engine.input.superPressed = true;
      }
      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        engine.togglePause();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') engine.input.up = false;
      if (code === 'KeyS' || code === 'ArrowDown') engine.input.down = false;
      if (code === 'KeyA' || code === 'ArrowLeft') engine.input.left = false;
      if (code === 'KeyD' || code === 'ArrowRight') engine.input.right = false;
      if (code === 'Space') engine.input.fire = false;
    };

    const handleBlur = () => {
      hideFloatingJoy();
      engineRef.current?.resetInput();
    };

    const handleVisibilityChange = () => {
      const engine = engineRef.current;
      if (!engine) return;
      if (document.visibilityState === 'hidden') {
        hideFloatingJoy();
        engine.resetInput();
      } else {
        engine.resetFrameClock();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Desktop mouse pointer-follow + touch floating joystick on canvas
  const updateMousePointerTarget = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = VIRTUAL_WIDTH / rect.width;
    const scaleY = VIRTUAL_HEIGHT / rect.height;

    engine.input.pointerTargetX = (e.clientX - rect.left) * scaleX;
    engine.input.pointerTargetY = (e.clientY - rect.top) * scaleY;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;
    retroAudio.unlock();
    const engine = engineRef.current;
    if (!engine) return;

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (touchJoyPointerIdRef.current !== null) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
      touchJoyPointerIdRef.current = e.pointerId;
      touchJoyOriginRef.current = { x: e.clientX, y: e.clientY };
      engine.input.pointerActive = false;
      engine.input.joyX = 0;
      engine.input.joyY = 0;

      const rect = e.currentTarget.getBoundingClientRect();
      const ring = floatRingRef.current;
      const knob = floatKnobRef.current;
      if (ring) {
        ring.style.left = `${e.clientX - rect.left}px`;
        ring.style.top = `${e.clientY - rect.top}px`;
        ring.style.opacity = '1';
      }
      if (knob) {
        knob.style.transform = 'translate3d(0px, 0px, 0)';
      }
      return;
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    engine.input.pointerActive = true;
    updateMousePointerTarget(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (touchJoyPointerIdRef.current !== e.pointerId) return;
      e.preventDefault();
      const dx = e.clientX - touchJoyOriginRef.current.x;
      const dy = e.clientY - touchJoyOriginRef.current.y;
      const vec = computeJoystickVector(dx, dy, CANVAS_JOY_MAX_R);
      engine.input.joyX = vec.joyX;
      engine.input.joyY = vec.joyY;
      if (floatKnobRef.current) {
        floatKnobRef.current.style.transform = `translate3d(${vec.knobX}px, ${vec.knobY}px, 0)`;
      }
      return;
    }

    if (!engine.input.pointerActive) return;
    updateMousePointerTarget(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (touchJoyPointerIdRef.current !== e.pointerId) return;
      hideFloatingJoy();
      if (engine) {
        engine.input.joyX = 0;
        engine.input.joyY = 0;
      }
      return;
    }
    if (!engine) return;
    engine.input.pointerActive = false;
  };

  return (
    <div className="relative h-full w-full touch-none select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        width={VIRTUAL_WIDTH}
        height={VIRTUAL_HEIGHT}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        className="block h-full w-full cursor-crosshair touch-none select-none"
      />
      {/* Floating touch joystick indicator (centered via flex so knob never double-offsets) */}
      <div
        ref={floatRingRef}
        className="pointer-events-none absolute z-20 flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#ffe57f]/80 bg-[#1b110a]/45 transition-opacity duration-75"
        style={{ left: 0, top: 0, transform: 'translate(-50%, -50%)', opacity: 0 }}
      >
        <div
          ref={floatKnobRef}
          className="h-10 w-10 rounded-full border-2 border-[#1b110a] bg-[#ffe066]/90 shadow-md will-change-transform"
          style={{ transform: 'translate3d(0px, 0px, 0)' }}
        />
      </div>
    </div>
  );
};
