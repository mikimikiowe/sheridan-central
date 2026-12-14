import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import Icon from './Icon.jsx';
import Portal from './Portal.jsx';
import { useNotifications } from '../api/queries.js';
import { markNotificationsRead } from '../api/client.js';
import { useUser } from '../state/UserContext.jsx';
import { relativeTime } from '../lib/format.js';

// The dropdown notifications panel (no animation, decided in round 3). Everything in it comes from /api/me/notifications.
export default function NotificationsPanel({ onClose }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { userId } = useUser();
    const { data, error } = useNotifications();

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    const go = (path) => { onClose(); navigate(path); };

    const markAll = async () => {
        // the dot disappears right away
        queryClient.setQueryData(['notifications', userId], (d) => d && { ...d, unread_count: 0, items: d.items.map(i => ({ ...i, unread: false })) });
        try { await markNotificationsRead(); } catch { /* the dots will correct themselves on the next refresh */ }
        // refresh only after the server has saved it, or the refresh would bring the dot back
        queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
    };

    function Row({ item }) {
        const reminder = item.type === 'reminder';
        const fresh = item.type === 'new_event';
        const plain = reminder || fresh; // no person behind it: show a calendar icon
        return (
            <button className={`notif-row${item.unread ? ' unread' : ''}`} type="button"
                onClick={() => go(`/event/${encodeURIComponent(item.event_id)}${plain ? '' : '/discussion'}`)}>
                {plain
                    ? <span className="avatar big cal"><Icon name="calendar" /></span>
                    : <span className="avatar big" style={{ background: item.actor.avatar_color }}>{item.actor.initials}</span>}
                <span className="notif-text">
                    <span className="notif-line">
                        {reminder ? <><strong>{item.event_title}</strong>{` ${item.when}`}</>
                            : fresh ? <><strong>{item.group}</strong>{` posted ${item.event_title}`}</>
                            : <><strong>{item.actor.name}</strong>{item.type === 'reply' ? ' replied to your comment' : ` commented in ${item.event_title}`}</>}
                    </span>
                    <span className="notif-sub">{reminder ? 'Reminder' : fresh ? `New event · ${relativeTime(item.created_at)}` : relativeTime(item.created_at)}</span>
                </span>
                {item.unread && <span className="unread-dot" aria-label="Unread" />}
            </button>
        );
    }

    const body = error && !data ? <div className="notif-empty">{error.message}</div>
        : !data ? <div className="notif-empty">Loading…</div>
        : !data.enabled ? <div className="notif-empty">Notifications are turned off. You can turn them on in Profile.</div>
        : data.items.length === 0 ? <div className="notif-empty">You're all caught up.</div>
        : data.items.map(item => <Row key={item.id ?? `${item.type}-${item.event_id}-${item.created_at}`} item={item} />);

    return (
        <Portal>
            <div className="notif-scrim" onClick={onClose} />
            <section className="notif-panel" role="dialog" aria-label="Notifications">
                <header className="notif-head">
                    <h2>Notifications</h2>
                    {data?.items?.some(i => i.unread) && <button className="link-btn" type="button" onClick={markAll}>Mark all read</button>}
                </header>
                <div className="notif-list">{body}</div>
                <button className="notif-foot" type="button" onClick={() => go('/activity')}>View my activity</button>
            </section>
        </Portal>
    );
}
