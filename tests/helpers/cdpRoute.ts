import {CDPSession, Page} from "playwright-core";
import * as cheerio from "cheerio";
import {CheerioAPI} from "cheerio";

type Modifier = ($: CheerioAPI) => unknown;

interface Rule {
  pattern: string;
  modifier?: Modifier;
  delay?: number;
  response?: {
    status: number;
    body: string;
    contentType: string;
  };
}

interface PageState {
  client: CDPSession;
  rules: Rule[];
}

const STATES = new WeakMap<Page, PageState>();

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function toAbsolutePattern(url: string, pageUrl: string): string {
  try {
    return new URL(url, pageUrl).href;
  } catch {
    return url;
  }
}

function toCdpPattern(pattern: string): string {
  // CDP treats `?` as a single-character wildcard, but our patterns only use it
  // as part of a literal query string.
  return pattern.replace(/\\/g, '\\\\').replace(/\?/g, '\\?');
}

function matchesPattern(pattern: string, url: string): boolean {
  const escaped = pattern
    .split('*')
    .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');

  return new RegExp(`^${escaped}$`).test(url);
}

async function getState(page: Page): Promise<PageState> {
  const existing = STATES.get(page);
  if (existing) {
    return existing;
  }

  const client = await page.context().newCDPSession(page);
  const state: PageState = {client, rules: []};
  STATES.set(page, state);

  client.on('Fetch.requestPaused', event => {
    void handlePaused(state, event);
  });

  page.once('close', () => {
    STATES.delete(page);
  });

  return state;
}

async function handlePaused(state: PageState, event: any): Promise<void> {
  const url: string = event.request.url;
  const rule = [...state.rules]
    .reverse()
    .find(candidate => matchesPattern(candidate.pattern, url));
  const status: number | undefined = event.responseStatusCode;

  // Redirect responses have no available body; let Chromium follow them.
  if (!rule || !status || (status >= 300 && status < 400)) {
    await state.client.send('Fetch.continueRequest', {requestId: event.requestId});
    return;
  }

  try {
    let status: number;
    let responseHeaders: Array<{name: string; value: string}>;
    let responseBody: string;

    if (rule.response) {
      status = rule.response.status;
      responseHeaders = [{name: 'content-type', value: rule.response.contentType}];
      responseBody = Buffer.from(rule.response.body).toString('base64');
    } else {
      const {body, base64Encoded} = await state.client.send('Fetch.getResponseBody', {
        requestId: event.requestId,
      });
      const $ = cheerio.load(base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body);
      rule.modifier!($);
      status = event.responseStatusCode;
      responseHeaders = (event.responseHeaders ?? []).filter((header: any) => {
        const name = header.name.toLowerCase();
        return name !== 'content-length' && name !== 'content-encoding';
      });
      responseBody = Buffer.from($.html()).toString('base64');
    }

    if (rule.delay) {
      await sleep(rule.delay);
    }

    await state.client.send('Fetch.fulfillRequest', {
      requestId: event.requestId,
      responseCode: status,
      responseHeaders,
      body: responseBody,
    });
  } catch (error) {
    console.error(`[cdpRoute] Failed to modify response for ${url}:`, error);
    await state.client.send('Fetch.continueRequest', {requestId: event.requestId}).catch(continueError => {
      console.error(`[cdpRoute] Failed to continue response for ${url}:`, continueError);
    });
  }
}

export const cdpRoute = {
  async modifyBody(page: Page, url: string, modifier: Modifier, delay?: number): Promise<void> {
    const state = await getState(page);
    const pattern = toAbsolutePattern(url, page.url());
    const rule: Rule = {pattern, modifier, delay};
    const existingIndex = state.rules.findIndex(candidate => candidate.pattern === pattern);

    if (existingIndex === -1) {
      state.rules.push(rule);
    } else {
      state.rules[existingIndex] = rule;
    }

    await state.client.send('Fetch.enable', {
      patterns: state.rules.map(candidate => ({
        urlPattern: toCdpPattern(candidate.pattern),
        requestStage: 'Response',
      })),
    });
  },

  async respondWithStatus(
    page: Page,
    url: string,
    status: number,
    options: {body?: string; contentType?: string; delay?: number} = {},
  ): Promise<void> {
    const state = await getState(page);
    const pattern = toAbsolutePattern(url, page.url());
    const rule: Rule = {
      pattern,
      delay: options.delay,
      response: {
        status,
        body: options.body ?? '',
        contentType: options.contentType ?? 'text/plain',
      },
    };
    const existingIndex = state.rules.findIndex(candidate => candidate.pattern === pattern);

    if (existingIndex === -1) {
      state.rules.push(rule);
    } else {
      state.rules[existingIndex] = rule;
    }

    await state.client.send('Fetch.enable', {
      patterns: state.rules.map(candidate => ({
        urlPattern: toCdpPattern(candidate.pattern),
        requestStage: 'Response',
      })),
    });
  },
};
