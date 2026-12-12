import SignIn from '../screens/SignIn.jsx';
import { useUser } from '../state/UserContext.jsx';

// Wraps a screen that needs an account. Signed out (only possible when Auth0 sign-in is on) it shows
// "Sign in to <what>" instead of the screen.
export default function RequireSignIn({ title, what, children }) {
    const { userId } = useUser();
    return userId ? children : <SignIn title={title} what={what} />;
}
