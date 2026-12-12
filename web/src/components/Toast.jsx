import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

// A short message at the bottom. With `action` it becomes a snackbar with an Undo-style button.
// Usage: const showToast = useToast(); showToast('Saved'); showToast('Removed', { action: { label: 'Undo', onClick } })
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
    const [toast, setToast] = useState(null);
    const timer = useRef();
    const hide = useCallback(() => { clearTimeout(timer.current); setToast(null); }, []);
    const show = useCallback((message, { action, duration } = {}) => {
        setToast({ message, action, id: Math.random() });
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setToast(null), duration || (action ? 5000 : 2500));
    }, []);
    useEffect(() => () => clearTimeout(timer.current), []);
    const value = useMemo(() => show, [show]);

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div id="toast-root">
                {toast && (
                    <div className={`toast${toast.action ? ' with-action' : ''}`} role="status" key={toast.id}>
                        <span>{toast.message}</span>
                        {toast.action && (
                            <button className="toast-action" type="button" onClick={() => { hide(); toast.action.onClick(); }}>
                                {toast.action.label}
                            </button>
                        )}
                    </div>
                )}
            </div>
        </ToastContext.Provider>
    );
}
