import type { TurnServerConfig } from 'trystero';

const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

// Metered Open Relay documented static-auth TURN endpoints (ports 80 & 443 UDP/TCP/TLS
// to traverse symmetric NAT, cellular CGNAT, and restrictive firewalls).
// Used as best-effort fallback alongside trickle ICE; direct STUN connections still win immediately.
const OPEN_RELAY_STATIC_SECRET = 'openrelayprojectsecret';
const OPEN_RELAY_STATIC_URLS = [
  'turn:staticauth.openrelay.metered.ca:80',
  'turn:staticauth.openrelay.metered.ca:80?transport=tcp',
  'turn:staticauth.openrelay.metered.ca:443',
  'turn:staticauth.openrelay.metered.ca:443?transport=tcp',
  'turns:staticauth.openrelay.metered.ca:443?transport=tcp',
];

async function generateTurnRestCredential(
  secret: string,
  ttlSeconds = 12 * 3600
): Promise<{ username: string; credential: string } | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return null;
  }

  try {
    const expiry = Math.floor(Date.now() / 1000) + ttlSeconds;
    const username = `${expiry}:skycrash`;
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(username));
    const bytes = new Uint8Array(sig);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return { username, credential: btoa(binary) };
  } catch {
    return null;
  }
}

export interface BuiltIceConfig {
  rtcConfig: RTCConfiguration;
  turnConfig: TurnServerConfig[];
}

export async function buildIceConfig(): Promise<BuiltIceConfig> {
  const rtcConfig: RTCConfiguration = {
    iceServers: STUN_SERVERS,
    iceCandidatePoolSize: 4,
  };

  const turnConfig: TurnServerConfig[] = [];
  const staticCreds = await generateTurnRestCredential(OPEN_RELAY_STATIC_SECRET);
  if (staticCreds) {
    turnConfig.push({
      urls: OPEN_RELAY_STATIC_URLS,
      username: staticCreds.username,
      credential: staticCreds.credential,
    });
  }

  return { rtcConfig, turnConfig };
}
