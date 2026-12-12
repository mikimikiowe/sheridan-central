// One hook per endpoint. Every key that depends on who is signed in starts with the userId,
// so one student's data can never show up for another.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from './client.js';
import { useUser } from '../state/UserContext.jsx';
import { sortKey } from '../lib/format.js';

const sortEvents = (data) => ({ ...data, events: [...data.events].sort((a, b) => sortKey(a).localeCompare(sortKey(b))) });

function useUserQuery(key, queryFn, options = {}) {
    const { userId } = useUser();
    return useQuery({ queryKey: [key, userId], queryFn, enabled: Boolean(userId), ...options });
}

// Events and comments are public: when real sign-in is on, signed-out people can read them too (key 'anon').
function usePublicQuery(key, queryFn, options = {}) {
    const { userId, canBrowse } = useUser();
    return useQuery({ queryKey: [key, userId ?? 'anon'], queryFn, enabled: Boolean(userId) || canBrowse, ...options });
}

export const useEvents = () => usePublicQuery('events', api.getEvents, { select: sortEvents });
export function useEvent(id) {
    const { userId, canBrowse } = useUser();
    return useQuery({ queryKey: ['event', userId ?? 'anon', id], queryFn: () => api.getEvent(id), enabled: Boolean(userId) || canBrowse });
}
export const useMe = () => useUserQuery('me', api.getMe);
export const useSaves = () => useUserQuery('saves', api.getSaves);
export const useActivity = () => useUserQuery('activity', api.getActivity);
export const useNotifications = () => useUserQuery('notifications', api.getNotifications);
export const useSubscriptions = () => useUserQuery('subscriptions', api.getSubscriptions);
export const useUsers = ({ enabled = true } = {}) => useQuery({ queryKey: ['users'], queryFn: api.getUsers, enabled });

// Comments, newest page first. "Show earlier" fetches the next (older) page. Dropped from memory as soon as the
// sheet closes (gcTime 0), so opening a discussion always shows the loading state and then fresh data, like before.
export const COMMENT_PAGE = 50;
export function useComments(eventId) {
    const { userId, canBrowse } = useUser();
    return useInfiniteQuery({
        queryKey: ['comments', userId ?? 'anon', eventId],
        queryFn: ({ pageParam }) => api.getComments(eventId, { limit: COMMENT_PAGE, before: pageParam }),
        initialPageParam: undefined,
        getNextPageParam: (oldest, pages) => {
            const loaded = pages.reduce((n, p) => n + p.comments.length, 0);
            return loaded < oldest.total && oldest.comments.length ? oldest.comments[0].created_at : undefined;
        },
        enabled: Boolean(userId) || canBrowse,
        gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false,
    });
}

// ---- Save / unsave -------------------------------------------------------------------------------
// Set isSaved on the event everywhere it is cached (feed list and event page).
export function setSavedFlag(queryClient, userId, id, isSaved) {
    queryClient.setQueryData(['events', userId], (d) => d && { ...d, events: d.events.map(e => e.id === id ? { ...e, isSaved } : e) });
    queryClient.setQueryData(['event', userId, id], (e) => e && { ...e, isSaved });
}

// Updates instantly, then tells the server; puts things back and calls onError if that fails.
export function useSaveMutation({ onError } = {}) {
    const queryClient = useQueryClient();
    const { userId } = useUser();
    return useMutation({
        mutationFn: ({ id, wanted }) => (wanted ? api.saveEvent(id) : api.unsaveEvent(id)),
        onMutate: async ({ id, wanted }) => {
            await queryClient.cancelQueries({ queryKey: ['events', userId] });
            await queryClient.cancelQueries({ queryKey: ['event', userId, id] });
            setSavedFlag(queryClient, userId, id, wanted);
        },
        onError: (error, { id, wanted }) => { setSavedFlag(queryClient, userId, id, !wanted); onError?.(error); },
        onSettled: () => queryClient.invalidateQueries({ queryKey: ['saves', userId] }),
    });
}
