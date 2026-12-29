import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeContextSwitchingScore,
  computeFlowStreak,
  computeLocalInsights,
  mergeTimelineSegment,
  TimelineSegment,
} from '../electron/analytics';

test('computeContextSwitchingScore returns deep_flow for low switches and high productivity', () => {
  const res = computeContextSwitchingScore(6, 3000, 3600, false);
  assert.equal(res.tempoState, 'deep_flow');
  assert.ok(res.focusScore >= 80, `Expected focusScore >= 80, got ${res.focusScore}`);
});

test('computeContextSwitchingScore returns fragmented for high hourly switches', () => {
  const res = computeContextSwitchingScore(48, 1200, 3600, false);
  assert.equal(res.tempoState, 'fragmented');
  assert.ok(res.focusScore < 50, `Expected focusScore < 50, got ${res.focusScore}`);
});

test('computeContextSwitchingScore returns paused when tracker is paused', () => {
  const res = computeContextSwitchingScore(10, 1000, 2000, true);
  assert.equal(res.tempoState, 'paused');
  assert.equal(res.focusScore, 0);
});

test('mergeTimelineSegment merges consecutive ticks of same app within 12s', () => {
  const t0 = 1_700_000_000_000;
  let list: TimelineSegment[] = [];
  list = mergeTimelineSegment(list, '2026-12-29', t0, 3, 'VS Code', 'Práce / Studium');
  list = mergeTimelineSegment(list, '2026-12-29', t0 + 3000, 3, 'VS Code', 'Práce / Studium');
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'deep_work');
  assert.equal(list[0].endTs, t0 + 3000);

  list = mergeTimelineSegment(list, '2026-12-29', t0 + 6000, 3, 'YouTube', 'Zábava / Videa');
  assert.equal(list.length, 2);
  assert.equal(list[1].kind, 'distraction');
});

test('computeLocalInsights identifies best focus hour and top distraction trigger', () => {
  const base = new Date('2026-12-29T09:00:00').getTime();
  const timeline: TimelineSegment[] = [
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

  const insights = computeLocalInsights(timeline, []);
  assert.equal(insights.bestFocusWindow, '09:00–11:00');
  assert.equal(insights.topDistractionTrigger, 'Reddit');
  assert.equal(insights.deepWorkBlocksCount, 1);
});

test('computeFlowStreak counts consecutive productive days and assigns stage', () => {
  const history = [
    { date: '2026-12-29', productiveSeconds: 2400, totalSeconds: 3000 },
    { date: '2026-12-28', productiveSeconds: 3600, totalSeconds: 4000 },
    { date: '2026-12-27', productiveSeconds: 1800, totalSeconds: 2400 },
    { date: '2026-12-26', productiveSeconds: 300, totalSeconds: 2400 },
  ];
  const streak = computeFlowStreak(history);
  assert.equal(streak.streakDays, 3);
  assert.equal(streak.stage, 'sprout');
});
