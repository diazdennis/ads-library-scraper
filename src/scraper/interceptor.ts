/**
 * GraphQL response interceptor for Meta Ads Library
 */

import { Page, HTTPResponse } from 'puppeteer';
import { Ad } from '../storage/types';
import { parseGraphQLResponse } from './parser';
import { logger } from '../utils/logger';

export type AdCallback = (ads: Ad[]) => void | Promise<void>;

/**
 * Set up GraphQL response interception on a page
 */
export function setupInterceptor(
  page: Page,
  onAds: AdCallback
): () => void {
  const seenAdIds = new Set<string>();

  let requestCount = 0;
  let graphqlCount = 0;
  const allRequests: Array<{ url: string; status: number; type: string }> = [];

  const responseHandler = async (response: HTTPResponse) => {
    requestCount++;
    const url = response.url();
    const status = response.status();
    const request = response.request();
    const resourceType = request.resourceType();

    // Log all requests for first 20 to see what's happening
    if (requestCount <= 20) {
      allRequests.push({ url, status, type: resourceType });
      logger.debug(`[Request ${requestCount}] ${resourceType.toUpperCase()} ${status}: ${url.substring(0, 150)}`);
    }

    // Check if this is a GraphQL endpoint (more flexible matching)
    if (!isGraphQLEndpoint(url)) {
      return;
    }

    graphqlCount++;
    logger.info(`[${graphqlCount}] GraphQL request detected: ${url.substring(0, 150)}...`);

    try {
      // Check content type (be more lenient)
      const contentType = response.headers()['content-type'] || '';
      const isJsonLike = contentType.includes('json') || 
                        contentType.includes('javascript') ||
                        contentType.includes('text') ||
                        contentType === '';

      if (!isJsonLike) {
        if (graphqlCount <= 5) {
          logger.debug(`[${graphqlCount}] Skipping non-JSON response: ${contentType}`);
        }
        return;
      }

      // Get response body
      const body = await response.text();
      
      // Skip empty responses
      if (!body || body.length < 10) {
        if (graphqlCount <= 5) {
          logger.debug(`[${graphqlCount}] Skipping empty response (${body?.length || 0} chars)`);
        }
        return;
      }

      // Parse the response
      const ads = parseGraphQLResponse(body);

      logger.info(`[${graphqlCount}] Parsed ${ads.length} ads from response`);

      if (ads.length > 0) {
        // Filter out duplicates
        const newAds = ads.filter((ad) => {
          if (seenAdIds.has(ad.ad_archive_id)) {
            return false;
          }
          seenAdIds.add(ad.ad_archive_id);
          return true;
        });

        if (newAds.length > 0) {
          logger.info(`✓ Intercepted ${newAds.length} new ads from GraphQL response (total seen: ${seenAdIds.size})`);
          await onAds(newAds);
        } else {
          logger.info(`Found ${ads.length} ads but all were duplicates (total unique: ${seenAdIds.size})`);
        }
      } else {
        logger.warn(`[${graphqlCount}] No ads found in GraphQL response that passed ad data check`);
      }
    } catch (error) {
      // Log but don't throw - we don't want to break on parsing errors
      logger.warn(`Failed to process GraphQL response from ${url}: ${error}`);
      if (graphqlCount <= 3) {
        logger.debug(`Error details: ${error instanceof Error ? error.stack : String(error)}`);
      }
    }
  };

  // Attach the handler
  page.on('response', responseHandler);

  // Log interceptor setup
  logger.info('GraphQL interceptor set up and listening for responses');

  // Return cleanup function
  return () => {
    page.off('response', responseHandler);
    logger.info(`\n========== Network Request Summary ==========`);
    logger.info(`Total requests processed: ${requestCount}`);
    logger.info(`GraphQL requests found: ${graphqlCount}`);
    logger.info(`Unique ads seen: ${seenAdIds.size}`);
    if (allRequests.length > 0) {
      logger.info(`\nFirst ${allRequests.length} requests:`);
      allRequests.forEach((req, i) => {
        logger.info(`  ${i + 1}. [${req.type}] ${req.status}: ${req.url.substring(0, 100)}`);
      });
    }
    logger.info(`==========================================\n`);
    seenAdIds.clear();
  };
}

/**
 * Check if a URL is a GraphQL endpoint
 * Facebook uses various endpoints, so we check for common patterns
 */
function isGraphQLEndpoint(url: string): boolean {
  const lowerUrl = url.toLowerCase();
  return (
    lowerUrl.includes('/api/graphql') ||
    lowerUrl.includes('/graphql') ||
    lowerUrl.includes('graphql') ||
    lowerUrl.includes('/api/') ||  // Facebook API endpoints
    lowerUrl.includes('?doc_id=') ||  // GraphQL document IDs
    lowerUrl.includes('&doc_id=') ||
    (lowerUrl.includes('facebook.com') && lowerUrl.includes('/api/'))
  );
}

/**
 * Wait for new ads to be intercepted
 */
export function waitForAds(
  page: Page,
  timeout: number = 10000
): Promise<Ad[]> {
  return new Promise((resolve, reject) => {
    const collectedAds: Ad[] = [];
    let timeoutId: NodeJS.Timeout;

    const cleanup = setupInterceptor(page, (ads) => {
      collectedAds.push(...ads);
    });

    timeoutId = setTimeout(() => {
      cleanup();
      resolve(collectedAds);
    }, timeout);

    // Also resolve early if page errors
    page.once('error', (error) => {
      clearTimeout(timeoutId);
      cleanup();
      reject(error);
    });
  });
}

/**
 * Create an ad collector that accumulates ads over time
 */
export function createAdCollector(page: Page): {
  getAds: () => Ad[];
  getNewAdsCount: () => number;
  reset: () => void;
  cleanup: () => void;
} {
  const collectedAds: Ad[] = [];
  let newAdsCount = 0;

  const cleanup = setupInterceptor(page, (ads) => {
    collectedAds.push(...ads);
    newAdsCount += ads.length;
  });

  return {
    getAds: () => [...collectedAds],
    getNewAdsCount: () => {
      const count = newAdsCount;
      newAdsCount = 0;
      return count;
    },
    reset: () => {
      collectedAds.length = 0;
      newAdsCount = 0;
    },
    cleanup,
  };
}

