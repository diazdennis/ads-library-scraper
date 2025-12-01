/**
 * Schema validation tests - detect API structure changes
 * 
 * Purpose: Facebook may change their GraphQL API, so these tests help detect
 * changes quickly so that we can release updates.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  validateAdSchema,
  assertValidAd,
  AD_REQUIRED_FIELDS,
  AD_FIELD_TYPES,
  VALID_PLATFORMS,
  ValidationResult,
} from '../src/validation/schema';
import { extractAdsFromResponse } from '../src/scraper/parser';
import { Ad } from '../src/storage/types';

// Load fixtures
const fixturesDir = path.join(__dirname, 'fixtures');
const sampleResponse = JSON.parse(
  fs.readFileSync(path.join(fixturesDir, 'sampleAdResponse.json'), 'utf-8')
);
const minimalResponse = JSON.parse(
  fs.readFileSync(path.join(fixturesDir, 'minimalAdResponse.json'), 'utf-8')
);

describe('Schema Validation - Required Fields', () => {
  let validAd: Ad;

  beforeAll(() => {
    const ads = extractAdsFromResponse(sampleResponse);
    validAd = ads[0];
  });

  it('should validate a complete ad successfully', () => {
    const result = validateAdSchema(validAd);
    
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should have all required fields defined', () => {
    // This test ensures our schema definition includes all expected required fields
    const expectedRequiredFields = [
      'ad_archive_id',
      'page_id',
      'page_name',
      'is_active',
      'ad_creation_time',
      'ad_delivery_start_time',
      'publisher_platforms',
      'ad_snapshot_url',
    ];

    for (const field of expectedRequiredFields) {
      expect(AD_REQUIRED_FIELDS).toContain(field);
    }
  });

  it('should fail if required field is missing', () => {
    const adWithoutId = { ...validAd } as Partial<Ad>;
    delete adWithoutId.ad_archive_id;

    const result = validateAdSchema(adWithoutId);

    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('ad_archive_id'))).toBe(true);
  });

  it('should fail if required field is null', () => {
    const adWithNullField = { ...validAd, page_id: null };

    const result = validateAdSchema(adWithNullField);

    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('page_id'))).toBe(true);
  });

  it('should check all required fields exist in parsed ad', () => {
    for (const field of AD_REQUIRED_FIELDS) {
      expect(validAd).toHaveProperty(field);
      expect((validAd as unknown as Record<string, unknown>)[field]).not.toBeNull();
      expect((validAd as unknown as Record<string, unknown>)[field]).not.toBeUndefined();
    }
  });
});

describe('Schema Validation - Field Types', () => {
  let validAd: Ad;

  beforeAll(() => {
    const ads = extractAdsFromResponse(sampleResponse);
    validAd = ads[0];
  });

  it('should validate field types correctly', () => {
    // Check each field has the expected type
    expect(typeof validAd.ad_archive_id).toBe('string');
    expect(typeof validAd.page_id).toBe('string');
    expect(typeof validAd.page_name).toBe('string');
    expect(typeof validAd.is_active).toBe('boolean');
    expect(typeof validAd.ad_creation_time).toBe('number');
    expect(typeof validAd.ad_delivery_start_time).toBe('number');
    expect(typeof validAd.ad_snapshot_url).toBe('string');
    expect(Array.isArray(validAd.publisher_platforms)).toBe(true);
  });

  it('should fail on wrong field type', () => {
    const adWithWrongType = { 
      ...validAd, 
      is_active: 'yes' as unknown as boolean  // string instead of boolean
    };

    const result = validateAdSchema(adWithWrongType);

    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('is_active') && e.includes('type'))).toBe(true);
  });

  it('should validate array fields are arrays', () => {
    expect(Array.isArray(validAd.ad_creative_bodies)).toBe(true);
    expect(Array.isArray(validAd.ad_creative_link_titles)).toBe(true);
    expect(Array.isArray(validAd.ad_creative_link_captions)).toBe(true);
    expect(Array.isArray(validAd.publisher_platforms)).toBe(true);
  });

  it('should have correct type definitions for all fields', () => {
    // Verify our type definitions cover key fields
    const expectedTypes: Record<string, string> = {
      ad_archive_id: 'string',
      page_id: 'string',
      is_active: 'boolean',
      ad_creation_time: 'number',
      publisher_platforms: 'array',
    };

    for (const [field, type] of Object.entries(expectedTypes)) {
      expect(AD_FIELD_TYPES[field]).toBe(type);
    }
  });
});

describe('Schema Validation - Nested Structures', () => {
  let validAd: Ad;

  beforeAll(() => {
    const ads = extractAdsFromResponse(sampleResponse);
    validAd = ads[0];
  });

  it('should validate demographic_distribution structure', () => {
    if (validAd.demographic_distribution) {
      expect(Array.isArray(validAd.demographic_distribution)).toBe(true);
      
      for (const demo of validAd.demographic_distribution) {
        expect(demo).toHaveProperty('percentage');
        expect(demo).toHaveProperty('age');
        expect(demo).toHaveProperty('gender');
      }
    }
  });

  it('should validate region_distribution structure', () => {
    if (validAd.region_distribution) {
      expect(Array.isArray(validAd.region_distribution)).toBe(true);
      
      for (const region of validAd.region_distribution) {
        expect(region).toHaveProperty('percentage');
        expect(region).toHaveProperty('region');
      }
    }
  });

  it('should validate impressions structure', () => {
    if (validAd.impressions) {
      expect(validAd.impressions).toHaveProperty('lower_bound');
      expect(validAd.impressions).toHaveProperty('upper_bound');
    }
  });

  it('should validate spend structure', () => {
    if (validAd.spend) {
      expect(validAd.spend).toHaveProperty('lower_bound');
      expect(validAd.spend).toHaveProperty('upper_bound');
    }
  });
});

describe('Schema Validation - Platform Values', () => {
  let validAd: Ad;

  beforeAll(() => {
    const ads = extractAdsFromResponse(sampleResponse);
    validAd = ads[0];
  });

  it('should have valid platform values', () => {
    for (const platform of validAd.publisher_platforms) {
      expect(VALID_PLATFORMS).toContain(platform);
    }
  });

  it('should warn on unknown platform', () => {
    const adWithUnknownPlatform = { 
      ...validAd, 
      publisher_platforms: ['facebook', 'unknown_platform'] 
    };

    const result = validateAdSchema(adWithUnknownPlatform);

    // Should be valid (unknown platforms are warnings, not errors)
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.includes('unknown_platform'))).toBe(true);
  });

  it('should have all known platforms defined', () => {
    const expectedPlatforms = [
      'facebook',
      'instagram',
      'messenger',
      'audience_network',
    ];

    for (const platform of expectedPlatforms) {
      expect(VALID_PLATFORMS).toContain(platform);
    }
  });
});

describe('Schema Validation - URL Format', () => {
  let validAd: Ad;

  beforeAll(() => {
    const ads = extractAdsFromResponse(sampleResponse);
    validAd = ads[0];
  });

  it('should have valid ad_snapshot_url format', () => {
    expect(validAd.ad_snapshot_url).toMatch(/^https?:\/\//);
  });

  it('should warn on invalid URL format', () => {
    const adWithBadUrl = { 
      ...validAd, 
      ad_snapshot_url: 'not-a-url' 
    };

    const result = validateAdSchema(adWithBadUrl);

    expect(result.warnings.some(w => w.includes('ad_snapshot_url'))).toBe(true);
  });
});

describe('assertValidAd', () => {
  let validAd: Ad;

  beforeAll(() => {
    const ads = extractAdsFromResponse(sampleResponse);
    validAd = ads[0];
  });

  it('should not throw for valid ad', () => {
    expect(() => assertValidAd(validAd)).not.toThrow();
  });

  it('should throw ValidationError for invalid ad', () => {
    const invalidAd = { random: 'data' };
    
    expect(() => assertValidAd(invalidAd)).toThrow();
  });
});

describe('Minimal Ad Validation', () => {
  it('should validate minimal ad with only required fields', () => {
    const ads = extractAdsFromResponse(minimalResponse);
    const minimalAd = ads[0];

    const result = validateAdSchema(minimalAd);

    expect(result.valid).toBe(true);
  });
});

describe('API Change Detection', () => {
  it('should detect if critical field structure changes', () => {
    // This test documents the expected structure
    // If Meta changes their API, this test should fail
    const ads = extractAdsFromResponse(sampleResponse);
    const ad = ads[0];

    // Critical structure checks
    expect(ad.ad_archive_id).toBeDefined();
    expect(ad.page_id).toBeDefined();
    expect(ad.is_active).toBeDefined();
    expect(ad.ad_snapshot_url).toBeDefined();
    expect(ad.publisher_platforms).toBeDefined();
    expect(ad.raw_data).toBeDefined(); // We always store raw data for debugging
  });

  it('should preserve raw_data for debugging API changes', () => {
    const ads = extractAdsFromResponse(sampleResponse);
    const ad = ads[0];

    // raw_data should contain the original response for debugging
    expect(ad.raw_data).toBeDefined();
    expect(typeof ad.raw_data).toBe('object');
  });
});

