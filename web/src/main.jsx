import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './styles/tokens.css';
import './styles/app.css';
import { registerSW } from 'virtual:pwa-register';
import App from './App.jsx';
import { UserProvider } from './state/UserContext.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { ConfirmProvider } from './components/ConfirmDialog.jsx';

// Failed requests show the error screen with a Retry button straight away (as before), so no automatic retries.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <HashRouter>
                <UserProvider>
                    <ToastProvider>
                        <ConfirmProvider>
                            <App />
                        </ConfirmProvider>
                    </ToastProvider>
                </UserProvider>
            </HashRouter>
        </QueryClientProvider>
    </StrictMode>,
);

// PWA: lets the app install and open offline (see src/sw.js). Production builds only; skipped quietly if unsupported.
if (import.meta.env.PROD) registerSW({ immediate: true, onRegisterError: (err) => console.warn('Service worker not registered:', err) });
