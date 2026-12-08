import React, { useEffect, useRef, useState } from 'react';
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

  // Mobile virtual joystick state (hold & tilt to move continuously without scrolling)
  const joyTouchIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyUi, setJoyUi] = useState<{ active: boolean; ox: number; oy: number; kx: number; ky: number }>({
    active: false,
    ox: 0,
    oy: 0,
    kx: 0,
    ky: 0,
  });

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

  // Clear stuck inputs & joystick whenever gameplay becomes inactive
  useEffect(() => {
    if (!active) {
      joyTouchIdRef.current = null;
      setJoyUi((prev) => (prev.active ? { ...prev, active: false, kx: 0, ky: 0 } : prev));
      engineRef.current?.resetInput();
    }
  }, [active]);

  // Non-passive touch listeners on canvas to prevent mobile page scrolling / pull-to-refresh while holding joystick
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const MAX_R = 46;
    const DEADZONE = 0.08;

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (!activeRef.current) return;
      e.preventDefault();
      retroAudio.unlock();
      const engine = engineRef.current;
      if (!engine || joyTouchIdRef.current !== null || e.changedTouches.length === 0) return;

      const t = e.changedTouches[0];
      const rect = canvas.getBoundingClientRect();
      const ox = t.clientX - rect.left;
      const oy = t.clientY - rect.top;
      joyTouchIdRef.current = t.identifier;
      joyOriginRef.current = { x: t.clientX, y: t.clientY };
      engine.input.pointerActive = false;
      engine.input.joyX = 0;
      engine.input.joyY = 0;
      setJoyUi({ active: true, ox, oy, kx: 0, ky: 0 });
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!activeRef.current) return;
      e.preventDefault();
      const engine = engineRef.current;
      const id = joyTouchIdRef.current;
      if (!engine || id === null) return;

      const t = findTouch(e.touches, id);
      if (!t) return;
      const dx = t.clientX - joyOriginRef.current.x;
      const dy = t.clientY - joyOriginRef.current.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(MAX_R, dist);
      const angle = dist > 0 ? Math.atan2(dy, dx) : 0;
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;
      const mag = clamped / MAX_R;

      if (mag < DEADZONE) {
        engine.input.joyX = 0;
        engine.input.joyY = 0;
      } else {
        engine.input.joyX = kx / MAX_R;
        engine.input.joyY = ky / MAX_R;
      }
      setJoyUi((prev) => (prev.active ? { ...prev, kx, ky } : prev));
    };

    const onTouchEnd = (e: TouchEvent) => {
      const id = joyTouchIdRef.current;
      if (id === null) return;
      if (!findTouch(e.changedTouches, id)) return;
      e.preventDefault();
      joyTouchIdRef.current = null;
      const engine = engineRef.current;
      if (engine) {
        engine.input.joyX = 0;
        engine.input.joyY = 0;
      }
      setJoyUi((prev) => (prev.active ? { ...prev, active: false, kx: 0, ky: 0 } : prev));
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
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
      engineRef.current?.resetInput();
    };

    const handleVisibilityChange = () => {
      const engine = engineRef.current;
      if (!engine) return;
      if (document.visibilityState === 'hidden') {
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

  // Pointer & Touch drag controls with comfortable thumb offset on touch screens
  const updatePointerTarget = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = VIRTUAL_WIDTH / rect.width;
    const scaleY = VIRTUAL_HEIGHT / rect.height;

    const rawX = (e.clientX - rect.left) * scaleX;
    const rawY = (e.clientY - rect.top) * scaleY;

    // Apply offset on touch so player's thumb never hides the player sprite
    const offsetX = e.pointerType === 'touch' ? 56 : 0;
    const offsetY = e.pointerType === 'touch' ? -24 : 0;

    engine.input.pointerTargetX = rawX + offsetX;
    engine.input.pointerTargetY = rawY + offsetY;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active || e.pointerType === 'touch') return;
    retroAudio.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    engine.input.pointerActive = true;
    updatePointerTarget(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    const engine = engineRef.current;
    if (!engine || !engine.input.pointerActive) return;
    updatePointerTarget(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    const engine = engineRef.current;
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
        className="block h-full w-full cursor-crosshair touch-none select-none"
      />
      {active && joyUi.active && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#ffe57f]/80 bg-[#1b110a]/45"
          style={{ left: joyUi.ox, top: joyUi.oy, width: 96, height: 96 }}
        >
          <div
            className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#1b110a] bg-[#ffe066]/90 shadow-md"
            style={{ transform: `translate(calc(-50% + ${joyUi.kx}px), calc(-50% + ${joyUi.ky}px))` }}
          />
        </div>
      )}
    </div>
  );
};
