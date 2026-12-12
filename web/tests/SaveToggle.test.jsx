import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEvents } from '../src/api/queries.js';
import SaveToggle from '../src/components/SaveToggle.jsx';
import { renderWithApp, makeEvent } from './renderWithApp.jsx';
import * as client from '../src/api/client.js';

vi.mock('../src/api/client.js', async (importOriginal) => ({
    ...(await importOriginal()),
    getEvents: vi.fn(), saveEvent: vi.fn(), unsaveEvent: vi.fn(),
}));

// The toggle gets its event from the feed's cache, like on the real screen
function Feed() {
    const { data } = useEvents();
    return data ? <SaveToggle event={data.events[0]} /> : <p>loading</p>;
}

beforeEach(() => {
    vi.clearAllMocks();
    client.getEvents.mockResolvedValue({ events: [makeEvent()] });
});

describe('SaveToggle', () => {
    it('saves, flips at once, and tells the server', async () => {
        client.saveEvent.mockResolvedValue({});
        renderWithApp(<Feed />);
        const button = await screen.findByRole('button', { name: 'Save Robotics Build Night' });
        expect(button).toHaveAttribute('aria-pressed', 'false');
        await userEvent.click(button);
        expect(await screen.findByRole('button', { name: 'Remove Robotics Build Night from saved' })).toHaveAttribute('aria-pressed', 'true');
        expect(client.saveEvent).toHaveBeenCalledWith('evt-1');
    });

    it('unsaves a saved event', async () => {
        client.getEvents.mockResolvedValue({ events: [makeEvent({ isSaved: true })] });
        client.unsaveEvent.mockResolvedValue(null);
        renderWithApp(<Feed />);
        await userEvent.click(await screen.findByRole('button', { name: /Remove Robotics Build Night from saved/ }));
        expect(await screen.findByRole('button', { name: 'Save Robotics Build Night' })).toHaveAttribute('aria-pressed', 'false');
        expect(client.unsaveEvent).toHaveBeenCalledWith('evt-1');
    });

    it('rolls back and shows a message when the server says no', async () => {
        client.saveEvent.mockRejectedValue(new Error('nope'));
        renderWithApp(<Feed />);
        await userEvent.click(await screen.findByRole('button', { name: 'Save Robotics Build Night' }));
        expect(await screen.findByText("Couldn't update your saved events. Try again.")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Save Robotics Build Night' })).toHaveAttribute('aria-pressed', 'false'));
    });

    it('does not trigger the click of the card around it', async () => {
        client.saveEvent.mockResolvedValue({});
        const outer = vi.fn();
        renderWithApp(<div onClick={outer}><Feed /></div>);
        await userEvent.click(await screen.findByRole('button', { name: 'Save Robotics Build Night' }));
        expect(outer).not.toHaveBeenCalled();
    });
});
