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

interface GameCanvasProps {
  active: boolean;
  mode: GameMode;
  bossId: BossId;
  runNonce: number;
  onHudUpdate: (snapshot: EngineStateSnapshot) => void;
  onRunComplete: (result: RunResult) => void;
  onEngineReady: (engine: GameEngine | null) => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  active,
  mode,
  bossId,
  runNonce,
  onHudUpdate,
  onRunComplete,
  onEngineReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const callbacksRef = useRef({ onHudUpdate, onRunComplete });
  callbacksRef.current = { onHudUpdate, onRunComplete };

  // Initialize engine once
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
    onEngineReady(engine);

    return () => {
      engine.destroy();
      engineRef.current = null;
      onEngineReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preview boss cleanly when sitting on menu
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!active) {
      engine.previewBoss(bossId);
    }
  }, [bossId, active]);

  // Start / restart game whenever runNonce increments while active
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !active || runNonce === 0) return;
    engine.start(mode, bossId);
  }, [active, mode, bossId, runNonce]);

  // Keyboard bindings (WASD, Arrows, Space, Shift/E for Super, Esc/P for Pause)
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
      const code = e.code;

      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        if (active) e.preventDefault();
      }

      if (code === 'KeyW' || code === 'ArrowUp') engine.input.up = true;
      if (code === 'KeyS' || code === 'ArrowDown') engine.input.down = true;
      if (code === 'KeyA' || code === 'ArrowLeft') engine.input.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') engine.input.right = true;
      if (code === 'Space') engine.input.fire = true;
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
        engine.input.superPressed = true;
      }
      if ((code === 'Escape' || code === 'KeyP') && active) {
        engine.pause();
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
      const engine = engineRef.current;
      if (!engine) return;
      engine.input.up = false;
      engine.input.down = false;
      engine.input.left = false;
      engine.input.right = false;
      engine.input.pointerActive = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [active]);

  // Pointer & Touch drag controls with comfortable thumb offset on touch screens
  const updatePointerTarget = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = VIRTUAL_WIDTH / rect.width;
    const scaleY = VIRTUAL_HEIGHT / rect.height;

    const rawX = (e.clientX - rect.left) * scaleX;
    const rawY = (e.clientY - rect.top) * scaleY;

    // Apply offset on touch so player's thumb never hides the biplane
    const offsetX = e.pointerType === 'touch' ? 56 : 0;
    const offsetY = e.pointerType === 'touch' ? -24 : 0;

    engine.input.pointerTargetX = rawX + offsetX;
    engine.input.pointerTargetY = rawY + offsetY;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;
    retroAudio.unlock();
    const engine = engineRef.current;
    if (!engine) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    engine.input.pointerActive = true;
    updatePointerTarget(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || !engine.input.pointerActive) return;
    updatePointerTarget(e);
  };

  const handlePointerUp = () => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.input.pointerActive = false;
  };

  return (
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
  );
};
