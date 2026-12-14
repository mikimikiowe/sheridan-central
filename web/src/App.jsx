import { useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import TabBar from './components/TabBar.jsx';
import RequireSignIn from './components/RequireSignIn.jsx';
import ProfileGate from './components/ProfileGate.jsx';
import { useToast } from './components/Toast.jsx';
import { useUser } from './state/UserContext.jsx';
import { loginReturn } from './state/auth.js';
import { nav, trackRoute } from './state/nav.js';
import SignIn from './screens/SignIn.jsx';
import Feed from './screens/Feed.jsx';
import Detail from './screens/Detail.jsx';
import DiscussionSheet from './screens/DiscussionSheet.jsx';
import Saved from './screens/Saved.jsx';
import Activity from './screens/Activity.jsx';
import Profile from './screens/Profile.jsx';
import Settings from './screens/Settings.jsx';
import Subscribed from './screens/Subscribed.jsx';

// "/" opens Events, or, right after signing in, the screen the person was on. Cleared once the redirect has happened.
function Entry() {
    useEffect(() => { loginReturn.to = null; }, []);
    return <Navigate to={loginReturn.to || '/events'} replace />;
}

// New accounts can browse, but screens that need a profile first ask them to finish it (posting a comment does too: see DiscussionSheet)
const Needs = ({ children }) => <ProfileGate only="profile">{children}</ProfileGate>;

// The frame around every screen: the page area, the tab bar and the layer for the sheet / panels.
function Layout() {
    const { userId, canBrowse, ready } = useUser();
    const { pathname } = useLocation();
    const queryClient = useQueryClient();
    const showToast = useToast();
    useEffect(() => { // a refused sign-in (see main.jsx): say why, once
        if (loginReturn.error) { showToast(loginReturn.error, { duration: 8000 }); loginReturn.error = null; }
    }, [showToast]);
    const firstRoute = useRef(true);

    trackRoute(pathname); // before children render, so Back rules always see the current "came from"

    // The browser's own scroll restoration is off; we restore it ourselves (see useScrollRestore)
    useEffect(() => {
        if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
        const onScroll = () => { if (nav.current) nav.scroll[nav.current] = window.scrollY; };
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    // The pink dots: refresh unread notifications and new replies whenever you move to another screen
    useEffect(() => {
        if (firstRoute.current) { firstRoute.current = false; return; }
        if (!userId) return;
        queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
        queryClient.invalidateQueries({ queryKey: ['activity', userId] });
    }, [pathname, userId, queryClient]);

    return (
        <div className="frame">
            <main id="app" aria-live="polite">
                {!ready ? <div className="message">Loading…</div> : userId || canBrowse ? (
                    <ProfileGate only="access">
                        <Routes>
                            <Route path="/" element={<Entry />} />
                            <Route path="/events" element={<Feed />} />
                            <Route path="/event/:id" element={<Detail />}>
                                <Route path="discussion" element={<DiscussionSheet />} />
                            </Route>
                            <Route path="/saved" element={<RequireSignIn title="Saved events" what="see your saved events"><Needs><Saved /></Needs></RequireSignIn>} />
                            <Route path="/activity" element={<RequireSignIn title="My Activity" what="see your activity"><Needs><Activity /></Needs></RequireSignIn>} />
                            <Route path="/profile" element={<RequireSignIn title="Profile" what="see your profile"><Needs><Profile /></Needs></RequireSignIn>} />
                            <Route path="/profile/settings" element={<RequireSignIn title="Account settings" what="change your settings"><Needs><Settings /></Needs></RequireSignIn>} />
                            <Route path="/profile/subscribed" element={<RequireSignIn title="Subscribed" what="manage your subscriptions"><Needs><Subscribed /></Needs></RequireSignIn>} />
                            <Route path="*" element={<Navigate to="/events" replace />} />
                        </Routes>
                    </ProfileGate>
                ) : <SignIn />}
            </main>
            <TabBar />
            <div id="overlay-root" />
        </div>
    );
}

export default Layout;
