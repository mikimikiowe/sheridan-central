import { Link, useLocation } from 'react-router';
import Icon from './Icon.jsx';
import { useActivity } from '../api/queries.js';
import { useUser } from '../state/UserContext.jsx';

const TABS = [
    { label: 'Events', to: '/events', icon: 'calendar', match: /^\/(events|event\/)/ },
    { label: 'Saved', to: '/saved', icon: 'bookmark', match: /^\/saved/ },
    { label: 'Activity', to: '/activity', icon: 'message', match: /^\/activity/, dot: true },
    { label: 'Profile', to: '/profile', icon: 'user', match: /^\/profile/ },
];

export default function TabBar() {
    const { userId, canBrowse } = useUser();
    const { pathname } = useLocation();
    const { data: activity } = useActivity();
    return (
        <nav id="tabbar" className="tabbar" aria-label="Main">
            {/* No tabs while signed out, unless signed-out browsing is on (Auth0 mode) */}
            {(userId || canBrowse) && TABS.map(tab => (
                <Link key={tab.to} className="tab" to={tab.to} aria-current={tab.match.test(pathname) ? 'page' : undefined}>
                    <span className="pill">
                        <Icon name={tab.icon} />
                        {tab.dot && activity?.new_replies > 0 && <span className="tab-dot" aria-label="New reply" />}
                    </span>
                    {tab.label}
                </Link>
            ))}
        </nav>
    );
}
