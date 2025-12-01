/**
 * Custom error classes for Meta Ads Library Scraper
 */

/**
 * Base error class for scraper errors
 */
export class ScraperError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScraperError';
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Error when navigation fails
 */
export class NavigationError extends ScraperError {
  public readonly url: string;
  public readonly cause?: Error;

  constructor(url: string, message: string, cause?: Error) {
    super(`Navigation failed for ${url}: ${message}`);
    this.name = 'NavigationError';
    this.url = url;
    this.cause = cause;
  }
}

/**
 * Error when scraping times out
 */
export class TimeoutError extends ScraperError {
  public readonly timeoutMs: number;

  constructor(message: string, timeoutMs: number) {
    super(`Timeout after ${timeoutMs}ms: ${message}`);
    this.name = 'TimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

/**
 * Error when parsing GraphQL response fails
 */
export class ParseError extends ScraperError {
  public readonly rawData?: unknown;

  constructor(message: string, rawData?: unknown) {
    super(`Failed to parse response: ${message}`);
    this.name = 'ParseError';
    this.rawData = rawData;
  }
}

/**
 * Error when file storage operations fail
 */
export class StorageError extends ScraperError {
  public readonly path: string;
  public readonly operation: 'read' | 'write' | 'delete';

  constructor(operation: 'read' | 'write' | 'delete', path: string, message: string) {
    super(`Storage ${operation} failed for ${path}: ${message}`);
    this.name = 'StorageError';
    this.path = path;
    this.operation = operation;
  }
}

/**
 * Error when schema validation fails
 */
export class ValidationError extends ScraperError {
  public readonly errors: string[];

  constructor(errors: string[]) {
    super(`Schema validation failed: ${errors.join(', ')}`);
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

/**
 * Error when page is blocked or requires authentication
 */
export class BlockedError extends ScraperError {
  constructor(message: string) {
    super(`Access blocked: ${message}`);
    this.name = 'BlockedError';
  }
}

