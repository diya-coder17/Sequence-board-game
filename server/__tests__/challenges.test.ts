import { describe, expect, it } from 'vitest';
import { ChallengeManager, CHALLENGE_TTL_MS } from '../challenges';

const ann = { id: 'u-ann', username: 'Ann' };
const bob = { id: 'u-bob', username: 'Bob' };

describe('ChallengeManager', () => {
  it('creates one outgoing challenge per player with resolved options', () => {
    const m = new ChallengeManager();
    const c = m.create('tok-a', ann, bob, { teamColors: ['green', 'red'], turnSeconds: 20, sequencesToWin: 1 }, 1000);
    expect(c.options).toEqual({ teamColors: ['green', 'red'], turnSeconds: 20, sequencesToWin: 1 });
    expect(c.expiresAt).toBe(1000 + CHALLENGE_TTL_MS);
    expect(m.incomingFor('u-bob')).toHaveLength(1);
    expect(m.outgoingOf('tok-a')?.id).toBe(c.id);
    expect(() => m.create('tok-a', ann, bob, {})).toThrow(/already/);
    expect(() => m.create('tok-b', bob, bob, {})).toThrow(/yourself/);
    expect(() => m.create('tok-b', bob, ann, { teamColors: ['red', 'red'] })).toThrow(/different/);
  });
  it('expires old challenges', () => {
    const m = new ChallengeManager();
    const c = m.create('tok-a', ann, bob, {}, 0);
    expect(m.sweep(CHALLENGE_TTL_MS - 1)).toHaveLength(0);
    expect(m.sweep(CHALLENGE_TTL_MS)).toEqual([c]);
    expect(m.get(c.id)).toBeNull();
  });
});
