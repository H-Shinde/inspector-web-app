const CONNECTED_REFRESH_MS = 15000;
const FALLBACK_REFRESH_MS = 3000;

export function watchJobUpdates(url, refresh, onSessionExpired) {
    const stream = typeof EventSource === 'undefined' ? null : new EventSource(url, { withCredentials: true });
    let timer;
    let stopped = false;
    let refreshing = false;
    let refreshPending = false;
    let refreshDelay = FALLBACK_REFRESH_MS;

    const refreshJobs = async () => {
        if (stopped) return;
        if (refreshing) {
            refreshPending = true;
            return;
        }
        refreshing = true;
        try {
            await refresh();
        } finally {
            refreshing = false;
            if (refreshPending) {
                refreshPending = false;
                void refreshJobs();
            }
        }
    };
    const scheduleRefresh = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
            scheduleRefresh();
            void refreshJobs();
        }, refreshDelay);
    };
    const handleChange = () => {
        scheduleRefresh();
        void refreshJobs();
    };
    const stop = () => {
        if (stopped) return;
        stopped = true;
        stream?.close();
        window.clearTimeout(timer);
        window.removeEventListener('focus', refreshJobs);
    };

    stream?.addEventListener('open', () => {
        refreshDelay = CONNECTED_REFRESH_MS;
        scheduleRefresh();
    });
    stream?.addEventListener('jobs-changed', handleChange);
    stream?.addEventListener('error', () => {
        // Repeated reconnect failures must not keep postponing the next poll.
        if (refreshDelay === FALLBACK_REFRESH_MS) return;
        refreshDelay = FALLBACK_REFRESH_MS;
        scheduleRefresh();
    });
    stream?.addEventListener('session-expired', () => {
        stop();
        onSessionExpired?.();
    });
    window.addEventListener('focus', refreshJobs);
    scheduleRefresh();
    return stop;
}
