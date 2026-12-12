// Which sign-in the app uses. With VITE_AUTH0_DOMAIN and VITE_AUTH0_CLIENT_ID set it is real Auth0 sign-in;
// without them it is the demo picker (X-User-Id), exactly as before. Read at call time so tests can change it.
export const authEnabled = () => Boolean(import.meta.env.VITE_AUTH0_DOMAIN && import.meta.env.VITE_AUTH0_CLIENT_ID);

// The demo student picker is shown when Auth0 is off, or (for local work) when VITE_DEMO_AUTH=1 as well
export const demoPickerEnabled = () => !authEnabled() || import.meta.env.VITE_DEMO_AUTH === '1';

// Where to go after Auth0 sends the person back (/?code=...). main.jsx sets it; the "/" route in App.jsx uses it once.
// (Setting window.location.hash directly loses a race with the "/" -> "/events" redirect.)
export const loginReturn = { to: null, error: null };
