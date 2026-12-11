import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/app.css';

createRoot(document.getElementById('app')).render(
    <StrictMode>
        {/* Empty page for Step 1. The real app starts in Step 2. */}
    </StrictMode>,
);
