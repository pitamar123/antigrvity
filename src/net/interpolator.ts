import type { PosePacket } from '../types/net';
import { INTERP_DELAY_MS } from '../game/constants';

interface TimedSnapshot {
  recvAt: number;
  pose: PosePacket;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class RemoteInterpolator {
  private buffers = new Map<string, TimedSnapshot[]>();

  public push(playerId: string, pose: PosePacket, nowMs: number): void {
    let list = this.buffers.get(playerId);
    if (!list) {
      list = [];
      this.buffers.set(playerId, list);
    }
    list.push({ recvAt: nowMs, pose });
    if (list.length > 16) {
      list.shift();
    }
  }

  public remove(playerId: string): void {
    this.buffers.delete(playerId);
  }

  public clear(): void {
    this.buffers.clear();
  }

  public sample(playerId: string, nowMs: number): PosePacket | null {
    const list = this.buffers.get(playerId);
    if (!list || list.length === 0) return null;

    const renderTime = nowMs - INTERP_DELAY_MS;

    if (list.length === 1) {
      return list[0].pose;
    }

    // Find bracket [a, b] around renderTime
    let a = list[0];
    let b = list[list.length - 1];

    if (renderTime <= a.recvAt) {
      return a.pose;
    }

    if (renderTime >= b.recvAt) {
      // Short bounded velocity extrapolation (up to 140ms) to hide occasional jitter
      const extraSec = Math.min(0.14, (renderTime - b.recvAt) / 1000);
      const p = b.pose;
      return {
        ...p,
        x: p.x + p.vx * extraSec,
        y: p.y + p.vy * extraSec,
        z: p.z + p.vz * extraSec,
      };
    }

    for (let i = 0; i < list.length - 1; i++) {
      if (list[i].recvAt <= renderTime && list[i + 1].recvAt >= renderTime) {
        a = list[i];
        b = list[i + 1];
        break;
      }
    }

    const span = Math.max(1, b.recvAt - a.recvAt);
    const t = Math.min(1, Math.max(0, (renderTime - a.recvAt) / span));

    return {
      t: lerp(a.pose.t, b.pose.t, t),
      x: lerp(a.pose.x, b.pose.x, t),
      y: lerp(a.pose.y, b.pose.y, t),
      z: lerp(a.pose.z, b.pose.z, t),
      vx: lerp(a.pose.vx, b.pose.vx, t),
      vy: lerp(a.pose.vy, b.pose.vy, t),
      vz: lerp(a.pose.vz, b.pose.vz, t),
      yaw: lerpAngle(a.pose.yaw, b.pose.yaw, t),
      pitch: lerp(a.pose.pitch, b.pose.pitch, t),
      roll: lerp(a.pose.roll, b.pose.roll, t),
      boost: b.pose.boost,
      superBoost: b.pose.superBoost,
      shield: b.pose.shield,
      heavyArmor: b.pose.heavyArmor ?? false,
      anchor: b.pose.anchor ?? false,
      alive: b.pose.alive,
      damage: b.pose.damage ?? 0,
    };
  }
}
