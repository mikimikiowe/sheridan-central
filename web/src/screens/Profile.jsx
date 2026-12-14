import PushRow from '../components/PushRow.jsx';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Switch from '../components/Switch.jsx';
import { useToast } from '../components/Toast.jsx';
import { useMe } from '../api/queries.js';
import { patchMe } from '../api/client.js';
import { useUser } from '../state/UserContext.jsx';
import { useScrollRestore } from '../hooks/useScrollRestore.js';

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

export default function Profile() {
    const { userId, signOut, authMode } = useUser();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const showToast = useToast();
    const { data: me, error, isPending, refetch } = useMe();
    useScrollRestore(Boolean(me));

    if (isPending) return <><PageHeader title="Profile" /><div className="message">Loading…</div></>;
    if (error) {
        return (
            <>
                <PageHeader title="Profile" />
                <div className="message">
                    <h2>Couldn't load your profile</h2><p>{error.message}</p>
                    <button className="btn primary" type="button" onClick={() => refetch()}>Retry</button>
                </div>
            </>
        );
    }

    const stat = (number, label, to) => {
        const body = <><strong>{number}</strong><span>{label}</span></>;
        return to ? <Link className="stat" to={to}>{body}</Link> : <div className="stat">{body}</div>;
    };

    const setNotifications = async (on) => {
        try {
            const updated = await patchMe({ notifications_enabled: on });
            queryClient.setQueryData(['me', userId], (d) => d && { ...d, ...updated, notifications_enabled: on });
            queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
        } catch (e) { showToast("Couldn't save that. Try again."); throw e; }
    };

    return (
        <>
            <PageHeader title="Profile" />
            <div className="profile">
                <div className="big-avatar" style={{ background: me.avatar_color }}>{me.initials}</div>
                <h2 className="profile-name">{me.name}</h2>
                <p className="profile-sub">{[cap(me.role), me.program, me.campus].filter(Boolean).join(' · ')}</p>
                <div className="card stats">
                    {stat(me.stats.followers, 'Followers')}
                    {stat(me.stats.following, 'Following')}
                    {stat(me.stats.subscribed, 'Subscribed', '/profile/subscribed')}
                </div>
                <div className="card list-card">
                    <div className="row">
                        <Icon name="bell" /><span className="row-label">Notifications</span>
                        <Switch label="Notifications" value={me.notifications_enabled} onChange={setNotifications} />
                    </div>
                    <PushRow />
                    <Link className="row" to="/profile/settings"><Icon name="lock" /><span className="row-label">Account settings</span><Icon name="next" /></Link>
                </div>
                <button className="signout" type="button" onClick={async () => { await signOut(); navigate('/events'); }}>
                    <Icon name="logout" />Sign out
                </button>
                {!authMode && <p className="fineprint">Demo sign-in: this picks a sample student and is not real security.</p>}
            </div>
        </>
    );
}
