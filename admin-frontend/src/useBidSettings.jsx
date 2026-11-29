import { createContext, useContext, useEffect, useState } from 'react';
import { getBidSettings } from './bidSettingsApi';
const BidSettingsContext = createContext(null);

export function BidSettingsProvider({ children }) {
    const settings = useBidSettingsRequest();
    return <BidSettingsContext.Provider value={settings}>{children}</BidSettingsContext.Provider>;
}

export default function useBidSettings() {
    const sharedSettings = useContext(BidSettingsContext);
    const localSettings = useBidSettingsRequest(!sharedSettings);
    return sharedSettings ?? localSettings;
}

function useBidSettingsRequest(enabled = true) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        setLoading(true); setError('');
        getBidSettings(controller.signal).then((result) => { if (!controller.signal.aborted) setData(result); })
            .catch((error) => { if (!controller.signal.aborted) setError(error.message); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [attempt, enabled]);
    return { data, setData, loading, error, retry: () => setAttempt((value) => value + 1) };
}
