import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { setApiUserId } from '../api/client.js';
import { readStorage, writeStorage } from '../hooks/useLocalStorage.js';
import { clearFilters } from './filters.js';
import { resetNav } from './nav.js';

// Demo sign-in: the signed-in student. (Not real security; see README.)
// A missing key means the default demo student; '' means "signed out" (same rules as the old state.js).
const initialUser = () => readStorage('userId', 'u_srivera') || null;

const UserContext = createContext(null);
export const useUser = () => useContext(UserContext);

// Signing out: drop the copies kept for offline use, so the next person on this device can't see them.
// Unlike the old app this WAITS for the delete, so nothing can cut it off before it finishes.
async function clearApiCaches() {
    if (!('caches' in window)) return;
    try {
        const names = await caches.keys();
        await Promise.all(names.filter(n => n.startsWith('api-')).map(n => caches.delete(n)));
    } catch { /* nothing to clear */ }
}

export function UserProvider({ children }) {
    const queryClient = useQueryClient();
    const [userId, setUserId] = useState(() => { const id = initialUser(); setApiUserId(id); return id; });

    const signIn = useCallback((id) => {
        setApiUserId(id); writeStorage('userId', id);
        queryClient.clear();
        setUserId(id);
    }, [queryClient]);

    const signOut = useCallback(async () => {
        setApiUserId(null); writeStorage('userId', '');
        queryClient.clear(); clearFilters(); resetNav();
        setUserId(null);
        await clearApiCaches();
    }, [queryClient]);

    const value = useMemo(() => ({ userId, signIn, signOut }), [userId, signIn, signOut]);
    return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}
