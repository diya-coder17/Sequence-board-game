import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { AuthService, hashPassword, verifyPassword } from '../auth';
import { RoomManager } from '../rooms';
import { FileStore } from '../store';

describe('FileStore + persistence', () => {
  it('round-trips rooms through serialize/hydrate so games survive a restart', async () => {
    const dir = mkdtempSync(`${tmpdir()}/seq-`);
    const store = new FileStore(dir);
    await store.init();
    const m = new RoomManager();
    const room = m.createRoom('a', 'Ann', 2, 2, true, 'Theatre', { turnSeconds: 30 }, 'user-a');
    m.joinRoom('b', 'Bob', room.code);
    m.startGame('a', 11);
    await store.saveRoom({ code: room.code, data: RoomManager.serialize(room), updatedAt: Date.now() });
    await store.close();

    const store2 = new FileStore(dir);
    await store2.init();
    const m2 = new RoomManager();
    expect(m2.hydrate((await store2.loadRooms()).map((r) => r.data))).toBe(1);
    const restored = m2.rooms.get(room.code)!;
    expect(restored.name).toBe('Theatre');
    expect(restored.game?.players[1].hand).toEqual(room.game?.players[1].hand);
    expect(restored.seats.every((s) => !s.connected)).toBe(true);
    expect(restored.seats[0].userId).toBe('user-a');
    expect(restored.rematchVotes).toBeInstanceOf(Set);
    // the restored game is playable
    expect(() => m2.setConnected('a', true)).not.toThrow();
  });
});

describe('accounts and head-to-head stats', () => {
  it('hashes and verifies passwords', () => {
    const h = hashPassword('secret123');
    expect(verifyPassword('secret123', h)).toBe(true);
    expect(verifyPassword('wrong', h)).toBe(false);
  });

  it('registers, logs in, resumes sessions and tracks results per opponent', async () => {
    const store = new FileStore(mkdtempSync(`${tmpdir()}/seq-`));
    await store.init();
    const auth = new AuthService(store);
    const ann = await auth.register('Ann', 'password1');
    await expect(auth.register('ann', 'password2')).rejects.toThrow(/taken/);
    await expect(auth.register('a', 'password2')).rejects.toThrow(/3-16/);
    const bob = await auth.register('Bob', 'password1');
    await expect(auth.login('Ann', 'nope')).rejects.toThrow(/Wrong/);
    expect((await auth.login('ann', 'password1')).user.id).toBe(ann.user.id);
    expect(await auth.resume(ann.session)).toEqual(ann.user);
    await auth.logout(ann.session);
    expect(await auth.resume(ann.session)).toBeNull();

    const players = [
      { userId: ann.user.id, username: 'Ann' },
      { userId: bob.user.id, username: 'Bob' },
    ];
    await auth.recordGame(players, new Set([ann.user.id]));
    await auth.recordGame(players, new Set([ann.user.id]));
    await auth.recordGame(players, new Set([bob.user.id]));
    const annStats = await auth.statsFor(ann.user.id);
    expect(annStats).toHaveLength(1);
    expect(annStats[0]).toMatchObject({ opponent: 'Bob', games: 3, wins: 2, losses: 1 });
    const bobStats = await auth.statsFor(bob.user.id);
    expect(bobStats[0]).toMatchObject({ opponent: 'Ann', games: 3, wins: 1, losses: 2 });
  });
});

describe('password recovery and pause', () => {
  it('recovers an account with the recovery key and invalidates old sessions', async () => {
    const store = new FileStore(mkdtempSync(`${tmpdir()}/seq-`));
    await store.init();
    const auth = new AuthService(store);
    const reg = await auth.register('Cara', 'password1');
    expect(reg.recoveryKey).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    await expect(auth.resetPassword('Cara', 'AAAA-AAAA-AAAA-AAAA', 'newpass99')).rejects.toThrow(/recovery key/);
    const reset = await auth.resetPassword('cara', reg.recoveryKey.toLowerCase().replace(/-/g, ' '), 'newpass99');
    expect(reset.user.id).toBe(reg.user.id);
    expect(await auth.resume(reg.session)).toBeNull(); // old device signed out
    expect(await auth.resume(reset.session)).toEqual(reg.user);
    await expect(auth.login('Cara', 'password1')).rejects.toThrow(/Wrong/);
    expect((await auth.login('Cara', 'newpass99')).user.id).toBe(reg.user.id);
    const fresh = await auth.regenerateRecoveryKey(reg.user.id);
    await expect(auth.resetPassword('Cara', reg.recoveryKey, 'x1234567')).rejects.toThrow();
    await expect(auth.resetPassword('Cara', fresh, 'x1234567')).resolves.toBeTruthy();
  });

  it('pauses and resumes without losing turn time, and blocks moves while paused', () => {
    const m = new RoomManager();
    const room = m.createRoom('a', 'Ann', 2, 2, true, '', { turnSeconds: 30 });
    m.joinRoom('b', 'Bob', room.code);
    m.startGame('a', 5);
    const start = room.game!.turnStartedAt;
    expect(m.pause('a', 'manual', start + 10_000)?.paused).toMatchObject({ by: 'Ann', reason: 'manual' });
    expect(m.pause('b', 'manual')).toBeNull(); // already paused
    expect(() => m.applyAction('a', { type: 'DEAD_CARD', playerId: 0, card: room.game!.players[0].hand[0] })).toThrow(/paused/);
    expect(m.autoPlay(room.code, start + 60_000)).toBeNull(); // timer frozen
    expect(m.roomInfo(room, 'a').paused).not.toBeNull();
    m.resume('b', start + 25_000);
    expect(room.paused).toBeNull();
    expect(room.game!.turnStartedAt).toBe(start + 15_000); // 15s of pause added back
  });

  it('auto-pauses on disconnect and resumes when everyone is back', () => {
    const m = new RoomManager();
    const room = m.createRoom('a', 'Ann', 2, 2);
    m.joinRoom('b', 'Bob', room.code);
    m.startGame('a', 5);
    m.setConnected('b', false);
    expect(m.pause('b', 'disconnect')?.paused?.reason).toBe('disconnect');
    expect(m.resumeIfReady(room.code)).toBeNull(); // Bob still away
    m.setConnected('b', true);
    expect(m.resumeIfReady(room.code)?.paused).toBeNull();
    // a manual pause is not lifted by reconnects
    m.pause('a', 'manual');
    expect(m.resumeIfReady(room.code)).toBeNull();
  });
});
