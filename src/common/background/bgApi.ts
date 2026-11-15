import { browserApi } from '../globals';

export interface ImageSearchStepResponse {
  ok: boolean;
  error?: string;
  newCount?: number;
  imgs?: string[];
  manual?: boolean;
  resultCount?: number;
}

export const bgApi = {
  resolveGotoUrl(gotoPath: string): Promise<string | null> {
    return new Promise(resolve =>
      // @ts-ignore
      browserApi.runtime.sendMessage({ type: 'RESOLVE_GOTO_URL', gotoPath }, (response: { url: string | null }) =>
        resolve(response?.url ?? null)
      )
    );
  },

  backgroundFetch(url: string): Promise<{ ok: boolean; data?: unknown }> {
    return new Promise(resolve =>
      // @ts-ignore
      browserApi.runtime.sendMessage({ type: 'BACKGROUND_FETCH', url }, (response: { ok: boolean; data?: unknown }) =>
        resolve(response)
      )
    );
  },

  stepImageSearch(wwid: string, results: unknown[]): Promise<ImageSearchStepResponse> {
    return new Promise(resolve =>
      // @ts-ignore
      browserApi.runtime.sendMessage({ type: 'IMAGE_SEARCH_STEP', wwid, results }, (response: ImageSearchStepResponse) =>
        resolve(response ?? { ok: false, error: 'no-response' })
      )
    );
  },
};
