import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NotificationsPanel from '../src/components/NotificationsPanel.jsx';
import PushRow from '../src/components/PushRow.jsx';
import { renderWithApp } from './renderWithApp.jsx';
import * as client from '../src/api/client.js';

vi.mock('../src/api/client.js', async (importOriginal) => ({
    ...(await importOriginal()),
    getNotifications: vi.fn(), getPushKey: vi.fn(), savePushSubscription: vi.fn(), removePushSubscription: vi.fn(), sendTestPush: vi.fn(),
}));

beforeEach(() => {
    vi.clearAllMocks();
    if (!document.getElementById('overlay-root')) document.body.append(Object.assign(document.createElement('div'), { id: 'overlay-root' })); // the layer the panel draws into
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('bell panel: new events', () => {
    it('shows a new event from a followed or attended group, and tapping opens the event', async () => {
        client.getNotifications.mockResolvedValue({ enabled: true, unread_count: 1, items: [
            { id: 'new-evt-9', type: 'new_event', event_id: 'evt-9', event_title: 'Build Night', group: 'Robotics Club (HMC)', reason: 'attended_group', created_at: new Date().toISOString(), unread: true },
        ] });
        renderWithApp(<NotificationsPanel onClose={() => {}} />);
        const row = await screen.findByRole('button', { name: /Robotics Club \(HMC\) posted Build Night/ });
        expect(row).toHaveTextContent('New event');
        await userEvent.click(row);
        expect(screen.getByTestId('where')).toHaveTextContent('/event/evt-9'); // the event itself, not its discussion
    });
});

describe('push on this device', () => {
    it('on iPhone outside the Home Screen app it says to add the app first, and shows no switch', async () => {
        vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', serviceWorker: undefined });
        renderWithApp(<PushRow />);
        expect(await screen.findByText(/add the app to your Home Screen/i)).toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });

    it('turning it on without the permission being granted says why and flips back', async () => {
        const reg = { pushManager: { getSubscription: vi.fn().mockResolvedValue(null), subscribe: vi.fn() } };
        vi.stubGlobal('navigator', { ...navigator, serviceWorker: { getRegistration: vi.fn().mockResolvedValue(reg) } });
        vi.stubGlobal('PushManager', function PushManager() {});
        vi.stubGlobal('Notification', { requestPermission: vi.fn().mockResolvedValue('denied') });
        client.getPushKey.mockResolvedValue({ publicKey: 'AAAA' });
        renderWithApp(<PushRow />);
        const toggle = await screen.findByRole('switch', { name: /push notifications on this device/i });
        await userEvent.click(toggle);
        expect(await screen.findByText(/blocked for this site/i)).toBeInTheDocument();
        await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
        expect(client.savePushSubscription).not.toHaveBeenCalled(); // never subscribed without a yes
        expect(reg.pushManager.subscribe).not.toHaveBeenCalled();
    });

    it('permission is not asked just by opening the screen', async () => {
        const requestPermission = vi.fn();
        vi.stubGlobal('navigator', { ...navigator, serviceWorker: { getRegistration: vi.fn().mockResolvedValue(null) } });
        vi.stubGlobal('PushManager', function PushManager() {});
        vi.stubGlobal('Notification', { requestPermission });
        renderWithApp(<PushRow />);
        await screen.findByRole('switch');
        expect(requestPermission).not.toHaveBeenCalled();
    });

    it('a device the browser already has subscribed is re-sent to the server, so both agree', async () => {
        const sub = { endpoint: 'https://push.example/abc', toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } }) };
        const reg = { pushManager: { getSubscription: vi.fn().mockResolvedValue(sub) } };
        vi.stubGlobal('navigator', { ...navigator, serviceWorker: { getRegistration: vi.fn().mockResolvedValue(reg) } });
        vi.stubGlobal('PushManager', function PushManager() {});
        vi.stubGlobal('Notification', { requestPermission: vi.fn() });
        client.savePushSubscription.mockResolvedValue(null);
        renderWithApp(<PushRow />);
        expect(await screen.findByRole('switch', { name: /push notifications on this device/i })).toHaveAttribute('aria-checked', 'true');
        await waitFor(() => expect(client.savePushSubscription).toHaveBeenCalledWith(expect.objectContaining({ endpoint: 'https://push.example/abc' })));
    });
});
