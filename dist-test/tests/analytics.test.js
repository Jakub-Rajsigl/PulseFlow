"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const analytics_1 = require("../electron/analytics");
(0, node_test_1.default)('computeContextSwitchingScore returns deep_flow for low switches and high productivity', () => {
    const res = (0, analytics_1.computeContextSwitchingScore)(6, 3000, 3600, false);
    strict_1.default.equal(res.tempoState, 'deep_flow');
    strict_1.default.ok(res.focusScore >= 80, `Expected focusScore >= 80, got ${res.focusScore}`);
});
(0, node_test_1.default)('computeContextSwitchingScore returns fragmented for high hourly switches', () => {
    const res = (0, analytics_1.computeContextSwitchingScore)(48, 1200, 3600, false);
    strict_1.default.equal(res.tempoState, 'fragmented');
    strict_1.default.ok(res.focusScore < 50, `Expected focusScore < 50, got ${res.focusScore}`);
});
(0, node_test_1.default)('computeContextSwitchingScore returns paused when tracker is paused', () => {
    const res = (0, analytics_1.computeContextSwitchingScore)(10, 1000, 2000, true);
    strict_1.default.equal(res.tempoState, 'paused');
    strict_1.default.equal(res.focusScore, 0);
});
(0, node_test_1.default)('mergeTimelineSegment merges consecutive ticks of same app within 12s', () => {
    const t0 = 1_700_000_000_000;
    let list = [];
    list = (0, analytics_1.mergeTimelineSegment)(list, '2026-12-29', t0, 3, 'VS Code', 'Práce / Studium');
    list = (0, analytics_1.mergeTimelineSegment)(list, '2026-12-29', t0 + 3000, 3, 'VS Code', 'Práce / Studium');
    strict_1.default.equal(list.length, 1);
    strict_1.default.equal(list[0].kind, 'deep_work');
    strict_1.default.equal(list[0].endTs, t0 + 3000);
    list = (0, analytics_1.mergeTimelineSegment)(list, '2026-12-29', t0 + 6000, 3, 'YouTube', 'Zábava / Videa');
    strict_1.default.equal(list.length, 2);
    strict_1.default.equal(list[1].kind, 'distraction');
});
(0, node_test_1.default)('computeLocalInsights identifies best focus hour and top distraction trigger', () => {
    const base = new Date('2026-12-29T09:00:00').getTime();
    const timeline = [
        {
            date: '2026-12-29',
            startTs: base,
            endTs: base + 45 * 60000,
            appName: 'VS Code',
            category: 'Práce / Studium',
            kind: 'deep_work',
        },
        {
            date: '2026-12-29',
            startTs: base + 50 * 60000,
            endTs: base + 55 * 60000,
            appName: 'Reddit',
            category: 'Sociální sítě',
            kind: 'distraction',
        },
        {
            date: '2026-12-29',
            startTs: base + 65 * 60000,
            endTs: base + 70 * 60000,
            appName: 'Reddit',
            category: 'Sociální sítě',
            kind: 'distraction',
        },
    ];
    const insights = (0, analytics_1.computeLocalInsights)(timeline, []);
    strict_1.default.equal(insights.bestFocusWindow, '09:00–11:00');
    strict_1.default.equal(insights.topDistractionTrigger, 'Reddit');
    strict_1.default.equal(insights.deepWorkBlocksCount, 1);
});
(0, node_test_1.default)('computeFlowStreak counts consecutive productive days and assigns stage', () => {
    const history = [
        { date: '2026-12-29', productiveSeconds: 2400, totalSeconds: 3000 },
        { date: '2026-12-28', productiveSeconds: 3600, totalSeconds: 4000 },
        { date: '2026-12-27', productiveSeconds: 1800, totalSeconds: 2400 },
        { date: '2026-12-26', productiveSeconds: 300, totalSeconds: 2400 },
    ];
    const streak = (0, analytics_1.computeFlowStreak)(history);
    strict_1.default.equal(streak.streakDays, 3);
    strict_1.default.equal(streak.stage, 'sprout');
});
