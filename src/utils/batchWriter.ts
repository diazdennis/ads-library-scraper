/**
 * Batch writer for efficient file operations
 * Queues ads and writes them in batches to reduce I/O overhead
 */

import { Ad } from '../storage/types';
import { saveAdsBatch, saveCheckpoint } from '../storage/fileSystem';
import { logger } from './logger';

export class BatchWriter {
  private queue: Ad[] = [];
  private pageId: string;
  private batchSize: number;
  private checkpointInterval: number;
  private adsWritten: number = 0;
  private lastCheckpoint: number = 0;

  constructor(
    pageId: string,
    options: { batchSize?: number; checkpointInterval?: number } = {}
  ) {
    this.pageId = pageId;
    this.batchSize = options.batchSize ?? 50;
    this.checkpointInterval = options.checkpointInterval ?? 100;
  }

  /**
   * Add an ad to the queue
   */
  async add(ad: Ad): Promise<void> {
    this.queue.push(ad);

    if (this.queue.length >= this.batchSize) {
      await this.flush();
    }
  }

  /**
   * Add multiple ads to the queue
   */
  async addBatch(ads: Ad[]): Promise<void> {
    this.queue.push(...ads);

    if (this.queue.length >= this.batchSize) {
      await this.flush();
    }
  }

  /**
   * Write all queued ads to storage
   */
  async flush(): Promise<void> {
    if (this.queue.length === 0) {
      return;
    }

    const toWrite = this.queue.splice(0, this.queue.length);
    await saveAdsBatch(this.pageId, toWrite);
    this.adsWritten += toWrite.length;

    logger.debug(`Flushed ${toWrite.length} ads to storage`);

    // Save checkpoint periodically
    if (this.adsWritten - this.lastCheckpoint >= this.checkpointInterval) {
      await this.checkpoint();
    }
  }

  /**
   * Save current progress as checkpoint
   */
  async checkpoint(): Promise<void> {
    const lastAd = this.queue.length > 0 
      ? this.queue[this.queue.length - 1] 
      : null;

    await saveCheckpoint(this.pageId, {
      page_id: this.pageId,
      last_ad_id: lastAd?.ad_archive_id ?? '',
      count: this.adsWritten,
      started_at: new Date().toISOString(),
    });

    this.lastCheckpoint = this.adsWritten;
    logger.debug(`Checkpoint saved: ${this.adsWritten} ads`);
  }

  /**
   * Get total number of ads written
   */
  getAdsWritten(): number {
    return this.adsWritten + this.queue.length;
  }

  /**
   * Get number of ads pending in queue
   */
  getPendingCount(): number {
    return this.queue.length;
  }
}

