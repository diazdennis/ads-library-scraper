/**
 * Parser for GraphQL responses from Meta Ads Library
 */

import { Ad, RawAdNode } from '../storage/types';
import { ParseError } from '../utils/errors';
import { logger } from '../utils/logger';

/**
 * Parse a GraphQL response and extract ads
 */
export function parseGraphQLResponse(responseBody: string): Ad[] {
  try {
    const json = JSON.parse(responseBody);
    return extractAdsFromResponse(json);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new ParseError('Invalid JSON in response', responseBody.substring(0, 500));
    }
    throw error;
  }
}

/**
 * Extract ads from parsed GraphQL response
 */
export function extractAdsFromResponse(response: unknown): Ad[] {
  if (!response || typeof response !== 'object') {
    return [];
  }

  const ads: Ad[] = [];
  
  // Recursively search for ad data in the response
  findAdsInObject(response as Record<string, unknown>, ads);
  
  return ads;
}

/**
 * Recursively search for ad nodes in an object
 */
function findAdsInObject(obj: Record<string, unknown>, ads: Ad[]): void {
  // Check for edges array (GraphQL connection pattern)
  if (Array.isArray(obj.edges)) {
    for (const edge of obj.edges) {
      if (edge && typeof edge === 'object' && 'node' in edge) {
        const node = edge.node as any;
        
        // NEW: Check for collated_results array (Facebook's actual structure)
        if (Array.isArray(node.collated_results)) {
          for (const collated of node.collated_results) {
            if (collated && typeof collated === 'object') {
              // Transform collated_result to RawAdNode format
              const rawAd = transformCollatedResultToRawAd(collated);
              if (rawAd && isAdNode(rawAd)) {
                try {
                  const ad = normalizeAd(rawAd);
                  ads.push(ad);
                } catch (error) {
                  logger.debug(`Failed to normalize collated ad: ${error}`);
                }
              }
            }
          }
        }
        
        // OLD: Direct node check (fallback)
        if (isAdNode(node as RawAdNode)) {
          try {
            const ad = normalizeAd(node as RawAdNode);
            ads.push(ad);
          } catch (error) {
            logger.debug(`Failed to normalize ad: ${error}`);
          }
        }
      }
    }
  }

  // Check for results array
  if (Array.isArray(obj.results)) {
    for (const result of obj.results) {
      if (result && typeof result === 'object' && isAdNode(result as RawAdNode)) {
        try {
          const ad = normalizeAd(result as RawAdNode);
          ads.push(ad);
        } catch (error) {
          logger.debug(`Failed to normalize ad: ${error}`);
        }
      }
    }
  }

  // Recursively search nested objects
  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      findAdsInObject(value as Record<string, unknown>, ads);
    }
  }
}

/**
 * Transform Facebook's collated_result structure to RawAdNode
 */
function transformCollatedResultToRawAd(collated: any): RawAdNode | null {
  if (!collated.ad_archive_id) {
    return null;
  }

  const snapshot = collated.snapshot || {};
  const cards = snapshot.cards || [];
  
  // Extract ad creative bodies from cards
  const ad_creative_bodies: string[] = [];
  const ad_creative_link_titles: string[] = [];
  const ad_creative_link_captions: string[] = [];
  const ad_creative_link_descriptions: string[] = [];
  
  for (const card of cards) {
    if (card.body) ad_creative_bodies.push(card.body);
    if (card.title) ad_creative_link_titles.push(card.title);
    if (card.caption) ad_creative_link_captions.push(card.caption);
    if (card.link_description) ad_creative_link_descriptions.push(card.link_description);
  }

  // Build ad snapshot URL
  const ad_snapshot_url = `https://www.facebook.com/ads/archive/render_ad/?id=${collated.ad_archive_id}`;

  // Extract publisher platforms - Facebook uses singular "publisher_platform" field
  const publisher_platforms: string[] = [];
  if (collated.publisher_platform) {
    // It's a single string, convert to array
    publisher_platforms.push(collated.publisher_platform);
  } else if (Array.isArray(collated.publisher_platforms)) {
    publisher_platforms.push(...collated.publisher_platforms);
  } else if (collated.publisher_platforms) {
    publisher_platforms.push(collated.publisher_platforms);
  } else {
    publisher_platforms.push('facebook'); // Default
  }

  // Extract timestamps - Facebook uses start_date and end_date
  let ad_creation_time: number | undefined;
  let ad_delivery_start_time: number | undefined;
  let ad_delivery_stop_time: number | undefined;
  
  // Try to get creation time from start_date or other fields
  if (collated.start_date) {
    ad_delivery_start_time = typeof collated.start_date === 'number' 
      ? collated.start_date 
      : new Date(collated.start_date).getTime();
    ad_creation_time = ad_delivery_start_time; // Use start as creation if no separate field
  }
  
  if (collated.end_date) {
    ad_delivery_stop_time = typeof collated.end_date === 'number'
      ? collated.end_date
      : new Date(collated.end_date).getTime();
  }

  // Fallback to other timestamp fields if available
  if (!ad_creation_time && collated.ad_creation_time) {
    ad_creation_time = typeof collated.ad_creation_time === 'number' 
      ? collated.ad_creation_time 
      : new Date(collated.ad_creation_time).getTime();
  }

  if (!ad_delivery_start_time && collated.ad_delivery_start_time) {
    ad_delivery_start_time = typeof collated.ad_delivery_start_time === 'number'
      ? collated.ad_delivery_start_time
      : new Date(collated.ad_delivery_start_time).getTime();
  }

  // Default to current time if no timestamps found
  if (!ad_creation_time) {
    ad_creation_time = Date.now();
  }
  if (!ad_delivery_start_time) {
    ad_delivery_start_time = ad_creation_time;
  }

  // Determine is_active - use the field from response, or check end_date
  let is_active = collated.is_active;
  if (is_active === undefined) {
    is_active = !collated.end_date || 
               (ad_delivery_stop_time && ad_delivery_stop_time > Date.now());
  }

  // Extract spend and impressions
  let spend: any = undefined;
  if (collated.spend) {
    spend = collated.spend;
  }

  let impressions: any = undefined;
  if (collated.impressions_with_index) {
    impressions = collated.impressions_with_index;
  }

  return {
    ad_archive_id: String(collated.ad_archive_id),
    page_id: String(collated.page_id || snapshot.page_id || ''),
    page_name: snapshot.page_name || collated.page_name || '',
    is_active: Boolean(is_active),
    ad_creation_time,
    ad_delivery_start_time,
    ad_delivery_stop_time,
    ad_creative_bodies: ad_creative_bodies.length > 0 ? ad_creative_bodies : undefined,
    ad_creative_link_titles: ad_creative_link_titles.length > 0 ? ad_creative_link_titles : undefined,
    ad_creative_link_captions: ad_creative_link_captions.length > 0 ? ad_creative_link_captions : undefined,
    ad_creative_link_descriptions: ad_creative_link_descriptions.length > 0 ? ad_creative_link_descriptions : undefined,
    ad_snapshot_url,
    publisher_platforms: publisher_platforms.length > 0 ? publisher_platforms : ['facebook'],
    collation_count: collated.collation_count || 1,
    spend,
    impressions,
    currency: collated.currency,
    raw_data: collated, // Store the full collated result
  };
}

/**
 * Check if an object looks like an ad node
 */
function isAdNode(node: RawAdNode): boolean {
  // Must have some form of ID
  const hasId = !!(node.ad_archive_id || node.archive_id || node.id);
  
  // Must have page info
  const hasPageInfo = !!(node.page_id || node.page_name);
  
  // Must have some ad-specific field
  const hasAdField = !!(
    node.ad_snapshot_url || 
    node.ad_creative_bodies || 
    node.publisher_platforms ||
    node.ad_creation_time
  );

  return hasId && (hasPageInfo || hasAdField);
}

/**
 * Normalize raw ad data to standard Ad interface
 */
export function normalizeAd(raw: RawAdNode): Ad {
  // Get the ad ID (may be in different fields)
  const adId = raw.ad_archive_id || raw.archive_id || raw.id;
  
  if (!adId) {
    throw new ParseError('Ad has no ID', raw);
  }

  // Parse timestamps (may be string or number)
  const creationTime = parseTimestamp(raw.ad_creation_time);
  const startTime = parseTimestamp(raw.ad_delivery_start_time);
  const stopTime = raw.ad_delivery_stop_time 
    ? parseTimestamp(raw.ad_delivery_stop_time) 
    : undefined;

  // Determine is_active status
  let isActive = raw.is_active ?? true;
  if (stopTime && stopTime < Date.now()) {
    isActive = false;
  }

  const ad: Ad = {
    ad_archive_id: String(adId),
    page_id: String(raw.page_id || ''),
    page_name: String(raw.page_name || ''),
    is_active: isActive,
    ad_creation_time: creationTime,
    ad_delivery_start_time: startTime || creationTime,
    ad_delivery_stop_time: stopTime,
    ad_creative_bodies: normalizeStringArray(raw.ad_creative_bodies),
    ad_creative_link_titles: normalizeStringArray(raw.ad_creative_link_titles),
    ad_creative_link_captions: normalizeStringArray(raw.ad_creative_link_captions),
    ad_creative_link_descriptions: normalizeStringArray(raw.ad_creative_link_descriptions),
    ad_snapshot_url: String(raw.ad_snapshot_url || ''),
    publisher_platforms: normalizeStringArray(raw.publisher_platforms),
    collation_count: Number(raw.collation_count) || 1,
    demographic_distribution: raw.demographic_distribution,
    region_distribution: raw.region_distribution,
    impressions: raw.impressions,
    spend: raw.spend,
    currency: raw.currency,
    funding_entity: raw.funding_entity,
    bylines: raw.bylines,
    raw_data: raw as Record<string, unknown>,
  };

  return ad;
}

/**
 * Parse a timestamp that may be string or number
 */
function parseTimestamp(value: unknown): number {
  if (typeof value === 'number') {
    // If it's in seconds (Unix timestamp), convert to milliseconds
    if (value < 10000000000) {
      return value * 1000;
    }
    return value;
  }
  
  if (typeof value === 'string') {
    // Try parsing as number first
    const num = parseInt(value, 10);
    if (!isNaN(num)) {
      if (num < 10000000000) {
        return num * 1000;
      }
      return num;
    }
    
    // Try parsing as date string
    const date = new Date(value);
    if (!isNaN(date.getTime())) {
      return date.getTime();
    }
  }
  
  return Date.now();
}

/**
 * Normalize a value to string array
 */
function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v));
  }
  if (typeof value === 'string') {
    return [value];
  }
  return [];
}

/**
 * Extract page ID from a Meta Ads Library URL
 */
export function extractPageIdFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    return urlObj.searchParams.get('view_all_page_id');
  } catch {
    // Try regex fallback
    const match = url.match(/view_all_page_id=(\d+)/);
    return match ? match[1] : null;
  }
}

/**
 * Construct a Meta Ads Library URL for a page
 */
export function constructAdsLibraryUrl(
  pageId: string,
  options: { activeOnly?: boolean; country?: string } = {}
): string {
  const activeStatus = options.activeOnly ? 'active' : 'all';
  const country = options.country || 'ALL';
  
  return `https://www.facebook.com/ads/library/?active_status=${activeStatus}&ad_type=all&country=${country}&is_targeted_country=false&media_type=all&search_type=page&view_all_page_id=${pageId}`;
}

/**
 * Extract estimated total from page content
 */
export function extractEstimatedTotal(content: string): number | null {
  // Look for "~X results" or "About X results" patterns
  const patterns = [
    /~(\d+(?:,\d+)?)\s*results?/i,
    /about\s+(\d+(?:,\d+)?)\s*results?/i,
    /(\d+(?:,\d+)?)\s*results?/i,
  ];

  for (const pattern of patterns) {
    const match = content.match(pattern);
    if (match) {
      return parseInt(match[1].replace(/,/g, ''), 10);
    }
  }

  return null;
}

