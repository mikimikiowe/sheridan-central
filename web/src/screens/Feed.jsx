import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import BellButton from '../components/BellButton.jsx';
import EventCard from '../components/EventCard.jsx';
import { useEvents } from '../api/queries.js';
import { useScrollRestore } from '../hooks/useScrollRestore.js';
import { isThisWeek } from '../lib/format.js';
import { activeCount, clearFilters, toggleIn, toggleWeek, useFilters } from '../state/filters.js';

const CAMPUSES = ['Trafalgar', 'HMC', 'Davis'];
const TIMES = ['Morning', 'Afternoon', 'Evening'];

function matches(f, e) {
    if (f.campus.length && !f.campus.includes(e.campus)) return false;
    if (f.org.length && !f.org.includes(e.source_name)) return false;
    if (f.time.length && !f.time.includes(e.time_of_day)) return false;
    if (f.week && !isThisWeek(e)) return false;
    return true;
}

export default function Feed() {
    const filters = useFilters();
    const { data, error, isPending, refetch } = useEvents();
    const [open, setOpen] = useState(false);
    const wrapRef = useRef(null);
    const events = data?.events;
    const shown = events ? events.filter(e => matches(filters, e)) : [];
    const n = activeCount(filters);
    // The organizations are whatever sources the real events come from (SSU, Sheridan Clubs, EDGE, ...)
    const organizations = events ? [...new Set(events.map(e => e.source_name))].sort() : [];

    useScrollRestore(Boolean(events), true); // back to where you were

    // Tapping outside the panel, or pressing Esc, closes it
    useEffect(() => {
        if (!open) return;
        const onClick = (e) => { if (!e.composedPath().includes(wrapRef.current)) setOpen(false); };
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('click', onClick);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
    }, [open]);

    const chips = [
        ...filters.campus.map(v => [v, () => toggleIn('campus', v)]),
        ...filters.org.map(v => [v, () => toggleIn('org', v)]),
        ...filters.time.map(v => [v, () => toggleIn('time', v)]),
        ...(filters.week ? [['This week', toggleWeek]] : []),
    ];

    const group = (title, options, isOn, flip) => (
        <fieldset className="filter-group">
            <legend>{title}</legend>
            <div className="opts">
                {options.map(o => (
                    <button key={o} className={`opt${isOn(o) ? ' on' : ''}`} type="button" aria-pressed={isOn(o)} onClick={flip(o)}>{o}</button>
                ))}
            </div>
        </fieldset>
    );

    const wrap = (
        <div className="filter-wrap" ref={wrapRef}>
            <div className="filter-bar">
                <button className="chip summary" type="button" aria-expanded={open} aria-controls="filter-panel" onClick={() => setOpen(o => !o)}>
                    <Icon name="filters" />{`Filters (${n})`}<Icon name="chevron" />
                </button>
                {chips.map(([label, remove]) => (
                    <button key={label} className="chip on" type="button" aria-label={`Remove filter ${label}`} onClick={remove}>
                        {label}<Icon name="x" />
                    </button>
                ))}
            </div>
            <div className="filter-host">
                {open && (
                    <div className="filter-panel" id="filter-panel">
                        {group('Campus', CAMPUSES, o => filters.campus.includes(o), o => () => toggleIn('campus', o))}
                        {group('Organization', organizations, o => filters.org.includes(o), o => () => toggleIn('org', o))}
                        {group('Time of day', TIMES, o => filters.time.includes(o), o => () => toggleIn('time', o))}
                        {group('When', ['This week'], () => filters.week, () => toggleWeek)}
                        <div className="filter-actions">
                            <button className="btn outline small" type="button" disabled={n === 0} onClick={clearFilters}>Clear all</button>
                            <button className="btn primary small" type="button" onClick={() => setOpen(false)}>Done</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <>
            <PageHeader title="Sheridan Central" right={<BellButton />} below={wrap} />
            <div className="count-line">
                {isPending ? 'Loading events…' : error ? '' : `Showing ${shown.length} event${shown.length === 1 ? '' : 's'}`}
            </div>
            <div className="cards">
                {isPending ? <><div className="skeleton card-sk" /><div className="skeleton card-sk" /></>
                    : error ? (
                        <div className="message">
                            <h2>Couldn't load events</h2><p>{error.message}</p>
                            <button className="btn primary" type="button" onClick={() => refetch()}>Retry</button>
                        </div>
                    ) : shown.length ? shown.map(e => <EventCard key={e.id} event={e} />)
                    : <div className="message"><h2>No events match</h2><p>Try removing a filter.</p></div>}
            </div>
        </>
    );
}
