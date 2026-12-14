import { turnOffPush } from '../lib/pushDevice.js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth0 } from '@auth0/auth0-react';
import { setApiAuth, setApiUserId } from '../api/client.js';
import { readStorage, writeStorage } from '../hooks/useLocalStorage.js';
import { authEnabled } from './auth.js';
import { clearFilters } from './filters.js';
import { resetNav } from './nav.js';
import { startPersist, wipePersisted } from './persist.js';

// What every screen gets from useUser():
//   userId    who is signed in (null when nobody is). Demo mode: the demo student id. Auth0 mode: the Auth0 id.
//             Query keys start with it, so one person's data can never show up for another.
//   authMode  true when real Auth0 sign-in is on
//   canBrowse true when signed-out people may still look at events (Auth0 mode only)
//   ready     false only while Auth0 works out whether there is a session (shows a short "Loading")
//   login({ signup }), signIn(id) (demo), signOut()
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
    return authEnabled() ? <AuthUserProvider>{children}</AuthUserProvider> : <DemoUserProvider>{children}</DemoUserProvider>;
}

// ---- Demo sign-in: the signed-in student. (Not real security; see README.)
// A missing key means the default demo student; '' means "signed out" (same rules as the old state.js).
const initialUser = () => readStorage('userId', 'u_srivera') || null;

function DemoUserProvider({ children }) {
    const queryClient = useQueryClient();
    const [userId, setUserId] = useState(() => { const id = initialUser(); setApiUserId(id); return id; });

    const signIn = useCallback((id) => {
        setApiUserId(id); writeStorage('userId', id);
        queryClient.clear();
        setUserId(id);
    }, [queryClient]);

    const signOut = useCallback(async () => {
        await turnOffPush().catch(() => {}); // this device must stop receiving the signed-out person's notifications (needs the sign-in still in place)
        setApiUserId(null); writeStorage('userId', '');
        queryClient.clear(); clearFilters(); resetNav();
        setUserId(null);
        await clearApiCaches();
    }, [queryClient]);

    const value = useMemo(() => ({ userId, authMode: false, canBrowse: false, ready: true, signIn, signOut, login: () => {} }),
        [userId, signIn, signOut]);
    return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

// ---- Auth0 sign-in (hosted Universal Login). Our code never sees a password.
function AuthUserProvider({ children }) {
    const queryClient = useQueryClient();
    const { isLoading, isAuthenticated, user, getAccessTokenSilently, loginWithRedirect, logout } = useAuth0();
    const userId = isAuthenticated && user?.sub ? user.sub : null;

    // The session ended on its own (refresh token expired, signed out in another tab): clear everything locally, no redirect.
    // Set during render so the first queries already have a token; both are safe to call again.
    setApiAuth(userId ? () => getAccessTokenSilently() : null, () => {
        queryClient.clear();
        wipePersisted();
        logout({ openUrl: false });
    });

    // Keep this person's data in IndexedDB so the app opens offline with it (see state/persist.js)
    useEffect(() => (userId ? startPersist(queryClient, userId) : undefined), [userId, queryClient]);

    const login = useCallback(({ signup = false } = {}) => loginWithRedirect({
        appState: { returnTo: window.location.hash.slice(1) || '/events' }, // come back to the same screen
        // prompt: 'login' always shows the form. Without it Auth0 can silently reuse a half-finished earlier attempt
        // (for example a refused Gmail login) and bounce the person straight back with the same error.
        authorizationParams: { prompt: 'login', ...(signup ? { screen_hint: 'signup' } : {}) },
    }), [loginWithRedirect]);

    const signOut = useCallback(async () => {
        await turnOffPush().catch(() => {}); // same: stop pushes to this device before the token goes away
        queryClient.clear(); clearFilters(); resetNav();
        await Promise.all([clearApiCaches(), wipePersisted()]);
        await logout({ logoutParams: { returnTo: window.location.origin } });
    }, [queryClient, logout]);

    const value = useMemo(() => ({ userId, authMode: true, canBrowse: true, ready: !isLoading, signIn: () => {}, signOut, login }),
        [userId, isLoading, signOut, login]);
    return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}
