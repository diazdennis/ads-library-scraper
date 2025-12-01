/**
 * Incremental sync function - fetches only new or updated ads
 */

import { Ad, PageMetadata, IncrementalSyncOptions, SyncResult } from './storage/types';
import {
  launchBrowser,
  closeBrowser,
  createPage,
  navigateToUrl,
  scrollToBottom,
  getPageHeight,
  randomDelay,
  checkForBlocking,
  setupGracefulShutdown,
} from './scraper/browser';
import { setupInterceptor } from './scraper/interceptor';
import { constructAdsLibraryUrl } from './scraper/parser';
import {
  saveAd,
  loadAd,
  loadMetadata,
  saveMetadata,
} from './storage/fileSystem';
import { BatchWriter } from './utils/batchWriter';
import { ProgressTracker } from './utils/progress';
import { logger } from './utils/logger';
import { BlockedError, ScraperError } from './utils/errors';

const DEFAULT_OPTIONS: Required<IncrementalSyncOptions> = {
  max: 5,
  headless: true,
  timeout: 30000,
  checkActiveStatus: true,
};

/**
 * Incremental sync - fetches only new or updated ads for a page
 * 
 * @param pageId - The page ID to sync
 * @param options - Sync options
 * @returns SyncResult with statistics about the sync
 */
export async function incrementalSync(
  pageId: string,
  options: IncrementalSyncOptions = {}
): Promise<SyncResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const startTime = Date.now();
  const errors: string[] = [];

  logger.info(`Starting incremental sync for page_id: ${pageId}`);

  // Load existing metadata
  const metadata = await loadMetadata(pageId);
  if (!metadata) {
    throw new ScraperError(
      `No metadata found for page_id: ${pageId}. Run initialSync first.`
    );
  }

  logger.info(`Last synced: ${metadata.last_synced}`);
  logger.info(`Known ads: ${metadata.known_ad_ids.length}`);
  logger.info(`Previously active ads: ${metadata.active_ad_ids.length}`);

  // Track known ad IDs for quick lookup
  const knownAdIds = new Set(metadata.known_ad_ids);
  const previouslyActiveIds = new Set(metadata.active_ad_ids);

  // Initialize counters
  let newAdsCount = 0;
  let updatedAdsCount = 0;
  const newAdIds: string[] = [];
  const currentlyActiveIds: string[] = [];
  let pageName = metadata.page_name;

  // Initialize batch writer
  const batchWriter = new BatchWriter(pageId);

  // Set up graceful shutdown
  setupGracefulShutdown(async () => {
    await batchWriter.flush();
  });

  let browser;
  let page;
  let cleanupInterceptor: (() => void) | null = null;

  try {
    // Launch browser
    browser = await launchBrowser(opts.headless);
    page = await createPage(browser);

    // Step 1: Fetch new ads (newest first, stop when we hit a known ad)
    logger.info('Step 1: Fetching new ads...');
    
    const newAdsUrl = constructAdsLibraryUrl(pageId, { activeOnly: false });
    await navigateToUrl(page, newAdsUrl);

    // Wait a bit for page to load
    await randomDelay(2000, 3000);

    // Check for blocking
    const isBlocked = await checkForBlocking(page);
    if (isBlocked) {
      const errorMsg = [
        'Page appears to be blocked or requires login.',
        'Try running with headless: false or check your network connection.',
      ].join('\n');
      throw new BlockedError(errorMsg);
    }

    // Track if we should stop scrolling (hit known ads)
    let hitKnownAd = false;
    let consecutiveKnownAds = 0;
    const STOP_AFTER_KNOWN = 5; // Stop after seeing 5 consecutive known ads

    // Set up ad interceptor for new ads
    cleanupInterceptor = setupInterceptor(page, async (ads: Ad[]) => {
      for (const ad of ads) {
        // Update page name
        if (!pageName && ad.page_name) {
          pageName = ad.page_name;
        }

        // Track active status
        if (ad.is_active) {
          currentlyActiveIds.push(ad.ad_archive_id);
        }

        if (knownAdIds.has(ad.ad_archive_id)) {
          // Known ad - check if status changed
          consecutiveKnownAds++;
          
          if (opts.checkActiveStatus) {
            const existingAd = await loadAd(pageId, ad.ad_archive_id);
            if (existingAd && existingAd.is_active !== ad.is_active) {
              // Status changed, update it
              await saveAd(pageId, ad);
              updatedAdsCount++;
              logger.debug(`Updated ad ${ad.ad_archive_id}: is_active changed to ${ad.is_active}`);
            }
          }

          if (consecutiveKnownAds >= STOP_AFTER_KNOWN) {
            hitKnownAd = true;
          }
        } else {
          // New ad
          consecutiveKnownAds = 0;
          await batchWriter.add(ad);
          newAdsCount++;
          newAdIds.push(ad.ad_archive_id);
          knownAdIds.add(ad.ad_archive_id);
          logger.debug(`New ad found: ${ad.ad_archive_id}`);
        }
      }
    });

    // Scroll to load new ads
    let lastHeight = 0;
    let noNewContentTime = 0;
    const noNewContentTimeout = opts.timeout;
    const progress = new ProgressTracker({ logInterval: 20 });

    while (!hitKnownAd) {
      await scrollToBottom(page);
      await randomDelay(800, 1500);

      const newHeight = await getPageHeight(page);

      if (newHeight === lastHeight) {
        noNewContentTime += 1000;
        if (noNewContentTime >= noNewContentTimeout) {
          logger.info('No new content, finished loading');
          break;
        }
      } else {
        noNewContentTime = 0;
        lastHeight = newHeight;
      }

      progress.increment(0); // Just for timing
      await randomDelay(500, 1000);
    }

    // Flush new ads
    await batchWriter.flush();

    if (cleanupInterceptor) {
      cleanupInterceptor();
      cleanupInterceptor = null;
    }

    logger.info(`Found ${newAdsCount} new ads`);

    // Step 2: Check status of previously active ads
    if (opts.checkActiveStatus && previouslyActiveIds.size > 0) {
      logger.info('Step 2: Checking status of previously active ads...');
      
      // Load active-only view to see which ads are still active
      const activeAdsUrl = constructAdsLibraryUrl(pageId, { activeOnly: true });
      await navigateToUrl(page, activeAdsUrl);

      const currentActiveSet = new Set<string>();

      // Set up interceptor to collect active ad IDs
      cleanupInterceptor = setupInterceptor(page, async (ads: Ad[]) => {
        for (const ad of ads) {
          currentActiveSet.add(ad.ad_archive_id);
        }
      });

      // Scroll through active ads
      lastHeight = 0;
      noNewContentTime = 0;

      while (true) {
        await scrollToBottom(page);
        await randomDelay(800, 1500);

        const newHeight = await getPageHeight(page);

        if (newHeight === lastHeight) {
          noNewContentTime += 1000;
          if (noNewContentTime >= opts.timeout / 2) {
            break;
          }
        } else {
          noNewContentTime = 0;
          lastHeight = newHeight;
        }
      }

      if (cleanupInterceptor) {
        cleanupInterceptor();
        cleanupInterceptor = null;
      }

      // Check for ads that became inactive
      for (const adId of previouslyActiveIds) {
        if (!currentActiveSet.has(adId)) {
          // This ad is no longer active
          const existingAd = await loadAd(pageId, adId);
          if (existingAd && existingAd.is_active) {
            existingAd.is_active = false;
            existingAd.ad_delivery_stop_time = Date.now();
            await saveAd(pageId, existingAd);
            updatedAdsCount++;
            logger.debug(`Ad ${adId} is now inactive`);
          }
        } else {
          // Still active
          currentlyActiveIds.push(adId);
        }
      }

      logger.info(`Updated ${updatedAdsCount} ads with status changes`);
    }

  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    errors.push(errorMsg);
    logger.error(`Sync error: ${errorMsg}`);
  } finally {
    // Cleanup
    if (cleanupInterceptor) {
      cleanupInterceptor();
    }

    // Flush any remaining writes
    await batchWriter.flush();

    // Update metadata
    const updatedMetadata: PageMetadata = {
      page_id: pageId,
      page_name: pageName,
      last_synced: new Date().toISOString(),
      total_ads: knownAdIds.size,
      known_ad_ids: Array.from(knownAdIds),
      active_ad_ids: [...new Set(currentlyActiveIds)],
    };
    await saveMetadata(pageId, updatedMetadata);

    // Close browser
    await closeBrowser();
  }

  const duration = Date.now() - startTime;

  logger.info(`Incremental sync complete: ${newAdsCount} new, ${updatedAdsCount} updated`);

  return {
    success: errors.length === 0,
    page_id: pageId,
    ads_fetched: newAdsCount + updatedAdsCount,
    ads_new: newAdsCount,
    ads_updated: updatedAdsCount,
    errors,
    duration_ms: duration,
  };
}

