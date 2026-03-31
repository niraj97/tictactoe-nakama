import { useState, useEffect } from 'react';
import { callRpc } from '../lib/nakama';
import type { LeaderboardEntry } from '../types/game';

export function useLeaderboard() {
    const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchLeaderboard = async () => {
        setLoading(true);
        try {
            const data = await callRpc('get_leaderboard') as { records: LeaderboardEntry[] };
            setEntries(data?.records || []);
        } catch {
            setEntries([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLeaderboard();
    }, []);

    return { entries, loading, refresh: fetchLeaderboard };
}
