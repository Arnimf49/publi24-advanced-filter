import {IS_MOBILE_VIEW} from "../../common/globals";

const OVERLAY_ATTR = 'data-ww-search-overlay';
const OVERLAY_DISMISS_ATTR = 'data-ww-search-overlay-dismiss';
const MANUAL_TEXT_ATTR = 'data-ww-manual-text';
const STATUS_DOT_INTERVAL_MS = 400;

let manualTextDefault = '';
let statusText: string | null = null;
let statusDotCount = 0;
let statusIntervalId: number | null = null;

function getManualTextElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${MANUAL_TEXT_ATTR}]`);
}

function renderStatus(): void {
  const element = getManualTextElement();

  if (!element || statusText === null) {
    return;
  }

  element.textContent = statusText + '.'.repeat(statusDotCount + 1);
  statusDotCount = (statusDotCount + 1) % 3;
}

function setStatus(text: string): void {
  statusText = text;
  statusDotCount = 0;

  if (statusIntervalId === null) {
    statusIntervalId = window.setInterval(renderStatus, STATUS_DOT_INTERVAL_MS);
  }

  renderStatus();
}

function clearStatus(): void {
  if (statusIntervalId !== null) {
    clearInterval(statusIntervalId);
    statusIntervalId = null;
  }

  statusText = null;
  statusDotCount = 0;

  const element = getManualTextElement();
  if (element) {
    element.textContent = manualTextDefault;
  }
}

function removeOverlay(): void {
  document
    .querySelectorAll(`[${OVERLAY_ATTR}], [${OVERLAY_DISMISS_ATTR}]`)
    .forEach(element => element.remove());
}

function createDismissButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.setAttribute(OVERLAY_DISMISS_ATTR, 'true');
  button.textContent = 'Deblocare pagină';

  button.style.background = 'rgb(200, 38, 38)';
  button.style.color = 'white';
  button.style.position = 'fixed';
  button.style.bottom = '20px';
  button.style.left = '50%';
  button.style.transform = 'translateX(-50%)';
  button.style.padding = '12px 24px';
  button.style.border = 'none';
  button.style.borderRadius = '4px';
  button.style.fontSize = IS_MOBILE_VIEW ? '15px' : '16px';
  button.style.fontWeight = 'bold';
  button.style.cursor = 'pointer';
  button.style.boxShadow = '2px 2px 12px 2px rgba(0,0,0,0.4)';
  button.style.zIndex = '10000';

  button.addEventListener('click', removeOverlay);

  return button;
}

function addOverlay(): void {
  if (document.querySelector(`[${OVERLAY_ATTR}]`)) {
    return;
  }

  const overlay = document.createElement('div');
  overlay.setAttribute(OVERLAY_ATTR, 'true');

  overlay.style.background = 'repeating-linear-gradient(45deg, rgba(0, 0, 0, 0.08) 0px, rgba(0, 0, 0, 0.08) 10px, rgba(0, 0, 0, 0) 10px, rgba(0, 0, 0, 0) 20px)';
  overlay.style.position = 'fixed';
  overlay.style.top = '0';
  overlay.style.left = '0';
  overlay.style.right = '0';
  overlay.style.bottom = '0';
  overlay.style.touchAction = 'none';
  overlay.style.overscrollBehavior = 'none';
  overlay.style.zIndex = '9998';

  let dismissButtonShown = false;

  const showDismissButton = (): void => {
    if (dismissButtonShown) {
      return;
    }
    dismissButtonShown = true;
    document.body.appendChild(createDismissButton());
  };

  overlay.addEventListener('click', showDismissButton);

  // The overlay already swallows pointer events, but wheel/touch scrolling is
  // not blocked by an element on its own, so keep the page still and use the
  // attempt as the second trigger for the escape button.
  overlay.addEventListener('wheel', (event) => {
    event.preventDefault();
    showDismissButton();
  }, {passive: false});
  overlay.addEventListener('touchmove', (event) => {
    event.preventDefault();
    showDismissButton();
  }, {passive: false});

  document.body.appendChild(overlay);
}

export const searchUI = {
  withRetry(callback: () => any) {
    try {
      callback();
    } catch (error) {
      console.warn(error);
      setTimeout(callback, 50);
    }
  },

  addOverlay,

  setStatus,

  clearStatus,

  addSearchLoader(text: string, isManual: boolean, progress?: number, topOffset?: number): void {
    const loader = document.createElement('div');
    document.body.appendChild(loader);

    loader.style.background = 'rgba(59, 63, 71, 0.8)';
    loader.style.backdropFilter = 'blur(8px)';
    loader.style.setProperty('-webkit-backdrop-filter', 'blur(8px)');
    loader.style.position = 'fixed';
    loader.style.top = `${60 + (topOffset || 0)}px`;
    loader.style.width = IS_MOBILE_VIEW ? 'calc(100% - 50px)' : '50%';
    loader.style.left = '50%';
    loader.style.transform = 'translateX(-50%)';
    loader.style.height = '22px';
    loader.style.padding = '4px';
    loader.style.borderRadius = '4px';
    loader.style.boxShadow = '2px 2px 12px 2px rgba(0,0,0,0.4)';
    loader.style.zIndex = '9999';

    const progressBar = document.createElement('div');
    progressBar.setAttribute('data-ww-progress-bar', 'true');
    loader.appendChild(progressBar);

    const percent = progress !== undefined ? progress : 100;
    progressBar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    progressBar.style.height = '100%';
    progressBar.style.background = 'rgba(97, 147, 59, 0.85)';
    progressBar.style.borderRadius = '4px';
    progressBar.style.transition = 'width 0.2s ease-in-out';

    let textEl = document.createElement('div');
    textEl.setAttribute('data-ww-loader-text', 'true');
    loader.appendChild(textEl);
    textEl.innerHTML = text;

    textEl.style.position = 'absolute';
    textEl.style.top = '50%';
    textEl.style.left = '50%';
    textEl.style.transform = 'translate(-50%, -50%)';
    textEl.style.color = 'white';
    textEl.style.mixBlendMode = 'overlay';
    textEl.style.fontWeight = 'bold';
    textEl.style.whiteSpace = 'nowrap';

    const manualText = document.createElement('div');
    manualText.setAttribute(MANUAL_TEXT_ATTR, 'true');
    document.body.appendChild(manualText);

    manualTextDefault = `control ${isManual ? 'manual' : 'automat'} (vezi setări)`;
    manualText.innerHTML = manualTextDefault;

    if (statusText !== null) {
      renderStatus();
    }
    manualText.style.background = 'rgba(40, 41, 43, 0.8)';
    manualText.style.backdropFilter = 'blur(8px)';
    manualText.style.setProperty('-webkit-backdrop-filter', 'blur(8px)');
    manualText.style.color = 'rgb(106 110 117)';
    manualText.style.position = 'fixed';
    manualText.style.top = `${90 + (topOffset || 0)}px`;
    manualText.style.left = '50%';
    manualText.style.transform = 'translateX(-50%)';
    manualText.style.padding = '6px 12px';
    manualText.style.borderRadius = '0 0 4px 4px';
    manualText.style.fontSize = '12px';
    manualText.style.fontWeight = 'bold';
    manualText.style.boxShadow = '2px 2px 8px 1px rgba(0,0,0,0.3)';
    manualText.style.zIndex = '9999';
    manualText.style.textAlign = 'center';
    manualText.style.whiteSpace = 'nowrap';
  },

  addContinueButton(onContinue: () => void): void {
    removeOverlay();

    const button = document.createElement('button');
    button.setAttribute('data-ww-search-continue', 'true');
    document.body.appendChild(button);

    const buttonText = document.createElement('span');
    buttonText.textContent = 'Continuă';
    buttonText.style.color = 'white';
    buttonText.style.mixBlendMode = 'overlay';
    button.appendChild(buttonText);

    button.style.background = 'rgba(97, 147, 59, 0.75)';
    button.style.backdropFilter = 'blur(8px)';
    button.style.setProperty('-webkit-backdrop-filter', 'blur(8px)');
    button.style.position = 'fixed';
    button.style.padding = '12px 24px';
    button.style.borderRadius = '4px';
    button.style.color = 'white';
    button.style.fontSize = '16px';
    button.style.fontWeight = 'bold';
    button.style.border = 'none';
    button.style.cursor = 'pointer';
    button.style.boxShadow = '2px 2px 12px 2px rgba(0,0,0,0.4)';
    button.style.zIndex = '9999';

    if (IS_MOBILE_VIEW) {
      button.style.bottom = '20px';
      button.style.right = '20px';
    } else {
      button.style.bottom = '20px';
      button.style.left = '50%';
      button.style.transform = 'translateX(-50%)';
    }

    button.addEventListener('click', onContinue);
  },
};
