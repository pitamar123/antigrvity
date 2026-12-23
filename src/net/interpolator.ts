import type { BallState, TeamId } from '../types/game';
import type { CompactBallTuple, PosePacket } from '../types/net';
import { INTERP_DELAY_MS } from '../game/constants';

interface TimedSnapshot {
  recvAt: number;
  pose: PosePacket;
}

interface TimedBallSnapshot {
  recvAt: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinZ: number;
  lastTouchTeam: TeamId | null;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Cubic Hermite spline interpolation using endpoints & velocities for buttery-smooth motion.
 */
function hermite(p0: number, v0: number, p1: number, v1: number, dtSec: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * p0 + h10 * (v0 * dtSec) + h01 * p1 + h11 * (v1 * dtSec);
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
    // Reset buffer on teleport / kickoff snap (>10 units jump) so crafts snap cleanly
    const prev = list[list.length - 1];
    if (prev && Math.hypot(pose.x - prev.pose.x, pose.z - prev.pose.z) > 10) {
      list.length = 0;
    }
    list.push({ recvAt: nowMs, pose });
    if (list.length > 18) {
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

    let a = list[0];
    let b = list[list.length - 1];

    if (renderTime <= a.recvAt) {
      return a.pose;
    }

    if (renderTime >= b.recvAt) {
      // Smooth velocity-based extrapolation capped at 165ms with gentle velocity damping
      const extraSec = Math.min(0.165, (renderTime - b.recvAt) / 1000);
      const damp = 1 - extraSec * 1.2;
      const p = b.pose;
      return {
        ...p,
        x: p.x + p.vx * extraSec * damp,
        y: p.y + p.vy * extraSec * damp,
        z: p.z + p.vz * extraSec * damp,
      };
    }

    for (let i = 0; i < list.length - 1; i++) {
      if (list[i].recvAt <= renderTime && list[i + 1].recvAt >= renderTime) {
        a = list[i];
        b = list[i + 1];
        break;
      }
    }

    const spanMs = Math.max(1, b.recvAt - a.recvAt);
    const t = Math.min(1, Math.max(0, (renderTime - a.recvAt) / spanMs));
    const dtSec = Math.min(0.25, spanMs / 1000);

    return {
      t: lerp(a.pose.t, b.pose.t, t),
      x: hermite(a.pose.x, a.pose.vx, b.pose.x, b.pose.vx, dtSec, t),
      y: lerp(a.pose.y, b.pose.y, t),
      z: hermite(a.pose.z, a.pose.vz, b.pose.z, b.pose.vz, dtSec, t),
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

export function packBallTuple(ball: BallState, nowEpoch: number): CompactBallTuple {
  const teamCode = ball.lastTouchTeam === 'cyan' ? 1 : ball.lastTouchTeam === 'orange' ? 2 : 0;
  return [
    Math.round(nowEpoch),
    Math.round(ball.x * 100),
    Math.round(ball.y * 100),
    Math.round(ball.z * 100),
    Math.round(ball.vx * 10),
    Math.round(ball.vy * 10),
    Math.round(ball.vz * 10),
    Math.round(ball.spinX * 10),
    Math.round(ball.spinZ * 10),
    teamCode,
  ];
}

export class BallInterpolator {
  private buffer: TimedBallSnapshot[] = [];

  public push(tuple: CompactBallTuple, nowMs: number): void {
    const x = tuple[1] / 100;
    const y = tuple[2] / 100;
    const z = tuple[3] / 100;
    const prev = this.buffer[this.buffer.length - 1];
    // Reset cleanly on kickoff teleport
    if (prev && Math.hypot(x - prev.x, z - prev.z) > 14) {
      this.buffer.length = 0;
    }
    this.buffer.push({
      recvAt: nowMs,
      x,
      y,
      z,
      vx: tuple[4] / 10,
      vy: tuple[5] / 10,
      vz: tuple[6] / 10,
      spinX: tuple[7] / 10,
      spinZ: tuple[8] / 10,
      lastTouchTeam: tuple[9] === 1 ? 'cyan' : tuple[9] === 2 ? 'orange' : null,
    });
    if (this.buffer.length > 16) {
      this.buffer.shift();
    }
  }

  public clear(): void {
    this.buffer.length = 0;
  }

  public sample(out: BallState, nowMs: number): boolean {
    if (this.buffer.length === 0) return false;
    const renderTime = nowMs - 55; // tighter 55ms delay for snappy ball hits
    if (this.buffer.length === 1 || renderTime <= this.buffer[0].recvAt) {
      const s = this.buffer[0];
      out.x = s.x;
      out.y = s.y;
      out.z = s.z;
      out.vx = s.vx;
      out.vy = s.vy;
      out.vz = s.vz;
      out.spinX = s.spinX;
      out.spinZ = s.spinZ;
      out.lastTouchTeam = s.lastTouchTeam;
      return true;
    }

    const last = this.buffer[this.buffer.length - 1];
    if (renderTime >= last.recvAt) {
      const extraSec = Math.min(0.14, (renderTime - last.recvAt) / 1000);
      out.x = last.x + last.vx * extraSec;
      out.y = Math.max(2.05, last.y + last.vy * extraSec - 13 * extraSec * extraSec);
      out.z = last.z + last.vz * extraSec;
      out.vx = last.vx;
      out.vy = last.vy;
      out.vz = last.vz;
      out.spinX = last.spinX;
      out.spinZ = last.spinZ;
      out.lastTouchTeam = last.lastTouchTeam;
      return true;
    }

    let a = this.buffer[0];
    let b = last;
    for (let i = 0; i < this.buffer.length - 1; i++) {
      if (this.buffer[i].recvAt <= renderTime && this.buffer[i + 1].recvAt >= renderTime) {
        a = this.buffer[i];
        b = this.buffer[i + 1];
        break;
      }
    }

    const spanMs = Math.max(1, b.recvAt - a.recvAt);
    const t = Math.min(1, Math.max(0, (renderTime - a.recvAt) / spanMs));
    const dtSec = Math.min(0.2, spanMs / 1000);

    out.x = hermite(a.x, a.vx, b.x, b.vx, dtSec, t);
    out.y = lerp(a.y, b.y, t);
    out.z = hermite(a.z, a.vz, b.z, b.vz, dtSec, t);
    out.vx = lerp(a.vx, b.vx, t);
    out.vy = lerp(a.vy, b.vy, t);
    out.vz = lerp(a.vz, b.vz, t);
    out.spinX = lerp(a.spinX, b.spinX, t);
    out.spinZ = lerp(a.spinZ, b.spinZ, t);
    out.lastTouchTeam = b.lastTouchTeam;
    return true;
  }
}
