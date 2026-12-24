import type { GameSettings, QualityTier } from '../types/game';

const SETTINGS_STORAGE_KEY = 'skycrash_settings_v2';

export function getPresetSettings(tier: QualityTier): Pick<
  GameSettings,
  | 'qualityPreset'
  | 'resolutionScale'
  | 'shadowQuality'
  | 'bloomEnabled'
  | 'bloomStrength'
  | 'bloomThreshold'
  | 'bloomRadius'
  | 'emissiveIntensity'
  | 'rgbUnderglow'
  | 'particleDensity'
> {
  if (tier === 'low') {
    return {
      qualityPreset: 'low',
      resolutionScale: 0.75,
      shadowQuality: 'off',
      bloomEnabled: false,
      bloomStrength: 0.36,
      bloomThreshold: 0.88,
      bloomRadius: 0.35,
      emissiveIntensity: 1.0,
      rgbUnderglow: false,
      particleDensity: 'low',
    };
  }
  if (tier === 'medium') {
    return {
      qualityPreset: 'medium',
      resolutionScale: 1,
      shadowQuality: 'low',
      bloomEnabled: true,
      bloomStrength: 0.36,
      bloomThreshold: 0.84,
      bloomRadius: 0.44,
      emissiveIntensity: 1.05,
      rgbUnderglow: true,
      particleDensity: 'medium',
    };
  }
  return {
    qualityPreset: 'high',
    resolutionScale: 1.5,
    shadowQuality: 'high',
    bloomEnabled: true,
    bloomStrength: 0.48,
    bloomThreshold: 0.8,
    bloomRadius: 0.5,
    emissiveIntensity: 1.15,
    rgbUnderglow: true,
    particleDensity: 'high',
  };
}

export function createDefaultSettings(): GameSettings {
  const isTouch =
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  const defaultTier: QualityTier = isTouch ? (cores <= 4 ? 'low' : 'medium') : 'high';
  return {
    ...getPresetSettings(defaultTier),
    adaptiveQuality: true,
    exposure: 1.06,
    scanlines: true,
    fov: 62,
    cameraShake: 1.0,
    hitStop: true,
    showNametags: true,
    showFps: false,
    ballCamDefault: true,
    masterVolume: 75,
    muted: false,
  };
}

export function applyPresetToSettings(prev: GameSettings, tier: QualityTier): GameSettings {
  return {
    ...prev,
    ...getPresetSettings(tier),
    adaptiveQuality: false,
  };
}

export function loadSettings(): GameSettings {
  const defaults = createDefaultSettings();
  if (typeof window === 'undefined') return defaults;

  const params = new URLSearchParams(window.location.search);
  let merged: GameSettings = { ...defaults };

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      merged = { ...merged, ...parsed };
    } else {
      // Migrate legacy storage keys cleanly
      const oldQ = localStorage.getItem('skycrash_quality_v1');
      if (oldQ === 'low' || oldQ === 'medium' || oldQ === 'high') {
        merged = { ...merged, ...getPresetSettings(oldQ), adaptiveQuality: false };
      }
      if (localStorage.getItem('skycrash_show_fps_v1') === '1') {
        merged.showFps = true;
      }
      if (localStorage.getItem('skycrash_muted_v1') === 'true') {
        merged.muted = true;
      }
    }
  } catch {
    /* ignore corrupted localStorage */
  }

  // URL overrides for testing (?quality=low|medium|high&fps=1)
  const forcedQ = params.get('quality');
  if (forcedQ === 'low' || forcedQ === 'medium' || forcedQ === 'high') {
    merged = { ...merged, ...getPresetSettings(forcedQ), adaptiveQuality: false };
  }
  if (params.get('fps') === '1') {
    merged.showFps = true;
  }

  return merged;
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    localStorage.setItem('skycrash_quality_v1', settings.qualityPreset);
    localStorage.setItem('skycrash_show_fps_v1', settings.showFps ? '1' : '0');
    localStorage.setItem('skycrash_muted_v1', String(settings.muted));
  } catch {
    /* storage quota / private mode */
  }
}
