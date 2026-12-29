"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.classifySegmentKind = classifySegmentKind;
exports.computeContextSwitchingScore = computeContextSwitchingScore;
exports.mergeTimelineSegment = mergeTimelineSegment;
exports.computeLocalInsights = computeLocalInsights;
exports.computeFlowStreak = computeFlowStreak;
function classifySegmentKind(category) {
    if (category === 'Práce / Studium')
        return 'deep_work';
    if (category === 'Hry' || category === 'Zábava / Videa' || category === 'Sociální sítě') {
        return 'distraction';
    }
    return 'neutral';
}
/**
 * Calculates Focus Score (0-100) and Tempo State from hourly window switches and productive ratio.
 */
function computeContextSwitchingScore(switchesLastHour, productiveSeconds, totalSeconds, isPaused = false) {
    const switchesPerHour = Math.max(0, Math.round(switchesLastHour));
    if (isPaused) {
        return { focusScore: 0, switchesPerHour, tempoState: 'paused' };
    }
    const prodRatio = totalSeconds > 0 ? Math.min(1, Math.max(0, productiveSeconds / totalSeconds)) : 0.7;
    // 0 switches -> 1.0, 60+ switches/hour -> 0.0
    const stabilityRatio = Math.max(0, 1 - switchesPerHour / 60);
    const focusScore = Math.max(0, Math.min(100, Math.round(prodRatio * 65 + stabilityRatio * 35)));
    let tempoState = 'steady';
    if (switchesPerHour >= 36 || (totalSeconds >= 300 && prodRatio < 0.35)) {
        tempoState = 'fragmented';
    }
    else if (switchesPerHour <= 18 && prodRatio >= 0.6) {
        tempoState = 'deep_flow';
    }
    return { focusScore, switchesPerHour, tempoState };
}
/**
 * Appends or merges a tracking tick into the timeline segments list.
 */
function mergeTimelineSegment(segments, date, nowTs, durationSec, appName, category) {
    const kind = classifySegmentKind(category);
    const startTs = nowTs - durationSec * 1000;
    const next = [...segments];
    const last = next[next.length - 1];
    if (last && last.date === date && last.appName === appName && nowTs - last.endTs <= 12000) {
        next[next.length - 1] = {
            ...last,
            endTs: nowTs,
            category,
            kind,
        };
    }
    else {
        next.push({
            date,
            startTs,
            endTs: nowTs,
            appName,
            category,
            kind,
        });
    }
    return next.slice(-200);
}
/**
 * Computes local insights (best focus time window & top distraction trigger) from timeline & activities.
 */
function computeLocalInsights(timeline, activities) {
    const hourBuckets = new Map();
    let deepWorkBlocksCount = 0;
    for (const seg of timeline) {
        if (seg.kind === 'deep_work') {
            const durMin = Math.max(1, (seg.endTs - seg.startTs) / 60000);
            if (durMin >= 15)
                deepWorkBlocksCount++;
            const hour = new Date(seg.startTs).getHours();
            hourBuckets.set(hour, (hourBuckets.get(hour) ?? 0) + durMin);
        }
    }
    let bestHour = null;
    let bestMin = 0;
    for (const [hr, mins] of hourBuckets.entries()) {
        if (mins > bestMin) {
            bestMin = mins;
            bestHour = hr;
        }
    }
    const bestFocusWindow = bestHour !== null
        ? `${String(bestHour).padStart(2, '0')}:00–${String((bestHour + 2) % 24).padStart(2, '0')}:00`
        : '09:00–11:00 (odhad)';
    // Find distraction trigger: most frequent short/total distraction in timeline or activities
    const distractionCounts = new Map();
    for (const seg of timeline) {
        if (seg.kind === 'distraction') {
            distractionCounts.set(seg.appName, (distractionCounts.get(seg.appName) ?? 0) + 1);
        }
    }
    let topTrigger = '';
    let maxCount = 0;
    for (const [app, cnt] of distractionCounts.entries()) {
        if (cnt > maxCount) {
            maxCount = cnt;
            topTrigger = app;
        }
    }
    if (!topTrigger) {
        const firstDistraction = activities.find((a) => classifySegmentKind(a.category) === 'distraction');
        topTrigger = firstDistraction ? firstDistraction.appName : 'Žádný výrazný spouštěč';
    }
    return {
        bestFocusWindow,
        topDistractionTrigger: topTrigger,
        deepWorkBlocksCount,
    };
}
/**
 * Computes Flow Streak (consecutive days with >= 20 min productive focus) and visual growth stage.
 */
function computeFlowStreak(dailyHistory) {
    // Sort newest first
    const sorted = [...dailyHistory].sort((a, b) => b.date.localeCompare(a.date));
    let streakDays = 0;
    for (let i = 0; i < sorted.length; i++) {
        const day = sorted[i];
        if (day.productiveSeconds >= 1200) {
            streakDays++;
        }
        else if (i === 0 && day.totalSeconds < 1800) {
            // Today just started
            continue;
        }
        else {
            break;
        }
    }
    let stage = 'seed';
    let label = 'Začínající fokus';
    if (streakDays >= 14) {
        stage = 'flourish';
        label = 'Mistr hluboké práce';
    }
    else if (streakDays >= 7) {
        stage = 'bloom';
        label = 'Rozkvetlé flow';
    }
    else if (streakDays >= 3) {
        stage = 'sprout';
        label = 'Rostoucí návyk';
    }
    return { streakDays, stage, label };
}
