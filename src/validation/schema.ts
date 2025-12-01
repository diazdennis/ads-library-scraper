/**
 * Schema validation for Meta Ads Library responses
 * Used to detect API changes quickly via unit tests
 */

import { ValidationError } from '../utils/errors';

/**
 * Required fields that MUST exist in every ad
 */
export const AD_REQUIRED_FIELDS = [
  'ad_archive_id',
  'page_id',
  'page_name',
  'is_active',
  'ad_creation_time',
  'ad_delivery_start_time',
  'publisher_platforms',
  'ad_snapshot_url',
] as const;

/**
 * Optional fields that may exist
 */
export const AD_OPTIONAL_FIELDS = [
  'ad_delivery_stop_time',
  'ad_creative_bodies',
  'ad_creative_link_titles',
  'ad_creative_link_captions',
  'ad_creative_link_descriptions',
  'collation_count',
  'demographic_distribution',
  'region_distribution',
  'impressions',
  'spend',
  'currency',
  'funding_entity',
  'bylines',
] as const;

/**
 * Expected types for each field
 */
export const AD_FIELD_TYPES: Record<string, string> = {
  ad_archive_id: 'string',
  page_id: 'string',
  page_name: 'string',
  is_active: 'boolean',
  ad_creation_time: 'number',
  ad_delivery_start_time: 'number',
  ad_delivery_stop_time: 'number',
  ad_snapshot_url: 'string',
  publisher_platforms: 'array',
  ad_creative_bodies: 'array',
  ad_creative_link_titles: 'array',
  ad_creative_link_captions: 'array',
  ad_creative_link_descriptions: 'array',
  collation_count: 'number',
  demographic_distribution: 'array',
  region_distribution: 'array',
  impressions: 'object',
  spend: 'object',
  currency: 'string',
  funding_entity: 'string',
  bylines: 'string',
};

/**
 * Valid publisher platform values
 */
export const VALID_PLATFORMS = [
  'facebook',
  'instagram',
  'messenger',
  'audience_network',
  'whatsapp',
  'oculus',
] as const;

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Get the type of a value as a string
 */
function getType(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/**
 * Validate a single ad against the expected schema
 */
export function validateAdSchema(ad: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!ad || typeof ad !== 'object') {
    return {
      valid: false,
      errors: ['Ad must be a non-null object'],
      warnings: [],
    };
  }

  const adObj = ad as Record<string, unknown>;

  // Check required fields
  for (const field of AD_REQUIRED_FIELDS) {
    if (!(field in adObj)) {
      errors.push(`Missing required field: ${field}`);
    } else if (adObj[field] === null || adObj[field] === undefined) {
      errors.push(`Required field is null/undefined: ${field}`);
    }
  }

  // Check field types for all present fields
  for (const [field, expectedType] of Object.entries(AD_FIELD_TYPES)) {
    if (field in adObj && adObj[field] !== null && adObj[field] !== undefined) {
      const actualType = getType(adObj[field]);
      if (actualType !== expectedType) {
        errors.push(`Field ${field} has wrong type: expected ${expectedType}, got ${actualType}`);
      }
    }
  }

  // Validate publisher_platforms values
  if (Array.isArray(adObj.publisher_platforms)) {
    for (const platform of adObj.publisher_platforms) {
      if (typeof platform === 'string' && !VALID_PLATFORMS.includes(platform as typeof VALID_PLATFORMS[number])) {
        warnings.push(`Unknown platform: ${platform}`);
      }
    }
  }

  // Validate ad_snapshot_url format
  if (typeof adObj.ad_snapshot_url === 'string') {
    if (!adObj.ad_snapshot_url.startsWith('http')) {
      warnings.push(`ad_snapshot_url doesn't look like a URL: ${adObj.ad_snapshot_url}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Validate an ad and throw if invalid
 */
export function assertValidAd(ad: unknown): void {
  const result = validateAdSchema(ad);
  if (!result.valid) {
    throw new ValidationError(result.errors);
  }
}

/**
 * Validate the structure of a GraphQL response
 */
export function validateGraphQLResponse(response: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!response || typeof response !== 'object') {
    return {
      valid: false,
      errors: ['Response must be a non-null object'],
      warnings: [],
    };
  }

  const resp = response as Record<string, unknown>;

  // Check for data property
  if (!('data' in resp)) {
    errors.push('Response missing "data" property');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

