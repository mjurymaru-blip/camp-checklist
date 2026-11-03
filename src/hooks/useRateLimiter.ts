
import { useState } from 'react';

const LIMIT_PER_DAY = 30; // 制限緩和: 10 -> 30 (2段階生成のため)
const STORAGE_KEY = 'camp_ai_usage_limit';

interface UsageData {
    date: string; // 'YYYY-MM-DD'
    count: number;
}

function loadTodayUsage(): UsageData {
    const today = new Date().toISOString().split('T')[0];
    const fallback: UsageData = { date: today, count: 0 };
    if (typeof localStorage === 'undefined') {
        return fallback;
    }

    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
        try {
            const data = JSON.parse(stored) as Partial<UsageData>;
            if (
                data &&
                data.date === today &&
                typeof data.count === 'number' &&
                Number.isFinite(data.count) &&
                data.count >= 0
            ) {
                return { date: today, count: data.count };
            }
        } catch (e) {
            console.error('Failed to parse usage data', e);
        }
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
    return fallback;
}

export const useRateLimiter = () => {
    const [usage, setUsage] = useState<UsageData>(loadTodayUsage);

    const checkLimit = (): boolean => {
        const current = loadTodayUsage();
        return current.count < LIMIT_PER_DAY;
    };

    const incrementUsage = () => {
        const current = loadTodayUsage();
        const newData = { date: current.date, count: current.count + 1 };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(newData));
        setUsage(newData);
    };

    return {
        checkLimit,
        incrementUsage,
        remaining: Math.max(0, LIMIT_PER_DAY - usage.count),
        limit: LIMIT_PER_DAY,
        usageCount: usage.count
    };
};
