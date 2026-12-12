import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserProvider } from '../src/state/UserContext.jsx';
import { ToastProvider } from '../src/components/Toast.jsx';

// Shows the current path so tests can check whether a click navigated
export const Where = () => <div data-testid="where">{useLocation().pathname}</div>;

// Renders `ui` with the same providers as the real app (signed in as u_test) and a fresh query cache.
export function renderWithApp(ui, { route = '/events' } = {}) {
    localStorage.setItem('userId', JSON.stringify('u_test'));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const result = render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[route]}>
                <UserProvider><ToastProvider>{ui}<Where /></ToastProvider></UserProvider>
            </MemoryRouter>
        </QueryClientProvider>,
    );
    return { ...result, queryClient };
}

export const makeEvent = (over = {}) => ({
    id: 'evt-1', title: 'Robotics Build Night', source_name: 'Sheridan Clubs', start_date: '2099-01-10', end_date: '2099-01-10',
    time: '6:00 PM', venue: 'B-Wing', isSaved: false, isPast: false, commentCount: 0, commenters: [], commenterCount: 0, ...over,
});
