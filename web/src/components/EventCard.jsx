import { useNavigate } from 'react-router';
import Icon from './Icon.jsx';
import Poster from './Poster.jsx';
import SaveToggle from './SaveToggle.jsx';
import AvatarStack from './AvatarStack.jsx';
import { badgeDate, whenLine, whereText } from '../lib/format.js';

// With onRemove ("saved" mode): the bookmark becomes an X (remove) button and finished events get an "Ended" badge.
export default function EventCard({ event, onRemove }) {
    const navigate = useNavigate();
    const { month, day } = badgeDate(event);
    const where = whereText(event);
    const open = () => navigate(`/event/${encodeURIComponent(event.id)}`);

    return (
        <article className={`card${event.isPast ? ' past' : ''}`} onClick={open}>
            <Poster event={event}>
                <div className="date-badge"><span className="m">{month}</span><span className="d">{day}</span></div>
                {event.isPast && <span className="ended-badge">Ended</span>}
                {onRemove ? (
                    <button className="save-toggle remove" type="button" aria-label={`Remove ${event.title} from saved`}
                        onClick={(e) => { e.stopPropagation(); onRemove(event); }}><Icon name="x" /></button>
                ) : <SaveToggle event={event} />}
            </Poster>
            <div className="card-body">
                <div className="eyebrow">{event.source_name}</div>
                <h2 className="card-title">{event.title}</h2>
                <div className="meta-row"><Icon name="calendar" />{whenLine(event)}</div>
                {where && <div className="meta-row"><Icon name="pin" />{where}</div>}
                <div className="card-foot">
                    <AvatarStack event={event} />
                    <span className="count">
                        {event.commentCount ? `${event.commentCount} comment${event.commentCount === 1 ? '' : 's'}` : 'No comments yet'}
                    </span>
                    <button className="btn primary small" type="button" onClick={(e) => { e.stopPropagation(); open(); }}>Details</button>
                </div>
            </div>
        </article>
    );
}
