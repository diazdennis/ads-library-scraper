/**
 * Tests for GraphQL response parser
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  parseGraphQLResponse,
  extractAdsFromResponse,
  normalizeAd,
  extractPageIdFromUrl,
  constructAdsLibraryUrl,
} from '../src/scraper/parser';
import { RawAdNode } from '../src/storage/types';

// Load fixtures
const fixturesDir = path.join(__dirname, 'fixtures');
const sampleResponse = JSON.parse(
  fs.readFileSync(path.join(fixturesDir, 'sampleAdResponse.json'), 'utf-8')
);
const minimalResponse = JSON.parse(
  fs.readFileSync(path.join(fixturesDir, 'minimalAdResponse.json'), 'utf-8')
);

describe('parseGraphQLResponse', () => {
  it('should parse valid JSON response', () => {
    const responseBody = JSON.stringify(sampleResponse);
    const ads = parseGraphQLResponse(responseBody);
    
    expect(Array.isArray(ads)).toBe(true);
    expect(ads.length).toBe(2);
  });

  it('should throw on invalid JSON', () => {
    expect(() => parseGraphQLResponse('not valid json')).toThrow();
  });

  it('should return empty array for empty response', () => {
    const ads = parseGraphQLResponse('{}');
    expect(ads).toEqual([]);
  });

  it('should handle response with no ads', () => {
    const response = { data: { ad_library_main: { search_results_connection: { edges: [] } } } };
    const ads = parseGraphQLResponse(JSON.stringify(response));
    expect(ads).toEqual([]);
  });
});

describe('extractAdsFromResponse', () => {
  it('should extract ads from valid response', () => {
    const ads = extractAdsFromResponse(sampleResponse);
    
    expect(ads.length).toBe(2);
    expect(ads[0].ad_archive_id).toBe('1234567890123456');
    expect(ads[1].ad_archive_id).toBe('9876543210987654');
  });

  it('should extract ads from minimal response', () => {
    const ads = extractAdsFromResponse(minimalResponse);
    
    expect(ads.length).toBe(1);
    expect(ads[0].ad_archive_id).toBe('1111111111111111');
  });

  it('should return empty array for null input', () => {
    expect(extractAdsFromResponse(null)).toEqual([]);
  });

  it('should return empty array for non-object input', () => {
    expect(extractAdsFromResponse('string')).toEqual([]);
    expect(extractAdsFromResponse(123)).toEqual([]);
  });
});

describe('normalizeAd', () => {
  const rawAd: RawAdNode = {
    ad_archive_id: '123456789',
    page_id: '987654321',
    page_name: 'Test Page',
    is_active: true,
    ad_creation_time: 1700000000,
    ad_delivery_start_time: 1700000000,
    ad_creative_bodies: ['Test body'],
    ad_creative_link_titles: ['Test title'],
    ad_creative_link_captions: ['test.com'],
    ad_creative_link_descriptions: ['Description'],
    ad_snapshot_url: 'https://facebook.com/ads/123',
    publisher_platforms: ['facebook', 'instagram'],
    collation_count: 1,
  };

  it('should normalize a complete ad', () => {
    const ad = normalizeAd(rawAd);

    expect(ad.ad_archive_id).toBe('123456789');
    expect(ad.page_id).toBe('987654321');
    expect(ad.page_name).toBe('Test Page');
    expect(ad.is_active).toBe(true);
    expect(ad.publisher_platforms).toEqual(['facebook', 'instagram']);
    expect(ad.raw_data).toBeDefined();
  });

  it('should handle missing optional fields', () => {
    const minimalRawAd: RawAdNode = {
      ad_archive_id: '123456789',
      page_id: '987654321',
      ad_snapshot_url: 'https://facebook.com/ads/123',
    };

    const ad = normalizeAd(minimalRawAd);

    expect(ad.ad_archive_id).toBe('123456789');
    expect(ad.ad_creative_bodies).toEqual([]);
    expect(ad.publisher_platforms).toEqual([]);
  });

  it('should throw if no ID is present', () => {
    const noIdAd: RawAdNode = {
      page_id: '987654321',
      page_name: 'Test',
    };

    expect(() => normalizeAd(noIdAd)).toThrow();
  });

  it('should handle archive_id as alternative to ad_archive_id', () => {
    const altIdAd: RawAdNode = {
      archive_id: '111222333',
      page_id: '987654321',
    };

    const ad = normalizeAd(altIdAd);
    expect(ad.ad_archive_id).toBe('111222333');
  });

  it('should convert Unix timestamp to milliseconds', () => {
    const unixAd: RawAdNode = {
      ad_archive_id: '123',
      ad_creation_time: 1700000000, // Unix timestamp in seconds
    };

    const ad = normalizeAd(unixAd);
    expect(ad.ad_creation_time).toBe(1700000000000); // Should be in milliseconds
  });

  it('should handle string timestamps', () => {
    const stringTimeAd: RawAdNode = {
      ad_archive_id: '123',
      ad_creation_time: '1700000000',
    };

    const ad = normalizeAd(stringTimeAd);
    expect(ad.ad_creation_time).toBe(1700000000000);
  });
});

describe('extractPageIdFromUrl', () => {
  it('should extract page_id from valid URL', () => {
    const url = 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=282592881929497';
    const pageId = extractPageIdFromUrl(url);
    
    expect(pageId).toBe('282592881929497');
  });

  it('should return null for URL without page_id', () => {
    const url = 'https://www.facebook.com/ads/library/?active_status=active';
    const pageId = extractPageIdFromUrl(url);
    
    expect(pageId).toBeNull();
  });

  it('should handle malformed URLs gracefully', () => {
    // Should use regex fallback
    const malformed = 'view_all_page_id=123456789';
    const pageId = extractPageIdFromUrl(malformed);
    
    expect(pageId).toBe('123456789');
  });
});

describe('constructAdsLibraryUrl', () => {
  it('should construct URL for all ads', () => {
    const url = constructAdsLibraryUrl('123456789');
    
    expect(url).toContain('view_all_page_id=123456789');
    expect(url).toContain('active_status=all');
    expect(url).toContain('country=ALL');
  });

  it('should construct URL for active ads only', () => {
    const url = constructAdsLibraryUrl('123456789', { activeOnly: true });
    
    expect(url).toContain('active_status=active');
  });

  it('should support custom country', () => {
    const url = constructAdsLibraryUrl('123456789', { country: 'US' });
    
    expect(url).toContain('country=US');
  });
});

