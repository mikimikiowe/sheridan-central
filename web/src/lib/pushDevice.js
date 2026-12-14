// Turning push notifications on and off for THIS device (browser or installed app).
// Rules that keep it polite: permission is only asked from a tap (never on page load), and we only subscribe
// if the person said yes. The server side is lib/push.js; the service worker (src/sw.js) shows the messages.
import { getPushKey, savePushSubscription, removePushSubscription } from '../api/client.js';

const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

// 'ok' | 'install' (iPhone: only works from the Home Screen app) | 'unsupported'
export function pushSupport() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        return isIphone() && !isInstalled() ? 'install' : 'unsupported';
    }
    return 'ok';
}

// The service worker only exists in a production build (npm run build), not in the Vite dev server
async function registration() {
    return (await navigator.serviceWorker.getRegistration()) || null;
}

export async function currentSubscription() {
    if (pushSupport() !== 'ok') return null;
    const reg = await registration();
    return reg ? reg.pushManager.getSubscription() : null;
}

const toBytes = (base64Url) => {
    const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
};

// Call this from a tap. Throws an Error with a message that is fine to show the person.
export async function turnOnPush() {
    const support = pushSupport();
    if (support === 'install') throw new Error('On iPhone, add Sheridan Central to your Home Screen first, then open it from there.');
    if (support !== 'ok') throw new Error("This browser can't receive push notifications.");
    const reg = await registration();
    if (!reg) throw new Error('Push needs the installed app build (it is not available in the dev server).');
    const { publicKey } = await getPushKey();
    if (!publicKey) throw new Error("Push isn't set up on the server yet.");
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Notifications are blocked for this site. You can allow them in your browser settings.');
    const subscription = (await reg.pushManager.getSubscription())
        || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
    await savePushSubscription(subscription.toJSON());
}

export async function turnOffPush() {
    const subscription = await currentSubscription();
    if (!subscription) return;
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    await removePushSubscription(endpoint).catch(() => { /* the server forgets dead devices on its own */ });
}
