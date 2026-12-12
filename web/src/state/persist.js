// Offline copy of a signed-in person's data (events with their saved hearts, saves, activity, profile,
// subscriptions), kept in IndexedDB by TanStack Query. The service worker only keeps PUBLIC data, because once the
// sign-in token travels in a header it cannot tell who is asking. This copy belongs to one person (the "buster" is
// their id, so a different person never gets it) and is deleted on sign out.
import { get, set, del } from 'idb-keyval';
import { persistQueryClientRestore, persistQueryClientSubscribe } from '@tanstack/react-query-persist-client';

const KEY = 'sc-query-cache';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const KEEP = new Set(['events', 'event', 'saves', 'activity', 'me', 'subscriptions']); // never comments or notifications

// Only successful queries that belong to a signed-in person
export const shouldPersist = (query) =>
    query.state.status === 'success' && KEEP.has(query.queryKey[0]) && query.queryKey[1] !== 'anon';

let disabled = false;
const persister = {
    persistClient: async (client) => { if (!disabled) await set(KEY, client); },
    restoreClient: () => get(KEY),
    removeClient: () => del(KEY),
};

let stop = null;

// Call when a person is signed in. Returns a function that stops saving (without deleting what was saved).
export function startPersist(queryClient, userId) {
    if (typeof indexedDB === 'undefined') return () => {};
    disabled = false;
    let cancelled = false;
    persistQueryClientRestore({ queryClient, persister, buster: userId, maxAge: WEEK })
        .catch(() => {})
        .then(() => {
            if (cancelled) return;
            stop = persistQueryClientSubscribe({ queryClient, persister, buster: userId, dehydrateOptions: { shouldDehydrateQuery: shouldPersist } });
        });
    return () => { cancelled = true; stop?.(); stop = null; };
}

// Sign out / session ended: stop saving first (a late save must not bring it back), then delete.
export async function wipePersisted() {
    disabled = true;
    stop?.(); stop = null;
    if (typeof indexedDB === 'undefined') return;
    try { await del(KEY); } catch { /* nothing saved */ }
}
