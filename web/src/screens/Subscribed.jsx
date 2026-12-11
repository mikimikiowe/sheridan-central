import { useQueryClient } from '@tanstack/react-query';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { useToast } from '../components/Toast.jsx';
import { useSubscriptions } from '../api/queries.js';
import { subscribe, unsubscribe } from '../api/client.js';
import { useUser } from '../state/UserContext.jsx';
import { useScrollRestore } from '../hooks/useScrollRestore.js';

const initialsOfName = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

export default function Subscribed() {
    const { userId } = useUser();
    const queryClient = useQueryClient();
    const showToast = useToast();
    const { data: sources, error, isPending, refetch } = useSubscriptions();
    useScrollRestore(Boolean(sources));
    const key = ['subscriptions', userId];

    const flip = (source, subscribed) => queryClient.setQueryData(key, (list) => list && list.map(s => s.source === source ? { ...s, subscribed } : s));
    const toggle = async (s) => {
        const wanted = !s.subscribed;
        flip(s.source, wanted);
        try { await (wanted ? subscribe(s.source) : unsubscribe(s.source)); }
        catch { flip(s.source, !wanted); showToast("Couldn't update that. Try again."); }
    };

    return (
        <>
            <PageHeader title="Subscribed" back="/profile" />
            <div className="settings">
                <div className="card list-card sources">
                    {isPending ? <div className="message">Loading…</div>
                        : error ? (
                            <div className="message">
                                <h2>Couldn't load sources</h2><p>{error.message}</p>
                                <button className="btn primary" type="button" onClick={() => refetch()}>Retry</button>
                            </div>
                        ) : sources.map(s => (
                            <div className="row source-row" key={s.source}>
                                <span className="avatar big" style={{ background: s.color }}>{initialsOfName(s.name)}</span>
                                <span className="row-text">
                                    <span className="row-label">{s.name}</span>
                                    <span className="row-sub">{`${s.blurb ? s.blurb + ' · ' : ''}${s.upcoming} upcoming`}</span>
                                </span>
                                <button className="bell-toggle" type="button" aria-pressed={s.subscribed}
                                    aria-label={`${s.subscribed ? 'Unsubscribe from' : 'Subscribe to'} ${s.name}`} onClick={() => toggle(s)}>
                                    <Icon name="bell" />
                                </button>
                            </div>
                        ))}
                </div>
            </div>
        </>
    );
}
