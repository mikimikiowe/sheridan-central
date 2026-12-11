import { useSyncExternalStore } from 'react';

// Feed filter choices live here (outside React) so they survive going to an event and back,
// exactly like the old feed.js. (A URL query would also work, but the old app kept them across tabs too.)
const EMPTY = { campus: [], org: [], time: [], week: false };
let filters = EMPTY;
const listeners = new Set();
const set = (next) => { filters = next; listeners.forEach(l => l()); };

export const toggleIn = (group, value) => set({
    ...filters, [group]: filters[group].includes(value) ? filters[group].filter(v => v !== value) : [...filters[group], value],
});
export const toggleWeek = () => set({ ...filters, week: !filters.week });
export const clearFilters = () => set(EMPTY);
export const activeCount = (f) => f.campus.length + f.org.length + f.time.length + (f.week ? 1 : 0);

export const useFilters = () => useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); }, () => filters);
