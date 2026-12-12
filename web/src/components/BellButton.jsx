import { useCallback, useState } from 'react';
import Icon from './Icon.jsx';
import NotificationsPanel from './NotificationsPanel.jsx';
import { useNotifications } from '../api/queries.js';
import { useUser } from '../state/UserContext.jsx';

// Bell button with a pink dot when there are unread notifications. Opens the notifications panel.
export default function BellButton() {
    const { userId } = useUser();
    const [open, setOpen] = useState(false);
    const { data } = useNotifications();
    const close = useCallback(() => setOpen(false), []);
    if (!userId) return null; // notifications are for signed-in people
    return (
        <>
            <button className="round-btn bell" type="button" aria-label="Notifications" onClick={() => setOpen(true)}>
                <Icon name="bell" />
                <span className="bell-dot" hidden={!(data?.unread_count > 0)} />
            </button>
            {open && <NotificationsPanel onClose={close} />}
        </>
    );
}
