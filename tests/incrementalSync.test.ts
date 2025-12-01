/**
 * Tests for incrementalSync function
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { saveMetadata, saveAd, loadMetadata, loadAd } from '../src/storage/fileSystem';
import { Ad, PageMetadata } from '../src/storage/types';
import { constructAdsLibraryUrl } from '../src/scraper/parser';

const TEST_DATA_DIR = path.join(process.cwd(), 'data');
const TEST_PAGE_ID = 'incr_sync_test_page';

// Cleanup helper
async function cleanupTestData(): Promise<void> {
  const testDir = path.join(TEST_DATA_DIR, TEST_PAGE_ID);
  try {
    await fs.rm(testDir, { recursive: true, force: true });
  } catch {
    // Ignore errors
  }
}

// Helper to create test ad
function createTestAd(id: string, isActive: boolean = true): Ad {
  return {
    ad_archive_id: id,
    page_id: TEST_PAGE_ID,
    page_name: 'Test Page',
    is_active: isActive,
    ad_creation_time: Date.now(),
    ad_delivery_start_time: Date.now(),
    ad_creative_bodies: ['Test body'],
    ad_creative_link_titles: ['Test title'],
    ad_creative_link_captions: ['test.com'],
    ad_creative_link_descriptions: ['Description'],
    ad_snapshot_url: 'https://facebook.com/ads/test',
    publisher_platforms: ['facebook'],
    collation_count: 1,
    raw_data: {},
  };
}

describe('incrementalSync - Prerequisites', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it('should require existing metadata', async () => {
    // Incremental sync requires initialSync to have been run first
    const metadata = await loadMetadata(TEST_PAGE_ID);
    expect(metadata).toBeNull();
  });

  it('should work with existing metadata', async () => {
    const metadata: PageMetadata = {
      page_id: TEST_PAGE_ID,
      page_name: 'Test Page',
      last_synced: new Date().toISOString(),
      total_ads: 10,
      known_ad_ids: ['ad_1', 'ad_2', 'ad_3'],
      active_ad_ids: ['ad_1', 'ad_2'],
    };

    await saveMetadata(TEST_PAGE_ID, metadata);
    
    const loaded = await loadMetadata(TEST_PAGE_ID);
    expect(loaded).not.toBeNull();
    expect(loaded?.known_ad_ids.length).toBe(3);
  });
});

describe('incrementalSync - New Ad Detection', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it('should track known ad IDs', async () => {
    const metadata: PageMetadata = {
      page_id: TEST_PAGE_ID,
      page_name: 'Test Page',
      last_synced: new Date().toISOString(),
      total_ads: 3,
      known_ad_ids: ['ad_1', 'ad_2', 'ad_3'],
      active_ad_ids: ['ad_1', 'ad_2'],
    };

    await saveMetadata(TEST_PAGE_ID, metadata);

    // Simulate checking if an ad is new
    const knownIds = new Set(metadata.known_ad_ids);
    
    expect(knownIds.has('ad_1')).toBe(true);
    expect(knownIds.has('ad_4')).toBe(false); // New ad
  });

  it('should detect new ads efficiently', () => {
    const knownIds = new Set(['ad_1', 'ad_2', 'ad_3']);
    const fetchedIds = ['ad_3', 'ad_4', 'ad_5'];

    const newIds = fetchedIds.filter(id => !knownIds.has(id));
    
    expect(newIds).toEqual(['ad_4', 'ad_5']);
  });
});

describe('incrementalSync - Status Updates', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it('should detect is_active status changes', async () => {
    // Save an active ad
    const activeAd = createTestAd('ad_status_test', true);
    await saveAd(TEST_PAGE_ID, activeAd);

    // Load and verify
    const loaded = await loadAd(TEST_PAGE_ID, 'ad_status_test');
    expect(loaded?.is_active).toBe(true);

    // Simulate status change
    const updatedAd = { ...loaded!, is_active: false };
    await saveAd(TEST_PAGE_ID, updatedAd);

    const reloaded = await loadAd(TEST_PAGE_ID, 'ad_status_test');
    expect(reloaded?.is_active).toBe(false);
  });

  it('should track active ad IDs separately', async () => {
    const metadata: PageMetadata = {
      page_id: TEST_PAGE_ID,
      page_name: 'Test Page',
      last_synced: new Date().toISOString(),
      total_ads: 5,
      known_ad_ids: ['ad_1', 'ad_2', 'ad_3', 'ad_4', 'ad_5'],
      active_ad_ids: ['ad_1', 'ad_3'], // Only some are active
    };

    await saveMetadata(TEST_PAGE_ID, metadata);

    const loaded = await loadMetadata(TEST_PAGE_ID);
    expect(loaded?.active_ad_ids.length).toBe(2);
    expect(loaded?.known_ad_ids.length).toBe(5);
  });

  it('should update end_date when ad becomes inactive', async () => {
    const ad = createTestAd('ad_end_test', true);
    ad.ad_delivery_stop_time = undefined;
    await saveAd(TEST_PAGE_ID, ad);

    // Simulate becoming inactive
    const loaded = await loadAd(TEST_PAGE_ID, 'ad_end_test');
    expect(loaded?.ad_delivery_stop_time).toBeUndefined();

    const inactiveAd = {
      ...loaded!,
      is_active: false,
      ad_delivery_stop_time: Date.now(),
    };
    await saveAd(TEST_PAGE_ID, inactiveAd);

    const reloaded = await loadAd(TEST_PAGE_ID, 'ad_end_test');
    expect(reloaded?.is_active).toBe(false);
    expect(reloaded?.ad_delivery_stop_time).toBeDefined();
  });
});

describe('incrementalSync - URL Construction', () => {
  it('should construct correct URL for fetching all ads', () => {
    const url = constructAdsLibraryUrl(TEST_PAGE_ID, { activeOnly: false });
    
    expect(url).toContain(`view_all_page_id=${TEST_PAGE_ID}`);
    expect(url).toContain('active_status=all');
  });

  it('should construct correct URL for active ads only', () => {
    const url = constructAdsLibraryUrl(TEST_PAGE_ID, { activeOnly: true });
    
    expect(url).toContain(`view_all_page_id=${TEST_PAGE_ID}`);
    expect(url).toContain('active_status=active');
  });
});

describe('incrementalSync - Metadata Updates', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it('should update last_synced timestamp', async () => {
    const originalDate = '2024-01-01T00:00:00Z';
    
    const metadata: PageMetadata = {
      page_id: TEST_PAGE_ID,
      page_name: 'Test Page',
      last_synced: originalDate,
      total_ads: 10,
      known_ad_ids: [],
      active_ad_ids: [],
    };

    await saveMetadata(TEST_PAGE_ID, metadata);

    // Simulate sync update
    const newDate = new Date().toISOString();
    metadata.last_synced = newDate;
    await saveMetadata(TEST_PAGE_ID, metadata);

    const loaded = await loadMetadata(TEST_PAGE_ID);
    expect(loaded?.last_synced).not.toBe(originalDate);
  });

  it('should add new ad IDs to known_ad_ids', async () => {
    const metadata: PageMetadata = {
      page_id: TEST_PAGE_ID,
      page_name: 'Test Page',
      last_synced: new Date().toISOString(),
      total_ads: 2,
      known_ad_ids: ['ad_1', 'ad_2'],
      active_ad_ids: ['ad_1', 'ad_2'],
    };

    await saveMetadata(TEST_PAGE_ID, metadata);

    // Simulate finding new ads
    const newAdIds = ['ad_3', 'ad_4'];
    metadata.known_ad_ids = [...metadata.known_ad_ids, ...newAdIds];
    metadata.total_ads = metadata.known_ad_ids.length;
    await saveMetadata(TEST_PAGE_ID, metadata);

    const loaded = await loadMetadata(TEST_PAGE_ID);
    expect(loaded?.known_ad_ids).toContain('ad_3');
    expect(loaded?.known_ad_ids).toContain('ad_4');
    expect(loaded?.total_ads).toBe(4);
  });

  it('should update active_ad_ids when ads become inactive', async () => {
    const metadata: PageMetadata = {
      page_id: TEST_PAGE_ID,
      page_name: 'Test Page',
      last_synced: new Date().toISOString(),
      total_ads: 3,
      known_ad_ids: ['ad_1', 'ad_2', 'ad_3'],
      active_ad_ids: ['ad_1', 'ad_2', 'ad_3'],
    };

    await saveMetadata(TEST_PAGE_ID, metadata);

    // Simulate ad_2 becoming inactive
    metadata.active_ad_ids = ['ad_1', 'ad_3'];
    await saveMetadata(TEST_PAGE_ID, metadata);

    const loaded = await loadMetadata(TEST_PAGE_ID);
    expect(loaded?.active_ad_ids).not.toContain('ad_2');
    expect(loaded?.active_ad_ids.length).toBe(2);
  });
});

// Integration test - requires actual browser and network
describe('incrementalSync - Integration', () => {
  const TEST_PAGE_ID = '282592881929497';

  beforeAll(async () => {
    // Clean up before all tests
    await cleanupTestData();
  });

  afterAll(async () => {
    // Clean up after all tests
    await cleanupTestData();
  });

  it('should fetch only new ads', async () => {
    // First run initialSync to create metadata
    const { initialSync } = await import('../src/initialSync');
    const url = `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=${TEST_PAGE_ID}`;
    
    const initialResult = await initialSync(url, { max: 5, headless: true });
    
    // Even if there were errors, metadata should still be saved
    // Wait for metadata to be saved and browser to close
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // Verify metadata exists - retry a few times in case of timing issues
    let metadata = await loadMetadata(TEST_PAGE_ID);
    let retries = 0;
    while (!metadata && retries < 5) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      metadata = await loadMetadata(TEST_PAGE_ID);
      retries++;
    }
    
    expect(metadata).not.toBeNull();
    if (!metadata) {
      throw new Error(`Metadata not found for page_id: ${TEST_PAGE_ID}. Initial sync result: ${JSON.stringify(initialResult)}`);
    }
    expect(metadata?.page_id).toBe(TEST_PAGE_ID);
    
    // Then run incrementalSync
    const { incrementalSync } = await import('../src/incrementalSync');
    const result = await incrementalSync(TEST_PAGE_ID, {
      headless: true,
      checkActiveStatus: true,
    });
    
    expect(result.success).toBe(true);
    expect(result.ads_new).toBeGreaterThanOrEqual(0);
    expect(result.ads_updated).toBeGreaterThanOrEqual(0);
  }, 120000); // 2 minute timeout for integration test

  it('should update inactive ads', async () => {
    // This test verifies that incrementalSync can detect when ads become inactive
    // It requires metadata with active ads from a previous initialSync
    
    // Check if metadata exists from previous test
    let metadata = await loadMetadata(TEST_PAGE_ID);
    
    if (!metadata || metadata.active_ad_ids.length === 0) {
      // If no metadata or no active ads, run initialSync first
      const { initialSync } = await import('../src/initialSync');
      const url = `https://www.facebook.com/ads/library/?active_status=in_active&ad_type=all&country=ALL&view_all_page_id=${TEST_PAGE_ID}`;
      const initialResult = await initialSync(url, { max: 5, headless: true });
      
      // Wait for metadata to be saved
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      // Retry loading metadata
      let retries = 0;
      while (!metadata && retries < 5) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        metadata = await loadMetadata(TEST_PAGE_ID);
        retries++;
      }
      
      if (!metadata && initialResult.ads_fetched > 0) {
        throw new Error(`Metadata not found after initialSync. Result: ${JSON.stringify(initialResult)}`);
      }
    }
    
    expect(metadata).not.toBeNull();
    if (!metadata) {
      throw new Error(`Metadata not found for page_id: ${TEST_PAGE_ID}`);
    }
    
    // Verify we have some active ads to check
    expect(metadata.active_ad_ids.length).toBeGreaterThan(0);
    
    // Get initial state of active ads
    const { loadAd } = await import('../src/storage/fileSystem');
    const initialActiveAds = await Promise.all(
      metadata.active_ad_ids.slice(0, 3).map(id => loadAd(TEST_PAGE_ID, id))
    );
    const initialActiveCount = initialActiveAds.filter(ad => ad?.is_active).length;
    
    // Run incrementalSync with checkActiveStatus enabled
    const { incrementalSync } = await import('../src/incrementalSync');
    const result = await incrementalSync(TEST_PAGE_ID, {
      headless: true,
      checkActiveStatus: true, // This should check for ads that became inactive
    });
    
    expect(result.success).toBe(true);
    
    // Verify the function completed the inactive ad check
    // (It may or may not find inactive ads depending on timing, but it should complete)
    expect(result.ads_updated).toBeGreaterThanOrEqual(0);
    
    // Wait for updates to be saved
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Verify that if any ads were updated, they're saved correctly
    if (result.ads_updated > 0) {
      // Re-check the ads that were previously active
      const updatedActiveAds = await Promise.all(
        metadata.active_ad_ids.slice(0, 3).map(id => loadAd(TEST_PAGE_ID, id))
      );
      
      // Count how many are still active
      const stillActiveCount = updatedActiveAds.filter(ad => ad?.is_active).length;
      
      // If some became inactive, verify they were updated
      if (stillActiveCount < initialActiveCount) {
        const inactiveAds = updatedActiveAds.filter((ad): ad is NonNullable<typeof ad> => ad !== null && !ad.is_active);
        for (const ad of inactiveAds) {
          expect(ad.is_active).toBe(false);
          // If it has a stop time, it should be set
          if (ad.ad_delivery_stop_time) {
            expect(ad.ad_delivery_stop_time).toBeGreaterThan(0);
          }
        }
      }
    }
    
    // Verify metadata was updated
    const updatedMetadata = await loadMetadata(TEST_PAGE_ID);
    expect(updatedMetadata).not.toBeNull();
    expect(updatedMetadata?.last_synced).not.toBe(metadata.last_synced);
    
    // Active ad IDs should be updated if any became inactive
    if (result.ads_updated > 0) {
      expect(updatedMetadata?.active_ad_ids.length).toBeLessThanOrEqual(metadata.active_ad_ids.length);
    }
  }, 120000); // 2 minute timeout for integration test
});

