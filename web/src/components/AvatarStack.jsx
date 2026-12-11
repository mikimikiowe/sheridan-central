// Overlapping initials circles, plus "+N" for the other people who commented.
export default function AvatarStack({ event }) {
    const shown = event.commenters || [];
    const extra = (event.commenterCount || 0) - shown.length;
    return (
        <div className="avatars" aria-hidden="true">
            {shown.map((u, i) => <span key={i} className="avatar" style={{ background: u.avatar_color }}>{u.initials}</span>)}
            {extra > 0 && <span className="avatar more">{`+${extra}`}</span>}
        </div>
    );
}
