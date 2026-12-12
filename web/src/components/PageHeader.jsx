import Icon from './Icon.jsx';
import { useGoBack } from '../hooks/useGoBack.js';

// The header used by every screen, so the title always sits in exactly the same place.
// It stays at the top while the page scrolls. `right` goes on the right, `back` (a fallback path) adds a back arrow,
// and `below` (like the filter row) sits under the title inside the same sticky block.
export default function PageHeader({ title, right, back, below }) {
    const goBack = useGoBack();
    return (
        <div className="header-wrap">
            <div className="screen-header">
                <div className="header-left">
                    {back && <button className="back-link" type="button" aria-label="Back" onClick={() => goBack(back)}><Icon name="back" /></button>}
                    <h1 className="screen-title">{title}</h1>
                </div>
                {right}
            </div>
            {below}
        </div>
    );
}
