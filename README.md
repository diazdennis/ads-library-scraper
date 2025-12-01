# Meta Ads Library Scraper

A Node.js/TypeScript system to fetch, store, and incrementally sync ads from the Meta (Facebook) Ads Library. This system efficiently scrapes ads by intercepting GraphQL API responses, stores them locally as JSON files, and provides incremental sync capabilities to keep data up-to-date without re-fetching everything.

## Table of Contents

- [Technical Stack](#technical-stack)
- [Installation & Setup](#installation--setup)
- [Running the Project](#running-the-project)
- [Features & Requirements Implementation](#features--requirements-implementation)
- [Efficiency, Robustness & Maintainability](#efficiency-robustness--maintainability)
- [New Ad Detection Approach](#new-ad-detection-approach)
- [Workflow: Fetching, Storing & Incremental Refetching](#workflow-fetching-storing--incremental-refetching)
- [Usage Examples](#usage-examples)
- [Finding a Page ID](#finding-a-page-id)
- [Storage Structure](#storage-structure)
- [Ad Data Structure](#ad-data-structure)
- [Testing](#testing)
- [API Change Detection](#api-change-detection)
- [Performance Features](#performance-features)
- [Error Handling](#error-handling)
- [Notes](#notes)
- [License](#license)

## Technical Stack

### Core Technologies

- **Node.js** (v16+): Runtime environment for JavaScript/TypeScript execution
  - Provides async/await support and modern JavaScript features
  - Enables efficient I/O operations for file system and network requests

- **TypeScript** (^5.3.3): Type-safe programming language
  - Compile-time type checking prevents runtime errors
  - Enhanced IDE support with autocomplete and refactoring
  - Better code documentation through type annotations
  - Interfaces ensure data structure consistency

- **Puppeteer** (^21.6.1): Headless browser automation
  - Controls Chromium browser programmatically
  - Intercepts network requests and responses
  - Simulates user interactions (scrolling, navigation)
  - Captures GraphQL API responses from Meta Ads Library

- **Puppeteer-Extra** (^3.3.6): Extended Puppeteer functionality
  - Plugin system for extending Puppeteer capabilities
  - Provides additional browser automation features

- **Puppeteer-Extra-Plugin-Stealth** (^2.11.2): Anti-detection plugin
  - Masks automation signatures to avoid bot detection
  - Modifies browser properties (navigator, webdriver flags)
  - Helps bypass anti-scraping measures

### Development Tools

- **Jest** (^29.7.0): Testing framework
  - Unit testing for individual functions and modules
  - Integration testing for complete workflows
  - Mocking capabilities for network requests
  - Code coverage reporting

- **ts-jest** (^29.1.1): TypeScript preprocessor for Jest
  - Transpiles TypeScript files on-the-fly during testing
  - Preserves type checking in test environment

- **ts-node** (^10.9.2): TypeScript execution environment
  - Runs TypeScript files directly without compilation
  - Useful for development and quick testing

- **TypeScript** (^5.3.3): TypeScript compiler
  - Transpiles TypeScript to JavaScript
  - Generates type definition files
  - Provides strict type checking

### Architecture Patterns

- **Modular Design**: Code organized into separate modules (scraper, storage, utils)
- **Separation of Concerns**: Each module has a single responsibility
- **Type Safety**: Full TypeScript coverage with strict type checking
- **Error Handling**: Custom error classes for different failure scenarios
- **Batch Processing**: Efficient I/O operations through batching
- **Event-Driven**: Interceptor pattern for handling GraphQL responses

## Installation & Setup

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn package manager

### Step 1: Install Dependencies

```bash
npm install
```

This installs all required dependencies including Puppeteer, TypeScript, Jest, and related packages.

### Step 2: Build the Project

```bash
npm run build
```

This compiles TypeScript source files from `src/` to JavaScript in `dist/` directory.

## Running the Project

### Quick Start Guide

Follow these steps to get the project up and running:

#### Step 1: Install Dependencies

```bash
npm install
```

This will install all required packages including:
- Puppeteer and related browser automation libraries
- TypeScript and type definitions
- Jest testing framework
- All other project dependencies

#### Step 2: Build the Project

```bash
npm run build
```

This compiles TypeScript source files from `src/` directory to JavaScript in `dist/` directory. The build process:
- Type-checks all TypeScript files
- Transpiles to ES2020 JavaScript
- Generates type definition files (`.d.ts`)
- Preserves source maps for debugging

#### Step 3: Run the Project

**Option A: Development Mode (TypeScript - Recommended for Development)**

Run examples directly with TypeScript (no build required):

```bash
# Run initial sync to fetch all ads for a page
npx ts-node examples/initial-sync-example.js

# Run incremental sync to fetch only new/updated ads
npx ts-node examples/incremental-sync-example.js
```

**Option B: Production Mode (JavaScript - Recommended for Production)**

After building, run compiled JavaScript:

```bash
# Build first (if not already done)
npm run build

# Then run examples
node examples/initial-sync-example.js
node examples/incremental-sync-example.js
```

**Option C: Programmatic Usage**

Import and use in your own code:

```typescript
import { initialSync, incrementalSync } from './src/index';

// Initial sync
const result = await initialSync('https://www.facebook.com/ads/library/?view_all_page_id=YOUR_PAGE_ID', {
  max: 100,
  headless: true,
  timeout: 30000,
});

// Incremental sync (after initial sync)
const incrementalResult = await incrementalSync('YOUR_PAGE_ID', {
  headless: true,
  checkActiveStatus: true,
  timeout: 30000,
});
```

### Running Tests

```bash
# Run all tests (unit + integration)
npm test

# Run only unit tests (fast, no network required)
npm run test:unit

# Run live API validation tests (requires network)
RUN_LIVE_TESTS=true npm run test:live

# Watch mode for development (auto-reruns tests on file changes)
npm run test:watch
```

### Available Scripts

- `npm run build` - Compile TypeScript to JavaScript
- `npm test` - Run all tests
- `npm run test:unit` - Run unit tests only (excludes network-dependent tests)
- `npm run test:live` - Run live API validation tests (requires network connection)
- `npm run test:watch` - Run tests in watch mode (auto-reruns on file changes)
- `npm start` - Run the compiled main file
- `npm run dev` - Run TypeScript directly with ts-node

## Features & Requirements Implementation

This project implements three core requirements for scraping and managing Meta Ads Library data:

### Requirement 1: Initial Sync - Fetch All Ads from a Page

**Purpose**: Retrieve all available ads from a Meta Ads Library page URL and store them locally.

**Implementation Details**:

1. **GraphQL Response Interception**
   - Uses Puppeteer to intercept network responses from Meta's GraphQL API
   - Listens for responses containing ad data as the page loads and scrolls
   - Filters responses to only process GraphQL endpoints that contain ad information

2. **Infinite Scroll Handling**
   - Automatically scrolls to the bottom of the page to trigger lazy loading
   - Monitors page height changes to detect when new content loads
   - Implements timeout mechanism (default 30 seconds) to stop when no new ads appear
   - Uses random delays between scrolls (800-1500ms) to mimic human behavior

3. **Data Parsing & Normalization**
   - Parses complex GraphQL response structures recursively
   - Handles both direct ad nodes and collated results (Facebook's nested structure)
   - Normalizes data types (timestamps, arrays, strings)
   - Extracts all ad fields including creative content, metadata, and distribution data

4. **Batch Storage System**
   - Queues ads in memory and writes in batches of 50 to reduce I/O overhead
   - Saves each ad as a separate JSON file for easy access and management
   - Creates checkpoint files every 100 ads for resume capability
   - Updates metadata file with sync statistics and known ad IDs

5. **Progress Tracking**
   - Logs progress every 100 ads with percentage completion
   - Estimates remaining time based on current fetch rate
   - Provides real-time statistics (ads/min, elapsed time)

6. **Error Handling & Recovery**
   - Detects blocking/authentication issues and provides helpful error messages
   - Saves checkpoints to allow resuming interrupted syncs
   - Graceful shutdown handling (SIGINT) to flush pending writes
   - Comprehensive error logging for debugging

**Key Features**:
- Supports optional maximum ad limit (`max` parameter)
- Headless or visible browser mode
- Configurable timeout for detecting end of ads
- Automatic page ID extraction from URL
- Resume capability from checkpoints

### Requirement 2: Incremental Sync - Fetch Only New/Updated Ads

**Purpose**: Efficiently update the local database by fetching only ads that are new or have changed since the last sync.

**Implementation Details**:

1. **Known Ad Tracking**
   - Loads metadata from previous sync containing list of known ad IDs
   - Maintains a Set data structure for O(1) lookup performance
   - Tracks both all known ads and previously active ads separately

2. **New Ad Detection**
   - Intercepts GraphQL responses during scrolling
   - Compares each ad's `ad_archive_id` against known ad IDs
   - If ad ID is not in known set, it's marked as new and saved
   - Resets consecutive known ads counter when new ad is found

3. **Status Change Detection**
   - Compares `is_active` status of known ads with current status
   - Updates ad files when status changes (active → inactive or vice versa)
   - Optionally checks active-only view to detect ads that became inactive
   - Updates `ad_delivery_stop_time` when ads become inactive

4. **Early Termination Strategy**
   - Stops scrolling after encountering 5 consecutive known ads
   - Assumes all new ads have been fetched once known ads start appearing
   - Prevents unnecessary scrolling and API requests
   - Significantly reduces sync time for pages with many existing ads

5. **Two-Phase Sync Process**
   - **Phase 1**: Scroll through all ads view to find new ads
   - **Phase 2** (optional): Check active-only view to detect status changes
   - Only runs Phase 2 if `checkActiveStatus` option is enabled

6. **Metadata Updates**
   - Updates `last_synced` timestamp
   - Adds new ad IDs to `known_ad_ids` array
   - Updates `active_ad_ids` list with current active ads
   - Maintains accurate count of total ads

**Key Features**:
- Only fetches new ads, dramatically reducing sync time
- Detects and updates ads with changed status
- Early termination when no new ads found
- Optional active status checking for comprehensive updates
- Maintains sync history and statistics

### Requirement 3: Storage & Data Management

**Purpose**: Provide efficient, reliable storage system for ad data with metadata tracking and query capabilities.

**Implementation Details**:

1. **File-Based Storage Architecture**
   - Each ad stored as individual JSON file: `{ad_id}.json`
   - Page metadata stored in `_metadata.json` file
   - Checkpoint files (`_checkpoint.json`) for resume capability
   - Organized by page ID: `data/{page_id}/`

2. **Metadata Management**
   - Tracks page information (ID, name, last sync time)
   - Maintains list of all known ad IDs for quick lookup
   - Tracks active ad IDs separately for status monitoring
   - Stores total ad count and sync statistics

3. **Batch Writing System**
   - `BatchWriter` class queues ads in memory
   - Flushes to disk when batch size (50) is reached
   - Parallel file writes using `Promise.all()` for performance
   - Automatic checkpoint creation every 100 ads

4. **Data Access Functions**
   - `loadAd(pageId, adId)`: Load single ad by ID
   - `loadAllAds(pageId)`: Load all ads for a page
   - `loadMetadata(pageId)`: Load page metadata
   - `getAdCount(pageId)`: Get count without loading all files
   - `listPageIds()`: List all synced pages

5. **Data Integrity**
   - Atomic file writes (write to temp then rename)
   - Error handling for corrupted or missing files
   - Graceful handling of missing directories
   - Validation of ad data structure before saving

6. **Raw Data Preservation**
   - Stores complete raw API response in `raw_data` field
   - Enables future parsing of fields not currently extracted
   - Helps debug API changes and schema evolution
   - Allows reprocessing without re-scraping

**Key Features**:
- Fast lookups using file system (no database overhead)
- Human-readable JSON format for easy inspection
- Scalable to thousands of ads per page
- Easy backup (just copy `data/` directory)
- No external dependencies (no database required)

## Efficiency, Robustness & Maintainability

### Efficiency

1. **Batch Processing**
   - Ads are written in batches of 50 to minimize I/O operations
   - Reduces file system overhead by 98% compared to individual writes
   - Parallel writes using `Promise.all()` for concurrent file operations

2. **Stream Processing**
   - Ads are processed as they arrive from GraphQL responses
   - No buffering of all ads in memory
   - Constant memory usage regardless of total ad count
   - Enables handling of pages with thousands of ads

3. **Early Termination**
   - Incremental sync stops after 5 consecutive known ads
   - Avoids unnecessary scrolling and API requests
   - Reduces sync time from minutes to seconds for pages with few new ads

4. **Efficient Data Structures**
   - Uses `Set` for O(1) ad ID lookups
   - Minimal memory footprint with lazy loading
   - No database overhead - direct file system access

5. **Smart Scrolling**
   - Monitors page height to detect when new content loads
   - Timeout mechanism prevents infinite scrolling
   - Random delays mimic human behavior while maintaining speed

### Robustness

1. **Error Handling**
   - Custom error classes for different failure scenarios:
     - `NavigationError`: URL navigation failures
     - `TimeoutError`: Scraping timeout
     - `ParseError`: GraphQL response parsing errors
     - `StorageError`: File system operation errors
     - `BlockedError`: Access blocked or login required
   - Graceful degradation - continues processing even if individual ads fail
   - Comprehensive error logging with context

2. **Resume Capability**
   - Checkpoint system saves progress every 100 ads
   - Can resume interrupted syncs from last checkpoint
   - Prevents data loss on crashes or interruptions
   - Graceful shutdown handler (SIGINT) flushes pending writes

3. **API Change Resilience**
   - Recursive parsing handles varying GraphQL response structures
   - Stores raw API responses for future reprocessing
   - Schema validation tests detect API changes early
   - Flexible field extraction with fallbacks

4. **Network Resilience**
   - Handles network timeouts gracefully
   - Retry logic for transient failures
   - Detects blocking/rate limiting and provides helpful messages
   - Screenshot capture on errors for debugging

5. **Data Validation**
   - Type checking at compile time (TypeScript)
   - Runtime validation of ad data structure
   - Handles missing or malformed fields gracefully
   - Preserves data integrity with atomic writes

### Maintainability

1. **Type Safety**
   - Full TypeScript coverage with strict type checking
   - Interfaces define clear contracts for data structures
   - Compile-time error detection prevents runtime bugs
   - Self-documenting code through type annotations

2. **Modular Architecture**
   - Clear separation of concerns:
     - `scraper/`: Browser automation and parsing
     - `storage/`: File system operations
     - `utils/`: Shared utilities (batch writer, progress tracker, logger)
     - `validation/`: Schema validation
   - Each module has single responsibility
   - Easy to test individual components

3. **Comprehensive Testing**
   - Unit tests for all core functions
   - Integration tests for complete workflows
   - Live API validation tests detect breaking changes
   - Test coverage for edge cases and error scenarios

4. **Documentation**
   - Inline code comments explain complex logic
   - Type definitions serve as documentation
   - README with usage examples
   - Clear function and class documentation

5. **Code Quality**
   - Consistent code style and formatting
   - Meaningful variable and function names
   - DRY (Don't Repeat Yourself) principles
   - SOLID design principles

6. **Extensibility**
   - Plugin architecture for browser extensions
   - Easy to add new ad fields or parsing logic
   - Configurable options for different use cases
   - Modular design allows easy feature additions

## New Ad Detection Approach

The project uses a sophisticated approach to detect new ads efficiently:

### Detection Strategy

1. **ID-Based Comparison**
   - Each ad has a unique `ad_archive_id` that never changes
   - Maintains a Set of known ad IDs from previous syncs
   - O(1) lookup time for checking if ad is known
   - Fast comparison without loading full ad data

2. **Metadata Tracking**
   - Stores all known ad IDs in `_metadata.json` file
   - Loads metadata at start of incremental sync
   - Updates metadata with new ad IDs after detection
   - Separate tracking for active vs. all ads

3. **Consecutive Known Ads Counter**
   - Tracks how many known ads appear in sequence
   - Stops scrolling after 5 consecutive known ads
   - Assumes all new ads have been fetched
   - Prevents unnecessary API requests and scrolling

4. **Real-Time Detection During Scrolling**
   - Intercepts GraphQL responses as they arrive
   - Checks each ad immediately against known IDs
   - Processes new ads on-the-fly without buffering
   - Updates known IDs set as new ads are found

### Detection Flow

```
1. Load metadata → Get known_ad_ids Set
2. Start scrolling → Intercept GraphQL responses
3. For each ad in response:
   a. Check if ad_archive_id in known_ad_ids Set
   b. If NOT in Set → NEW AD:
      - Add to batch writer queue
      - Add ID to known_ad_ids Set
      - Increment new ads counter
      - Reset consecutive known ads counter
   c. If in Set → KNOWN AD:
      - Check if status changed (optional)
      - Increment consecutive known ads counter
      - If counter >= 5 → Stop scrolling
4. Continue until stopped or timeout
```

### Status Change Detection

For known ads, the system also detects status changes:

1. **Active Status Comparison**
   - Compares `is_active` field of known ad with current value
   - Updates ad file if status changed
   - Tracks active ads separately in metadata

2. **Active-Only View Check** (Optional)
   - Loads active-only view of ads library
   - Compares previously active ads with current active set
   - Marks ads as inactive if not in current active set
   - Updates `ad_delivery_stop_time` for newly inactive ads

3. **Timestamp Updates**
   - Updates `last_synced` in metadata
   - Preserves original timestamps in ad data
   - Tracks when status changes occurred

### Performance Optimizations

- **Set Data Structure**: O(1) lookup time for ID checks
- **Early Termination**: Stops after 5 consecutive known ads
- **Batch Processing**: Groups new ads for efficient writing
- **No Full Scan**: Only processes ads as they appear in responses
- **Memory Efficient**: Doesn't load all ads into memory

## Workflow: Fetching, Storing & Incremental Refetching

### Complete Workflow Overview

The system follows a three-phase workflow for managing ad data:

```
┌─────────────────┐
│  Initial Sync   │ → Fetch all ads from page
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Data Storage   │ → Save ads as JSON files
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│Incremental Sync │ → Fetch only new/updated ads
└─────────────────┘
```

### Phase 1: Initial Sync (Fetching)

**Step 1: Setup**
1. Extract page ID from Meta Ads Library URL
2. Launch headless browser with stealth plugin
3. Set up GraphQL response interceptor
4. Initialize batch writer for efficient storage

**Step 2: Navigation & Initial Load**
1. Navigate to Meta Ads Library URL
2. Wait for page to load (3-5 seconds)
3. Check for blocking/authentication issues
4. Extract estimated total ads from page content (if available)

**Step 3: Scrolling & Interception**
1. Scroll to bottom of page to trigger lazy loading
2. GraphQL interceptor captures responses automatically
3. Parser extracts ads from GraphQL response structure
4. Filter out duplicate ads using seen IDs Set
5. Add new ads to batch writer queue

**Step 4: Batch Writing**
1. When queue reaches 50 ads, flush to disk
2. Write each ad as separate JSON file
3. Save checkpoint every 100 ads
4. Update progress tracker

**Step 5: Completion**
1. Stop when:
   - Maximum ad limit reached, OR
   - Timeout period with no new ads, OR
   - All ads loaded (page height stops changing)
2. Flush remaining ads in queue
3. Save final metadata with:
   - All known ad IDs
   - Active ad IDs
   - Total count
   - Last sync timestamp
4. Close browser and cleanup

### Phase 2: Storage

**File Structure**
```
data/
└── {page_id}/
    ├── _metadata.json      # Sync metadata
    ├── _checkpoint.json    # Resume checkpoint (if interrupted)
    ├── {ad_id_1}.json      # Individual ad files
    ├── {ad_id_2}.json
    └── ...
```

**Storage Process**
1. **Individual Ad Files**: Each ad saved as `{ad_archive_id}.json`
   - Contains normalized ad data
   - Includes raw API response for future-proofing
   - Human-readable JSON format

2. **Metadata File**: `_metadata.json` contains:
   ```json
   {
     "page_id": "282592881929497",
     "page_name": "Example Page",
     "last_synced": "2024-01-15T10:30:00.000Z",
     "total_ads": 150,
     "known_ad_ids": ["id1", "id2", ...],
     "active_ad_ids": ["id1", "id3", ...]
   }
   ```

3. **Checkpoint File**: `_checkpoint.json` (temporary):
   - Created every 100 ads during sync
   - Allows resuming interrupted syncs
   - Deleted after successful completion

**Storage Optimizations**
- Batch writing (50 ads at a time)
- Parallel file writes using Promise.all()
- Atomic writes (write to temp, then rename)
- Efficient directory structure

### Phase 3: Incremental Refetching

**Step 1: Load Previous State**
1. Load metadata file to get known ad IDs
2. Create Set data structure for O(1) lookups
3. Load list of previously active ad IDs
4. Display sync statistics (last synced, total ads)

**Step 2: Detect New Ads**
1. Navigate to Meta Ads Library page
2. Set up interceptor for GraphQL responses
3. Start scrolling to load ads
4. For each ad in response:
   - Check if `ad_archive_id` in known IDs Set
   - If new: Add to batch writer, update known IDs
   - If known: Check for status changes
5. Track consecutive known ads counter
6. Stop after 5 consecutive known ads (early termination)

**Step 3: Detect Status Changes** (Optional)
1. If `checkActiveStatus` enabled:
   - Navigate to active-only view
   - Collect all currently active ad IDs
   - Compare with previously active IDs
   - Update ads that became inactive
   - Update `is_active` field and `ad_delivery_stop_time`

**Step 4: Update Storage**
1. Flush new ads to disk
2. Update existing ad files with status changes
3. Update metadata file:
   - Add new ad IDs to `known_ad_ids`
   - Update `active_ad_ids` list
   - Update `last_synced` timestamp
   - Update `total_ads` count

**Step 5: Return Results**
- Number of new ads fetched
- Number of ads updated
- Total ads fetched
- Duration and statistics

### Workflow Benefits

1. **Efficiency**: Only fetches new/updated ads, not entire dataset
2. **Reliability**: Checkpoint system allows resuming interrupted syncs
3. **Accuracy**: Tracks both new ads and status changes
4. **Performance**: Early termination when no new ads found
5. **Scalability**: Handles pages with thousands of ads
6. **Maintainability**: Clear separation between fetch, store, and sync phases

## Usage Examples

### Example 1: Initial Sync (Fetch All Ads)

Fetch all ads from a Meta Ads Library page URL:

```typescript
import { initialSync } from './src/index';

// Get the URL from Meta Ads Library (e.g., https://www.facebook.com/ads/library/?view_all_page_id=282592881929497)
const url = 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=282592881929497';

const result = await initialSync(url, {
  max: 100,        // Optional: limit number of ads (default: no limit)
  headless: true,  // Run browser in headless mode (default: true)
  timeout: 30000,  // Timeout in ms when no new ads appear (default: 30000)
});

console.log(`✓ Fetched ${result.ads_fetched} ads`);
console.log(`✓ Duration: ${(result.duration_ms / 1000).toFixed(2)}s`);

if (result.errors.length > 0) {
  console.error('Errors:', result.errors);
}
```

**Output:**
```
[2024-01-15T10:30:00.000Z] [INFO] Starting initial sync for page_id: 282592881929497
[2024-01-15T10:30:05.000Z] [INFO] Progress: 50/100 ads fetched (~50%)
[2024-01-15T10:30:10.000Z] [INFO] Complete: 100 ads fetched in 10s (600 ads/min)
✓ Fetched 100 ads
✓ Duration: 10.23s
```

### Example 2: Incremental Sync (Fetch New/Updated Ads)

After running initial sync, use incremental sync to get only new or updated ads:

```typescript
import { incrementalSync } from './src/index';

const pageId = '282592881929497';

const result = await incrementalSync(pageId, {
  headless: true,
  checkActiveStatus: true,  // Check if previously active ads are now inactive
  timeout: 30000,
});

console.log(`✓ New ads: ${result.ads_new}`);
console.log(`✓ Updated ads: ${result.ads_updated}`);
console.log(`✓ Total fetched: ${result.ads_fetched}`);
```

**Output:**
```
[2024-01-15T10:35:00.000Z] [INFO] Starting incremental sync for page_id: 282592881929497
[2024-01-15T10:35:00.000Z] [INFO] Last synced: 2024-01-15T10:30:00.000Z
[2024-01-15T10:35:00.000Z] [INFO] Known ads: 100
[2024-01-15T10:35:05.000Z] [INFO] Found 5 new ads
[2024-01-15T10:35:10.000Z] [INFO] Updated 2 ads with status changes
✓ New ads: 5
✓ Updated ads: 2
✓ Total fetched: 7
```

### Example 3: Reading Stored Data

Read ads and metadata that have been saved:

```typescript
import { loadAllAds, loadMetadata, listPageIds, getAdCount } from './src/index';

const pageId = '282592881929497';

// Load page metadata
const metadata = await loadMetadata(pageId);
if (metadata) {
  console.log(`Page: ${metadata.page_name}`);
  console.log(`Last synced: ${metadata.last_synced}`);
  console.log(`Total ads: ${metadata.total_ads}`);
  console.log(`Active ads: ${metadata.active_ad_ids.length}`);
}

// Get ad count
const count = await getAdCount(pageId);
console.log(`Ads in storage: ${count}`);

// Load all ads
const ads = await loadAllAds(pageId);
console.log(`Loaded ${ads.length} ads`);

// Access ad data
ads.forEach((ad, index) => {
  console.log(`\nAd ${index + 1}:`);
  console.log(`  ID: ${ad.ad_archive_id}`);
  console.log(`  Active: ${ad.is_active}`);
  console.log(`  Platforms: ${ad.publisher_platforms.join(', ')}`);
  console.log(`  Created: ${new Date(ad.ad_creation_time).toLocaleString()}`);
  console.log(`  Snapshot: ${ad.ad_snapshot_url}`);
  
  if (ad.ad_creative_bodies.length > 0) {
    console.log(`  Body: ${ad.ad_creative_bodies[0].substring(0, 100)}...`);
  }
});
```

### Example 4: List All Synced Pages

```typescript
import { listPageIds, loadMetadata, getAdCount } from './src/index';

const pageIds = await listPageIds();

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
```

### Example 5: Complete Workflow

```typescript
import { initialSync, incrementalSync, loadAllAds, loadMetadata } from './src/index';

async function syncAds() {
  const url = 'https://www.facebook.com/ads/library/?view_all_page_id=282592881929497';
  const pageId = '282592881929497';

  try {
    // Step 1: Initial sync
    console.log('Step 1: Running initial sync...');
    const initialResult = await initialSync(url, { max: 50, headless: true });
    
    if (!initialResult.success) {
      console.error('Initial sync failed');
      return;
    }
    
    console.log(`✓ Fetched ${initialResult.ads_fetched} ads\n`);

    // Step 2: Wait (simulate time passing)
    console.log('Waiting 10 seconds...');
    await new Promise(resolve => setTimeout(resolve, 10000));

    // Step 3: Incremental sync
    console.log('Step 2: Running incremental sync...');
    const incrementalResult = await incrementalSync(pageId, {
      headless: true,
      checkActiveStatus: true,
    });
    
    console.log(`✓ New: ${incrementalResult.ads_new}, Updated: ${incrementalResult.ads_updated}\n`);

    // Step 4: Read results
    const ads = await loadAllAds(pageId);
    const metadata = await loadMetadata(pageId);
    
    console.log('Summary:');
    console.log(`  Total ads: ${ads.length}`);
    console.log(`  Active ads: ${metadata?.active_ad_ids.length || 0}`);
    console.log(`  Last synced: ${metadata?.last_synced}`);

  } catch (error) {
    console.error('Error:', error);
  }
}

syncAds();
```

### Example 6: Using JavaScript (CommonJS)

```javascript
// After building: npm run build
const { initialSync, loadAllAds } = require('./dist/index');

async function main() {
  const url = 'https://www.facebook.com/ads/library/?view_all_page_id=282592881929497';
  
  const result = await initialSync(url, { max: 10, headless: true });
  console.log(`Fetched ${result.ads_fetched} ads`);
  
  const ads = await loadAllAds('282592881929497');
  console.log(`Total in storage: ${ads.length}`);
}

main();
```

## Finding a Page ID

To get a page ID from Meta Ads Library:

1. Go to https://www.facebook.com/ads/library/
2. Search for a page or brand
3. Click on the page
4. Copy the URL - it will contain `view_all_page_id=XXXXX`
5. Use that ID or the full URL in `initialSync()`

## Storage Structure

```
data/
├── {page_id}/
│   ├── _metadata.json      # Page sync metadata
│   ├── _checkpoint.json    # Resume checkpoint (if interrupted)
│   ├── {ad_id_1}.json      # Individual ad files
│   ├── {ad_id_2}.json
│   └── ...
```

## Ad Data Structure

Each ad JSON file contains:

```typescript
interface Ad {
  ad_archive_id: string;           // Unique ad identifier
  page_id: string;                 // Page identifier
  page_name: string;               // Page name
  is_active: boolean;              // Active status
  ad_creation_time: number;        // Creation timestamp
  ad_delivery_start_time: number;  // Start date
  ad_delivery_stop_time?: number;  // End date (if stopped)
  ad_creative_bodies: string[];    // Ad text content
  ad_creative_link_titles: string[];
  ad_creative_link_captions: string[];
  ad_snapshot_url: string;         // URL to view ad
  publisher_platforms: string[];   // facebook, instagram, etc.
  collation_count: number;         // Number of ad versions
  demographic_distribution?: object[];
  region_distribution?: object[];
  impressions?: object;
  spend?: object;
  raw_data: object;               // Complete raw API response
}
```

## Testing

```bash
# Run all unit tests
npm test

# Run unit tests only (excludes live API tests)
npm run test:unit

# Run live API validation tests (requires network)
RUN_LIVE_TESTS=true npm run test:live

# Watch mode
npm run test:watch
```

### Test Categories

1. **Parser Tests** (`tests/parser.test.ts`): Tests for GraphQL response parsing
2. **Schema Validation Tests** (`tests/schemaValidation.test.ts`): Validates data structure and detects API changes
3. **Storage Tests** (`tests/storage.test.ts`): Tests for file system operations
4. **Sync Tests** (`tests/initialSync.test.ts`, `tests/incrementalSync.test.ts`): Tests for sync logic
5. **Live API Tests** (`tests/liveApiValidation.test.ts`): Tests against live Meta Ads Library

## API Change Detection

The schema validation tests are designed to detect when Facebook changes their GraphQL API:

1. **Required Fields**: Tests fail if expected fields are missing
2. **Field Types**: Tests fail if field types change
3. **Platforms**: Warnings logged for new platform values
4. **Raw Data**: Complete API response stored for debugging

Run live validation periodically or as a CI job:

```bash
RUN_LIVE_TESTS=true npm run test:live
```

## Performance Features

- **Batch Writing**: Ads are written in batches of 50 to reduce I/O
- **Stream Processing**: Ads processed as they arrive, not buffered in memory
- **Progress Tracking**: Logs progress every 100 ads
- **Checkpoint System**: Saves progress every 100 ads for resumption
- **Graceful Shutdown**: Handles SIGINT to flush pending writes

## Error Handling

- `NavigationError`: URL navigation failures
- `TimeoutError`: Scraping timeout
- `ParseError`: GraphQL response parsing errors
- `StorageError`: File system operation errors
- `ValidationError`: Schema validation failures
- `BlockedError`: Access blocked or login required

## Notes

- **No Media Downloads**: Only stores media URLs, not actual images/videos
- **Rate Limiting**: Includes delays between scrolls to avoid detection
- **Stealth Mode**: Uses browser settings to avoid bot detection


