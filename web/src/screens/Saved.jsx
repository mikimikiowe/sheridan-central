import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import EventCard from '../components/EventCard.jsx';
import { useToast } from '../components/Toast.jsx';
import { useSaves, setSavedFlag } from '../api/queries.js';
import { clearPastSaves, saveEvent, unsaveEvent } from '../api/client.js';
import { useScrollRestore } from '../hooks/useScrollRestore.js';
import { useUser } from '../state/UserContext.jsx';

export default function Saved() {
    const { userId } = useUser();
    const queryClient = useQueryClient();
    const showToast = useToast();
    const { data, error, isPending, refetch } = useSaves();
    const events = data?.events;
    useScrollRestore(Boolean(events), true);

    const key = ['saves', userId];
    const reload = () => queryClient.invalidateQueries({ queryKey: key });
    const setList = (fn) => queryClient.setQueryData(key, (d) => d && { ...d, events: fn(d.events) });

    // Remove with Undo: the card disappears at once, and Undo saves it again
    async function remove(event) {
        await queryClient.cancelQueries({ queryKey: key });
        setList(list => list.filter(e => e.id !== event.id));
        setSavedFlag(queryClient, userId, event.id, false);
        try {
            await unsaveEvent(event.id);
        } catch {
            showToast("Couldn't remove it. Try again.");
            setSavedFlag(queryClient, userId, event.id, true);
            return reload();
        }
        showToast('Removed from saved', { action: { label: 'Undo', onClick: async () => {
            try { await saveEvent(event.id); setSavedFlag(queryClient, userId, event.id, true); } catch { showToast("Couldn't undo. Try again."); }
            reload();
        } } });
    }

    async function clearPast() {
        try {
            const { removed, event_ids } = await clearPastSaves();
            if (!removed) return showToast('No past events to clear');
            setList(list => list.filter(e => !event_ids.includes(e.id)));
            event_ids.forEach(id => setSavedFlag(queryClient, userId, id, false));
            showToast(`${removed} past event${removed === 1 ? '' : 's'} cleared`, { action: { label: 'Undo', onClick: async () => {
                await Promise.allSettled(event_ids.map(saveEvent));
                event_ids.forEach(id => setSavedFlag(queryClient, userId, id, true));
                reload();
            } } });
        } catch {
            showToast("Couldn't clear past events. Try again.");
        }
    }

    return (
        <>
            <PageHeader title="Saved events" right={<button className="btn outline small" type="button" onClick={clearPast}>Clear past events</button>} />
            <div className="cards">
                {isPending ? <div className="skeleton card-sk" />
                    : error ? (
                        <div className="message">
                            <h2>Couldn't load saved events</h2><p>{error.message}</p>
                            <button className="btn primary" type="button" onClick={() => refetch()}>Retry</button>
                        </div>
                    ) : events.length === 0 ? (
                        <div className="message empty">
                            <div className="empty-icon"><Icon name="bookmark" /></div>
                            <h2>No saved events</h2>
                            <Link className="btn primary" to="/events">Browse events</Link>
                        </div>
                    ) : events.map(e => <EventCard key={e.id} event={e} onRemove={remove} />)}
            </div>
        </>
    );
}
