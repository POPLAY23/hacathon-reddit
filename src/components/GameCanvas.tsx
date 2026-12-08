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
  onToggleMute?: () => void;
}

interface ViewportMetrics {
  cssW: number;
  cssH: number;
  dpr: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

interface ActiveJoystick {
  pointerId: number;
  originX: number;
  originY: number;
}

const JOYSTICK_MAX_RADIUS = 44;
const JOYSTICK_DEADZONE = 0.12;
const JOYSTICK_FULL_SPEED_RATIO = 0.8;

function computeJoystickVector(dx: number, dy: number, maxRadius: number) {
  const dist = Math.hypot(dx, dy);
  if (dist === 0 || maxRadius <= 0) {
    return { joyX: 0, joyY: 0, knobX: 0, knobY: 0 };
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const clamped = Math.min(maxRadius, dist);
  const knobX = nx * clamped;
  const knobY = ny * clamped;
  const rawMag = clamped / maxRadius;
  if (rawMag <= JOYSTICK_DEADZONE) {
    return { joyX: 0, joyY: 0, knobX, knobY };
  }
  const mag = Math.min(1, (rawMag - JOYSTICK_DEADZONE) / (JOYSTICK_FULL_SPEED_RATIO - JOYSTICK_DEADZONE));
  return { joyX: nx * mag, joyY: ny * mag, knobX, knobY };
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
  onToggleMute,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const metricsRef = useRef<ViewportMetrics>({
    cssW: VIRTUAL_WIDTH,
    cssH: VIRTUAL_HEIGHT,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  });
  const joystickRef = useRef<ActiveJoystick | null>(null);
  const mousePointerIdRef = useRef<number | null>(null);
  const touchedRef = useRef(false);
  const activeRef = useRef(active);
  activeRef.current = active;
  const callbacksRef = useRef({ onHudUpdate, onRunComplete, onEngineReady, onToggleMute });
  callbacksRef.current = { onHudUpdate, onRunComplete, onEngineReady, onToggleMute };

  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const mobileUa = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    return coarse || mobileUa;
  });

  useEffect(() => {
    const updateTouchMode = () => {
      const coarse =
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const mobileUa = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
      setIsTouchDevice(touchedRef.current || coarse || mobileUa);
    };
    const onFirstTouch = () => {
      touchedRef.current = true;
      setIsTouchDevice(true);
    };
    window.addEventListener('resize', updateTouchMode);
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    return () => {
      window.removeEventListener('resize', updateTouchMode);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  const resetJoystickVisual = () => {
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (joyBaseRef.current) {
      joyBaseRef.current.style.opacity = '0.82';
    }
  };

  // Initialize engine once + full-bleed responsive HiDPI canvas (zero brown letterbox bars!)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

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

    const syncCanvasLayout = () => {
      const rect = container.getBoundingClientRect();
      const cssW = Math.max(1, rect.width);
      const cssH = Math.max(1, rect.height);
      const coarsePointer =
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const rawDpr = window.devicePixelRatio || 1;
      const dpr = Math.max(1, Math.min(rawDpr, coarsePointer ? 1.5 : 2));

      const nextW = Math.round(cssW * dpr);
      const nextH = Math.round(cssH * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }

      // Uniform 1:1 scale so the full 960x540 arena is always visible with zero distortion
      const scale = Math.min(cssW / VIRTUAL_WIDTH, cssH / VIRTUAL_HEIGHT);
      const arenaW = VIRTUAL_WIDTH * scale;
      const arenaH = VIRTUAL_HEIGHT * scale;
      const offsetX = (cssW - arenaW) * 0.5;

      // On portrait mobile where height > arenaH, position arena cleanly between top HUD (~74px) and bottom controls (~112px)
      let offsetY = (cssH - arenaH) * 0.5;
      if (cssH - arenaH > 120) {
        const topHudReserve = 74;
        const bottomCtrlReserve = 112;
        const freeBand = Math.max(0, cssH - topHudReserve - bottomCtrlReserve - arenaH);
        offsetY = Math.max(
          topHudReserve,
          Math.min(cssH - arenaH - bottomCtrlReserve, topHudReserve + freeBand * 0.42)
        );
      }

      const nextMetrics: ViewportMetrics = { cssW, cssH, dpr, scale, offsetX, offsetY };
      metricsRef.current = nextMetrics;
      engine.setViewportLayout(nextMetrics);
    };

    syncCanvasLayout();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasLayout) : null;
    ro?.observe(container);
    window.addEventListener('resize', syncCanvasLayout);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncCanvasLayout);
      engine.destroy();
      engineRef.current = null;
      callbacksRef.current.onEngineReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preview boss cleanly ONLY when on the menu screen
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
      joystickRef.current = null;
      mousePointerIdRef.current = null;
      resetJoystickVisual();
      engineRef.current?.resetInput();
    }
  }, [active]);

  // Non-passive touch scroll-lock on gameplay stage so mobile Reddit WebView never scrolls or pulls-to-refresh while steering
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const preventMobileScroll = (e: TouchEvent) => {
      if (activeRef.current) {
        e.preventDefault();
      }
    };

    container.addEventListener('touchmove', preventMobileScroll, { passive: false });
    return () => {
      container.removeEventListener('touchmove', preventMobileScroll);
    };
  }, []);

  // Start / restart game whenever runNonce increments while active
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !active || runNonce === 0) return;
    engine.start(mode, bossId);
  }, [active, mode, bossId, runNonce]);

  // Keyboard, blur, and visibilitychange bindings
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

      if (code === 'KeyM' && !e.repeat) {
        callbacksRef.current.onToggleMute?.();
        return;
      }

      if (!isActive) return;

      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        joystickRef.current = null;
        mousePointerIdRef.current = null;
        resetJoystickVisual();
        engine.togglePause();
        return;
      }

      if (engine.isPaused()) return;

      retroAudio.unlock();

      if (code === 'KeyW' || code === 'ArrowUp') engine.input.up = true;
      if (code === 'KeyS' || code === 'ArrowDown') engine.input.down = true;
      if (code === 'KeyA' || code === 'ArrowLeft') engine.input.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') engine.input.right = true;
      if ((code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') && !e.repeat) {
        engine.input.superPressed = true;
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
      joystickRef.current = null;
      mousePointerIdRef.current = null;
      resetJoystickVisual();
      engineRef.current?.resetInput();
    };

    const handleVisibilityChange = () => {
      const engine = engineRef.current;
      if (!engine) return;
      if (document.visibilityState === 'hidden') {
        joystickRef.current = null;
        mousePointerIdRef.current = null;
        resetJoystickVisual();
        engine.resetInput();
        if (activeRef.current) {
          engine.pause();
        }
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

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const joy = joystickRef.current;
    const engine = engineRef.current;
    if (!joy || !engine) return;

    const vec = computeJoystickVector(clientX - joy.originX, clientY - joy.originY, JOYSTICK_MAX_RADIUS);
    engine.input.pointerActive = false;
    engine.input.joyX = vec.joyX;
    engine.input.joyY = vec.joyY;

    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${vec.knobX.toFixed(1)}px, ${vec.knobY.toFixed(1)}px, 0px)`;
    }
  };

  const updateMouseTarget = (clientX: number, clientY: number) => {
    const container = containerRef.current;
    const engine = engineRef.current;
    if (!container || !engine) return;
    const rect = container.getBoundingClientRect();
    const { scale, offsetX, offsetY } = metricsRef.current;
    const localX = clientX - rect.left - offsetX;
    const localY = clientY - rect.top - offsetY;
    engine.input.pointerTargetX = localX / scale;
    engine.input.pointerTargetY = localY / scale;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!active) return;
    retroAudio.unlock();
    const engine = engineRef.current;
    if (!engine || engine.isPaused()) return;

    let insideJoyRing = false;
    let ringCenterX = e.clientX;
    let ringCenterY = e.clientY;
    if (joyBaseRef.current) {
      const jRect = joyBaseRef.current.getBoundingClientRect();
      const cx = jRect.left + jRect.width * 0.5;
      const cy = jRect.top + jRect.height * 0.5;
      if (Math.hypot(e.clientX - cx, e.clientY - cy) <= jRect.width * 0.72) {
        insideJoyRing = true;
        ringCenterX = cx;
        ringCenterY = cy;
      }
    }

    // Touch anywhere OR pointer pressed inside the visible joystick ring -> responsive 360° analog joystick
    if (e.pointerType === 'touch' || (insideJoyRing && (e.pointerType !== 'mouse' || e.button === 0))) {
      if (e.pointerType === 'touch' && !isTouchDevice) {
        touchedRef.current = true;
        setIsTouchDevice(true);
      }
      if (joystickRef.current !== null) return;
      if (joyBaseRef.current) {
        joyBaseRef.current.style.opacity = '1';
      }

      joystickRef.current = {
        pointerId: e.pointerId,
        originX: insideJoyRing ? ringCenterX : e.clientX,
        originY: insideJoyRing ? ringCenterY : e.clientY,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
      updateJoystickFromClient(e.clientX, e.clientY);
      return;
    }

    // PC Mouse / Pen -> direct cursor-follow on the game canvas
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (mousePointerIdRef.current !== null && engine.input.pointerActive) return;
    mousePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    engine.input.pointerActive = true;
    updateMouseTarget(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current;
    if (!engine) return;

    if (joystickRef.current && joystickRef.current.pointerId === e.pointerId) {
      updateJoystickFromClient(e.clientX, e.clientY);
      return;
    }

    if (mousePointerIdRef.current === e.pointerId && engine.input.pointerActive) {
      updateMouseTarget(e.clientX, e.clientY);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current;

    if (joystickRef.current && joystickRef.current.pointerId === e.pointerId) {
      joystickRef.current = null;
      resetJoystickVisual();
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture errors
      }
      if (engine) {
        engine.input.joyX = 0;
        engine.input.joyY = 0;
      }
      return;
    }

    if (mousePointerIdRef.current === e.pointerId) {
      mousePointerIdRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture errors
      }
      if (engine) {
        engine.input.pointerActive = false;
      }
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative h-full w-full overflow-hidden select-none ${active ? 'touch-none' : 'touch-pan-y'}`}
    >
      {/* Full-bleed 100% viewport game canvas — zero brown bars on mobile or PC! */}
      <canvas
        ref={canvasRef}
        width={VIRTUAL_WIDTH}
        height={VIRTUAL_HEIGHT}
        className={`block h-full w-full cursor-crosshair select-none ${active ? 'touch-none' : 'touch-pan-y'}`}
      />

      {/* Sleek Translucent Mobile Virtual Analog Joystick (bottom-left on touch/mobile viewports during gameplay) */}
      {active && isTouchDevice && (
        <div
          ref={joyBaseRef}
          aria-label="Movement Joystick"
          className="pointer-events-none absolute left-4 bottom-4 z-10 flex h-28 w-28 items-center justify-center rounded-full border-[3px] border-[#ffe078]/75 bg-[#140d08]/50 shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-[2px] transition-opacity duration-150"
          style={{ opacity: 0.82 }}
        >
          {/* Subtle directional chevrons */}
          <span className="absolute top-1.5 text-[10px] font-bold text-[#ffe57f]/55">▲</span>
          <span className="absolute bottom-1.5 text-[10px] font-bold text-[#ffe57f]/55">▼</span>
          <span className="absolute left-2 text-[10px] font-bold text-[#ffe57f]/55">◀</span>
          <span className="absolute right-2 text-[10px] font-bold text-[#ffe57f]/55">▶</span>

          {/* Tactile inner analog thumb knob */}
          <div
            ref={joyKnobRef}
            className="flex h-12 w-12 items-center justify-center rounded-full border-[3px] border-[#1b110a] bg-gradient-to-b from-[#fff08a] to-[#f09b24] shadow-[0_3px_0_#1b110a,0_0_12px_rgba(255,224,102,0.5)] will-change-transform"
          >
            <div className="h-3.5 w-3.5 rounded-full bg-[#fffbe0]/90 border border-[#1b110a]/40" />
          </div>
        </div>
      )}
    </div>
  );
};
