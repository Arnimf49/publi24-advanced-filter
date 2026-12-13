import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.(spec|unit)\.ts/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI && !process.env.DEBUG,
  reporter: process.env.CI ? 'github' : 'list',
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  use: {
    screenshot: 'on-first-failure',
    video: 'on-first-retry',
    trace: 'on-first-retry',
  },

  globalSetup: process.env.SKIP_GLOBAL_SETUP === '1'
    ? undefined
    : './tests/helpers/globalSetup.ts',

  projects: [
    {
      name: 'common',
      testDir: './tests/common',
      use: {
        headless: false,
        actionTimeout: 15000,
        launchOptions: {
          ...(process.env.PLAYWRIGHT_LAUNCH_OPTIONS_EXECUTABLE_PATH
            ? {
                executablePath: process.env.PLAYWRIGHT_LAUNCH_OPTIONS_EXECUTABLE_PATH,
              }
            : {}),
        }
      },
      timeout: 40000,
      expect: {
        timeout: process.env.DONATIONS_REVIEW === '1' ? 0 : 15000,
      }
    },
    {
      name: 'publi24',
      testDir: './tests/publi24',
      use: {
        headless: false,
        actionTimeout: 15000,
        launchOptions: {
          ...(process.env.PLAYWRIGHT_LAUNCH_OPTIONS_EXECUTABLE_PATH
            ? {
                executablePath: process.env.PLAYWRIGHT_LAUNCH_OPTIONS_EXECUTABLE_PATH,
              }
            : {}),
        }
      },
      timeout: 40000,
      expect: {
        timeout: 15000,
      }
    },
    {
      name: 'nimfomane',
      testDir: './tests/nimfomane',
      use: {
        headless: false,
        actionTimeout: 15000,
        launchOptions: {
          ...(process.env.PLAYWRIGHT_LAUNCH_OPTIONS_EXECUTABLE_PATH
            ? {
                executablePath: process.env.PLAYWRIGHT_LAUNCH_OPTIONS_EXECUTABLE_PATH,
              }
            : {}),
        }
      },
      timeout: 40000,
      expect: {
        timeout: 15000,
      }
    }
  ]
});
