export const browserApi = typeof browser !== "undefined" ? browser : chrome;
export const IS_PROMOTER = process.env.PROMOTER === 'true';

const HAS_DOCUMENT = typeof document !== 'undefined';

export const IS_MOBILE_VIEW: boolean = HAS_DOCUMENT && ('ontouchstart' in document.documentElement);
export const IS_SAFARI_IOS: boolean = [
    'iPad Simulator',
    'iPhone Simulator',
    'iPod Simulator',
    'iPad',
    'iPhone',
    'iPod'
  ].includes(navigator.platform)
  // iPad on iOS 13 detection
  || (navigator.userAgent.includes("Mac") && HAS_DOCUMENT && "ontouchend" in document);

