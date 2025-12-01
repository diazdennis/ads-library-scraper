/**
 * Progress tracking for long-running scrape operations
 */

import { logger } from './logger';

export class ProgressTracker {
  private current: number = 0;
  private estimatedTotal?: number;
  private startTime: number;
  private lastLogTime: number = 0;
  private logInterval: number;

  constructor(options: { estimatedTotal?: number; logInterval?: number } = {}) {
    this.estimatedTotal = options.estimatedTotal;
    this.logInterval = options.logInterval ?? 100; // Log every 100 ads
    this.startTime = Date.now();
  }

  /**
   * Increment the counter
   */
  increment(count: number = 1): void {
    this.current += count;

    // Log progress periodically
    if (this.current - this.lastLogTime >= this.logInterval) {
      this.log();
      this.lastLogTime = this.current;
    }
  }

  /**
   * Set the estimated total
   */
  setEstimatedTotal(total: number): void {
    this.estimatedTotal = total;
  }

  /**
   * Get current count
   */
  getCurrent(): number {
    return this.current;
  }

  /**
   * Get percentage complete (if estimated total is known)
   */
  getPercentage(): number | null {
    if (!this.estimatedTotal) return null;
    return Math.min(100, Math.round((this.current / this.estimatedTotal) * 100));
  }

  /**
   * Get elapsed time in seconds
   */
  getElapsedSeconds(): number {
    return Math.round((Date.now() - this.startTime) / 1000);
  }

  /**
   * Get estimated remaining time in seconds
   */
  getEstimatedRemainingSeconds(): number | null {
    if (!this.estimatedTotal || this.current === 0) return null;

    const elapsed = Date.now() - this.startTime;
    const rate = this.current / elapsed; // ads per ms
    const remaining = this.estimatedTotal - this.current;

    return Math.round(remaining / rate / 1000);
  }

  /**
   * Log current progress
   */
  log(): void {
    const percentage = this.getPercentage();
    const percentStr = percentage !== null ? ` (~${percentage}%)` : '';
    const totalStr = this.estimatedTotal ? `/${this.estimatedTotal}` : '';
    const elapsed = this.getElapsedSeconds();
    const remaining = this.getEstimatedRemainingSeconds();
    const remainingStr = remaining !== null ? `, ~${remaining}s remaining` : '';

    logger.info(
      `Progress: ${this.current}${totalStr} ads fetched${percentStr} [${elapsed}s elapsed${remainingStr}]`
    );
  }

  /**
   * Log completion summary
   */
  logComplete(): void {
    const elapsed = this.getElapsedSeconds();
    const rate = this.current > 0 ? Math.round((this.current / elapsed) * 60) : 0;

    logger.info(
      `Complete: ${this.current} ads fetched in ${elapsed}s (${rate} ads/min)`
    );
  }
}

