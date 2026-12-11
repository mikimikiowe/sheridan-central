// Where we are and where we came from. Plain module state (not React state) because the Back rules
// read it inside click handlers, and the old app kept the same values in state.js.
export const nav = {
    current: null,       // the path we are on now
    cameFrom: null,      // the path we were on just before this one
    lastList: '/events', // last list screen visited, so Back from an event always has somewhere to go
    scroll: {},          // scroll position per path, so Back returns you to where you were
};

export function trackRoute(path) {
    if (nav.current === path) return;
    nav.cameFrom = nav.current;
    nav.current = path;
    if (/^\/(events|saved|activity|profile)/.test(path)) nav.lastList = path;
}

export function resetNav() {
    nav.cameFrom = null; nav.lastList = '/events'; nav.scroll = {};
}
