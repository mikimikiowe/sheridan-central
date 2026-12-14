// First-time cases with real sign-in: an account the API refuses, and a brand new account with no campus.
import { vi, test, expect, beforeEach, afterEach } from 'vitest';
import { screen, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const auth0 = { isLoading: false, isAuthenticated: true, user: { sub: 'auth0|1' }, loginWithRedirect: vi.fn(), logout: vi.fn(), getAccessTokenSilently: vi.fn(async () => 'tok') };
vi.mock('@auth0/auth0-react', () => ({ useAuth0: () => auth0, Auth0Provider: ({ children }) => children }));

import { UserProvider } from '../src/state/UserContext.jsx';
import { ToastProvider } from '../src/components/Toast.jsx';
import ProfileGate from '../src/components/ProfileGate.jsx';

const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
let calls;
beforeEach(() => {
    vi.stubEnv('VITE_AUTH0_DOMAIN', 'test.auth0.com'); vi.stubEnv('VITE_AUTH0_CLIENT_ID', 'abc');
    calls = [];
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const renderGate = () => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><UserProvider><ToastProvider><ProfileGate><p>the app</p></ProfileGate></ToastProvider></UserProvider></MemoryRouter>
    </QueryClientProvider>,
);

test('an account the API refuses sees a clear message and can sign out; the app is not shown', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => json(403, { error: 'Sheridan Central is for Sheridan email accounts.' }));
    renderGate();
    expect(await screen.findByRole('heading', { name: "This account can't use Sheridan Central" })).toBeInTheDocument();
    expect(screen.getByText('Sheridan Central is for Sheridan email accounts.')).toBeInTheDocument();
    expect(screen.queryByText('the app')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(auth0.logout).toHaveBeenCalled());
});

test('a new account with no campus must finish its profile, then the app opens', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, opts) => {
        calls.push([opts?.method || 'GET', url, opts?.body]);
        if (opts?.method === 'PATCH') return json(200, { user_id: 'u_new', name: 'Sam Lee', campus: 'HMC', program: '', year: '' });
        return json(200, { user_id: 'u_new', name: 'New student', campus: null, program: '', year: '' });
    });
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Finish your profile' })).toBeInTheDocument();
    expect(screen.queryByText('the app')).not.toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();                      // needs a name and a campus
    await userEvent.type(screen.getByLabelText('Name'), 'Sam Lee');
    await userEvent.selectOptions(screen.getByLabelText('Campus'), 'HMC');
    await userEvent.click(next);
    expect(await screen.findByText('the app')).toBeInTheDocument();
    const patch = calls.find(c => c[0] === 'PATCH');
    expect(JSON.parse(patch[2])).toMatchObject({ name: 'Sam Lee', campus: 'HMC' });
});

test('a finished profile goes straight to the app', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => json(200, { user_id: 'u_a', name: 'A', campus: 'Davis' }));
    renderGate();
    expect(await screen.findByText('the app')).toBeInTheDocument();
});

test('the Finish your profile form does not prefill an email address as the name', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => json(200, { user_id: 'u_new', name: 'sam@sheridancollege.ca', campus: null, program: '', year: '', email: 'sam@sheridancollege.ca' }));
    renderGate();
    expect(await screen.findByRole('heading', { name: 'Finish your profile' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('');
});

test('a new account can still browse: the form only stops the screens that need a profile', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => json(200, { user_id: 'u_new', name: 'New student', campus: null, program: '', year: '', email: 'sam@sheridancollege.ca' }));
    const view = (only) => render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter><UserProvider><ToastProvider><ProfileGate only={only}><p>the screen</p></ProfileGate></ToastProvider></UserProvider></MemoryRouter>
        </QueryClientProvider>,
    );
    const browsing = view('access');
    expect(await screen.findByText('the screen')).toBeInTheDocument();      // Events: no form in the way
    browsing.unmount();
    view('profile');
    expect(await screen.findByRole('heading', { name: 'Finish your profile' })).toBeInTheDocument(); // Saved, Profile...: the form
});

test('a refused account is still stopped everywhere, even when it is only browsing', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => json(403, { error: 'Sheridan Central is for Sheridan email accounts.' }));
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter><UserProvider><ToastProvider><ProfileGate only="access"><p>the screen</p></ProfileGate></ToastProvider></UserProvider></MemoryRouter>
        </QueryClientProvider>,
    );
    expect(await screen.findByRole('heading', { name: "This account can't use Sheridan Central" })).toBeInTheDocument();
});
