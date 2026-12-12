import { vi, test, expect, beforeEach } from 'vitest';

const store = new Map();
vi.mock('idb-keyval', () => ({ get: async (k) => store.get(k), set: async (k, v) => { store.set(k, v); }, del: async (k) => { store.delete(k); } }));
vi.stubGlobal('indexedDB', {});

import { QueryClient } from '@tanstack/react-query';
import { shouldPersist, startPersist, wipePersisted } from '../src/state/persist.js';

const q = (key, status = 'success') => ({ queryKey: key, state: { status } });
beforeEach(() => store.clear());

test('only signed-in data is kept offline: no comments, notifications, signed-out data or failed queries', () => {
    expect(shouldPersist(q(['events', 'auth0|1']))).toBe(true);
    for (const key of ['event', 'saves', 'activity', 'me', 'subscriptions']) expect(shouldPersist(q([key, 'auth0|1', 'x']))).toBe(true);
    expect(shouldPersist(q(['comments', 'auth0|1', 'e1']))).toBe(false);
    expect(shouldPersist(q(['notifications', 'auth0|1']))).toBe(false);
    expect(shouldPersist(q(['events', 'anon']))).toBe(false);
    expect(shouldPersist(q(['events', 'auth0|1'], 'error'))).toBe(false);
});

test('saved data is restored for the same person, and thrown away for a different one', async () => {
    const a = new QueryClient();
    const stopA = startPersist(a, 'auth0|1');
    await new Promise(r => setTimeout(r, 20));
    a.setQueryData(['saves', 'auth0|1'], { events: [{ id: 'e1' }] });
    await new Promise(r => setTimeout(r, 1200)); // the saver waits a moment before writing
    stopA();
    expect(store.size).toBe(1);

    const same = new QueryClient();
    startPersist(same, 'auth0|1')();
    await new Promise(r => setTimeout(r, 50));
    expect(same.getQueryData(['saves', 'auth0|1'])).toEqual({ events: [{ id: 'e1' }] });

    const other = new QueryClient();
    startPersist(other, 'auth0|2')();
    await new Promise(r => setTimeout(r, 50));
    expect(other.getQueryData(['saves', 'auth0|1'])).toBeUndefined();
    expect(other.getQueryData(['saves', 'auth0|2'])).toBeUndefined();
});

test('signing out deletes the saved copy and a late save cannot bring it back', async () => {
    const a = new QueryClient();
    startPersist(a, 'auth0|1');
    await new Promise(r => setTimeout(r, 20));
    a.setQueryData(['saves', 'auth0|1'], { events: [] });
    await wipePersisted();
    await new Promise(r => setTimeout(r, 1300));
    expect(store.size).toBe(0);
});
