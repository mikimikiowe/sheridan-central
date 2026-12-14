// Real sign-in screens, with the Auth0 library replaced by a fake (no network, no real login).
import { vi, test, expect, beforeEach, afterEach } from 'vitest';
import { screen, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const auth0 = { isLoading: false, isAuthenticated: false, user: undefined, loginWithRedirect: vi.fn(), logout: vi.fn(), getAccessTokenSilently: vi.fn() };
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => auth0, Auth0Provider: ({ children }) => children }));

import { UserProvider } from '../src/state/UserContext.jsx';
import { ToastProvider } from '../src/components/Toast.jsx';
import RequireSignIn from '../src/components/RequireSignIn.jsx';
import SaveToggle from '../src/components/SaveToggle.jsx';
import { makeEvent } from './renderWithApp.jsx';

beforeEach(() => {
    vi.stubEnv('VITE_AUTH0_DOMAIN', 'test.auth0.com');
    vi.stubEnv('VITE_AUTH0_CLIENT_ID', 'abc');
    Object.assign(auth0, { isLoading: false, isAuthenticated: false, user: undefined });
    auth0.loginWithRedirect.mockClear();
    window.location.hash = '#/saved';
});
afterEach(() => vi.unstubAllEnvs());

const renderIt = (ui) => render(
    <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><UserProvider><ToastProvider>{ui}</ToastProvider></UserProvider></MemoryRouter>
    </QueryClientProvider>,
);

test('a locked screen shows Sign in and Create account, and returns to the same screen', async () => {
    renderIt(<RequireSignIn title="Saved events" what="see your saved events"><p>secret list</p></RequireSignIn>);
    expect(screen.queryByText('secret list')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign in to see your saved events' })).toBeInTheDocument();
    expect(screen.queryByText('Choose a demo student')).not.toBeInTheDocument(); // no demo picker with real sign-in

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(auth0.loginWithRedirect).toHaveBeenLastCalledWith({ appState: { returnTo: '/saved' }, authorizationParams: { prompt: 'login' } });

    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(auth0.loginWithRedirect).toHaveBeenLastCalledWith({ appState: { returnTo: '/saved' }, authorizationParams: { prompt: 'login', screen_hint: 'signup' } });
});

test('signed in, the screen is shown', () => {
    Object.assign(auth0, { isAuthenticated: true, user: { sub: 'auth0|1' } });
    renderIt(<RequireSignIn title="Saved events" what="x"><p>secret list</p></RequireSignIn>);
    expect(screen.getByText('secret list')).toBeInTheDocument();
});

test('the Save button asks signed-out people to sign in instead of calling the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderIt(<SaveToggle event={makeEvent()} />);
    await userEvent.click(screen.getByRole('button', { name: /Save Robotics Build Night/ }));
    expect(screen.getByText('Sign in to save events.')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(auth0.loginWithRedirect).toHaveBeenCalledTimes(1);
    fetchSpy.mockRestore();
});
