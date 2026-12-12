import { Link, Outlet, useNavigate, useParams } from 'react-router';
import Icon from '../components/Icon.jsx';
import Poster from '../components/Poster.jsx';
import SaveToggle from '../components/SaveToggle.jsx';
import AvatarStack from '../components/AvatarStack.jsx';
import { useEvent } from '../api/queries.js';
import { useGoBack } from '../hooks/useGoBack.js';
import { useScrollRestore } from '../hooks/useScrollRestore.js';
import { useRegistered } from '../hooks/useLocalStorage.js';
import { nav } from '../state/nav.js';
import { dateText, timeText, whereText, priceText, isFree, isPast, relativeTime } from '../lib/format.js';

// The discussion sheet is a nested route (/event/:id/discussion), so this page stays mounted behind it.
export default function Detail() {
    const { id } = useParams();
    const { data: event, error, isPending } = useEvent(id);
    const navigate = useNavigate();
    const goBack = useGoBack();
    const registered = useRegistered();
    useScrollRestore(Boolean(event));

    if (isPending) return <div className="message">Loading…</div>;
    if (error) {
        return (
            <div className="message">
                <h2>Couldn't open this event</h2><p>{error.message}</p>
                <Link className="btn primary" to="/events">Back to events</Link>
            </div>
        );
    }

    const past = isPast(event);
    const where = whereText(event), time = timeText(event), price = priceText(event);
    const isRegistered = registered.has(event.id);
    const openDiscussion = () => navigate(`/event/${encodeURIComponent(event.id)}/discussion`);
    const paragraphs = (event.description || event.excerpt || '').split(/\n{1,}/).map(p => p.trim()).filter(Boolean);

    const toggleRegister = () => {
        if (!isRegistered && event.url) window.open(event.url, '_blank', 'noopener');
        registered.set(event.id, !isRegistered);
    };

    return (
        <>
            <div className="hero">
                <Poster event={event} />
                <div className="hero-actions">
                    {/* Back = the page you were on before */}
                    <button className="round-btn" type="button" aria-label="Back" onClick={() => goBack(nav.lastList || '/events')}><Icon name="back" /></button>
                    <div className="right">
                        {/* Jump straight to the discussion without scrolling to the bottom of the page */}
                        <button className="round-btn chat-btn" type="button" onClick={openDiscussion}
                            aria-label={event.commentCount ? `Open discussion, ${event.commentCount} comments` : 'Open discussion'}>
                            <Icon name="message" />
                            {event.commentCount > 0 && <span className="count-badge">{event.commentCount > 99 ? '99+' : event.commentCount}</span>}
                        </button>
                        <SaveToggle event={event} large />
                    </div>
                </div>
            </div>

            <div className="sheet-body">
                <div className="eyebrow">{event.source_name}{isFree(event) && <span className="tag-free">Free</span>}</div>
                <h1 className="detail-title">{event.title}</h1>
                <dl className="info">
                    <dt>Date</dt><dd>{dateText(event)}</dd>
                    {time && <><dt>Time</dt><dd>{time}</dd></>}
                    {where && <><dt>Where</dt><dd>{where}</dd></>}
                    {price && <><dt>Price</dt><dd>{price}</dd></>}
                </dl>
                <div className="description">{paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>
                <button className="discussion-card" type="button" onClick={openDiscussion}>
                    <div>
                        <h3>Open discussion</h3>
                        <div className="sub">
                            {event.commentCount
                                ? `${event.commentCount} comment${event.commentCount === 1 ? '' : 's'} · latest ${relativeTime(event.latestCommentAt)}`
                                : 'No comments yet. Start the conversation.'}
                        </div>
                        <AvatarStack event={event} />
                    </div>
                    <span className="chat"><Icon name="message" /></span>
                </button>
            </div>

            <div className="action-bar">
                {/* Long organization names would be cramped, so they get a shorter label */}
                {event.url && (
                    <a className="btn outline" href={event.url} target="_blank" rel="noopener">
                        <span className="btn-label">{event.source_name.length > 10 ? 'View event page' : `View on ${event.source_name}`}</span>
                        <Icon name="external" />
                    </a>
                )}
                <button className="btn primary" type="button" disabled={past} onClick={toggleRegister}>
                    {past ? 'Event ended' : isRegistered ? <><Icon name="check" />Registered</> : 'Register'}
                </button>
            </div>

            <Outlet context={{ event }} />
        </>
    );
}
