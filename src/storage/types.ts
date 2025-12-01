/**
 * Types for Meta Ads Library Scraper
 */

// Demographic distribution data for EU transparency
export interface DemographicData {
  percentage: string;
  age: string;
  gender: string;
}

// Region distribution data
export interface RegionData {
  percentage: string;
  region: string;
}

// Impression range (Meta provides ranges, not exact numbers)
export interface ImpressionRange {
  lower_bound: string;
  upper_bound: string;
}

// Spend range
export interface SpendRange {
  lower_bound: string;
  upper_bound: string;
  currency: string;
}

/**
 * Main Ad interface representing a single ad from Meta Ads Library
 */
export interface Ad {
  // Core identifiers
  ad_archive_id: string;
  page_id: string;
  page_name: string;

  // Status and timing
  is_active: boolean;
  ad_creation_time: number;
  ad_delivery_start_time: number;
  ad_delivery_stop_time?: number; // Optional - only if ad stopped

  // Creative content (arrays for multiple versions)
  ad_creative_bodies: string[];
  ad_creative_link_titles: string[];
  ad_creative_link_captions: string[];
  ad_creative_link_descriptions: string[];

  // Media references (URLs only - no downloads)
  ad_snapshot_url: string;

  // Distribution platforms
  publisher_platforms: string[]; // ['facebook', 'instagram', 'messenger', 'audience_network']

  // Versioning
  collation_count: number; // Number of ad versions

  // Targeting (for ads with EU transparency)
  demographic_distribution?: DemographicData[];
  region_distribution?: RegionData[];

  // Spend and impressions (ranges)
  impressions?: ImpressionRange;
  spend?: SpendRange;
  currency?: string;

  // Political/issue ads
  funding_entity?: string;
  bylines?: string;

  // Store complete raw response for future-proofing
  raw_data: Record<string, unknown>;
}

/**
 * Metadata stored for each page to track sync state
 */
export interface PageMetadata {
  page_id: string;
  page_name: string;
  last_synced: string; // ISO timestamp
  total_ads: number;
  known_ad_ids: string[]; // All ad IDs ever seen
  active_ad_ids: string[]; // Ads that were is_active:true at last sync
}

/**
 * Checkpoint for resume capability
 */
export interface SyncCheckpoint {
  page_id: string;
  last_ad_id: string;
  count: number;
  started_at: string;
}

/**
 * GraphQL response structure from Meta Ads Library
 */
export interface GraphQLAdResponse {
  data?: {
    ad_library_main?: {
      search_results_connection?: {
        edges?: Array<{
          node?: RawAdNode;
        }>;
        page_info?: {
          has_next_page: boolean;
          end_cursor?: string;
        };
      };
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Raw ad node from GraphQL response (before normalization)
 */
export interface RawAdNode {
  ad_archive_id?: string;
  archive_id?: string;
  id?: string;
  page_id?: string;
  page_name?: string;
  is_active?: boolean;
  ad_creation_time?: number | string;
  ad_delivery_start_time?: number | string;
  ad_delivery_stop_time?: number | string;
  ad_creative_bodies?: string[];
  ad_creative_link_titles?: string[];
  ad_creative_link_captions?: string[];
  ad_creative_link_descriptions?: string[];
  ad_snapshot_url?: string;
  publisher_platforms?: string[];
  collation_count?: number;
  demographic_distribution?: DemographicData[];
  region_distribution?: RegionData[];
  impressions?: ImpressionRange;
  spend?: SpendRange;
  currency?: string;
  funding_entity?: string;
  bylines?: string;
  [key: string]: unknown;
}

/**
 * Result from initial or incremental sync
 */
export interface SyncResult {
  success: boolean;
  page_id: string;
  ads_fetched: number;
  ads_new: number;
  ads_updated: number;
  errors: string[];
  duration_ms: number;
}

/**
 * Options for initial sync
 */
export interface InitialSyncOptions {
  max?: number; // Maximum number of ads to fetch
  headless?: boolean; // Run browser in headless mode (default: true)
  timeout?: number; // Timeout in ms for no new ads (default: 30000)
}

/**
 * Options for incremental sync
 */
export interface IncrementalSyncOptions {
  max?: number;
  headless?: boolean;
  timeout?: number;
  checkActiveStatus?: boolean; // Whether to verify active status of existing ads
}

