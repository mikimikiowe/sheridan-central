import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Draws its children inside #overlay-root (the layer for the discussion sheet, notifications and dialogs).
// The layer already exists by the time any of these open, so children (and their refs) are ready on the first render.
export default function Portal({ children }) {
    const [root, setRoot] = useState(() => document.getElementById('overlay-root'));
    useEffect(() => { if (!root) setRoot(document.getElementById('overlay-root')); }, [root]);
    return root ? createPortal(children, root) : null;
}
