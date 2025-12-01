/**
 * Puppeteer browser management with stealth settings
 */

import puppeteer, { Browser, Page } from 'puppeteer';
import { logger } from '../utils/logger';

// Try to use puppeteer-extra if available for better stealth
let puppeteerExtra: any = null;
try {
  puppeteerExtra = require('puppeteer-extra');
  const StealthPlugin = require('puppeteer-extra-plugin-stealth');
  puppeteerExtra.use(StealthPlugin());
} catch {
  // puppeteer-extra not available, use regular puppeteer
}

let browserInstance: Browser | null = null;

/**
 * Launch a headless browser with stealth settings
 */
export async function launchBrowser(headless: boolean = true): Promise<Browser> {
  if (browserInstance) {
    return browserInstance;
  }

  logger.info('Launching browser...');

  const launchOptions: any = {
    headless: headless ? 'new' : false,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1920,1080',
      '--disable-blink-features=AutomationControlled',
      '--disable-features=IsolateOrigins,site-per-process',
      '--disable-web-security',
      '--disable-features=VizDisplayCompositor',
    ],
    defaultViewport: {
      width: 1920,
      height: 1080,
    },
  };

  // Use puppeteer-extra if available for better stealth
  if (puppeteerExtra) {
    logger.debug('Using puppeteer-extra with stealth plugin');
    browserInstance = await puppeteerExtra.launch(launchOptions) as Browser;
  } else {
    browserInstance = await puppeteer.launch(launchOptions);
  }

  logger.info('Browser launched successfully');
  return browserInstance;
}

/**
 * Close the browser instance
 */
export async function closeBrowser(): Promise<void> {
  if (browserInstance) {
    logger.info('Closing browser...');
    await browserInstance.close();
    browserInstance = null;
    logger.info('Browser closed');
  }
}

/**
 * Create a new page with proper settings
 */
export async function createPage(browser: Browser): Promise<Page> {
  const page = await browser.newPage();

  // Set user agent to look like a real browser (updated Chrome version)
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  );

  // Set extra headers to mimic real browser
  await page.setExtraHTTPHeaders({
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Cache-Control': 'max-age=0',
  });

  // Enhanced stealth: Mask webdriver and automation indicators
  await page.evaluateOnNewDocument(() => {
    // Remove webdriver flag
    Object.defineProperty(navigator, 'webdriver', {
      get: () => false,
    });
    
    // Override permissions
    const originalQuery = window.navigator.permissions.query;
    window.navigator.permissions.query = (parameters: any) => (
      parameters.name === 'notifications' ?
        Promise.resolve({ state: Notification.permission } as any) :
        originalQuery(parameters)
    );

    // Mock plugins
    Object.defineProperty(navigator, 'plugins', {
      get: () => [1, 2, 3, 4, 5],
    });
    
    // Mock languages
    Object.defineProperty(navigator, 'languages', {
      get: () => ['en-US', 'en'],
    });

    // Mock chrome object
    (window as any).chrome = {
      runtime: {},
    };

    // Override getParameter to avoid detection
    const getParameter = WebGLRenderingContext.prototype.getParameter;
    WebGLRenderingContext.prototype.getParameter = function(parameter) {
      if (parameter === 37445) {
        return 'Intel Inc.';
      }
      if (parameter === 37446) {
        return 'Intel Iris OpenGL Engine';
      }
      return getParameter.call(this, parameter);
    };
  });

  // Set viewport
  await page.setViewport({ width: 1920, height: 1080 });

  return page;
}

/**
 * Navigate to URL with retry logic
 */
export async function navigateToUrl(
  page: Page,
  url: string,
  options: { timeout?: number; retries?: number } = {}
): Promise<void> {
  const timeout = options.timeout ?? 30000;
  const retries = options.retries ?? 3;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      logger.info(`Navigating to URL (attempt ${attempt}/${retries}): ${url}`);
      
      await page.goto(url, {
        waitUntil: 'networkidle2',
        timeout,
      });

      // Wait for the page to be fully loaded
      await page.waitForSelector('body', { timeout: 5000 });
      
      logger.info('Navigation successful');
      return;
    } catch (error) {
      logger.warn(`Navigation attempt ${attempt} failed: ${error}`);
      
      if (attempt === retries) {
        throw error;
      }
      
      // Wait before retry
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

/**
 * Scroll to bottom of page to trigger infinite scroll
 */
export async function scrollToBottom(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
}

/**
 * Get current scroll position
 */
export async function getScrollPosition(page: Page): Promise<number> {
  return page.evaluate(() => window.scrollY);
}

/**
 * Get page height
 */
export async function getPageHeight(page: Page): Promise<number> {
  return page.evaluate(() => document.body.scrollHeight);
}

/**
 * Wait for a random delay (to appear more human-like)
 */
export function randomDelay(min: number = 500, max: number = 1500): Promise<void> {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise((resolve) => setTimeout(resolve, delay));
}

/**
 * Check if page is blocked or requires login
 * Returns true only if we're certain it's blocked
 */
export async function checkForBlocking(page: Page): Promise<boolean> {
  // Wait a bit for page to fully load
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  const content = await page.content();
  const url = page.url();
  
  // Check if we're on a login/blocked page
  const strongBlockIndicators = [
    'log in to continue',
    'you must log in',
    'create an account to continue',
    'this content isn\'t available right now',
    'you\'re temporarily blocked',
    'your account has been disabled',
  ];

  const lowerContent = content.toLowerCase();
  
  for (const indicator of strongBlockIndicators) {
    if (lowerContent.includes(indicator)) {
      logger.warn(`Blocking detected: Found "${indicator}" in page content`);
      return true;
    }
  }

  // Check URL for login redirects
  if (url.includes('login') || url.includes('checkpoint') || url.includes('blocked')) {
    logger.warn(`Blocking detected: URL suggests blocking (${url})`);
    return true;
  }

  // Check if we can see the ads library content
  const hasAdsLibraryContent = await page.evaluate(() => {
    // Look for ads library specific elements
    return !!(
      document.querySelector('[data-testid*="ad"]') ||
      document.querySelector('*[class*="ad"]') ||
      document.body.textContent?.includes('Ad Library') ||
      document.body.textContent?.includes('ads')
    );
  });

  if (!hasAdsLibraryContent) {
    logger.warn('Warning: No ads library content detected, but not definitively blocked');
    // Don't return true here - just log a warning
  }

  return false;
}

/**
 * Handle graceful shutdown
 */
export function setupGracefulShutdown(cleanup: () => Promise<void>): void {
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGQUIT'];

  for (const signal of signals) {
    process.on(signal, async () => {
      logger.info(`Received ${signal}, cleaning up...`);
      await cleanup();
      await closeBrowser();
      process.exit(0);
    });
  }
}

