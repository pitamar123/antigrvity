import React, { useState } from 'react';
import {
  Camera,
  Cpu,
  RotateCcw,
  Sliders,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { applyPresetToSettings, createDefaultSettings } from '../game/settings';
import type {
  GameSettings,
  ParticleDensity,
  QualityTier,
  ResolutionScale,
  ShadowQuality,
} from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  fps: number;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

type SettingsTab = 'visuals' | 'graphics' | 'camera' | 'audio';

const TABS: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
  { id: 'visuals', label: 'Visuals & Bloom', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'graphics', label: 'Graphics & Perf', icon: <Cpu className="h-3.5 w-3.5" /> },
  { id: 'camera', label: 'Camera & HUD', icon: <Camera className="h-3.5 w-3.5" /> },
  { id: 'audio', label: 'Audio', icon: <Volume2 className="h-3.5 w-3.5" /> },
];

function SliderRow({
  label,
  hint,
  value,
  min,
  max,
  step,
  display,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  disabled?: boolean;
  onChange: (val: number) => void;
}) {
  return (
    <div className={`space-y-1.5 ${disabled ? 'opacity-45' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-black tracking-wider text-white uppercase">{label}</div>
          {hint && <div className="text-[10px] font-medium text-white/50">{hint}</div>}
        </div>
        <span className="border border-[#00F0FF]/40 bg-[#00F0FF]/12 px-2 py-0.5 font-mono text-xs font-black text-[#FCEE0A]">
          {display}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none bg-[#171a2e] accent-[#FCEE0A] disabled:cursor-not-allowed"
      />
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="cyber-cut-sm flex w-full items-center justify-between gap-3 border border-white/12 bg-[#0D0E1A]/90 px-3.5 py-2.5 text-left transition hover:border-[#00F0FF]/55"
    >
      <div>
        <div className="text-xs font-black tracking-wider text-white uppercase">{label}</div>
        {hint && <div className="text-[10px] font-medium text-white/50">{hint}</div>}
      </div>
      <span
        className={`shrink-0 border px-2.5 py-1 font-mono text-[10px] font-black tracking-widest uppercase transition ${
          checked
            ? 'border-[#39FF14] bg-[#39FF14]/20 text-[#39FF14] shadow-[0_0_12px_rgba(57,255,20,0.3)]'
            : 'border-white/20 bg-white/5 text-white/45'
        }`}
      >
        {checked ? 'ON' : 'OFF'}
      </span>
    </button>
  );
}

function SegmentedRow<T extends string | number>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (val: T) => void;
}) {
  return (
    <div className="cyber-cut-sm flex flex-wrap items-center justify-between gap-2 border border-white/12 bg-[#0D0E1A]/90 px-3.5 py-2.5">
      <div>
        <div className="text-xs font-black tracking-wider text-white uppercase">{label}</div>
        {hint && <div className="text-[10px] font-medium text-white/50">{hint}</div>}
      </div>
      <div className="flex items-center gap-1">
        {options.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={String(opt.id)}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`border px-2.5 py-1 text-[10px] font-black tracking-wider uppercase transition ${
                active
                  ? 'border-[#FCEE0A] bg-[#FCEE0A] text-[#07070D] shadow-[0_0_12px_rgba(252,238,10,0.4)]'
                  : 'border-white/15 bg-[#07070D] text-white/60 hover:border-[#00F0FF] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  fps,
  onChange,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('visuals');

  const patch = (partial: Partial<GameSettings>) => {
    onChange({ ...settings, ...partial });
  };

  const applyPreset = (tier: QualityTier) => {
    const next = applyPresetToSettings(settings, tier);
    next.adaptiveQuality = false;
    onChange(next);
  };

  const handleReset = () => {
    onChange(createDefaultSettings());
  };

  const fpsColor =
    fps >= 50 ? 'text-[#39FF14]' : fps >= 30 ? 'text-[#FCEE0A]' : 'text-[#FF0055]';

  return (
    <div
      className="safe-pad fixed inset-0 z-50 flex items-center justify-center bg-[#07070D]/55 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cyber-cut-lg relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden border border-[#00F0FF]/55 bg-[#07070D]/94 shadow-[0_0_54px_rgba(0,240,255,0.24),0_24px_72px_rgba(0,0,0,0.85)] backdrop-blur-xl">
        <div className="animate-rgb-bar absolute inset-x-0 top-0 h-[3px]" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#00F0FF]/25 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="cyber-cut-sm flex h-9 w-9 items-center justify-center border border-[#FCEE0A]/65 bg-[#FCEE0A]/15 text-[#FCEE0A]">
              <Sliders className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-black tracking-[0.16em] text-[#FCEE0A] uppercase sm:text-lg">
                SYSTEM SETTINGS
              </h2>
              <div className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-white/55 uppercase">
                <span>LIVE ENGINE PREVIEW</span>
                <span className="text-[#00F0FF]/45">//</span>
                <span className={`font-mono font-black ${fpsColor}`}>{fps} FPS</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Close Settings (ESC)"
            className="cyber-cut-sm flex h-9 w-9 items-center justify-center border border-[#FF0055]/55 bg-[#FF0055]/15 text-[#FF0055] transition hover:bg-[#FF0055]/30 active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Global Quality Presets Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0D0E1A]/75 px-5 py-2.5">
          <span className="text-[10px] font-black tracking-[0.18em] text-[#00F0FF] uppercase">
            Quick Preset
          </span>
          <div className="flex items-center gap-1.5">
            {(['low', 'medium', 'high'] as const).map((tier) => {
              const active = settings.qualityPreset === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => applyPreset(tier)}
                  className={`cyber-cut-sm border px-3 py-1 text-[11px] font-black tracking-wider uppercase transition ${
                    active
                      ? 'border-[#FCEE0A] bg-[#FCEE0A] text-[#07070D] shadow-[0_0_14px_rgba(252,238,10,0.45)]'
                      : 'border-white/15 bg-[#07070D] text-white/65 hover:border-[#00F0FF] hover:text-white'
                  }`}
                >
                  {tier === 'medium' ? 'Med' : tier}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="grid grid-cols-2 gap-1 border-b border-white/10 bg-[#07070D] px-4 py-2 sm:grid-cols-4">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`cyber-cut-sm flex items-center justify-center gap-1.5 border px-2.5 py-2 text-[10px] font-black tracking-wider uppercase transition ${
                  active
                    ? 'border-[#00F0FF] bg-[#00F0FF]/18 text-[#00F0FF] shadow-[0_0_14px_rgba(0,240,255,0.28)]'
                    : 'border-transparent bg-[#0D0E1A]/70 text-white/55 hover:border-white/20 hover:text-white'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Settings Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {tab === 'visuals' && (
            <>
              <ToggleRow
                label="Selective Neon Bloom"
                hint="GPU post-processing glow on neon trims, thrusters, zones & orbs"
                checked={settings.bloomEnabled}
                onChange={(bloomEnabled) =>
                  patch(
                    bloomEnabled && settings.bloomStrength < 0.08
                      ? { bloomEnabled, bloomStrength: 0.42 }
                      : { bloomEnabled }
                  )
                }
              />
              <div className="cyber-cut-sm space-y-3.5 border border-[#00F0FF]/25 bg-[#0D0E1A]/80 p-3.5">
                <SliderRow
                  label="Bloom Strength"
                  hint="Intensity of neon glow halo"
                  value={settings.bloomStrength}
                  min={0}
                  max={1.5}
                  step={0.02}
                  display={settings.bloomStrength.toFixed(2)}
                  disabled={!settings.bloomEnabled}
                  onChange={(bloomStrength) => patch({ bloomStrength })}
                />
                <SliderRow
                  label="Bloom Threshold"
                  hint="Lower values make more highlights bloom"
                  value={settings.bloomThreshold}
                  min={0.45}
                  max={1.0}
                  step={0.02}
                  display={settings.bloomThreshold.toFixed(2)}
                  disabled={!settings.bloomEnabled}
                  onChange={(bloomThreshold) => patch({ bloomThreshold })}
                />
                <SliderRow
                  label="Bloom Radius"
                  hint="Spread softness of the glow aura"
                  value={settings.bloomRadius}
                  min={0.1}
                  max={1.0}
                  step={0.02}
                  display={settings.bloomRadius.toFixed(2)}
                  disabled={!settings.bloomEnabled}
                  onChange={(bloomRadius) => patch({ bloomRadius })}
                />
              </div>
              <div className="cyber-cut-sm space-y-3.5 border border-[#FCEE0A]/25 bg-[#0D0E1A]/80 p-3.5">
                <SliderRow
                  label="Neon Emissive Intensity"
                  hint="Boosts or dims glowing arena hex grids, trims, crafts & zones"
                  value={settings.emissiveIntensity}
                  min={0.5}
                  max={1.6}
                  step={0.05}
                  display={`${Math.round(settings.emissiveIntensity * 100)}%`}
                  onChange={(emissiveIntensity) => patch({ emissiveIntensity })}
                />
                <SliderRow
                  label="Scene Exposure"
                  hint="ACES Filmic overall brightness & contrast balance"
                  value={settings.exposure}
                  min={0.75}
                  max={1.35}
                  step={0.02}
                  display={settings.exposure.toFixed(2)}
                  onChange={(exposure) => patch({ exposure })}
                />
              </div>
              <ToggleRow
                label="RGB Craft Underglow"
                hint="Pulsing rainbow neon strips & ground light pools under hover-crafts"
                checked={settings.rgbUnderglow}
                onChange={(rgbUnderglow) => patch({ rgbUnderglow })}
              />
              <ToggleRow
                label="Cyberpunk Scanline Sheen"
                hint="Subtle hologram CRT scanline overlay across the viewport"
                checked={settings.scanlines}
                onChange={(scanlines) => patch({ scanlines })}
              />
            </>
          )}

          {tab === 'graphics' && (
            <>
              <SegmentedRow<ResolutionScale>
                label="Resolution Scale"
                hint="Caps device pixel ratio — lower gives huge mobile/laptop FPS gains"
                value={settings.resolutionScale}
                options={[
                  { id: 0.75, label: '0.75×' },
                  { id: 1, label: '1.0×' },
                  { id: 1.25, label: '1.25×' },
                  { id: 1.5, label: '1.5×' },
                ]}
                onChange={(resolutionScale) => patch({ resolutionScale })}
              />
              <SegmentedRow<ShadowQuality>
                label="Shadow Quality"
                hint="Real-time directional sun shadows on hover-crafts & arena"
                value={settings.shadowQuality}
                options={[
                  { id: 'off', label: 'Off' },
                  { id: 'low', label: '512px' },
                  { id: 'high', label: '1024px' },
                ]}
                onChange={(shadowQuality) => patch({ shadowQuality })}
              />
              <SegmentedRow<ParticleDensity>
                label="Particle Density"
                hint="Boost trails, collision sparks, shockwaves & goal explosions"
                value={settings.particleDensity}
                options={[
                  { id: 'low', label: 'Low' },
                  { id: 'medium', label: 'Med' },
                  { id: 'high', label: 'High' },
                ]}
                onChange={(particleDensity) => patch({ particleDensity })}
              />
              <ToggleRow
                label="Adaptive FPS Protection"
                hint="Automatically steps down graphics if frame times spike on weak GPUs"
                checked={settings.adaptiveQuality}
                onChange={(adaptiveQuality) => patch({ adaptiveQuality })}
              />
              <ToggleRow
                label="Show Live FPS Counter"
                hint="Displays real-time frame rate telemetry in the lobby & HUD"
                checked={settings.showFps}
                onChange={(showFps) => patch({ showFps })}
              />
            </>
          )}

          {tab === 'camera' && (
            <>
              <div className="cyber-cut-sm space-y-3.5 border border-[#00F0FF]/25 bg-[#0D0E1A]/80 p-3.5">
                <SliderRow
                  label="Field of View (FOV)"
                  hint="Wider FOV gives more peripheral awareness of arena edges & rivals"
                  value={settings.fov}
                  min={55}
                  max={85}
                  step={1}
                  display={`${Math.round(settings.fov)}°`}
                  onChange={(fov) => patch({ fov })}
                />
                <SliderRow
                  label="Camera Shake Intensity"
                  hint="Screen shake on heavy collisions, shockwaves & goals"
                  value={settings.cameraShake}
                  min={0}
                  max={1.5}
                  step={0.05}
                  display={`${Math.round(settings.cameraShake * 100)}%`}
                  onChange={(cameraShake) => patch({ cameraShake })}
                />
              </div>
              <ToggleRow
                label="Heavy Impact Hit-Stop"
                hint="Crisp 40ms micro freeze-frame on massive smash hits & power strikes"
                checked={settings.hitStop}
                onChange={(hitStop) => patch({ hitStop })}
              />
              <ToggleRow
                label="Floating Pilot Nametags"
                hint="Show callsigns & Smash KB% badges hovering over rival crafts"
                checked={settings.showNametags}
                onChange={(showNametags) => patch({ showNametags })}
              />
              <ToggleRow
                label="SKYBALL Ball-Cam Default"
                hint="Automatically lock camera onto the energy ball at SKYBALL kickoff"
                checked={settings.ballCamDefault}
                onChange={(ballCamDefault) => patch({ ballCamDefault })}
              />
            </>
          )}

          {tab === 'audio' && (
            <>
              <div className="cyber-cut-sm space-y-3.5 border border-[#00F0FF]/25 bg-[#0D0E1A]/80 p-3.5">
                <SliderRow
                  label="Master Volume"
                  hint="Controls all Web Audio synth effects (thrusters, impacts, chimes)"
                  value={settings.masterVolume}
                  min={0}
                  max={100}
                  step={1}
                  display={`${Math.round(settings.masterVolume)}%`}
                  disabled={settings.muted}
                  onChange={(masterVolume) => patch({ masterVolume })}
                />
              </div>
              <ToggleRow
                label="Mute All Audio (Shortcut: M)"
                hint="Instantly silence all synthesized sound effects"
                checked={settings.muted}
                onChange={(muted) => patch({ muted })}
              />
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0D0E1A]/90 px-5 py-3">
          <button
            type="button"
            onClick={handleReset}
            className="cyber-cut-sm inline-flex items-center gap-1.5 border border-white/20 bg-[#07070D] px-3.5 py-2 text-xs font-black tracking-wider text-white/75 uppercase transition hover:border-[#FF0055] hover:text-[#FF0055] active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cyber-cut-sm bg-[#FCEE0A] px-6 py-2 text-xs font-black tracking-wider text-[#07070D] uppercase shadow-[0_0_20px_rgba(252,238,10,0.4)] transition hover:brightness-110 active:scale-95"
          >
            Done [ESC]
          </button>
        </div>
      </div>
    </div>
  );
};
