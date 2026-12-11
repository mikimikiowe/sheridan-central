import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { nav } from '../state/nav.js';

// Call from a screen. Once `ready` is true (the content is on the page) it scrolls to the saved position
// for this path, or to the top. Screens that don't restore (event page, profile...) pass restore = false.
// The positions themselves are recorded by Layout's scroll listener.
export function useScrollRestore(ready = true, restore = false) {
    const { pathname } = useLocation();
    const done = useRef(false);
    useLayoutEffect(() => {
        if (!ready || done.current) return;
        done.current = true;
        window.scrollTo(0, restore ? (nav.scroll[pathname] || 0) : 0);
    }, [ready, restore, pathname]);
}
