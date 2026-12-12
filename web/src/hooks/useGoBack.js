import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';

// Is there an earlier page of this app to go back to? Ask the browser itself when it can tell us
// (that stays right even after a refresh); otherwise use React Router's own entry key.
export function useCanGoBack() {
    const location = useLocation();
    return useCallback(() => {
        const nav = window.navigation;
        if (nav && typeof nav.canGoBack === 'boolean') return nav.canGoBack;
        return location.key !== 'default';
    }, [location.key]);
}

// Back = the page you were on before. If this app has no earlier page (you opened a link directly),
// go to `fallback` instead. Usage: const goBack = useGoBack('/events'); goBack() or goBack('/saved')
export function useGoBack(defaultFallback = '/events') {
    const navigate = useNavigate();
    const canGoBack = useCanGoBack();
    return useCallback((fallback = defaultFallback) => {
        if (canGoBack()) navigate(-1);
        else navigate(fallback);
    }, [navigate, canGoBack, defaultFallback]);
}
