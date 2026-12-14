// The discussion bottom sheet: Read, Create, Update and Delete comments on one event.
// It is a nested route of the event page, so the event page stays visible behind it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import Icon from '../components/Icon.jsx';
import Portal from '../components/Portal.jsx';
import { useToast } from '../components/Toast.jsx';
import { useConfirmDelete } from '../components/ConfirmDialog.jsx';
import { useComments, useMe } from '../api/queries.js';
import { postComment, patchComment, deleteComment, markSeen } from '../api/client.js';
import { useCanGoBack } from '../hooks/useGoBack.js';
import { useUser } from '../state/UserContext.jsx';
import { nav } from '../state/nav.js';
import { relativeTime, dateText } from '../lib/format.js';

const MAX = 500;

// Wait for the signed-in student's profile first (the composer says "Posting as ..."), like the old app did.
export default function DiscussionSheet() {
    const { event } = useOutletContext();
    const { userId } = useUser();
    const { isPending } = useMe();
    return userId && isPending ? null : <Sheet event={event} />; // signed-out readers have no profile to wait for
}

function Sheet({ event }) {
    const navigate = useNavigate();
    const canGoBack = useCanGoBack();
    const queryClient = useQueryClient();
    const showToast = useToast();
    const confirmDelete = useConfirmDelete();
    const { userId, login } = useUser();
    const { data: meData } = useMe();
    const me = meData || { name: 'You', initials: 'ME', avatar_color: '#0E7FA0' };

    const commentsQuery = useComments(event.id);
    const { data, error, isPending, hasNextPage, fetchNextPage } = commentsQuery;
    const status = isPending ? 'loading' : error && !data ? 'error' : 'ready';
    // pages are newest-first; the sheet shows oldest first
    const comments = data ? [...data.pages].reverse().flatMap(p => p.comments) : [];
    const total = data ? data.pages[0].total : 0;

    const [text, setText] = useState('');
    const [focused, setFocused] = useState(false);
    const [editing, setEditing] = useState(null);   // the comment being edited
    const [replyTo, setReplyTo] = useState(null);   // the comment being replied to
    const [menuFor, setMenuFor] = useState(null);   // comment id whose "..." menu is open
    const [busy, setBusy] = useState(false);

    const sheetRef = useRef(null);
    const listRef = useRef(null);
    const inputRef = useRef(null);
    const keepRef = useRef(null);        // distance from the bottom to keep when earlier comments load
    const scrollToRef = useRef(null);    // id of a comment we just posted, to scroll into view
    const openedRef = useRef(false);
    const seenRef = useRef(false);

    const detailPath = `/event/${encodeURIComponent(event.id)}`;
    const postingAs = me.show_name_on_comments === false ? 'Anonymous' : me.name;
    const close = () => {
        // If we opened the sheet from this event's page, step back to it; otherwise swap this entry for the event page
        if (canGoBack() && nav.cameFrom === detailPath) navigate(-1);
        else navigate(detailPath, { replace: true });
    };

    // ---- the cache holds the pages; these keep it in step with what the student just did ----
    const cacheKey = ['comments', userId, event.id];
    const mapPages = (fn) => queryClient.setQueryData(cacheKey, (d) => d && { ...d, pages: fn(d.pages) });
    const patchOne = (id, fn) => mapPages(pages => pages.map(p => ({ ...p, comments: p.comments.map(c => c.comment_id === id ? fn(c) : c) })));
    const countChanged = () => ['event', 'events', 'activity'].forEach(k =>
        queryClient.invalidateQueries({ queryKey: k === 'event' ? [k, userId, event.id] : [k, userId] }));

    // ---- body scroll lock + focus the sheet itself (not the close button, which would show a focus ring) ----
    useEffect(() => {
        document.body.classList.add('sheet-open');
        sheetRef.current?.focus();
        return () => document.body.classList.remove('sheet-open');
    }, []);

    // ---- open at the newest comments; keep your place when earlier ones load; show a new comment ----
    useLayoutEffect(() => {
        const list = listRef.current;
        if (!list || status === 'loading') return;
        if (!openedRef.current) { openedRef.current = true; list.scrollTop = list.scrollHeight; }
        else if (keepRef.current != null) { list.scrollTop = list.scrollHeight - keepRef.current; keepRef.current = null; }
        if (scrollToRef.current) {
            list.querySelector(`[data-id="${scrollToRef.current}"]`)?.scrollIntoView({ block: 'nearest' });
            scrollToRef.current = null;
        }
    }, [status, comments.length]);

    // ---- opening a thread clears its "new reply" flag (once per opening; it is safe to repeat) ----
    useEffect(() => {
        if (status === 'loading' || seenRef.current) return;
        seenRef.current = true;
        markSeen(event.id).then(() => queryClient.invalidateQueries({ queryKey: ['activity', userId] })).catch(() => {});
    }, [status, event.id, userId, queryClient]);

    // ---- editing: put the old text in the box with the cursor at the end ----
    useEffect(() => {
        if (!editing) return;
        const input = inputRef.current;
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
    }, [editing]);

    // ---- keys: Esc closes the menu, then the sheet. Tab stays inside the sheet. ----
    const latest = useRef();
    latest.current = { menuFor, close };
    useEffect(() => {
        const onKey = (e) => {
            if (document.querySelector('.dialog-scrim')) return; // the dialog handles its own keys
            if (e.key === 'Escape') { latest.current.menuFor ? setMenuFor(null) : latest.current.close(); }
            if (e.key === 'Tab') {
                const sheet = sheetRef.current;
                const focusable = [...sheet.querySelectorAll('button:not([disabled]), input')].filter(el => !el.closest('[hidden]'));
                if (!focusable.length) return;
                const first = focusable[0], last = focusable[focusable.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    // ---- reading ----
    async function loadEarlier() {
        const list = listRef.current;
        keepRef.current = list.scrollHeight - list.scrollTop; // keep what you were reading in place
        const result = await fetchNextPage();
        if (result.isError) { keepRef.current = null; showToast("Couldn't load earlier comments. Try again."); }
    }

    // ---- creating and updating ----
    function startReply(c) { if (!userId) return login(); cancelEdit(); setReplyTo(c); setMenuFor(null); inputRef.current.focus(); }
    function startEdit(c) { setMenuFor(null); setReplyTo(null); setEditing(c); setText(c.comment_text); }
    function cancelEdit() { if (editing) { setEditing(null); setText(''); } }

    async function submit() {
        const value = text.trim();
        if (!value || busy) return;
        // A brand-new real account has no name or campus yet: finish the profile first (it browses fine until now)
        if (meData && !meData.campus) { showToast('Finish your profile first, then you can post.'); navigate('/profile'); return; }
        setBusy(true);
        try {
            if (editing) {
                // Show the new text straight away; put the old text back if the server says no
                const target = editing, before = { ...target };
                patchOne(target.comment_id, c => ({ ...c, comment_text: value, updated_at: new Date().toISOString(), is_edited: true }));
                setEditing(null); setText('');
                try {
                    const saved = await patchComment(target.comment_id, value);
                    patchOne(target.comment_id, c => ({ ...c, ...saved }));
                    showToast('Comment updated');
                } catch (err) {
                    patchOne(target.comment_id, () => before);
                    showToast(err.message || "Couldn't update your comment. Try again.");
                }
            } else {
                const created = await postComment(event.id, value, replyTo?.comment_id);
                mapPages(pages => pages.map((p, i) => ({ ...p, total: p.total + 1, comments: i === 0 ? [...p.comments, created] : p.comments })));
                scrollToRef.current = created.comment_id;
                setText(''); setReplyTo(null);
                showToast('Comment posted');
                countChanged();
            }
        } catch (err) {
            showToast(err.message || "Couldn't post your comment. Try again.");
        } finally {
            setBusy(false);
        }
    }

    // ---- deleting (after "Are you sure?") ----
    async function removeComment(c) {
        setMenuFor(null);
        const confirmed = await confirmDelete({ quote: c.comment_text, eventTitle: event.title });
        if (!confirmed) return;
        const before = queryClient.getQueryData(cacheKey);
        // vanishes straight away
        mapPages(pages => pages.map(p => ({ ...p, total: p.total - 1, comments: p.comments.filter(x => x.comment_id !== c.comment_id) })));
        if (editing?.comment_id === c.comment_id) { setEditing(null); setText(''); }
        try {
            await deleteComment(c.comment_id);
            showToast('Comment deleted');
            countChanged();
        } catch (err) {
            queryClient.setQueryData(cacheKey, before); // put it back
            showToast(err.message || "Couldn't delete the comment. Try again.");
        }
    }

    // ---- drawing ----
    // Top-level comments in time order, each followed by its replies
    const ids = new Set(comments.map(c => c.comment_id));
    const top = comments.filter(c => !c.parent_id || !ids.has(c.parent_id)); // a reply whose parent is gone counts as top-level
    const ordered = top.flatMap(c => [[c, false], ...comments.filter(r => r.parent_id === c.comment_id).map(r => [r, true])]);
    const earlier = total - comments.length;

    const badge = (c) => c.is_mine
        ? <span className="role you">YOU</span>
        : <span className={`role ${c.author.role === 'organizer' ? 'organizer' : 'student'}`}>{c.author.role.toUpperCase()}</span>;

    const typing = text.length > 0 || focused;
    const placeholder = editing ? '' : replyTo ? `Reply to ${replyTo.author.name}…`
        : comments.length === 0 && status === 'ready' ? 'Start the conversation…' : 'Ask a question or add a comment';
    const canSend = !busy && text.trim().length > 0;

    return (
        <Portal>
            <div className="sheet-scrim" onClick={close} />
            <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabIndex={-1} ref={sheetRef}
                onClick={(e) => { if (menuFor && !e.target.closest('.menu, .c-more')) setMenuFor(null); }}>
                <div className="grab" />
                <header className="sheet-head">
                    <div>
                        <h2 id="sheet-title">{`Discussion (${total})`}</h2>
                        <p className="sub">{`${event.title} · ${dateText(event)}`}</p>
                    </div>
                    <button className="round-btn small" type="button" aria-label="Close discussion" onClick={close}><Icon name="x" /></button>
                </header>

                <div className="sheet-list" ref={listRef}>
                    {status === 'loading' ? [0, 1, 2].map(i => <div key={i} className="skeleton comment-sk" />)
                        : status === 'error' ? (
                            <div className="message">
                                <h2>Couldn't load comments</h2><p>{error.message}</p>
                                <button className="btn primary" type="button" onClick={() => commentsQuery.refetch()}>Retry</button>
                            </div>
                        ) : comments.length === 0 ? (
                            <div className="message">
                                <div className="empty-icon"><Icon name="message" /></div>
                                <h2>No comments yet</h2><p>Be the first to ask a question or share a thought.</p>
                            </div>
                        ) : (
                            <>
                                {earlier > 0 && hasNextPage && (
                                    <button className="earlier" type="button" onClick={loadEarlier}>{`Show ${earlier} earlier comment${earlier === 1 ? '' : 's'}`}</button>
                                )}
                                {ordered.map(([c, isReply]) => (
                                    <article key={c.comment_id} data-id={c.comment_id}
                                        className={`comment${isReply ? ' reply' : ''}${editing?.comment_id === c.comment_id ? ' editing' : ''}`}>
                                        <span className="avatar big" style={{ background: c.author.avatar_color }}>{c.author.initials}</span>
                                        <div className="c-main">
                                            <div className="c-head">
                                                <span className="c-name">{c.author.name}</span>{badge(c)}
                                                <span className="c-time">{relativeTime(c.created_at) + (c.is_edited ? ' · edited' : '')}</span>
                                                {c.is_mine && (
                                                    <button className="c-more" type="button" aria-label="Comment options" aria-haspopup="menu"
                                                        aria-expanded={menuFor === c.comment_id}
                                                        onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === c.comment_id ? null : c.comment_id); }}>
                                                        <Icon name="more" />
                                                    </button>
                                                )}
                                            </div>
                                            {/* text only: user words are never treated as HTML */}
                                            <p className="c-text">{c.comment_text}</p>
                                            {!isReply && <button className="c-reply" type="button" onClick={() => startReply(c)}>Reply</button>}
                                        </div>
                                        {menuFor === c.comment_id && (
                                            <div className="menu" role="menu">
                                                <button role="menuitem" type="button" onClick={() => startEdit(c)}><Icon name="pencil" />Edit comment</button>
                                                <button role="menuitem" type="button" className="danger" onClick={() => removeComment(c)}><Icon name="trash" />Delete comment</button>
                                            </div>
                                        )}
                                    </article>
                                ))}
                            </>
                        )}
                </div>

                {!userId ? (
                    <footer className="composer">
                        <div className="composer-row">
                            <button className="btn primary" type="button" onClick={() => login()}>Sign in to join the discussion</button>
                        </div>
                    </footer>
                ) : (
                <footer className="composer">
                    <div className="composer-banner" hidden={!editing && !replyTo}>
                        {editing ? <><span>Editing comment</span><button className="x-small" type="button" aria-label="Cancel editing" onClick={cancelEdit}><Icon name="x" /></button></>
                            : replyTo ? <><span>{`Replying to ${replyTo.author.name}`}</span><button className="x-small" type="button" aria-label="Cancel reply" onClick={() => setReplyTo(null)}><Icon name="x" /></button></>
                            : null}
                    </div>
                    <div className="composer-meta" hidden={!(typing && !editing)}>
                        {typing && !editing && <><span>{`Posting as ${postingAs}`}</span><span>{`${text.length} / ${MAX}`}</span></>}
                    </div>
                    <div className="composer-row">
                        <input className="composer-input" type="text" maxLength={MAX} autoComplete="off" enterKeyHint="send"
                            ref={inputRef} value={text} placeholder={placeholder}
                            onChange={(e) => setText(e.target.value)}
                            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} />
                        <button className={`send-btn${canSend ? ' ready' : ''}`} type="button" disabled={!canSend}
                            aria-label={editing ? 'Save changes' : 'Send'} onClick={submit}>
                            <Icon name="send" />
                        </button>
                    </div>
                </footer>
                )}
            </section>
        </Portal>
    );
}
