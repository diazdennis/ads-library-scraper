/**
 * Initial Sync Example
 * 
 * This example demonstrates how to perform an initial sync to fetch all ads
 * from a Meta Ads Library page.
 * 
 * Run with: node examples/initial-sync-example.js
 * 
 * Make sure to build first: npm run build
 */

const { initialSync, loadAllAds, loadMetadata } = require('../dist/index');

async function main() {
  console.log('=== Initial Sync Example ===\n');
  console.log('Fetching ads from Meta Ads Library...\n');
  
  // Replace with your target page ID
  const url = 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=282592881929497';
  const pageId = '282592881929497';
  
  try {
    // Perform initial sync
    const result = await initialSync(url, {
      max: 10,        // Fetch only 10 ads for demo (remove or set to undefined for all ads)
      headless: true, // Run browser in background (set to false to see browser)
      timeout: 30000, // Timeout in milliseconds
    });

    console.log('✓ Initial sync completed!');
    console.log(`✓ Fetched ${result.ads_fetched} ads`);
    console.log(`✓ Duration: ${(result.duration_ms / 1000).toFixed(2)}s`);
    
    if (result.errors.length > 0) {
      console.log(`\n⚠ Errors encountered: ${result.errors.length}`);
      result.errors.forEach((error, i) => {
        console.log(`  ${i + 1}. ${error}`);
      });
    }
    
    console.log('\n--- Reading Stored Data ---\n');
    
    // Read stored data
    const ads = await loadAllAds(pageId);
    const metadata = await loadMetadata(pageId);

    console.log('Stored Data:');
    console.log(`- Total ads: ${ads.length}`);
    console.log(`- Page name: ${metadata?.page_name || 'N/A'}`);
    console.log(`- Last synced: ${metadata?.last_synced || 'N/A'}`);
    console.log(`- Known ad IDs: ${metadata?.known_ad_ids.length || 0}`);
    console.log(`- Active ad IDs: ${metadata?.active_ad_ids.length || 0}`);

    // Show first ad details
    if (ads.length > 0) {
      console.log('\n--- First Ad Details ---\n');
      const firstAd = ads[0];
      console.log(`Ad ID: ${firstAd.ad_archive_id}`);
      console.log(`Active: ${firstAd.is_active}`);
      console.log(`Platforms: ${firstAd.publisher_platforms.join(', ')}`);
      console.log(`Created: ${new Date(firstAd.ad_creation_time).toLocaleString()}`);
      if (firstAd.ad_creative_bodies && firstAd.ad_creative_bodies.length > 0) {
        const bodyPreview = firstAd.ad_creative_bodies[0].substring(0, 100);
        console.log(`Body: ${bodyPreview}${firstAd.ad_creative_bodies[0].length > 100 ? '...' : ''}`);
      }
      console.log(`Snapshot URL: ${firstAd.ad_snapshot_url}`);
    }

    console.log('\n✓ Example completed successfully!');
    console.log('\nNext step: Run incremental-sync-example.js to fetch updates');

  } catch (error) {
    console.error('\n✗ Error:', error.message);
    if (error.stack) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }
  }
}

main();

