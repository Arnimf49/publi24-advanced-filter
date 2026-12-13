import type {BrowserContext, Page} from 'playwright-core';
import {utilsPubli} from './utilsPubli';
import {utilsNimfomane} from './utilsNimfomane';

export type DonationsTestDomain = 'publi24' | 'nimfomane';
export type DonationsTestTheme = 'light' | 'dark';

// Run the shared donation suite against either domain and in either theme:
//   DONATIONS_TEST_DOMAIN=nimfomane DONATIONS_TEST_THEME=dark npx playwright test --project=common
const NIMFOMANE_URL = 'https://nimfomane.com/forum/forum/201-discutii-generale-cluj/';

const readDomain = (): DonationsTestDomain => {
  return process.env.DONATIONS_TEST_DOMAIN === 'nimfomane' ? 'nimfomane' : 'publi24';
};

const readTheme = (): DonationsTestTheme => {
  return process.env.DONATIONS_TEST_THEME === 'dark' ? 'dark' : 'light';
};

const applyInitScript = async (page: Page, domain: DonationsTestDomain, theme: DonationsTestTheme): Promise<void> => {
  await page.addInitScript(({domain, theme}) => {
    if (domain === 'publi24') {
      window.localStorage.setItem('theme', theme);
    } else {
      window.localStorage.setItem('p24fa:nimfo:dark_mode', theme === 'dark' ? 'true' : 'false');
    }
  }, {domain, theme});
};

const waitForTheme = async (page: Page, domain: DonationsTestDomain, theme: DonationsTestTheme): Promise<void> => {
  await page.waitForFunction(({domain, theme}) => {
    const root = domain === 'publi24' ? document.body : document.documentElement;

    return root.classList.contains(theme) || (theme === 'light' && !root.classList.contains('dark'));
  }, {domain, theme}, {timeout: 15000});
};

export const donationsTestEnv = {
  get domain(): DonationsTestDomain {
    return readDomain();
  },

  get theme(): DonationsTestTheme {
    return readTheme();
  },

  async pauseForReview(page: Page): Promise<void> {
    if (process.env.DONATIONS_REVIEW !== '1' && !process.env.PWDEBUG) {
      return;
    }

    const started = Date.now();
    console.log(`[donation-review] pause start ${new Date().toISOString()}`);
    await page.pause();
    console.log(`[donation-review] pause end ${new Date().toISOString()} (${Date.now() - started}ms)`);
  },

  async open(page: Page, context: BrowserContext, domain: DonationsTestDomain = readDomain()): Promise<void> {
    const theme = readTheme();
    await applyInitScript(page, domain, theme);

    if (domain === 'nimfomane') {
      await utilsNimfomane.open(page, {url: NIMFOMANE_URL});
    } else {
      await utilsPubli.open(context, page);
    }

    await waitForTheme(page, domain, theme);
  },
};
