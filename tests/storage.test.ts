/**
 * Tests for file storage operations
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import {
  saveAd,
  loadAd,
  loadAllAds,
  saveMetadata,
  loadMetadata,
  saveCheckpoint,
  loadCheckpoint,
  deleteCheckpoint,
  adExists,
  getAdCount,
} from '../src/storage/fileSystem';
import { Ad, PageMetadata, SyncCheckpoint } from '../src/storage/types';

const TEST_DATA_DIR = path.join(process.cwd(), 'data');
const TEST_PAGE_ID = 'test_page_123';

// Helper to create a test ad
function createTestAd(id: string): Ad {
  return {
    ad_archive_id: id,
    page_id: TEST_PAGE_ID,
    page_name: 'Test Page',
    is_active: true,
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

// Cleanup helper
async function cleanupTestData(): Promise<void> {
  const testDir = path.join(TEST_DATA_DIR, TEST_PAGE_ID);
  try {
    await fs.rm(testDir, { recursive: true, force: true });
  } catch {
    // Ignore errors
  }
}

describe('File Storage - Ads', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it('should save and load an ad', async () => {
    const testAd = createTestAd('ad_001');
    
    await saveAd(TEST_PAGE_ID, testAd);
    const loaded = await loadAd(TEST_PAGE_ID, 'ad_001');

    expect(loaded).not.toBeNull();
    expect(loaded?.ad_archive_id).toBe('ad_001');
    expect(loaded?.page_name).toBe('Test Page');
  });

  it('should return null for non-existent ad', async () => {
    const loaded = await loadAd(TEST_PAGE_ID, 'non_existent');
    expect(loaded).toBeNull();
  });

  it('should check if ad exists', async () => {
    const testAd = createTestAd('ad_002');
    await saveAd(TEST_PAGE_ID, testAd);

    expect(await adExists(TEST_PAGE_ID, 'ad_002')).toBe(true);
    expect(await adExists(TEST_PAGE_ID, 'non_existent')).toBe(false);
  });

  it('should load all ads for a page', async () => {
    const ads = [
      createTestAd('ad_003'),
      createTestAd('ad_004'),
      createTestAd('ad_005'),
    ];

    for (const ad of ads) {
      await saveAd(TEST_PAGE_ID, ad);
    }

    const loaded = await loadAllAds(TEST_PAGE_ID);

    expect(loaded.length).toBe(3);
    const ids = loaded.map(a => a.ad_archive_id).sort();
    expect(ids).toEqual(['ad_003', 'ad_004', 'ad_005']);
  });

  it('should return empty array for page with no ads', async () => {
    const loaded = await loadAllAds('non_existent_page');
    expect(loaded).toEqual([]);
  });

  it('should get ad count', async () => {
    const ads = [createTestAd('ad_006'), createTestAd('ad_007')];
    for (const ad of ads) {
      await saveAd(TEST_PAGE_ID, ad);
    }

    const count = await getAdCount(TEST_PAGE_ID);
    expect(count).toBe(2);
  });

  it('should return 0 count for non-existent page', async () => {
    const count = await getAdCount('non_existent_page');
    expect(count).toBe(0);
  });
});

describe('File Storage - Metadata', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it('should save and load metadata', async () => {
    const metadata: PageMetadata = {
      page_id: TEST_PAGE_ID,
      page_name: 'Test Page',
      last_synced: new Date().toISOString(),
      total_ads: 100,
      known_ad_ids: ['ad_1', 'ad_2', 'ad_3'],
      active_ad_ids: ['ad_1', 'ad_2'],
    };

    await saveMetadata(TEST_PAGE_ID, metadata);
    const loaded = await loadMetadata(TEST_PAGE_ID);

    expect(loaded).not.toBeNull();
    expect(loaded?.page_id).toBe(TEST_PAGE_ID);
    expect(loaded?.total_ads).toBe(100);
    expect(loaded?.known_ad_ids).toEqual(['ad_1', 'ad_2', 'ad_3']);
  });

  it('should return null for non-existent metadata', async () => {
    const loaded = await loadMetadata('non_existent_page');
    expect(loaded).toBeNull();
  });

  it('should update metadata', async () => {
    const metadata1: PageMetadata = {
      page_id: TEST_PAGE_ID,
      page_name: 'Test Page',
      last_synced: '2024-01-01T00:00:00Z',
      total_ads: 50,
      known_ad_ids: ['ad_1'],
      active_ad_ids: ['ad_1'],
    };

    await saveMetadata(TEST_PAGE_ID, metadata1);

    const metadata2: PageMetadata = {
      ...metadata1,
      last_synced: '2024-01-02T00:00:00Z',
      total_ads: 75,
      known_ad_ids: ['ad_1', 'ad_2'],
    };

    await saveMetadata(TEST_PAGE_ID, metadata2);
    const loaded = await loadMetadata(TEST_PAGE_ID);

    expect(loaded?.total_ads).toBe(75);
    expect(loaded?.last_synced).toBe('2024-01-02T00:00:00Z');
  });
});

describe('File Storage - Checkpoints', () => {
  beforeEach(async () => {
    await cleanupTestData();
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it('should save and load checkpoint', async () => {
    const checkpoint: SyncCheckpoint = {
      page_id: TEST_PAGE_ID,
      last_ad_id: 'ad_500',
      count: 500,
      started_at: new Date().toISOString(),
    };

    await saveCheckpoint(TEST_PAGE_ID, checkpoint);
    const loaded = await loadCheckpoint(TEST_PAGE_ID);

    expect(loaded).not.toBeNull();
    expect(loaded?.count).toBe(500);
    expect(loaded?.last_ad_id).toBe('ad_500');
  });

  it('should delete checkpoint', async () => {
    const checkpoint: SyncCheckpoint = {
      page_id: TEST_PAGE_ID,
      last_ad_id: 'ad_100',
      count: 100,
      started_at: new Date().toISOString(),
    };

    await saveCheckpoint(TEST_PAGE_ID, checkpoint);
    await deleteCheckpoint(TEST_PAGE_ID);
    
    const loaded = await loadCheckpoint(TEST_PAGE_ID);
    expect(loaded).toBeNull();
  });

  it('should not throw when deleting non-existent checkpoint', async () => {
    await expect(deleteCheckpoint('non_existent')).resolves.not.toThrow();
  });
});

