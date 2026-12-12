import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Portal from './Portal.jsx';

// "Delete this comment?" confirmation. Usage:
//   const confirmDelete = useConfirmDelete();
//   if (await confirmDelete({ quote, eventTitle })) ...
// Resolves true (Delete) or false (Cancel / scrim / Esc). Focus starts on Cancel, Tab stays inside the dialog,
// and focus goes back to where it was.
const ConfirmContext = createContext(async () => false);
export const useConfirmDelete = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }) {
    const [request, setRequest] = useState(null);
    const confirmDelete = useCallback((options) => new Promise(resolve => {
        setRequest({ ...options, resolve, returnTo: document.activeElement });
    }), []);
    const finish = (answer) => {
        const { resolve, returnTo } = request;
        setRequest(null);
        returnTo?.focus?.();
        resolve(answer);
    };
    return (
        <ConfirmContext.Provider value={confirmDelete}>
            {children}
            {request && <Portal><DeleteDialog {...request} onDone={finish} /></Portal>}
        </ConfirmContext.Provider>
    );
}

function DeleteDialog({ quote, eventTitle, onDone }) {
    const cancelRef = useRef(null);
    const delRef = useRef(null);
    const doneRef = useRef(onDone);
    doneRef.current = onDone;

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') { e.stopPropagation(); doneRef.current(false); }
            if (e.key === 'Tab') { // keep focus inside the dialog
                e.preventDefault();
                (document.activeElement === cancelRef.current ? delRef.current : cancelRef.current).focus();
            }
        };
        document.addEventListener('keydown', onKey, true); // capture: runs before the sheet's own Esc handler
        cancelRef.current.focus();
        return () => document.removeEventListener('keydown', onKey, true);
    }, []);

    return (
        <div className="dialog-scrim" onClick={(e) => { if (e.target === e.currentTarget) onDone(false); }}>
            <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-text">
                <div className="dialog-icon"><Icon name="trash" /></div>
                <h2 id="dlg-title">Delete this comment?</h2>
                <p id="dlg-text">{`Your comment will be permanently removed from the ${eventTitle} discussion. This can't be undone.`}</p>
                <blockquote>{`“${quote}”`}</blockquote>
                <div className="dialog-actions">
                    <button className="btn outline grow" type="button" ref={cancelRef} onClick={() => onDone(false)}>Cancel</button>
                    <button className="btn danger grow" type="button" ref={delRef} onClick={() => onDone(true)}>Delete</button>
                </div>
            </div>
        </div>
    );
}
