import { Link } from 'react-router';
import PageHeader from '../components/PageHeader.jsx';
import BellButton from '../components/BellButton.jsx';
import AvatarStack from '../components/AvatarStack.jsx';
import { useActivity } from '../api/queries.js';
import { useScrollRestore } from '../hooks/useScrollRestore.js';
import { relativeTime } from '../lib/format.js';

// "LATEST · M. OLARTE REPLIED · 2H AGO"
function latestLabel(latest) {
    const who = latest.verb === 'you' ? 'YOU' : `${latest.author.name.toUpperCase()} ${latest.verb === 'replied' ? 'REPLIED' : 'COMMENTED'}`;
    return `LATEST · ${who} · ${relativeTime(latest.created_at).toUpperCase()}`;
}

export default function Activity() {
    const { data, error, isPending, refetch } = useActivity();
    useScrollRestore(Boolean(data));
    const id = (item) => encodeURIComponent(item.event.id);

    return (
        <>
            <PageHeader title="My Activity" right={<BellButton />} />
            <div className="cards">
                {isPending ? <div className="skeleton card-sk short" />
                    : error ? (
                        <div className="message">
                            <h2>Couldn't load your activity</h2><p>{error.message}</p>
                            <button className="btn primary" type="button" onClick={() => refetch()}>Retry</button>
                        </div>
                    ) : data.items.length === 0 ? (
                        <div className="message">
                            <h2>No discussions yet</h2>
                            <p>Comment on an event and your conversations will show up here.</p>
                            <Link className="btn primary" to="/events">Browse events</Link>
                        </div>
                    ) : data.items.map(item => (
                        <article className="card activity-card" key={item.event.id}>
                            <div className="activity-top">
                                <h2 className="activity-title">{item.event.title}</h2>
                                {item.hasNewReply && <span className="pill-new">{`${item.newReplies} new repl${item.newReplies === 1 ? 'y' : 'ies'}`}</span>}
                            </div>
                            <div className="activity-meta">
                                <AvatarStack event={item.event} />
                                <span className="count">{`${item.commentCount} comment${item.commentCount === 1 ? '' : 's'}`}</span>
                            </div>
                            <div className="latest">
                                <div className="latest-label">{latestLabel(item.latest)}</div>
                                <p>{item.latest.comment_text}</p>
                            </div>
                            <div className="activity-actions">
                                <Link className="btn outline small" to={`/event/${id(item)}`}>Event details</Link>
                                <Link className="btn primary small" to={`/event/${id(item)}/discussion`}>Open</Link>
                            </div>
                        </article>
                    ))}
            </div>
        </>
    );
}
