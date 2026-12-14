import {BrowserContext} from "@playwright/test";
import {solve} from "recaptcha-solver";
import {ElementHandle, Page} from "playwright-core";

const debugGooglePopups = true;

const getDebugPageUrl = (page: Page) => {
  if (page.isClosed()) {
    return '<closed>';
  }

  const url = new URL(page.url());
  return `${url.origin}${url.pathname}`;
};

type TriggerButton = ElementHandle | (() => Promise<ElementHandle>);

const isGoogleCaptchaPage = (page: Page): boolean => {
  return !page.isClosed() && page.url().startsWith('https://www.google.com/sorry/index');
};

const assertNoGoogleConsentPages = (pages: Page[]): void => {
  for (const altPage of pages) {
    if (!altPage.isClosed() && altPage.url().startsWith('https://consent.google.com/ml?continue=')) {
      throw new Error('Consent page on google!');
    }
  }
};

const trackPopupPages = (
  context: BrowserContext,
  secondaryPages: Page[],
  logPrefix: string,
  logSolverResponses: boolean = false,
): (() => void) => {
  const onPage = (openedPage: Page) => {
    const pageId = secondaryPages.length + 1;
    secondaryPages.push(openedPage);

    if (debugGooglePopups) {
      console.info(`[${logPrefix}:${pageId}] opened ${getDebugPageUrl(openedPage)}`);
      openedPage.on('framenavigated', frame => {
        if (frame === openedPage.mainFrame()) {
          console.info(`[${logPrefix}:${pageId}] navigated ${getDebugPageUrl(openedPage)}`);
        }
      });
      openedPage.on('close', () => {
        console.info(`[${logPrefix}:${pageId}] closed`);
      });

      if (logSolverResponses) {
        openedPage.on('response', response => {
          const url = response.url();
          if (url.includes('/userverify') || url.includes('/payload')) {
            const type = url.includes('/userverify') ? 'userverify' : 'audio';
            console.info(`[${logPrefix}:${pageId}] ${type} response ${response.status()}`);
          }
        });
      }
    }
  };

  context.on('page', onPage);
  return () => context.off('page', onPage);
};

const solveGoogleCaptchaPage = async (
  altPage: Page,
  secondaryPages: Page[],
  logPrefix: string,
): Promise<void> => {
  if (!isGoogleCaptchaPage(altPage)) {
    return;
  }

  const pageLabel = `${logPrefix}:${secondaryPages.indexOf(altPage) + 1}`;

  if (debugGooglePopups) {
    console.info(`[${pageLabel}] solver start ${getDebugPageUrl(altPage)}`);
  }

  try {
    const solved = await solve(altPage, {
      delay: process.env.CI ? 200 : 64,
      wait: process.env.CI ? 7000 : 5000,
    });
    if (debugGooglePopups) {
      console.info(`[${pageLabel}] solver result=${solved} ${getDebugPageUrl(altPage)}`);
    }
  } catch (error) {
    if (debugGooglePopups) {
      console.error(`[${pageLabel}] solver error closed=${altPage.isClosed()} ${getDebugPageUrl(altPage)}`, error);
    }
    throw error;
  }
};

const waitForPopupClose = async (altPage: Page): Promise<void> => {
  if (altPage.isClosed()) {
    return;
  }

  await altPage.waitForEvent('close', {timeout: 60000});
};

const clickTriggerButton = async (triggerButton: TriggerButton, page: Page): Promise<ElementHandle> => {
  const trigger = typeof triggerButton === 'function' ? await triggerButton() : triggerButton;
  await trigger.click();
  await page.waitForTimeout(4000);
  return trigger;
};

const isRetryableCaptchaError = (error: any): boolean => {
  return error?.message?.includes('No Audio Found') || error?.message?.includes('No reCAPTCHA detected');
};

export const utilsGoogle = {
  async resolveLensPages(
    triggerButton: TriggerButton,
    context: BrowserContext,
    page: Page,
    close: boolean = true,
  ) {
    const secondaryPages: Page[] = [];
    const stopTrackingPages = trackPopupPages(context, secondaryPages, 'lens-popup');

    const closePage = async (altPage: Page): Promise<void> => {
      if (altPage.isClosed()) {
        return;
      }

      await altPage.close().catch(error => {
        console.debug(`Failed to close Lens tab ${getDebugPageUrl(altPage)}:`, error);
      });
    };

    try {
      await clickTriggerButton(triggerButton, page);

      assertNoGoogleConsentPages(secondaryPages);
      const captchaPages = secondaryPages.filter(isGoogleCaptchaPage);

      if (close && captchaPages.length > 1) {
        const [solvedPage, ...blockedPages] = captchaPages;
        console.info(`Multiple Lens tabs need resolution (${captchaPages.length}); solving one tab and retrying the rest.`);

        await solveGoogleCaptchaPage(solvedPage, secondaryPages, 'lens-popup');
        await page.waitForTimeout(4000);
        await Promise.all(blockedPages.map(closePage));

        const extraOpenPages = secondaryPages.filter(altPage =>
          altPage !== solvedPage && !blockedPages.includes(altPage) && !altPage.isClosed()
        );
        await Promise.all(extraOpenPages.map(closePage));
        await waitForPopupClose(solvedPage);

        const retryStartIndex = secondaryPages.length;
        await clickTriggerButton(triggerButton, page);

        const retriedPages = secondaryPages.slice(retryStartIndex);
        assertNoGoogleConsentPages(retriedPages);
        for (const altPage of retriedPages) {
          await solveGoogleCaptchaPage(altPage, secondaryPages, 'lens-popup');
        }
        await Promise.all(retriedPages.map(waitForPopupClose));
        return;
      }

      for (const altPage of [...secondaryPages]) {
        assertNoGoogleConsentPages([altPage]);
        await solveGoogleCaptchaPage(altPage, secondaryPages, 'lens-popup');
        if (close) {
          await waitForPopupClose(altPage);
        }
      }
    } catch (error: any) {
      if (isRetryableCaptchaError(error)) {
        await clickTriggerButton(triggerButton, page);
      } else {
        throw error;
      }
    } finally {
      stopTrackingPages();
    }
  },

  async resolveGooglePage(triggerButton: TriggerButton, context: BrowserContext, page: Page, close: boolean = true) {
    const secondaryPages: Page[] = [];
    const stopTrackingPages = trackPopupPages(context, secondaryPages, 'google-popup', true);

    try {
      await clickTriggerButton(triggerButton, page);

      for (const altPage of [...secondaryPages]) {
        assertNoGoogleConsentPages([altPage]);
        await solveGoogleCaptchaPage(altPage, secondaryPages, 'google-popup');
        if (close) {
          await waitForPopupClose(altPage);
        }
      }
    } catch (error: any) {
      if (isRetryableCaptchaError(error)) {
        await clickTriggerButton(triggerButton, page);
      } else {
        throw error;
      }
    } finally {
      stopTrackingPages();
    }
  },
};
