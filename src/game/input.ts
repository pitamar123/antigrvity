export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  usePowerUp: boolean;
  quickFlip: boolean; // Double-tap Space or press Q/F (or Shift when no power-up) for Quick Flip / Power-Strike Dash
  /**
   * Optional analog steering from the touch joystick, -1..1.
   * Positive = turn left (same sign convention as pressing left).
   */
  steer?: number;
}

export class InputController {
  private keys = new Set<string>();
  private powerUpQueued = false;
  private quickFlipQueued = false;
  private lastBoostTapAt = 0;
  private enabled = false;
  private paused = false;
  private onMuteToggle?: () => void;
  private onSpectateNext?: () => void;
  private onBallCamToggle?: () => void;

  // Touch state (virtual joystick + buttons)
  private touchX = 0; // -1 (left) .. 1 (right)
  private touchY = 0; // -1 (up/forward) .. 1 (down/back)
  private touchBoost = false;

  constructor(callbacks?: {
    onMuteToggle?: () => void;
    onSpectateNext?: () => void;
    onBallCamToggle?: () => void;
  }) {
    this.onMuteToggle = callbacks?.onMuteToggle;
    this.onSpectateNext = callbacks?.onSpectateNext;
    this.onBallCamToggle = callbacks?.onBallCamToggle;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private clearInputState(): void {
    this.keys.clear();
    this.powerUpQueued = false;
    this.quickFlipQueued = false;
    this.touchX = 0;
    this.touchY = 0;
    this.touchBoost = false;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clearInputState();
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.clearInputState();
    }
  }

  public setTouchStick(x: number, y: number): void {
    if (this.paused) return;
    this.touchX = Math.max(-1, Math.min(1, x));
    this.touchY = Math.max(-1, Math.min(1, y));
  }

  public setTouchBoost(active: boolean): void {
    if (this.paused) {
      this.touchBoost = false;
      return;
    }
    if (active && !this.touchBoost && this.enabled) {
      const now = performance.now();
      if (now - this.lastBoostTapAt < 300) {
        this.quickFlipQueued = true;
      }
      this.lastBoostTapAt = now;
    }
    this.touchBoost = active;
  }

  public triggerPowerUp(): void {
    if (this.enabled && !this.paused) this.powerUpQueued = true;
  }

  public triggerQuickFlip(): void {
    if (this.enabled && !this.paused) this.quickFlipQueued = true;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.paused) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;

    if (code === 'KeyM' && !e.repeat) {
      this.onMuteToggle?.();
      return;
    }

    if (code === 'KeyC' && this.enabled && !e.repeat) {
      this.onBallCamToggle?.();
      return;
    }

    if (code === 'Tab' && this.enabled) {
      e.preventDefault();
      if (!e.repeat) {
        this.onSpectateNext?.();
      }
      return;
    }

    if (
      this.enabled &&
      (code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight')
    ) {
      e.preventDefault();
    }

    if (this.enabled && !e.repeat) {
      if (code === 'Space') {
        const now = performance.now();
        if (now - this.lastBoostTapAt < 280) {
          this.quickFlipQueued = true;
        }
        this.lastBoostTapAt = now;
      }
      if (code === 'KeyQ' || code === 'KeyF') {
        this.quickFlipQueued = true;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
        this.powerUpQueued = true;
      }
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.clearInputState();
  };

  public sample(): InputState {
    const usePowerUp = this.powerUpQueued;
    const quickFlip = this.quickFlipQueued;
    this.powerUpQueued = false;
    this.quickFlipQueued = false;

    if (!this.enabled || this.paused) {
      return {
        forward: false,
        backward: false,
        left: false,
        right: false,
        boost: false,
        usePowerUp: false,
        quickFlip: false,
      };
    }

    const stickMag = Math.hypot(this.touchX, this.touchY);
    const touchForward = stickMag > 0.2 && this.touchY < 0.4;
    const touchBackward = stickMag > 0.35 && this.touchY >= 0.45;
    const DEADZONE = 0.14;
    let steer = 0;
    if (Math.abs(this.touchX) > DEADZONE) {
      const t = (Math.abs(this.touchX) - DEADZONE) / (1 - DEADZONE);
      steer = -Math.sign(this.touchX) * Math.min(1, t * 1.25);
    }

    const keyLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const keyRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');

    return {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp') || touchForward,
      backward: this.keys.has('KeyS') || this.keys.has('ArrowDown') || touchBackward,
      left: keyLeft,
      right: keyRight,
      boost: this.keys.has('Space') || this.touchBoost,
      usePowerUp,
      quickFlip,
      steer: steer !== 0 ? steer : undefined,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}
