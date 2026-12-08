/** Direct challenges between signed-in players. Pure bookkeeping; the socket layer decides delivery. */
import { randomUUID } from 'node:crypto';
import { resolveOptions, type GameOptions } from '../src/engine';
import type { ChallengeInfo, PublicUser } from '../src/net/protocol';

export const CHALLENGE_TTL_MS = 60_000;

export interface PendingChallenge extends ChallengeInfo {
  fromToken: string;
}

export class ChallengeManager {
  private byId = new Map<string, PendingChallenge>();

  /** A player may have one outgoing challenge at a time. */
  create(fromToken: string, from: PublicUser, to: PublicUser, options: GameOptions, now = Date.now()): PendingChallenge {
    if (from.id === to.id) throw new Error('You cannot challenge yourself.');
    for (const c of this.byId.values()) if (c.fromToken === fromToken) throw new Error('You already have a challenge waiting. Cancel it first.');
    const resolved = resolveOptions(2, options);
    const challenge: PendingChallenge = { id: randomUUID(), fromToken, from, to, options: resolved, createdAt: now, expiresAt: now + CHALLENGE_TTL_MS };
    this.byId.set(challenge.id, challenge);
    return challenge;
  }
  get(id: string) {
    return this.byId.get(id) ?? null;
  }
  outgoingOf(fromToken: string) {
    for (const c of this.byId.values()) if (c.fromToken === fromToken) return c;
    return null;
  }
  incomingFor(userId: string) {
    return [...this.byId.values()].filter((c) => c.to.id === userId);
  }
  remove(id: string) {
    this.byId.delete(id);
  }
  /** Returns challenges that just expired so callers can notify both sides. */
  sweep(now = Date.now()): PendingChallenge[] {
    const gone: PendingChallenge[] = [];
    for (const [id, c] of this.byId) {
      if (c.expiresAt <= now) {
        this.byId.delete(id);
        gone.push(c);
      }
    }
    return gone;
  }
}
