import { useNavigate } from 'react-router';
import PageHeader from '../components/PageHeader.jsx';
import { useUsers } from '../api/queries.js';
import { useUser } from '../state/UserContext.jsx';
import { demoPickerEnabled } from '../state/auth.js';

// Sign-in. With Auth0 on: "Sign in" and "Create account" buttons (Auth0's own page handles the password).
// The demo picker (pick a sample student, NOT real security) shows when Auth0 is off, or for local work with VITE_DEMO_AUTH=1.
// `what` is what the person was trying to do ("save events"), when they got here from a locked screen.
export default function SignIn({ what, title = 'Sheridan Central' }) {
    const { signIn, authMode, login } = useUser();
    const navigate = useNavigate();
    const showPicker = demoPickerEnabled();
    const { data: users, error, isPending, refetch } = useUsers({ enabled: showPicker });

    return (
        <>
            <PageHeader title={title} />
            <div className="settings">
                {authMode && (
                    <div className="message">
                        <h2>{what ? `Sign in to ${what}` : 'Sign in'}</h2>
                        <p>Use your @sheridancollege.ca email. You can still browse events without an account.</p>
                        <button className="btn primary" type="button" onClick={() => login()}>Sign in</button>
                        <button className="btn" type="button" onClick={() => login({ signup: true })}>Create account</button>
                    </div>
                )}
                {showPicker && <>
                <h2 className="signin-title">Choose a demo student</h2>
                <p className="fineprint left">This is a demo sign-in for testing comments. It is not real security.</p>
                <div className="card list-card">
                    {isPending ? <div className="message">Loading…</div>
                        : error ? (
                            <div className="message">
                                <p>{error.message}</p>
                                <button className="btn primary" type="button" onClick={() => refetch()}>Retry</button>
                            </div>
                        ) : users.map(u => (
                            <button key={u.user_id} className="row source-row" type="button"
                                onClick={() => { signIn(u.user_id); navigate('/events'); }}>
                                <span className="avatar big" style={{ background: u.avatar_color }}>{u.initials}</span>
                                <span className="row-text">
                                    <span className="row-label">{u.name}</span>
                                    <span className="row-sub">{[u.role === 'organizer' ? 'Organizer' : 'Student', u.program].filter(Boolean).join(' · ')}</span>
                                </span>
                            </button>
                        ))}
                </div>
                </>}
            </div>
        </>
    );
}
