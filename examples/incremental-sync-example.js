/**
 * Incremental Sync Example
 * 
 * This example demonstrates how to perform an incremental sync to fetch
 * only new or updated ads since the last sync.
 * 
 * Prerequisites: You must have run initialSync first for the page.
 * 
 * Run with: node examples/incremental-sync-example.js
 * 
 * Make sure to build first: npm run build
 */

const { incrementalSync, loadAllAds, loadMetadata } = require('../dist/index');

async function main() {
  console.log('=== Incremental Sync Example ===\n');
  
  // Replace with your page ID (must have been synced with initialSync first)
  const pageId = '282592881929497';
  
  try {
    // Check if metadata exists (required for incremental sync)
    const existingMetadata = await loadMetadata(pageId);
    
    if (!existingMetadata) {
      console.error('✗ Error: No metadata found for this page.');
      console.error(`  Page ID: ${pageId}`);
      console.error('\n  Please run initial-sync-example.js first to create the initial sync.');
      process.exit(1);
    }

    console.log('Previous sync information:');
    console.log(`- Last synced: ${existingMetadata.last_synced}`);
    console.log(`- Total ads: ${existingMetadata.total_ads}`);
    console.log(`- Known ad IDs: ${existingMetadata.known_ad_ids.length}`);
    console.log(`- Active ad IDs: ${existingMetadata.active_ad_ids.length}\n`);

    // Get initial ad count
    const adsBefore = await loadAllAds(pageId);
    const activeAdsBefore = adsBefore.filter(ad => ad.is_active).length;

    console.log('Running incremental sync to fetch new/updated ads...\n');
    
    // Perform incremental sync
    const result = await incrementalSync(pageId, {
      headless: true,           // Run browser in background (set to false to see browser)
      checkActiveStatus: true,  // Check for ads that became inactive
      timeout: 30000,           // Timeout in milliseconds
    });

    console.log('✓ Incremental sync completed!');
    console.log(`✓ New ads: ${result.ads_new}`);
    console.log(`✓ Updated ads: ${result.ads_updated}`);
    console.log(`✓ Total fetched: ${result.ads_fetched}`);
    console.log(`✓ Duration: ${(result.duration_ms / 1000).toFixed(2)}s`);
    
    if (result.errors.length > 0) {
      console.log(`\n⚠ Errors encountered: ${result.errors.length}`);
      result.errors.forEach((error, i) => {
        console.log(`  ${i + 1}. ${error}`);
      });
    }
    
    console.log('\n--- Updated Data ---\n');
    
    // Read updated data
    const adsAfter = await loadAllAds(pageId);
    const updatedMetadata = await loadMetadata(pageId);
    const activeAdsAfter = adsAfter.filter(ad => ad.is_active).length;
    
    console.log('Current state:');
    console.log(`- Total ads: ${adsAfter.length} (was ${adsBefore.length})`);
    console.log(`- Active ads: ${activeAdsAfter} (was ${activeAdsBefore})`);
    console.log(`- Page name: ${updatedMetadata?.page_name || 'N/A'}`);
    console.log(`- Last synced: ${updatedMetadata?.last_synced || 'N/A'}`);
    console.log(`- Known ad IDs: ${updatedMetadata?.known_ad_ids.length || 0}`);
    console.log(`- Active ad IDs: ${updatedMetadata?.active_ad_ids.length || 0}`);

    // Show summary of changes
    if (result.ads_new > 0 || result.ads_updated > 0) {
      console.log('\n--- Changes Summary ---\n');
      if (result.ads_new > 0) {
        console.log(`✓ ${result.ads_new} new ad(s) added`);
      }
      if (result.ads_updated > 0) {
        console.log(`✓ ${result.ads_updated} ad(s) updated (status changes)`);
      }
      
      // Show recently added/updated ads
      const recentAds = adsAfter
        .filter(ad => {
          // Check if this ad was likely just added or updated
          const wasInBefore = adsBefore.some(beforeAd => beforeAd.ad_archive_id === ad.ad_archive_id);
          if (!wasInBefore) return true; // New ad
          const beforeAd = adsBefore.find(b => b.ad_archive_id === ad.ad_archive_id);
          return beforeAd && beforeAd.is_active !== ad.is_active; // Status changed
        })
        .slice(0, 3);
      
      if (recentAds.length > 0) {
        console.log('\n--- Recent Changes ---\n');
        recentAds.forEach((ad, i) => {
          console.log(`${i + 1}. Ad ID: ${ad.ad_archive_id}`);
          console.log(`   Active: ${ad.is_active}`);
          console.log(`   Platforms: ${ad.publisher_platforms.join(', ')}`);
        });
      }
    } else {
      console.log('\n✓ No new ads or updates found. Database is up to date!');
    }

    console.log('\n✓ Example completed successfully!');

  } catch (error) {
    console.error('\n✗ Error:', error.message);
    
    if (error.message.includes('No metadata found')) {
      console.error('\n  This error means you need to run initial-sync-example.js first.');
      console.error('  Incremental sync requires an existing sync to compare against.');
    }
    
    if (error.stack) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }
  }
}

main();

