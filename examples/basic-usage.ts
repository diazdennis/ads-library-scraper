/**
 * Basic Usage Examples for Meta Ads Library Scraper
 */

import {
  initialSync,
  incrementalSync,
  loadAllAds,
  loadMetadata,
  listPageIds,
  getAdCount,
} from '../src/index';
import { logger } from '../src/utils/logger';

// Set log level to see progress
logger.setLevel(0); // DEBUG level

async function example1_InitialSync() {
  console.log('\n=== Example 1: Initial Sync ===\n');

  // Example URL from Meta Ads Library
  const url = 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&is_targeted_country=false&media_type=all&search_type=page&view_all_page_id=282592881929497';

  try {
    // Fetch up to 50 ads
    const result = await initialSync(url, {
      max: 50,           // Limit to 50 ads
      headless: true,    // Run in headless mode (no browser window)
      timeout: 30000,    // 30 second timeout for no new ads
    });

    console.log('Sync completed!');
    console.log(`- Success: ${result.success}`);
    console.log(`- Ads fetched: ${result.ads_fetched}`);
    console.log(`- Duration: ${(result.duration_ms / 1000).toFixed(2)}s`);
    
    if (result.errors.length > 0) {
      console.log(`- Errors: ${result.errors.join(', ')}`);
    }
  } catch (error) {
    console.error('Sync failed:', error);
  }
}

async function example2_IncrementalSync() {
  console.log('\n=== Example 2: Incremental Sync ===\n');

  const pageId = '282592881929497';

  try {
    // Fetch only new or updated ads
    const result = await incrementalSync(pageId, {
      headless: true,
      checkActiveStatus: true,  // Also check for status changes
      timeout: 30000,
    });

    console.log('Incremental sync completed!');
    console.log(`- New ads: ${result.ads_new}`);
    console.log(`- Updated ads: ${result.ads_updated}`);
    console.log(`- Total fetched: ${result.ads_fetched}`);
    console.log(`- Duration: ${(result.duration_ms / 1000).toFixed(2)}s`);
  } catch (error) {
    console.error('Incremental sync failed:', error);
    console.error('Make sure you have run initialSync first!');
  }
}

async function example3_ReadStoredData() {
  console.log('\n=== Example 3: Reading Stored Data ===\n');

  const pageId = '282592881929497';

  try {
    // Load metadata
    const metadata = await loadMetadata(pageId);
    if (metadata) {
      console.log('Page Metadata:');
      console.log(`- Page ID: ${metadata.page_id}`);
      console.log(`- Page Name: ${metadata.page_name}`);
      console.log(`- Last Synced: ${metadata.last_synced}`);
      console.log(`- Total Ads: ${metadata.total_ads}`);
      console.log(`- Known Ad IDs: ${metadata.known_ad_ids.length}`);
      console.log(`- Active Ad IDs: ${metadata.active_ad_ids.length}`);
    } else {
      console.log('No metadata found. Run initialSync first.');
      return;
    }

    // Get ad count
    const count = await getAdCount(pageId);
    console.log(`\nTotal ads in storage: ${count}`);

    // Load all ads
    const ads = await loadAllAds(pageId);
    console.log(`\nLoaded ${ads.length} ads`);

    // Show first few ads
    if (ads.length > 0) {
      console.log('\nFirst 3 ads:');
      ads.slice(0, 3).forEach((ad, index) => {
        console.log(`\n${index + 1}. Ad ID: ${ad.ad_archive_id}`);
        console.log(`   Active: ${ad.is_active}`);
        console.log(`   Platforms: ${ad.publisher_platforms.join(', ')}`);
        console.log(`   Created: ${new Date(ad.ad_creation_time).toLocaleString()}`);
        if (ad.ad_creative_bodies.length > 0) {
          console.log(`   Body: ${ad.ad_creative_bodies[0].substring(0, 50)}...`);
        }
      });
    }
  } catch (error) {
    console.error('Error reading data:', error);
  }
}

async function example4_ListAllPages() {
  console.log('\n=== Example 4: List All Synced Pages ===\n');

  try {
    const pageIds = await listPageIds();
    
    if (pageIds.length === 0) {
      console.log('No pages have been synced yet.');
      return;
    }

    console.log(`Found ${pageIds.length} synced page(s):\n`);

    for (const pageId of pageIds) {
      const metadata = await loadMetadata(pageId);
      const count = await getAdCount(pageId);
      
      console.log(`Page ID: ${pageId}`);
      if (metadata) {
        console.log(`  Name: ${metadata.page_name}`);
        console.log(`  Last Synced: ${metadata.last_synced}`);
      }
      console.log(`  Ads: ${count}`);
      console.log('');
    }
  } catch (error) {
    console.error('Error listing pages:', error);
  }
}

async function example5_CompleteWorkflow() {
  console.log('\n=== Example 5: Complete Workflow ===\n');

  const url = 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=282592881929497';
  const pageId = '282592881929497';

  try {
    // Step 1: Initial sync (fetch all ads)
    console.log('Step 1: Running initial sync...');
    const initialResult = await initialSync(url, {
      max: 20,  // Limit for demo
      headless: true,
    });

    if (!initialResult.success) {
      console.error('Initial sync failed:', initialResult.errors);
      return;
    }

    console.log(`✓ Initial sync complete: ${initialResult.ads_fetched} ads fetched\n`);

    // Step 2: Wait a bit (simulate time passing)
    console.log('Step 2: Waiting 5 seconds (simulating time passing)...');
    await new Promise(resolve => setTimeout(resolve, 5000));
    console.log('✓ Wait complete\n');

    // Step 3: Incremental sync (fetch new/updated ads)
    console.log('Step 3: Running incremental sync...');
    const incrementalResult = await incrementalSync(pageId, {
      headless: true,
      checkActiveStatus: true,
    });

    console.log(`✓ Incremental sync complete:`);
    console.log(`  - New ads: ${incrementalResult.ads_new}`);
    console.log(`  - Updated ads: ${incrementalResult.ads_updated}\n`);

    // Step 4: Read and display results
    console.log('Step 4: Reading stored data...');
    const metadata = await loadMetadata(pageId);
    const ads = await loadAllAds(pageId);

    console.log(`✓ Data loaded:`);
    console.log(`  - Total ads: ${ads.length}`);
    console.log(`  - Active ads: ${metadata?.active_ad_ids.length || 0}`);
    console.log(`  - Last synced: ${metadata?.last_synced}`);

  } catch (error) {
    console.error('Workflow failed:', error);
  }
}

// Run examples
async function main() {
  console.log('Meta Ads Library Scraper - Usage Examples\n');
  console.log('Note: These examples require network access and may take time.\n');

  // Uncomment the example you want to run:

  await example1_InitialSync();
  await example2_IncrementalSync();
  await example3_ReadStoredData();
  await example4_ListAllPages();
  await example5_CompleteWorkflow();

  console.log('\nTo run an example, uncomment it in the main() function.');
}

// Run if executed directly
if (require.main === module) {
  main().catch(console.error);
}

export {
  example1_InitialSync,
  example2_IncrementalSync,
  example3_ReadStoredData,
  example4_ListAllPages,
  example5_CompleteWorkflow,
};



