import { test as base, type BrowserContext } from '@playwright/test';
import {utils} from "./utils";
import {Page} from "playwright-core";

const THROTTLE_ERROR_PATTERN = /(?:\b403\b|forbidden|too many requests|\b429\b|throttl|rate.?limit|prea multe|limitat)/i;

function isThrottleError(text: string): boolean {
  return THROTTLE_ERROR_PATTERN.test(text);
}

function createRuntimeFailureHandler(runtimeFailures: string[]) {
  return (message: string, page: Page) => {
    if (runtimeFailures.length) {
      return;
    }

    runtimeFailures.push(message);
    console.error(`[runtime-check] ${message}`);
    void page.close().catch(error => {
      console.error('[runtime-check] Failed to close page after failure:', error);
    });
  };
}

async function findAdPanelThrottleError(page: Page): Promise<string | null> {
  if (page.isClosed() || page.url() === 'about:blank') {
    return null;
  }

  try {
    const errors = await page.evaluate(() => {
      if (window.localStorage.getItem('_pw_allow_runtime_throttle_errors') === 'true') {
        return [];
      }

      return Array.from(document.querySelectorAll('[data-wwid="error"], [data-wwid="load-error"]'))
        .map(element => (element.textContent || '').trim());
    });

    return errors.find(isThrottleError) ?? null;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!page.isClosed() && !message.includes('Execution context was destroyed')) {
      console.error('[runtime-check] Failed to inspect ad panel errors:', error);
    }
    return null;
  }
}

function isCloudflareNavigationBlock(page: Page, response: any): boolean {
  const request = response.request();
  if (!request.isNavigationRequest() || response.frame() !== page.mainFrame()) {
    return false;
  }

  const headers = response.headers();
  const status = response.status();
  const isCloudflare = headers['cf-ray'] !== undefined
    || headers['cf-mitigated'] !== undefined
    || (headers['server'] || '').toLowerCase() === 'cloudflare';

  return isCloudflare && (
    headers['cf-mitigated'] === 'challenge'
    || (status === 403 && headers['cf-ray'] !== undefined)
    || status === 429
    || status === 503
  );
}

function setupRuntimeChecks(page: Page, failRuntime: (message: string, page: Page) => void) {
  const checkAdPanelErrors = async () => {
    const throttleError = await findAdPanelThrottleError(page);
    if (throttleError) {
      failRuntime(`Ad panel throttling/403 error detected: ${throttleError}`, page);
    }
  };

  const interval = setInterval(() => {
    void checkAdPanelErrors();
  }, 1000);

  page.once('close', () => {
    clearInterval(interval);
  });

  page.on('response', response => {
    if (isCloudflareNavigationBlock(page, response)) {
      failRuntime(`Cloudflare navigation block (${response.status()}) at ${response.url()}`, page);
    }
  });
}

function setupDebugLogListener(page: Page) {
  page.on('console', (msg) => {
    const text = msg.text();
    if (text.startsWith('[WW-DEBUG]')) {
      console.log(`\x1b[36m${text}\x1b[0m`);
    }
  });
}

export const test = base.extend<{
  context: BrowserContext;
  extensionId: string;
}>({
  context: async ({playwright, hasTouch, viewport}, use, testInfo) => {
    const isCommon = testInfo.file.includes("/common/");
    const domain = testInfo.file.includes("/nimfomane/")
      || (isCommon && process.env.DONATIONS_TEST_DOMAIN === "nimfomane")
      ? "nimfomane"
      : "publi24";
    const useProxy = domain === "nimfomane";
    const isPubli24 = domain === "publi24";
    const context = await utils.makeContext(useProxy, false, playwright.chromium, {
      hasTouch,
      viewport: hasTouch ? viewport : undefined,
    });

    const runtimeFailures: string[] = [];
    const failRuntime = createRuntimeFailureHandler(runtimeFailures);
    const handlePage = (page: Page) => {
      setupDebugLogListener(page);
      setupRuntimeChecks(page, failRuntime);
    };

    context.pages().forEach(handlePage);
    context.on('page', handlePage);

    const start = Date.now();
    await use(context);
    await context.close();

    if (runtimeFailures.length) {
      throw new Error(runtimeFailures[0]);
    }

    if (
      !process.env.DEBUG &&
      !process.env.PWDEBUG
    ) {
      if (isPubli24) {
        const duration = (Date.now() - start) / 1000;
        const delay = Math.max(0, ((process.env.CI == 'true' ? 14 : 8) - duration) * 1000);
        await new Promise(r => setTimeout(r, delay));
      }

      if (!process.env.PROXY_SERVERS && domain === "nimfomane") {
        const delay = (process.env.CI == 'true' ? 7 : 5) * 1000;
        await new Promise(r => setTimeout(r, delay));
      }
    }
  },
  page: async ({ context }, use) => {
    const [existingPage] = context.pages();
    const page = existingPage ?? await context.newPage();
    await use(page);
  },
  extensionId: async ({ context }, use) => {
    let [background] = context.serviceWorkers();
    if (!background)
      background = await context.waitForEvent('serviceworker');

    const extensionId = background.url().split('/')[2];
    await use(extensionId);
  },
});
export const expect = test.expect;
