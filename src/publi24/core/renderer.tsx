import React from "react";
import {adData} from "./adData";
import {adActions} from "./adActions";
import {IS_AD_PAGE} from "./globals";
import {WWStorage} from "./storage";
import * as ReactDOM from "react-dom/client";
import AdPanelRoot from "../component/AdPanel/AdPanelRoot";
import GlobalButtonsRoot from "../component/GlobalButtons/GlobalButtonsRoot";
import TutorialOverlay from "../component/TutorialOverlay/TutorialOverlay";
import {IS_MOBILE_VIEW} from "../../common/globals";
import {BrowserError} from "../../common/page";
import {misc} from "./misc";
import AdsModalRoot from "../component/Common/Partials/AdsModal/AdsModalRoot";
import ExclusionFilter from "../component/ExclusionFilter/ExclusionFilter";
import {exclusionFilter} from "./exclusionFilter";

interface RenderOptions {
  showDuplicates?: boolean;
  expectedPhone?: string;
}

function renderAdElement(item: HTMLElement, id: string, renderOptions?: RenderOptions): () => void {
  item.setAttribute('data-ww-registered', '1');

  if (!IS_AD_PAGE() && item.hasAttribute('onclick')) {
    const txtWrap = item.querySelector<HTMLElement>('.article-txt-wrap');
    if (txtWrap) {
      txtWrap.onclick = (event: MouseEvent) => event.stopPropagation();
    }

    const contentWrap = item.querySelector<HTMLElement>('.article-content-wrap');
    const originalOnclick = item.onclick;
    item.onclick = null;

    if (contentWrap && originalOnclick) {
      contentWrap.onclick = originalOnclick;
    }
  }

  const panelElement = document.createElement('div');
  panelElement.onclick = (e: MouseEvent) => e.stopPropagation();
  const root = ReactDOM.createRoot(panelElement);
  root.render(<AdPanelRoot id={id} item={item} renderOptions={renderOptions}/>);

  const container = (item.querySelector<HTMLElement>('.article-txt, .ww-inset') || item);
  container.appendChild(panelElement);

  if (IS_MOBILE_VIEW) {
    item.querySelector('.article-contact-actions')?.remove();
  }

  const hideReasonContainer = document.createElement('div');
  hideReasonContainer.setAttribute('data-wwid', 'hide-reason-container');
  hideReasonContainer.onclick = (e) => e.stopPropagation();
  item.appendChild(hideReasonContainer);

  return () => root.unmount();
}

const DEFAULT_ANALYSIS_PRIORITY = 100;

class AdAnalysisThrottledError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number) {
    super(`Ad analysis stopped because Publi24 returned ${statusCode}.`);
    this.name = 'AdAnalysisThrottledError';
    this.statusCode = statusCode;
  }
}

function isThrottlingStatus(error: unknown): error is BrowserError {
  const code = (error as BrowserError | undefined)?.code;
  return code === 403 || code === 429;
}

interface InvestigationChain {
  promise: Promise<void>;
  timeout: number;
}

const INVESTIGATION_CHAINS: Record<number, InvestigationChain> = {};

function getInvestigationChain(priority: number): InvestigationChain {
  if (!INVESTIGATION_CHAINS[priority]) {
    INVESTIGATION_CHAINS[priority] = {promise: Promise.resolve(), timeout: 500};
  }

  return INVESTIGATION_CHAINS[priority];
}

interface RegisterAdsOptions {
  applyFocusMode?: boolean;
  isFromListing?: boolean;
  updateSeenTime?: boolean;
  analysisPriority?: number;
  renderOptions?: RenderOptions;
}

export const renderer = {
  registerAdItem(item: HTMLElement, id: string, renderOptions?: RenderOptions, analysisPriority: number = DEFAULT_ANALYSIS_PRIORITY): () => void {
    const phone = WWStorage.getAdPhone(id);
    const hasNoPhone = WWStorage.hasAdNoPhone(id);

    if (phone && WWStorage.isPhoneHidden(phone)) {
      adActions.resetExpiredHides(phone, id);
    }

    adActions.resetExpiredAdHides(id);

    if (
      !phone
      || hasNoPhone
      || adData.isStaleAnalyze(id)
    ) {
      const chain = getInvestigationChain(analysisPriority);

      chain.promise = chain.promise
        .then(() => adActions.investigateNumberAndSearch(item, id, false, analysisPriority))
        .catch((error) => {
          if (error instanceof AdAnalysisThrottledError) {
            throw error;
          }

          if (isThrottlingStatus(error)) {
            const throttledError = new AdAnalysisThrottledError(error.code!);
            console.error(throttledError.message);
            throw throttledError;
          }

          console.error(`Failed to investigate ad ${id}:`, error);
        })
        // Wait a bit to avoid triggering rate limits.
        .then(() => new Promise<void>(resolve => setTimeout(resolve, Math.min(2500, chain.timeout *= 1.3))));
    }

    if (phone && !hasNoPhone) {
      // Repairs a missing reverse index entry; setAdPhone is a no-op when the phone is already consistent.
      WWStorage.setAdPhone(id, phone, {url: adData.getItemUrl(item)});
    }

    return renderAdElement(item, id, renderOptions);
  },

  registerAdsInContext(context: HTMLElement | Document, {
    applyFocusMode = false,
    isFromListing = false,
    updateSeenTime = false,
    analysisPriority = DEFAULT_ANALYSIS_PRIORITY,
    renderOptions
  }: RegisterAdsOptions = {}): Array<() => void> {
    let itemsNodeList = context.querySelectorAll<HTMLElement>('[data-articleid]:not([data-ww-registered])');
    let items = Array.from(itemsNodeList);
    let hiddenCount = 0;

    if (applyFocusMode && WWStorage.isFocusMode()) {
      items = items.filter((item) => {
        const articleId = item.getAttribute('data-articleid');
        if (articleId && adData.getItemVisibility(articleId)) {
          return true;
        }
        item.style.display = 'none';
        hiddenCount++;
        return false;
      })

      if (hiddenCount > 0 && isFromListing) {
        const list = context.querySelector('.article-list');
        const pager = context.querySelector('.article-list ul.pagination');
        const hiddenIndicator = document.createElement('div');
        hiddenIndicator.setAttribute('data-wwid', 'hidden-count-indicator');
        hiddenIndicator.className = 'article-item';
        hiddenIndicator.style.textAlign = 'center';
        hiddenIndicator.style.padding = '10px 20px';
        hiddenIndicator.style.color = '#666';
        hiddenIndicator.textContent = `${hiddenCount} anunțuri ascunse de tot`;
        list!.insertBefore(hiddenIndicator, pager!);
      }
    }

    return items.map((item) => {
      const articleId = item.getAttribute('data-articleid');

      if (!articleId) {
        console.error("Item missing data-articleid", item);
        return () => {};
      }

      if (isFromListing || updateSeenTime) {
        try {
          const lastSeen = adActions.adSeen(item, articleId);

          if (
            isFromListing
            && WWStorage.isAdDeduplicationEnabled()
            && adData.hasAdNewerDuplicate(articleId)
            && lastSeen !== undefined
          ) {
            item.style.display = 'none';
          }
        } catch (error) {
          console.error(error);
        }
      }

      return renderer.registerAdItem(item, articleId, renderOptions, analysisPriority);
    });
  },

  renderGlobalButtons(): void {
    const element = document.createElement('div');
    element.setAttribute('data-ww', 'global-buttons');
    element.classList.add('ww-global-buttons-root');
    const root = ReactDOM.createRoot(element);
    root.render(<GlobalButtonsRoot/>);

    const isCompact = IS_MOBILE_VIEW && WWStorage.isCompactMode();
    const siteBottomNav = IS_MOBILE_VIEW && !isCompact
      ? document.querySelector('.section-bottom-nav')
      : null;

    if (siteBottomNav) {
      siteBottomNav.appendChild(element);
    } else {
      document.body.appendChild(element);
    }

    const siteGlobalButtons = document.querySelector('.page-actions-bottom');
    if (siteGlobalButtons && siteGlobalButtons.parentNode) {
      siteGlobalButtons.parentNode.removeChild(siteGlobalButtons);
    }
    const siteSaveSearch = document.querySelector('.save-search-wrap');
    if (siteSaveSearch && siteSaveSearch.parentNode) {
      siteSaveSearch.parentNode.removeChild(siteSaveSearch);
    }
  },

  renderExclusionFilters(): void {
    if (!exclusionFilter.shouldRenderControl()) {
      return;
    }

    const cities = exclusionFilter.getAvailableCities();
    if (cities.length === 0) {
      return;
    }

    const filterButtons = document.querySelectorAll<HTMLElement>('.filters-box .filter-button-wrap');
    filterButtons.forEach((filterButton, index) => {
      const parent = filterButton.parentElement;
      if (!parent || parent.querySelector(`[data-wwid="exclusion-filter-${index}"]`)) {
        return;
      }

      const element = document.createElement('div');
      element.setAttribute('data-wwid', `exclusion-filter-${index}`);
      element.style.display = 'inline-flex';
      parent.appendChild(element);

      const root = ReactDOM.createRoot(element);
      root.render(<ExclusionFilter cities={cities}/>);
    });
  },

  renderExcludedCountIndicator(excludedCount: number): void {
    if (excludedCount <= 0) {
      return;
    }

    const list = document.querySelector('.article-list');
    const pager = document.querySelector('.article-list ul.pagination');
    if (!list || !pager) {
      console.warn('Failed to render excluded-count indicator. Missing article list or pager.');
      return;
    }

    const excludedIndicator = document.createElement('div');
    excludedIndicator.setAttribute('data-wwid', 'excluded-count-indicator');
    excludedIndicator.className = 'article-item';
    excludedIndicator.style.textAlign = 'center';
    excludedIndicator.style.padding = '10px 20px';
    excludedIndicator.style.color = '#666';
    excludedIndicator.textContent = `${excludedCount} excluse prin filtru`;
    list.insertBefore(excludedIndicator, pager);
  },

  renderNextVisibleAdButton() {
    const paginationArrows = document.querySelectorAll<HTMLLinkElement>('.pagination .arrow');
    const lastArrowLink = paginationArrows.length ? paginationArrows[paginationArrows.length - 1].querySelector('a') : null;
    const currentPageMatch = window.location.search.match(/[?&]pag=(\d+)/);
    const currentPage = currentPageMatch ? parseInt(currentPageMatch[1], 10) : 1;
    const arrowHref = lastArrowLink?.getAttribute('href') || '';
    const arrowPageMatch = arrowHref.match(/[?&]pag=(\d+)/);
    const arrowPage = arrowPageMatch ? parseInt(arrowPageMatch[1], 10) : 1;
    const nextPageArrow = lastArrowLink && arrowPage > currentPage ? lastArrowLink : null;

    if (!nextPageArrow) {
      console.warn('Failed to register next visible ad button. Missing next page arrow.')
      return;
    }

    if (WWStorage.isFindNextVisibleAd()) {
      return;
    }

    const list = document.querySelector('.article-list');

    if (!list) {
      console.warn('Failed to register next visible ad button. Missing article list.')
      return;
    }

    const button = document.createElement('button');
    button.classList.add('mainbg', 'radius');
    button.setAttribute('data-wwid', 'next-visible-ad');
    button.innerHTML = 'următorul anunț vizibil / nou';
    button.style.margin = 'auto';
    button.style.display = 'block';
    if (misc.getPubliTheme() === 'dark') {
      button.style.background = '#9fc2fa';
      button.style.setProperty('color', '#111', 'important');
    }
    if (IS_MOBILE_VIEW) {
      button.style.marginTop = '-15px';
    }

    list.appendChild(button);

    button.addEventListener('click', () => {
      WWStorage.setFindNextVisibleAd();
      nextPageArrow.click();
    });
  },

  renderAdsModal(phone: string): () => void {
    const element = document.createElement('div');
    element.setAttribute('data-ww', 'ads-modal-container');
    document.body.appendChild(element);

    const root = ReactDOM.createRoot(element);

    const cleanup = () => {
      root.unmount();
      if (element.parentNode) {
        element.parentNode.removeChild(element);
      }
    };

    root.render(<AdsModalRoot phone={phone} close={cleanup} />);

    return cleanup;
  },

  renderInfo(): void {
    const interval: ReturnType<typeof setInterval> = setInterval(() => {
      let firstAd = Array.from(document.querySelectorAll<HTMLElement>('[data-articleid]')).find(el => {
        return WWStorage.getAdPhone(el.getAttribute('data-articleid')!);
      })
      let articleId = firstAd?.getAttribute('data-articleid');

      if (!firstAd || !articleId) {
        return;
      }

      clearInterval(interval);

      const previousDisplay = firstAd.style.display;
      const wasHidden = previousDisplay === 'none';
      let unmountAdPanel: (() => void) | null = null;

      if (wasHidden) {
        unmountAdPanel = renderer.registerAdItem(firstAd, articleId);
      }

      firstAd.style.display = '';
      WWStorage.setAdTutorial(articleId, true);

      const infoContainer = document.createElement('div');
      document.body.appendChild(infoContainer);
      document.body.style.overflow = 'hidden';

      const root = ReactDOM.createRoot(infoContainer);

      const cleanup = (): void => {
        WWStorage.delAdProp(articleId, 'tutorial');
        firstAd.style.display = previousDisplay;
        if (unmountAdPanel) {
          unmountAdPanel();
        }
        root.unmount();
        if (infoContainer.parentNode) {
          infoContainer.parentNode.removeChild(infoContainer);
        }
        document.body.style.overflow = 'initial';
      };

      try {
        root.render(<TutorialOverlay firstAd={firstAd} onComplete={cleanup} />);
      } catch (error) {
        cleanup();
        console.error(error);
      }
    }, 100);
  },
};
