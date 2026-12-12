import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import PageHeader from './PageHeader.jsx';
import { useMe } from '../api/queries.js';
import { patchMe } from '../api/client.js';
import { useUser } from '../state/UserContext.jsx';

const CAMPUSES = ['Trafalgar', 'HMC', 'Davis'];

// Only with real sign-in. Sits around the screens and handles the first-time cases:
//   - the server says this account may not use the app (not a verified Sheridan email): a message and Sign out
//   - a brand new account with no campus yet: a short "Finish your profile" form
export default function ProfileGate({ children }) {
    const { userId, authMode } = useUser();
    return authMode && userId ? <Gate userId={userId}>{children}</Gate> : children; // demo sign-in: nothing to check
}

function Gate({ userId, children }) {
    const { signOut } = useUser();
    const { data: me, error, isPending } = useMe();

    if (error?.status === 403) {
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
    // Don't show the screen underneath for a moment and then swap it for the form: wait until we know which one
    if (isPending) return <div className="message">Loading…</div>;
    if (me && !me.campus) return <FinishProfile me={me} userId={userId} />;
    return children;
}

function FinishProfile({ me, userId }) {
    const queryClient = useQueryClient();
    const [name, setName] = useState(me.name === 'New student' ? '' : me.name);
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
                <div className="welcome">
                    <h2 className="welcome-title">Welcome to Sheridan Central</h2>
                    <p>Signed in as <strong>{me.email}</strong>. Tell us a little about you. Your name shows on comments (you can switch to Anonymous in Settings later).</p>
                </div>
                <div className="card form-card">
                    <label className="form-field"><span className="form-label">Name</span>
                        <input className="field" value={name} maxLength={40} required autoComplete="name" onChange={(e) => setName(e.target.value)} />
                    </label>
                    <label className="form-field"><span className="form-label">Program</span>
                        <input className="field" value={program} maxLength={60} placeholder="e.g. Interaction Design" onChange={(e) => setProgram(e.target.value)} />
                    </label>
                    <label className="form-field"><span className="form-label">Year</span>
                        <input className="field" value={year} maxLength={30} placeholder="e.g. 2nd year" onChange={(e) => setYear(e.target.value)} />
                    </label>
                    <label className="form-field"><span className="form-label">Campus</span>
                        <select className="field select" value={campus} required onChange={(e) => setCampus(e.target.value)}>
                            <option value="" disabled>Choose your campus</option>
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
