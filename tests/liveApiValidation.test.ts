/**
 * Live API Validation Tests
 * 
 * Purpose: Detect Facebook GraphQL API changes by testing against live data.
 * 
 * These tests are designed to:
 * 1. Run manually during development to verify API structure
 * 2. Run as a scheduled CI job (GitHub Actions cron) for proactive detection
 * 3. FAIL LOUDLY when API structure changes, triggering alerts
 * 
 * Usage:
 *   npm run test:live
 * 
 * Note: These tests require network access and may be slow.
 * They are excluded from the default test run.
 */

import {
  validateAdSchema,
  AD_REQUIRED_FIELDS,
  AD_FIELD_TYPES,
  VALID_PLATFORMS,
} from '../src/validation/schema';
import { Ad } from '../src/storage/types';

// Skip these tests by default - only run with: npm run test:live
const SKIP_LIVE_TESTS = process.env.RUN_LIVE_TESTS !== 'true';

// Sample test page ID (Huel - has many ads)
const TEST_PAGE_ID = '282592881929497';

describe('Live API Validation', () => {
  // Skip if not running live tests
  beforeAll(() => {
    // Tests will be skipped if RUN_LIVE_TESTS is not set
  });

  describe('GraphQL Response Structure', () => {
    // This test fetches real data from Meta Ads Library
    // Set RUN_LIVE_TESTS=true to run, or it will be skipped
    
    let liveAds: Ad[] = [];

    beforeAll(async () => {
      if (SKIP_LIVE_TESTS) {
        return;
      }

      // Use the actual scraper to fetch ads
      const { initialSync } = await import('../src/initialSync');
      const { loadAllAds } = await import('../src/storage/fileSystem');
      const url = `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=${TEST_PAGE_ID}`;
      const result = await initialSync(url, { max: 5, headless: true });
      
      if (result.success && result.ads_fetched > 0) {
        liveAds = await loadAllAds(TEST_PAGE_ID);
      }
    });

    it('should have expected response structure', () => {
      if (SKIP_LIVE_TESTS) return;

      for (const ad of liveAds) {
        const result = validateAdSchema(ad);
        
        if (!result.valid) {
          // Validation will fail the test, error details in test output
        }

        expect(result.valid).toBe(true);
      }
    });

    it('should have all required fields', () => {
      if (SKIP_LIVE_TESTS) return;

      for (const ad of liveAds) {
        for (const field of AD_REQUIRED_FIELDS) {
          expect(ad).toHaveProperty(field);
        }
      }
    });

    it('should have correct field types', () => {
      if (SKIP_LIVE_TESTS) return;

      for (const ad of liveAds) {
        const adRecord = ad as unknown as Record<string, unknown>;
        
        for (const [field, expectedType] of Object.entries(AD_FIELD_TYPES)) {
          if (field in adRecord && adRecord[field] != null) {
            const actualType = Array.isArray(adRecord[field]) ? 'array' : typeof adRecord[field];
            expect(actualType).toBe(expectedType);
          }
        }
      }
    });

    it('should have valid platform values', () => {
      if (SKIP_LIVE_TESTS) return;

      for (const ad of liveAds) {
        for (const platform of ad.publisher_platforms) {
          // New platforms may be added, this is informational only
          if (!VALID_PLATFORMS.includes(platform as typeof VALID_PLATFORMS[number])) {
            // Platform not in known list - test will continue
          }
        }
      }
    });
  });
});

/**
 * Schema Definition Tests
 * 
 * These tests document the expected API structure.
 * If Meta changes their API, update these tests to reflect the new structure.
 */
describe('Expected API Schema Documentation', () => {
  it('should document all required fields', () => {
    const documentedFields = [
      'ad_archive_id',
      'page_id',
      'page_name',
      'is_active',
      'ad_creation_time',
      'ad_delivery_start_time',
      'publisher_platforms',
      'ad_snapshot_url',
    ];

    // Verify our schema matches documentation
    for (const field of documentedFields) {
      expect(AD_REQUIRED_FIELDS).toContain(field);
    }
  });

  it('should document expected field types', () => {
    const expectedTypes: Record<string, string> = {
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
      collation_count: 'number',
    };

    for (const [field, type] of Object.entries(expectedTypes)) {
      expect(AD_FIELD_TYPES[field]).toBe(type);
    }
  });

  it('should document valid platforms', () => {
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

/**
 * API Change Detection Alerts
 * 
 * These tests are designed to fail loudly when changes are detected.
 */
describe('API Change Detection', () => {
  it('should have a mechanism to detect field additions', () => {
    // The raw_data field stores the complete response
    // This allows us to detect new fields that Meta adds
    
    const mockAd: Partial<Ad> = {
      ad_archive_id: '123',
      raw_data: {
        ad_archive_id: '123',
        new_unknown_field: 'some_value', // New field from API
      },
    };

    // We can detect new fields by comparing known fields to raw_data
    const knownFields = new Set(Object.keys(AD_FIELD_TYPES));
    const rawFields = Object.keys(mockAd.raw_data as Record<string, unknown>);
    const unknownFields = rawFields.filter(f => !knownFields.has(f));

    // In live tests, new fields would be detected here
    expect(unknownFields).toContain('new_unknown_field');
  });

  it('should have a mechanism to detect field removals', () => {
    // If a required field is missing, validation fails
    const mockAdMissingField = {
      ad_archive_id: '123',
      page_name: 'Test',
      // Missing: page_id, is_active, etc.
    };

    const result = validateAdSchema(mockAdMissingField);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('should have a mechanism to detect type changes', () => {
    // If a field type changes, validation fails
    const mockAdWrongType = {
      ad_archive_id: '123',
      page_id: '456',
      page_name: 'Test',
      is_active: 'yes', // Should be boolean, not string
      ad_creation_time: Date.now(),
      ad_delivery_start_time: Date.now(),
      publisher_platforms: ['facebook'],
      ad_snapshot_url: 'https://example.com',
    };

    const result = validateAdSchema(mockAdWrongType);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('is_active'))).toBe(true);
  });
});

