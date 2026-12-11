// Every fetch() call in the app lives here (ported from public/js/api.js).
// The signed-in student id is kept in a module variable that UserContext sets, so these functions
// can be called from anywhere (query functions, event handlers) without passing it around.
let apiUserId = null;
export const setApiUserId = (id) => { apiUserId = id || null; };

async function request(path, options = {}) {
    let response;
    try {
        response = await fetch(`/api${path}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(apiUserId ? { 'X-User-Id': apiUserId } : {}),
                ...options.headers,
            },
        });
    } catch {
        // fetch only throws when the request never reached the server (offline, server down)
        throw new Error("You're offline. Check your connection and try again.");
    }
    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
}

const e = encodeURIComponent;
export const getEvents = () => request('/events');
export const getEvent = (id) => request(`/events/${e(id)}`);
export const saveEvent = (id) => request(`/me/saves/${e(id)}`, { method: 'PUT' });
export const unsaveEvent = (id) => request(`/me/saves/${e(id)}`, { method: 'DELETE' });
export const getMe = () => request('/me');
export const getSaves = () => request('/me/saves');
export const clearPastSaves = () => request('/me/saves?past=true', { method: 'DELETE' });
export const getComments = (eventId, { before, limit } = {}) => {
    const q = new URLSearchParams();
    if (before) q.set('before', before);
    if (limit) q.set('limit', limit);
    return request(`/events/${e(eventId)}/comments${q.size ? `?${q}` : ''}`);
};
export const postComment = (eventId, comment_text, parent_id) =>
    request(`/events/${e(eventId)}/comments`, { method: 'POST', body: JSON.stringify({ comment_text, parent_id }) });
export const patchComment = (commentId, comment_text) =>
    request(`/comments/${e(commentId)}`, { method: 'PATCH', body: JSON.stringify({ comment_text }) });
export const deleteComment = (commentId) => request(`/comments/${e(commentId)}`, { method: 'DELETE' });
export const getUsers = () => request('/users');
export const patchMe = (changes) => request('/me', { method: 'PATCH', body: JSON.stringify(changes) });
export const getActivity = () => request('/me/activity');
export const markSeen = (eventId) => request(`/me/activity/${e(eventId)}/seen`, { method: 'PUT' });
export const getNotifications = () => request('/me/notifications');
export const markNotificationsRead = () => request('/me/notifications/read', { method: 'POST' });
export const getSubscriptions = () => request('/me/subscriptions');
export const subscribe = (source) => request(`/me/subscriptions/${e(source)}`, { method: 'PUT' });
export const unsubscribe = (source) => request(`/me/subscriptions/${e(source)}`, { method: 'DELETE' });
