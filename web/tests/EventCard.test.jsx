import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EventCard from '../src/components/EventCard.jsx';
import { renderWithApp, makeEvent } from './renderWithApp.jsx';

describe('EventCard', () => {
    it('shows the facts, and "No comments yet" when there are none', () => {
        renderWithApp(<EventCard event={makeEvent()} />);
        expect(screen.getByRole('heading', { name: 'Robotics Build Night' })).toBeInTheDocument();
        expect(screen.getByText('Sheridan Clubs')).toBeInTheDocument();
        expect(screen.getByText('B-Wing')).toBeInTheDocument();
        expect(screen.getByText('No comments yet')).toBeInTheDocument();
        expect(screen.queryByText('Ended')).not.toBeInTheDocument();
    });

    it('says "1 comment" for a single comment', () => {
        renderWithApp(<EventCard event={makeEvent({ commentCount: 1 })} />);
        expect(screen.getByText('1 comment')).toBeInTheDocument();
    });

    it('shows the plural count', () => {
        renderWithApp(<EventCard event={makeEvent({ commentCount: 3, commenters: [{ initials: 'AP', avatar_color: '#000' }], commenterCount: 3 })} />);
        expect(screen.getByText('3 comments')).toBeInTheDocument();
        expect(screen.getByText('AP')).toBeInTheDocument();
        expect(screen.getByText('+2')).toBeInTheDocument();
    });

    it('marks finished events with an Ended badge and the "past" style', () => {
        const { container } = renderWithApp(<EventCard event={makeEvent({ isPast: true })} />);
        expect(screen.getByText('Ended')).toBeInTheDocument();
        expect(container.querySelector('article.card')).toHaveClass('past');
    });

    it('opens the event when the card or Details is pressed', async () => {
        renderWithApp(<EventCard event={makeEvent()} />);
        await userEvent.click(screen.getByRole('button', { name: 'Details' }));
        expect(screen.getByTestId('where')).toHaveTextContent('/event/evt-1');
    });

    it('in remove mode, shows an X instead of the bookmark and removes without opening the event', async () => {
        const onRemove = vi.fn();
        renderWithApp(<EventCard event={makeEvent()} onRemove={onRemove} />);
        expect(screen.queryByRole('button', { name: 'Save Robotics Build Night' })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Remove Robotics Build Night from saved' }));
        expect(onRemove).toHaveBeenCalledWith(expect.objectContaining({ id: 'evt-1' }));
        expect(screen.getByTestId('where')).toHaveTextContent('/events'); // did not navigate
    });
});
