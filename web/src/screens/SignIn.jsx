import { useNavigate } from 'react-router';
import PageHeader from '../components/PageHeader.jsx';
import { useUsers } from '../api/queries.js';
import { useUser } from '../state/UserContext.jsx';

// Demo sign-in: pick a sample student. (This is NOT real security: anyone could pick anyone.)
export default function SignIn() {
    const { signIn } = useUser();
    const navigate = useNavigate();
    const { data: users, error, isPending, refetch } = useUsers();

    return (
        <>
            <PageHeader title="Sheridan Central" />
            <div className="settings">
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
            </div>
        </>
    );
}
