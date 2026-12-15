import {utils} from "./utils";

export interface BrowserError extends Error {
  code?: number;
}

interface TypeConfig {
  throttleAfter: number;
  cooldown: number;
  delayBetween?: number;
  separateJsonThrottle?: false | Omit<TypeConfig, 'separateJsonThrottle'>;
}

export interface LoadOptions {
  priority?: number;
  json?: false | { htmlInKey: string };
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

function createAbortError(): Error {
  const error = new Error('Request aborted');
  error.name = 'AbortError';
  return error;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function rejectOnAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise;
  }

  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

const DEFAULT_CONFIG: TypeConfig = {
  throttleAfter: 10,
  cooldown: 12000,
  delayBetween: 300,
};

const CONFIG_OVERRIDES: Record<string, TypeConfig> = {
  'nimfomane.com': {
    throttleAfter: 3,
    cooldown: 13500,
    delayBetween: 1800,
    separateJsonThrottle: {
      throttleAfter: 7,
      cooldown: 6000,
      delayBetween: 500,
    },
  },
};

interface QueueItem {
  url: string;
  resolve: (value: Document) => void;
  reject: (reason: Error) => void;
  priority: number;
  json?: { htmlInKey: string };
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

const HTTP_STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

const PAGE_TYPE: Record<string, {
  CACHE: Record<string, Error | Document>;
  queue: QueueItem[];
  running: boolean;
  cooldowns: number[];
  lastStartedAt: number;
  pendingRequests: Map<string, Promise<Document>>;
}> = {};

function getDomainFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'unknown';
  }
}

function getTypeAndConfig(domain: string, json: LoadOptions['json']): { type: string; config: Omit<TypeConfig, 'separateJsonThrottle'> } {
  const domainConfig = CONFIG_OVERRIDES[domain] || DEFAULT_CONFIG;

  if (json && domainConfig.separateJsonThrottle) {
    return {
      type: `json/${domain}`,
      config: domainConfig.separateJsonThrottle as Omit<TypeConfig, 'separateJsonThrottle'>,
    };
  }

  return { type: domain, config: domainConfig };
}

async function waitUntilAllowed(type: string, config: TypeConfig) {
  while (true) {
    const now = Date.now();

    PAGE_TYPE[type].cooldowns = PAGE_TYPE[type].cooldowns.filter(t => t > now);

    if (PAGE_TYPE[type].cooldowns.length < config.throttleAfter) {
      const sinceLast = now - PAGE_TYPE[type].lastStartedAt;
      const delayBetween = config.delayBetween || 0;
      if (sinceLast >= delayBetween) return;

      await utils.sleep(delayBetween - sinceLast);
    } else {
      const waitUntil = Math.min(...PAGE_TYPE[type].cooldowns);
      await utils.sleep(waitUntil - now);
    }
  }
}

function startRequest(type: string, config: TypeConfig, item: QueueItem) {
  const now = Date.now();
  PAGE_TYPE[type].lastStartedAt = now;
  PAGE_TYPE[type].cooldowns.push(now + config.cooldown);

  executeRequest(type, item).catch(() => {});
}

async function executeRequest(type: string, item: QueueItem) {
  try {
    const headers: HeadersInit = {
      ...(item.json && { 'Accept': 'application/json, text/javascript, */*; q=0.01' }),
      ...item.headers,
    };

    const pageResponse = await fetch(item.url, { headers, signal: item.signal });

    if (!pageResponse.ok) {
      const statusText = pageResponse.statusText || HTTP_STATUS_TEXT[pageResponse.status] || 'Unknown';
      const error = new Error(`Failed to load ${item.url}: ${pageResponse.status} ${statusText}`) as BrowserError;
      error.code = pageResponse.status;
      if (
        pageResponse.status >= 400
        && pageResponse.status < 500
        && pageResponse.status !== 403
        && pageResponse.status !== 429
      ) {
        PAGE_TYPE[type].CACHE[item.url] = error;
      }
      item.reject(error);
      return;
    }

    const parser = new DOMParser();
    let doc: Document;
    if (item.json) {
      const data = await pageResponse.json();
      doc = parser.parseFromString(data[item.json.htmlInKey], 'text/html');
    } else {
      doc = parser.parseFromString(await pageResponse.text(), 'text/html');
    }
    PAGE_TYPE[type].CACHE[item.url] = doc;
    item.resolve(doc);
  } catch (fetchError) {
    if (isAbortError(fetchError)) {
      item.reject(fetchError as Error);
      return;
    }

    const error = fetchError instanceof Error ? fetchError : new Error(`Network error fetching ${item.url}`);
    (error as BrowserError).code = 503;
    item.reject(error);
  }
}

async function runQueue(type: string, config: TypeConfig) {
  if (PAGE_TYPE[type].running) return;
  PAGE_TYPE[type].running = true;

  while (PAGE_TYPE[type].queue.length > 0) {
    await waitUntilAllowed(type, config);

    PAGE_TYPE[type].queue.sort((a, b) => b.priority - a.priority);
    const item = PAGE_TYPE[type].queue.shift()!;
    startRequest(type, config, item);
  }

  PAGE_TYPE[type].running = false;
}

export const page = {
  getDefaultThrottleAfter(): number {
    return DEFAULT_CONFIG.throttleAfter;
  },

  async load(url: string, options?: LoadOptions): Promise<Document> {
    const priority = options?.priority ?? 100;
    const json = options?.json || undefined;
    const signal = options?.signal;
    const domain = getDomainFromUrl(url);
    const { type, config } = getTypeAndConfig(domain, json);

    if (signal?.aborted) {
      throw createAbortError();
    }

    if (!PAGE_TYPE[type]) {
      PAGE_TYPE[type] = {
        CACHE: {},
        queue: [],
        running: false,
        cooldowns: [],
        lastStartedAt: 0,
        pendingRequests: new Map(),
      };
    }

    if (PAGE_TYPE[type].CACHE[url]) {
      const cachedItem = PAGE_TYPE[type].CACHE[url];
      if (cachedItem instanceof Error) {
        throw cachedItem;
      }
      return cachedItem;
    }

    const existingRequest = PAGE_TYPE[type].pendingRequests.get(url);
    if (existingRequest) {
      const queueIndex = PAGE_TYPE[type].queue.findIndex(item => item.url === url);
      if (queueIndex !== -1 && PAGE_TYPE[type].queue[queueIndex].priority < priority) {
        PAGE_TYPE[type].queue[queueIndex].priority = priority;
      }
      return rejectOnAbort(existingRequest, signal);
    }

    const promise = new Promise<Document>((resolve, reject) => {
      const onAbort = () => {
        const queueIndex = PAGE_TYPE[type].queue.indexOf(item);
        if (queueIndex !== -1) {
          PAGE_TYPE[type].queue.splice(queueIndex, 1);
          item.reject(createAbortError());
        }
      };
      const cleanup = () => {
        signal?.removeEventListener('abort', onAbort);
      };
      const item: QueueItem = {
        url,
        resolve: (value) => {
          cleanup();
          resolve(value);
        },
        reject: (reason) => {
          cleanup();
          reject(reason);
        },
        priority,
        ...(json && { json }),
        ...(options?.headers && { headers: options.headers }),
        signal,
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      PAGE_TYPE[type].queue.push(item);
      runQueue(type, config);
    });

    PAGE_TYPE[type].pendingRequests.set(url, promise);

    promise.finally(() => {
      PAGE_TYPE[type].pendingRequests.delete(url);
    });

    return promise;
  }
}
