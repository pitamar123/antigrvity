export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  usePowerUp: boolean;
}

export class InputController {
  private keys = new Set<string>();
  private powerUpQueued = false;
  private enabled = false;
  private onMuteToggle?: () => void;
  private onSpectateNext?: () => void;

  constructor(callbacks?: { onMuteToggle?: () => void; onSpectateNext?: () => void }) {
    this.onMuteToggle = callbacks?.onMuteToggle;
    this.onSpectateNext = callbacks?.onSpectateNext;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.powerUpQueued = false;
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    // Ignore typing in input fields
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;

    if (code === 'KeyM' && !e.repeat) {
      this.onMuteToggle?.();
      return;
    }

    if (code === 'Tab' && this.enabled) {
      e.preventDefault();
      if (!e.repeat) this.onSpectateNext?.();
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

    if (
      this.enabled &&
      !e.repeat &&
      (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE')
    ) {
      this.powerUpQueued = true;
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.powerUpQueued = false;
  };

  public sample(): InputState {
    const usePowerUp = this.powerUpQueued;
    this.powerUpQueued = false;

    if (!this.enabled) {
      return {
        forward: false,
        backward: false,
        left: false,
        right: false,
        boost: false,
        usePowerUp: false,
      };
    }

    return {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      backward: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      boost: this.keys.has('Space'),
      usePowerUp,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}
