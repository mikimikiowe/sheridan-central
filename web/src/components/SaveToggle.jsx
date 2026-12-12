import Icon from './Icon.jsx';
import { useToast } from './Toast.jsx';
import { useSaveMutation } from '../api/queries.js';
import { useUser } from '../state/UserContext.jsx';

// Bookmark button. Updates instantly, then tells the server; undoes itself if that fails.
export default function SaveToggle({ event, large = false }) {
    const showToast = useToast();
    const { userId, login } = useUser();
    const save = useSaveMutation({ onError: () => showToast("Couldn't update your saved events. Try again.") });
    const saved = Boolean(event.isSaved);
    return (
        <button className={`save-toggle${large ? ' large' : ''}`} type="button" aria-pressed={saved}
            aria-label={saved ? `Remove ${event.title} from saved` : `Save ${event.title}`}
            onClick={(e) => {
                e.stopPropagation();
                if (!userId) return showToast('Sign in to save events.', { action: { label: 'Sign in', onClick: () => login() } });
                save.mutate({ id: event.id, wanted: !saved });
            }}>
            <Icon name="bookmark" />
        </button>
    );
}
