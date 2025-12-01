/**
 * Initial sync function - fetches all ads from a Meta Ads Library URL
 */

import { Ad, PageMetadata, InitialSyncOptions, SyncResult } from './storage/types';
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
import { extractPageIdFromUrl, extractEstimatedTotal } from './scraper/parser';
import {
  saveMetadata,
  loadMetadata,
  loadCheckpoint,
  deleteCheckpoint,
  loadAllAds,
} from './storage/fileSystem';
import { BatchWriter } from './utils/batchWriter';
import { ProgressTracker } from './utils/progress';
import { logger } from './utils/logger';
import { NavigationError, BlockedError } from './utils/errors';

const DEFAULT_OPTIONS: Required<InitialSyncOptions> = {
  max: Infinity,
  headless: true,
  timeout: 30000,
};

/**
 * Initial sync - fetches all ads from a Meta Ads Library URL
 * 
 * @param url - The Meta Ads Library URL to scrape
 * @param max - Optional maximum number of ads to fetch
 * @returns SyncResult with statistics about the sync
 */
export async function initialSync(
  url: string,
  options: InitialSyncOptions = {}
): Promise<SyncResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const startTime = Date.now();
  const errors: string[] = [];
  
  // Extract page ID from URL
  const pageId = extractPageIdFromUrl(url);
  if (!pageId) {
    throw new NavigationError(url, 'Could not extract page_id from URL');
  }

  logger.info(`Starting initial sync for page_id: ${pageId}`);
  logger.info(`URL: ${url}`);
  if (opts.max !== Infinity) {
    logger.info(`Max ads limit: ${opts.max}`);
  }

  // Initialize batch writer
  const batchWriter = new BatchWriter(pageId);
  
  // Check for existing checkpoint (resume capability)
  const checkpoint = await loadCheckpoint(pageId);
  if (checkpoint) {
    logger.info(`Found checkpoint: ${checkpoint.count} ads already fetched`);
  }

  // Set up graceful shutdown
  setupGracefulShutdown(async () => {
    await batchWriter.flush();
    await batchWriter.checkpoint();
  });

  let browser;
  let page;
  let cleanupInterceptor: (() => void) | null = null;
  let totalAdsFetched = 0;
  let pageName = '';

  try {
    // Launch browser
    browser = await launchBrowser(opts.headless);
    page = await createPage(browser);

    // Set up ad interceptor BEFORE navigation to catch all responses
    cleanupInterceptor = setupInterceptor(page, async (ads: Ad[]) => {
      // Get page name from first ad
      if (!pageName && ads.length > 0 && ads[0].page_name) {
        pageName = ads[0].page_name;
      }

      // Respect max limit
      const remainingCapacity = opts.max - totalAdsFetched;
      const adsToSave = ads.slice(0, remainingCapacity);

      if (adsToSave.length > 0) {
        await batchWriter.addBatch(adsToSave);
        totalAdsFetched += adsToSave.length;
        logger.info(`Captured ${adsToSave.length} ads (total: ${totalAdsFetched})`);
      }
    });

    // Navigate to URL
    await navigateToUrl(page, url);

    // Wait for initial page load and GraphQL responses
    logger.info('Waiting for page to load and initial GraphQL responses...');
    await randomDelay(3000, 5000);

    // Check for blocking (but don't fail immediately - try to continue)
    const isBlocked = await checkForBlocking(page);
    if (isBlocked) {
      // Take a screenshot for debugging
      try {
        await page.screenshot({ path: `blocked-${Date.now()}.png`, fullPage: true });
        logger.warn('Screenshot saved for debugging');
      } catch {
        // Ignore screenshot errors
      }
      
      // Provide helpful error message
      const errorMsg = [
        'Page appears to be blocked or requires login.',
        '',
        'Troubleshooting tips:',
        '1. Try running with headless: false to see what\'s happening',
        '2. Check if you need to be logged into Facebook',
        '3. Try accessing the URL manually in a browser first',
        '4. Wait a few minutes and try again (rate limiting)',
        '5. Check your IP address isn\'t blocked',
        '6. Try using a VPN or different network',
        '',
        'You can also try:',
        '- Running with headless: false to manually log in',
        '- Using puppeteer-extra-plugin-stealth (already installed)',
      ].join('\n');
      
      throw new BlockedError(errorMsg);
    }

    // Try to extract estimated total from page
    const content = await page.content();
    const estimatedTotal = extractEstimatedTotal(content);
    
    // Initialize progress tracker
    const progress = new ProgressTracker({
      estimatedTotal: estimatedTotal || undefined,
    });

    if (estimatedTotal) {
      logger.info(`Estimated total ads: ~${estimatedTotal}`);
    }

    logger.info('Starting to scroll and capture ads...');
    logger.info(`Current ads captured: ${totalAdsFetched}`);

    // Infinite scroll loop
    let lastHeight = 0;
    let noNewAdsTime = 0;
    const noNewAdsTimeout = opts.timeout;
    let scrollCount = 0;

    while (totalAdsFetched < opts.max) {
      scrollCount++;
      
      // Scroll to bottom
      await scrollToBottom(page);
      
      // Wait longer after scroll to let GraphQL responses come in
      await randomDelay(1500, 2500);
      
      // Give extra time for responses to process
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Check page height
      const newHeight = await getPageHeight(page);

      if (newHeight === lastHeight) {
        // No new content loaded
        noNewAdsTime += 1000;
        
        if (noNewAdsTime >= noNewAdsTimeout) {
          logger.info('No new ads for timeout period, assuming all ads loaded');
          break;
        }
      } else {
        // New content loaded
        noNewAdsTime = 0;
        lastHeight = newHeight;
      }

      // Check if max reached
      if (totalAdsFetched >= opts.max) {
        logger.info(`Reached max limit of ${opts.max} ads`);
        break;
      }

      // Log progress periodically
      if (scrollCount % 5 === 0) {
        logger.info(`Scroll ${scrollCount}: ${totalAdsFetched} ads captured, page height: ${newHeight}`);
      }
      
      // If we've scrolled a lot but got no ads, log warning
      if (scrollCount > 10 && totalAdsFetched === 0) {
        logger.warn(`Scrolled ${scrollCount} times but no ads captured yet. Check if GraphQL responses are being intercepted.`);
      }
    }
    
    logger.info(`Finished scrolling after ${scrollCount} scrolls. Total ads captured: ${totalAdsFetched}`);

    // Flush remaining ads
    await batchWriter.flush();

    // Log completion
    progress.logComplete();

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

    // Save metadata (always save, even if no ads were fetched)
    const existingMetadata = await loadMetadata(pageId);
    
    // Collect known ad IDs from all stored ads (including newly fetched ones)
    const fetchedAdIds: string[] = [];
    const activeAdIds: string[] = [];
    try {
      const allAds = await loadAllAds(pageId);
      for (const ad of allAds) {
        fetchedAdIds.push(ad.ad_archive_id);
        if (ad.is_active) {
          activeAdIds.push(ad.ad_archive_id);
        }
      }
    } catch {
      // If we can't load ads, use existing metadata
    }
    
    // Merge with existing metadata
    const existingKnownIds = existingMetadata?.known_ad_ids || [];
    const allKnownIds = [...new Set([...existingKnownIds, ...fetchedAdIds])];
    
    const metadata: PageMetadata = {
      page_id: pageId,
      page_name: pageName || existingMetadata?.page_name || '',
      last_synced: new Date().toISOString(),
      total_ads: allKnownIds.length || totalAdsFetched || existingMetadata?.total_ads || 0,
      known_ad_ids: allKnownIds,
      active_ad_ids: activeAdIds.length > 0 ? activeAdIds : (existingMetadata?.active_ad_ids || []),
    };
    
    // Always save metadata, even if no ads were fetched
    await saveMetadata(pageId, metadata);
    logger.info(`Metadata saved for page_id: ${pageId}, total_ads: ${metadata.total_ads}`);

    // Delete checkpoint on success
    if (errors.length === 0) {
      await deleteCheckpoint(pageId);
    }

    // Close browser
    await closeBrowser();
  }

  const duration = Date.now() - startTime;

  return {
    success: errors.length === 0,
    page_id: pageId,
    ads_fetched: totalAdsFetched,
    ads_new: totalAdsFetched,
    ads_updated: 0,
    errors,
    duration_ms: duration,
  };
}

// Legacy function signature for backward compatibility
export async function initialSyncLegacy(url: string, max?: number): Promise<SyncResult> {
  return initialSync(url, { max });
}

