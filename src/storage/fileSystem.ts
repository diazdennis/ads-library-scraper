/**
 * File system operations for storing ads and metadata
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { Ad, PageMetadata, SyncCheckpoint } from './types';
import { StorageError } from '../utils/errors';
import { logger } from '../utils/logger';

const DATA_DIR = path.join(process.cwd(), 'data');

/**
 * Ensure directory exists
 */
async function ensureDir(dirPath: string): Promise<void> {
  try {
    await fs.mkdir(dirPath, { recursive: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw new StorageError('write', dirPath, `Failed to create directory: ${error}`);
    }
  }
}

/**
 * Get the directory path for a specific page
 */
function getPageDir(pageId: string): string {
  return path.join(DATA_DIR, pageId);
}

/**
 * Get the file path for a specific ad
 */
function getAdPath(pageId: string, adId: string): string {
  return path.join(getPageDir(pageId), `${adId}.json`);
}

/**
 * Get the metadata file path for a page
 */
function getMetadataPath(pageId: string): string {
  return path.join(getPageDir(pageId), '_metadata.json');
}

/**
 * Get the checkpoint file path for a page
 */
function getCheckpointPath(pageId: string): string {
  return path.join(getPageDir(pageId), '_checkpoint.json');
}

/**
 * Save a single ad to storage
 */
export async function saveAd(pageId: string, ad: Ad): Promise<void> {
  const pageDir = getPageDir(pageId);
  await ensureDir(pageDir);

  const adPath = getAdPath(pageId, ad.ad_archive_id);
  try {
    await fs.writeFile(adPath, JSON.stringify(ad, null, 2), 'utf-8');
  } catch (error) {
    throw new StorageError('write', adPath, `${error}`);
  }
}

/**
 * Save multiple ads in batch
 */
export async function saveAdsBatch(pageId: string, ads: Ad[]): Promise<void> {
  const pageDir = getPageDir(pageId);
  await ensureDir(pageDir);

  const writePromises = ads.map(async (ad) => {
    const adPath = getAdPath(pageId, ad.ad_archive_id);
    try {
      await fs.writeFile(adPath, JSON.stringify(ad, null, 2), 'utf-8');
    } catch (error) {
      logger.error(`Failed to save ad ${ad.ad_archive_id}: ${error}`);
      throw new StorageError('write', adPath, `${error}`);
    }
  });

  await Promise.all(writePromises);
}

/**
 * Load a single ad from storage
 */
export async function loadAd(pageId: string, adId: string): Promise<Ad | null> {
  const adPath = getAdPath(pageId, adId);
  try {
    const content = await fs.readFile(adPath, 'utf-8');
    return JSON.parse(content) as Ad;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw new StorageError('read', adPath, `${error}`);
  }
}

/**
 * Load all ads for a page
 */
export async function loadAllAds(pageId: string): Promise<Ad[]> {
  const pageDir = getPageDir(pageId);
  const ads: Ad[] = [];

  try {
    const files = await fs.readdir(pageDir);
    const adFiles = files.filter((f) => f.endsWith('.json') && !f.startsWith('_'));

    for (const file of adFiles) {
      const filePath = path.join(pageDir, file);
      try {
        const content = await fs.readFile(filePath, 'utf-8');
        ads.push(JSON.parse(content) as Ad);
      } catch (error) {
        logger.warn(`Failed to load ad from ${file}: ${error}`);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw new StorageError('read', pageDir, `${error}`);
  }

  return ads;
}

/**
 * Check if an ad exists in storage
 */
export async function adExists(pageId: string, adId: string): Promise<boolean> {
  const adPath = getAdPath(pageId, adId);
  try {
    await fs.access(adPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Save page metadata
 */
export async function saveMetadata(pageId: string, metadata: PageMetadata): Promise<void> {
  const pageDir = getPageDir(pageId);
  await ensureDir(pageDir);

  const metadataPath = getMetadataPath(pageId);
  try {
    await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8');
  } catch (error) {
    throw new StorageError('write', metadataPath, `${error}`);
  }
}

/**
 * Load page metadata
 */
export async function loadMetadata(pageId: string): Promise<PageMetadata | null> {
  const metadataPath = getMetadataPath(pageId);
  try {
    const content = await fs.readFile(metadataPath, 'utf-8');
    return JSON.parse(content) as PageMetadata;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw new StorageError('read', metadataPath, `${error}`);
  }
}

/**
 * Save sync checkpoint for resume capability
 */
export async function saveCheckpoint(pageId: string, checkpoint: SyncCheckpoint): Promise<void> {
  const pageDir = getPageDir(pageId);
  await ensureDir(pageDir);

  const checkpointPath = getCheckpointPath(pageId);
  try {
    await fs.writeFile(checkpointPath, JSON.stringify(checkpoint, null, 2), 'utf-8');
  } catch (error) {
    throw new StorageError('write', checkpointPath, `${error}`);
  }
}

/**
 * Load sync checkpoint
 */
export async function loadCheckpoint(pageId: string): Promise<SyncCheckpoint | null> {
  const checkpointPath = getCheckpointPath(pageId);
  try {
    const content = await fs.readFile(checkpointPath, 'utf-8');
    return JSON.parse(content) as SyncCheckpoint;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw new StorageError('read', checkpointPath, `${error}`);
  }
}

/**
 * Delete checkpoint after successful sync
 */
export async function deleteCheckpoint(pageId: string): Promise<void> {
  const checkpointPath = getCheckpointPath(pageId);
  try {
    await fs.unlink(checkpointPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new StorageError('delete', checkpointPath, `${error}`);
    }
  }
}

/**
 * Get count of ads for a page
 */
export async function getAdCount(pageId: string): Promise<number> {
  const pageDir = getPageDir(pageId);
  try {
    const files = await fs.readdir(pageDir);
    return files.filter((f) => f.endsWith('.json') && !f.startsWith('_')).length;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return 0;
    }
    throw new StorageError('read', pageDir, `${error}`);
  }
}

/**
 * List all page IDs that have been synced
 */
export async function listPageIds(): Promise<string[]> {
  try {
    const dirs = await fs.readdir(DATA_DIR);
    const pageIds: string[] = [];

    for (const dir of dirs) {
      const metadataPath = path.join(DATA_DIR, dir, '_metadata.json');
      try {
        await fs.access(metadataPath);
        pageIds.push(dir);
      } catch {
        // Not a valid page directory
      }
    }

    return pageIds;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw new StorageError('read', DATA_DIR, `${error}`);
  }
}

