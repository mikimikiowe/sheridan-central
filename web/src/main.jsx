import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Auth0Provider } from '@auth0/auth0-react';
import './styles/tokens.css';
import './styles/app.css';
import { registerSW } from 'virtual:pwa-register';
import App from './App.jsx';
import { UserProvider } from './state/UserContext.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { ConfirmProvider } from './components/ConfirmDialog.jsx';
import { authEnabled, loginReturn } from './state/auth.js';

// Failed requests show the error screen with a Retry button straight away (as before), so no automatic retries.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

// After Auth0's login page sends the person back (to /?code=...), drop the code from the address and return to the
// screen they were on. The app's own routes live after the # (HashRouter), so the "/" route in App.jsx reads loginReturn.
function onRedirectCallback(appState) {
    window.history.replaceState({}, document.title, window.location.pathname);
    loginReturn.to = appState?.returnTo || null;
}

// Real Auth0 sign-in only when configured; otherwise the demo sign-in, as before
const Auth = ({ children }) => authEnabled() ? (
    <Auth0Provider
        domain={import.meta.env.VITE_AUTH0_DOMAIN}
        clientId={import.meta.env.VITE_AUTH0_CLIENT_ID}
        authorizationParams={{ redirect_uri: window.location.origin, audience: import.meta.env.VITE_AUTH0_AUDIENCE }}
        useRefreshTokens
        cacheLocation="localstorage" // Safari and installed PWAs block the cookies silent login needs (see the Auth0 plan)
        onRedirectCallback={onRedirectCallback}
    >{children}</Auth0Provider>
) : children;

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
          <Auth>
            <HashRouter>
                <UserProvider>
                    <ToastProvider>
                        <ConfirmProvider>
                            <App />
                        </ConfirmProvider>
                    </ToastProvider>
                </UserProvider>
            </HashRouter>
          </Auth>
        </QueryClientProvider>
    </StrictMode>,
);

// PWA: lets the app install and open offline (see src/sw.js). Production builds only; skipped quietly if unsupported.
if (import.meta.env.PROD) registerSW({ immediate: true, onRegisterError: (err) => console.warn('Service worker not registered:', err) });
