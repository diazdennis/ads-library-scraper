/**
 * Meta Ads Library Scraper
 * 
 * A system to fetch, store, and incrementally sync ads from the Meta (Facebook) Ads Library.
 */

// Main sync functions
export { initialSync } from './initialSync';
export { incrementalSync } from './incrementalSync';

// Types
export type {
  Ad,
  PageMetadata,
  SyncResult,
  SyncCheckpoint,
  InitialSyncOptions,
  IncrementalSyncOptions,
  DemographicData,
  RegionData,
  ImpressionRange,
  SpendRange,
} from './storage/types';

// Storage utilities
export {
  saveAd,
  loadAd,
  loadAllAds,
  saveMetadata,
  loadMetadata,
  listPageIds,
  getAdCount,
} from './storage/fileSystem';

// Validation
export {
  validateAdSchema,
  assertValidAd,
  AD_REQUIRED_FIELDS,
  AD_OPTIONAL_FIELDS,
  AD_FIELD_TYPES,
} from './validation/schema';

// Parser utilities
export {
  extractPageIdFromUrl,
  constructAdsLibraryUrl,
  normalizeAd,
} from './scraper/parser';

// Logger
export { logger, LogLevel } from './utils/logger';

// Errors
export {
  ScraperError,
  NavigationError,
  TimeoutError,
  ParseError,
  StorageError,
  ValidationError,
  BlockedError,
} from './utils/errors';

