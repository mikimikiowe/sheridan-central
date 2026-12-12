import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Switch from '../components/Switch.jsx';
import { useToast } from '../components/Toast.jsx';
import { useMe } from '../api/queries.js';
import { patchMe } from '../api/client.js';
import { useUser } from '../state/UserContext.jsx';
import { useScrollRestore } from '../hooks/useScrollRestore.js';

const CAMPUSES = ['Trafalgar', 'HMC', 'Davis'];

export default function Settings() {
    const { userId } = useUser();
    const queryClient = useQueryClient();
    const showToast = useToast();
    const { data: me, error, isPending, refetch } = useMe();
    const [editingKey, setEditingKey] = useState(null);
    useScrollRestore(Boolean(me));

    const header = <PageHeader title="Account settings" back="/profile" />;
    if (isPending) return <>{header}<div className="message">Loading…</div></>;
    if (error) {
        return (
            <>{header}
                <div className="message">
                    <h2>Couldn't load settings</h2><p>{error.message}</p>
                    <button className="btn primary" type="button" onClick={() => refetch()}>Retry</button>
                </div>
            </>
        );
    }

    const update = async (changes) => {
        const updated = await patchMe(changes);
        queryClient.setQueryData(['me', userId], (d) => ({ ...d, ...updated }));
    };
    const unavailable = (what) => () => showToast(`${what} isn't available in the demo.`);

    // A row you can tap to change. It opens into a small editor with Save and Cancel.
    const editable = (label, key, opts) => editingKey !== key
        ? (
            <button className="row" type="button" onClick={() => setEditingKey(key)}>
                <span className="row-label">{label}</span><span className="row-value">{me[key] || 'Not set'}</span><Icon name="next" />
            </button>
        )
        : <EditRow key={key} label={label} field={key} me={me} {...opts}
            onCancel={() => setEditingKey(null)}
            onSave={async (value) => {
                if (key === 'name' && !value) return showToast('Please enter a name.');
                try { await update({ [key]: value }); setEditingKey(null); showToast('Saved'); } catch (e) { showToast(e.message); }
            }} />;

    return (
        <>
            {header}
            <div className="settings">
                <h3 className="group-title">Profile</h3>
                <div className="card list-card">
                    {editable('Name', 'name', { max: 40 })}
                    {editable('Program', 'program', { max: 60 })}
                    {editable('Year', 'year', { max: 30 })}
                    {editable('Home campus', 'campus', { choices: CAMPUSES })}
                </div>
                <h3 className="group-title">Account</h3>
                <div className="card list-card">
                    <div className="row"><span className="row-label">Student email</span><span className="row-value">{me.email}</span></div>
                    <button className="row" type="button" onClick={unavailable('Changing your password')}>
                        <span className="row-label">Password</span><span className="row-value">Change</span><Icon name="next" />
                    </button>
                </div>
                <h3 className="group-title">Privacy</h3>
                <div className="card list-card">
                    <div className="row">
                        <span className="row-label">Show my name on comments</span>
                        <Switch label="Show my name on comments" value={me.show_name_on_comments !== false}
                            onChange={async (on) => {
                                try { await update({ show_name_on_comments: on }); }
                                catch (e) { showToast("Couldn't save that. Try again."); throw e; }
                            }} />
                    </div>
                    <button className="row" type="button" onClick={unavailable('This setting')}>
                        <span className="row-label">Who can follow me</span><span className="row-value">Everyone</span><Icon name="next" />
                    </button>
                </div>
            </div>
        </>
    );
}

function EditRow({ label, field, me, choices, max, onSave, onCancel }) {
    const ref = useRef(null);
    const [value, setValue] = useState(me[field] || (choices ? choices[0] : ''));
    useEffect(() => { ref.current?.focus(); }, []);
    const onKeyDown = (e) => { if (e.key === 'Enter') onSave(value.trim()); if (e.key === 'Escape') onCancel(); };
    return (
        <div className="row editing">
            <span className="row-label">{label}</span>
            {choices
                ? <select className="field" aria-label={label} ref={ref} value={value} onChange={e => setValue(e.target.value)} onKeyDown={onKeyDown}>
                    {choices.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                : <input className="field" type="text" maxLength={max} aria-label={label} ref={ref} value={value} onChange={e => setValue(e.target.value)} onKeyDown={onKeyDown} />}
            <div className="edit-actions">
                <button className="btn outline small" type="button" onClick={onCancel}>Cancel</button>
                <button className="btn primary small" type="button" onClick={() => onSave(value.trim())}>Save</button>
            </div>
        </div>
    );
}
