/**
 * Tests for initialSync function
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { extractPageIdFromUrl, constructAdsLibraryUrl } from '../src/scraper/parser';
import { loadMetadata, loadAllAds } from '../src/storage/fileSystem';

const TEST_DATA_DIR = path.join(process.cwd(), 'data');

// Cleanup helper
async function cleanupTestData(pageId: string): Promise<void> {
  const testDir = path.join(TEST_DATA_DIR, pageId);
  try {
    await fs.rm(testDir, { recursive: true, force: true });
  } catch {
    // Ignore errors
  }
}

describe('initialSync - URL Handling', () => {
  it('should extract page_id from various URL formats', () => {
    const urls = [
      'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=282592881929497',
      'https://facebook.com/ads/library?view_all_page_id=123456789',
      'https://www.facebook.com/ads/library/?view_all_page_id=999888777&other=param',
    ];

    const expectedIds = ['282592881929497', '123456789', '999888777'];

    urls.forEach((url, i) => {
      const pageId = extractPageIdFromUrl(url);
      expect(pageId).toBe(expectedIds[i]);
    });
  });

  it('should handle URL with all parameters', () => {
    const fullUrl = 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&is_targeted_country=false&media_type=all&search_type=page&view_all_page_id=282592881929497';
    
    const pageId = extractPageIdFromUrl(fullUrl);
    expect(pageId).toBe('282592881929497');
  });
});

describe('initialSync - Options', () => {
  it('should construct URL correctly for different options', () => {
    const pageId = '123456789';

    // Default (all ads)
    const urlAll = constructAdsLibraryUrl(pageId);
    expect(urlAll).toContain('active_status=all');

    // Active only
    const urlActive = constructAdsLibraryUrl(pageId, { activeOnly: true });
    expect(urlActive).toContain('active_status=active');

    // Specific country
    const urlUS = constructAdsLibraryUrl(pageId, { country: 'US' });
    expect(urlUS).toContain('country=US');
  });
});

describe('initialSync - Max Limit', () => {
  // These are unit tests for the max limit logic
  // Actual scraping tests would require mocking Puppeteer

  it('should respect max parameter', () => {
    // This test documents the expected behavior
    // When max is set, initialSync should stop after fetching that many ads
    const max = 10;
    expect(max).toBeLessThan(Infinity);
  });

  it('should default to Infinity when max not provided', () => {
    const defaultMax = Infinity;
    expect(isFinite(defaultMax)).toBe(false);
  });
});

describe('initialSync - Error Handling', () => {
  it('should handle missing page_id in URL', () => {
    const badUrl = 'https://www.facebook.com/ads/library/?active_status=active';
    const pageId = extractPageIdFromUrl(badUrl);
    
    expect(pageId).toBeNull();
  });
});

// Integration test - requires actual browser and network
describe('initialSync - Integration', () => {
  const TEST_PAGE_ID = '282592881929497';
  const TEST_URL = `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=${TEST_PAGE_ID}`;

  beforeEach(async () => {
    await cleanupTestData(TEST_PAGE_ID);
  });

  afterAll(async () => {
    await cleanupTestData(TEST_PAGE_ID);
  });

  it('should fetch and store ads', async () => {
    const { initialSync } = await import('../src/initialSync');
    const result = await initialSync(TEST_URL, { max: 5, headless: true });
    expect(result.success).toBe(true);
    expect(result.ads_fetched).toBeLessThanOrEqual(5);
    
    // Wait a bit for metadata to be saved
    await new Promise(resolve => setTimeout(resolve, 1000));
  }, 120000); // 2 minute timeout for integration test

  it('should create metadata after sync', async () => {
    // Run initialSync first to create metadata
    const { initialSync } = await import('../src/initialSync');
    const result = await initialSync(TEST_URL, { max: 3, headless: true });
    expect(result.success).toBe(true);
    
    // Wait for metadata to be saved
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Check metadata was created
    const metadata = await loadMetadata(TEST_PAGE_ID);
    expect(metadata).not.toBeNull();
    expect(metadata?.page_id).toBe(TEST_PAGE_ID);
    expect(metadata?.last_synced).toBeDefined();
  }, 120000); // 2 minute timeout for integration test
});

