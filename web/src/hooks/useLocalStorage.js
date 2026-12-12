import { useCallback, useSyncExternalStore } from 'react';

// Same storage rules as the old state.js: JSON values, and a blocked or broken storage never crashes the app.
export function readStorage(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
export function writeStorage(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage can be blocked: the app still works */ }
}

const listeners = new Set();
const emit = () => listeners.forEach(l => l());
const subscribe = (l) => { listeners.add(l); window.addEventListener('storage', l); return () => { listeners.delete(l); window.removeEventListener('storage', l); }; };

// useLocalStorage('key', fallback) -> [value, setValue]. Values are parsed once per change.
const cache = new Map(); // key -> [raw string, parsed], so getSnapshot returns a stable object
function snapshot(key, fallback) {
    let raw = null;
    try { raw = localStorage.getItem(key); } catch { /* blocked */ }
    const hit = cache.get(key);
    if (hit && hit[0] === raw) return hit[1];
    let parsed = fallback;
    try { parsed = JSON.parse(raw) ?? fallback; } catch { /* keep fallback */ }
    cache.set(key, [raw, parsed]);
    return parsed;
}

export function useLocalStorage(key, fallback) {
    const value = useSyncExternalStore(subscribe, () => snapshot(key, fallback), () => fallback);
    const setValue = useCallback((next) => {
        const current = snapshot(key, fallback);
        writeStorage(key, typeof next === 'function' ? next(current) : next);
        emit();
    }, [key, fallback]);
    return [value, setValue];
}

// The events the student pressed Register on (stored on this device, key "registered", a JSON list of ids)
const NONE = [];
export function useRegistered() {
    const [list, setList] = useLocalStorage('registered', NONE);
    const has = (id) => list.includes(id);
    const set = (id, on) => setList(cur => on ? [...new Set([...cur, id])] : cur.filter(x => x !== id));
    return { has, set };
}
