import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import Switch from './Switch.jsx';
import { useToast } from './Toast.jsx';
import { savePushSubscription, sendTestPush } from '../api/client.js';
import { currentSubscription, pushSupport, turnOffPush, turnOnPush } from '../lib/pushDevice.js';

// Profile: "Push notifications on this device" switch, plus a test button once it is on.
export default function PushRow() {
    const showToast = useToast();
    const support = pushSupport();
    const [on, setOn] = useState(null); // null = still checking
    const [testing, setTesting] = useState(false);

    useEffect(() => {
        let alive = true;
        currentSubscription().then((s) => {
            if (!alive) return;
            setOn(Boolean(s));
            // The browser already has this device subscribed: make sure the server knows too (safe to repeat, it is an upsert)
            if (s) savePushSubscription(s.toJSON()).catch(() => {});
        }, () => alive && setOn(false));
        return () => { alive = false; };
    }, []);

    const change = async (wanted) => {
        try {
            if (wanted) await turnOnPush(); else await turnOffPush();
            setOn(wanted);
        } catch (e) { showToast(e.message); throw e; } // throwing flips the switch back
    };

    const test = async () => {
        setTesting(true);
        try {
            const { sent } = await sendTestPush();
            showToast(sent ? 'Test sent. It should show up in a moment.' : 'No device is turned on yet.');
        } catch (e) { showToast(e.message); }
        setTesting(false);
    };

    const hint = support === 'install' ? 'On iPhone, add the app to your Home Screen first.'
        : support === 'unsupported' ? "This browser can't receive push."
        : null;

    return (
        <>
            <div className="row">
                <Icon name="bell" />
                <span className="row-text">
                    <span className="row-label">Push on this device</span>
                    {hint && <span className="row-sub">{hint}</span>}
                </span>
                {on !== null && !hint && <Switch key={String(on)} label="Push notifications on this device" value={on} onChange={change} />}
            </div>
            {on && (
                <button className="row" type="button" onClick={test} disabled={testing}>
                    <Icon name="bell" /><span className="row-label">{testing ? 'Sending…' : 'Send test notification'}</span><Icon name="next" />
                </button>
            )}
        </>
    );
}
