import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import PageHeader from './PageHeader.jsx';
import { useMe } from '../api/queries.js';
import { patchMe } from '../api/client.js';
import { useUser } from '../state/UserContext.jsx';

const CAMPUSES = ['Trafalgar', 'HMC', 'Davis'];

// Only with real sign-in. Handles the first-time cases:
//   - the server says this account may not use the app (not a verified Sheridan email): a message and Sign out
//   - a brand new account with no campus yet: a short "Finish your profile" form
// `only` says which of the two this wrapper handles, so a new account can still BROWSE:
//   only="access"   around the whole app: only the "this account can't use Sheridan Central" message
//   only="profile"  around the screens that need a profile (Saved, Activity, Profile, posting a comment): only the form
//   (no `only`: both, in one wrapper)
export default function ProfileGate({ children, only }) {
    const { userId, authMode } = useUser();
    return authMode && userId ? <Gate userId={userId} only={only}>{children}</Gate> : children; // demo sign-in: nothing to check
}

function Gate({ userId, children, only }) {
    const { signOut } = useUser();
    const { data: me, error, isPending } = useMe();

    if (error?.status === 403 && only !== 'profile') {
        return (
            <>
                <PageHeader title="Sheridan Central" />
                <div className="message">
                    <h2>This account can't use Sheridan Central</h2>
                    <p>{error.message}</p>
                    <button className="btn primary" type="button" onClick={() => signOut()}>Sign out</button>
                </div>
            </>
        );
    }
    if (only === 'access') return children; // browsing is fine; only a refused account is stopped (above)
    // Don't show the screen underneath for a moment and then swap it for the form: wait until we know which one
    if (isPending) return <div className="message">Loading…</div>;
    if (me && !me.campus) return <FinishProfile me={me} userId={userId} />;
    return children;
}

function FinishProfile({ me, userId }) {
    const queryClient = useQueryClient();
    const [name, setName] = useState(me.name === 'New student' || me.name.includes('@') ? '' : me.name);
    const [program, setProgram] = useState(me.program || '');
    const [year, setYear] = useState(me.year || '');
    const [campus, setCampus] = useState('');
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');

    async function submit(e) {
        e.preventDefault();
        setBusy(true); setProblem('');
        try {
            const updated = await patchMe({ name: name.trim(), program: program.trim(), year: year.trim(), campus });
            queryClient.setQueryData(['me', userId], (d) => ({ ...d, ...updated }));
        } catch (err) {
            setProblem(err.message);
            setBusy(false);
        }
    }

    return (
        <>
            <PageHeader title="Finish your profile" />
            <form className="settings" onSubmit={submit}>
                <p className="fineprint left">Signed in as <strong>{me.email}</strong>. Your name shows on comments (you can switch to Anonymous in Settings later).</p>
                <h3 className="group-title">About you</h3>
                <div className="card list-card">
                    <label className="row"><span className="row-label">Name</span>
                        <input className="row-input" value={name} maxLength={40} required placeholder="Your name" autoComplete="name" onChange={(e) => setName(e.target.value)} />
                    </label>
                    <label className="row"><span className="row-label">Program</span>
                        <input className="row-input" value={program} maxLength={60} placeholder="e.g. Interaction Design" onChange={(e) => setProgram(e.target.value)} />
                    </label>
                    <label className="row"><span className="row-label">Year</span>
                        <input className="row-input" value={year} maxLength={30} placeholder="e.g. 2nd year" onChange={(e) => setYear(e.target.value)} />
                    </label>
                    <label className="row"><span className="row-label">Campus</span>
                        <select className="row-input" value={campus} required onChange={(e) => setCampus(e.target.value)}>
                            <option value="" disabled>Choose…</option>
                            {CAMPUSES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </label>
                </div>
                {problem && <p className="fineprint left" role="alert">{problem}</p>}
                <button className="btn primary full" type="submit" disabled={busy || !name.trim() || !campus}>{busy ? 'Saving…' : 'Continue'}</button>
            </form>
        </>
    );
}
