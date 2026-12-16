import { Notification } from 'electron';
import { getLocalDateString, LimitRule, TrackerDatabase } from './database';

export interface LimitAlertEvent {
  ruleId: number;
  targetName: string;
  targetType: 'app' | 'category';
  level: '80' | '100';
  usedMinutes: number;
  limitMinutes: number;
}

export class LimitMonitor {
  private currentDate = getLocalDateString();
  private warned80 = new Set<number>();
  private warned100 = new Set<number>();
  private snoozedUntil = new Map<number, number>();
  private onAlertCallback?: (alert: LimitAlertEvent) => void;

  constructor(private db: TrackerDatabase) {}

  onAlert(cb: (alert: LimitAlertEvent) => void): void {
    this.onAlertCallback = cb;
  }

  snoozeLimit(ruleId: number, minutes = 15): void {
    this.snoozedUntil.set(ruleId, Date.now() + minutes * 60 * 1000);
    this.warned100.delete(ruleId);
  }

  private resetIfNewDay(): void {
    const today = getLocalDateString();
    if (today !== this.currentDate) {
      this.currentDate = today;
      this.warned80.clear();
      this.warned100.clear();
      this.snoozedUntil.clear();
    }
  }

  checkLimits(activeAppName: string, activeCategory: string): void {
    this.resetIfNewDay();
    const rules = this.db.getLimits();
    const now = Date.now();

    for (const rule of rules) {
      if (!rule.enabled) continue;

      const matchesActive =
        (rule.targetType === 'app' && rule.targetName.toLowerCase() === activeAppName.toLowerCase()) ||
        (rule.targetType === 'category' && rule.targetName === activeCategory);

      if (!matchesActive) continue;

      const limitSeconds = rule.dailyLimitMinutes * 60;
      const ratio = rule.usedSecondsToday / limitSeconds;
      const usedMinutes = Math.round(rule.usedSecondsToday / 60);

      if (ratio >= 1) {
        const snoozeEnd = this.snoozedUntil.get(rule.id) ?? 0;
        if (now < snoozeEnd) continue;

        if (!this.warned100.has(rule.id)) {
          this.warned100.add(rule.id);
          this.showLimitReachedNotification(rule, usedMinutes);
          this.onAlertCallback?.({
            ruleId: rule.id,
            targetName: rule.targetName,
            targetType: rule.targetType,
            level: '100',
            usedMinutes,
            limitMinutes: rule.dailyLimitMinutes,
          });
        }
      } else if (ratio >= 0.8 && !this.warned80.has(rule.id)) {
        this.warned80.add(rule.id);
        this.showWarningNotification(rule, usedMinutes);
        this.onAlertCallback?.({
          ruleId: rule.id,
          targetName: rule.targetName,
          targetType: rule.targetType,
          level: '80',
          usedMinutes,
          limitMinutes: rule.dailyLimitMinutes,
        });
      }
    }
  }

  private showWarningNotification(rule: LimitRule, usedMinutes: number): void {
    if (!Notification.isSupported()) return;
    const n = new Notification({
      title: `Blížíte se k limitu: ${rule.targetName}`,
      body: `Využito ${usedMinutes} z ${rule.dailyLimitMinutes} minut (80 % denního limitu).`,
      silent: true,
    });
    n.show();
  }

  private showLimitReachedNotification(rule: LimitRule, usedMinutes: number): void {
    if (!Notification.isSupported()) return;
    const n = new Notification({
      title: `Denní limit dosažen: ${rule.targetName}`,
      body: `Strávili jste ${usedMinutes} min (limit ${rule.dailyLimitMinutes} min). Doporučujeme dát si krátkou pauzu!`,
      urgency: 'critical',
    });
    n.show();
  }
}
