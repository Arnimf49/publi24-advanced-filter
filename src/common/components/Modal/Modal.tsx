import React, {ReactNode, useEffect, useLayoutEffect, useRef} from 'react';
import styles from './Modal.module.scss';
import * as ReactDOM from "react-dom";
import {utils} from '../../utils';

type ModalProps = {
  children: ReactNode,
  close: () => void;
  scroll?: boolean;
  inline?: boolean;
  mobileContentOverlay?: boolean;
  mobileResetScroll?: boolean;
  dataWwid?: string;
  onCleanup?: () => void;
};

let MODALS_OPEN = 0;

const Modal: React.FC<ModalProps> =
({
  children,
  close,
  scroll = true,
  inline = false,
  mobileContentOverlay = false,
  mobileResetScroll = false,
  dataWwid,
  onCleanup,
}) => {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const backdropPointerDown = useRef(false);
  const backdropPointerUp = useRef(false);

  useLayoutEffect(() => {
    const modalElement = modalRef.current;

    return () => {
      if (!modalElement || modalElement.scrollTop <= 0) {
        return;
      }

      modalElement.scrollTo({left: 0, top: 0, behavior: 'instant'});

      if (inline || !document.body.classList.contains('onMobile')) {
        return;
      }

      const scrollY = window.scrollY;
      if (scrollY <= 0) {
        return;
      }

      window.scrollTo({left: 0, top: 0, behavior: 'instant'});
      window.setTimeout(() => {
        window.scrollTo({left: 0, top: scrollY, behavior: 'instant'});
      }, 10);
    };
  }, []);

  useEffect(() => {
    const currentModalIndex = ++MODALS_OPEN;
    const shouldResetScroll = !inline && mobileResetScroll && document.body.classList.contains('onMobile');
    const parent = utils.getScrollParent(anchorRef.current);
    const initialScrollY = shouldResetScroll ? utils.getScrollTop(parent) : 0;
    let viewportResetTimeout: number | undefined;
    let viewportRestoreTimeout: number | undefined;

    const resetBrowserScrollState = (): void => {
      if (viewportRestoreTimeout !== undefined) {
        window.clearTimeout(viewportRestoreTimeout);
      }

      utils.scrollTo(parent, 0);
      viewportRestoreTimeout = window.setTimeout(() => {
        utils.scrollTo(parent, initialScrollY);
        viewportRestoreTimeout = undefined;
      }, 10);
    };

    const scheduleViewportScrollReset = (): void => {
      if (viewportResetTimeout !== undefined) {
        window.clearTimeout(viewportResetTimeout);
      }

      viewportResetTimeout = window.setTimeout(() => {
        resetBrowserScrollState();
        viewportResetTimeout = undefined;
      }, 150);
    };
    const visualViewport = window.visualViewport;

    if (!inline) {
      window.history.pushState({ modalIndex: currentModalIndex }, '');

      if (shouldResetScroll) {
        resetBrowserScrollState();

        visualViewport?.addEventListener('resize', scheduleViewportScrollReset);
        visualViewport?.addEventListener('scroll', scheduleViewportScrollReset);
      }

      document.body.style.overflow = 'hidden';
    }
    let closedByPopstate = false;

    const closeOnKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && currentModalIndex === MODALS_OPEN) {
        close();
      }
    };

    const handlePopState = (): void => {
      if (!inline && currentModalIndex === MODALS_OPEN) {
        closedByPopstate = true;
        close();
      }
    };

    window.addEventListener('keydown',  closeOnKey);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('keydown', closeOnKey);
      window.removeEventListener('popstate', handlePopState);

      if (viewportResetTimeout !== undefined) {
        window.clearTimeout(viewportResetTimeout);
      }

      if (viewportRestoreTimeout !== undefined) {
        window.clearTimeout(viewportRestoreTimeout);
      }

      if (shouldResetScroll) {
        visualViewport?.removeEventListener('resize', scheduleViewportScrollReset);
        visualViewport?.removeEventListener('scroll', scheduleViewportScrollReset);
      }

      if (!inline && !closedByPopstate) {
        window.history.back();
      }

      setTimeout(() => {
        --MODALS_OPEN;
        if (!inline && !MODALS_OPEN) {
          document.body.style.overflow = 'initial';
        }

        onCleanup?.()
      }, 10);
    }
  }, []);

  const handleBackdropPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    backdropPointerDown.current = event.target === event.currentTarget;
    backdropPointerUp.current = false;
  };

  const handleBackdropPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    backdropPointerUp.current = event.target === event.currentTarget;
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const shouldClose = backdropPointerDown.current && backdropPointerUp.current && event.target === event.currentTarget;

    backdropPointerDown.current = false;
    backdropPointerUp.current = false;
    event.stopPropagation();

    if (shouldClose) {
      close();
    }
  };

  const modal = (
    <div
      ref={modalRef}
      className={`${styles.modalContainer} ${scroll ? styles.scroll : ''} ${inline ? styles.inline : ''} ${mobileContentOverlay ? styles.mobileContentOverlay : ''}`}
      onPointerDown={handleBackdropPointerDown}
      onPointerUp={handleBackdropPointerUp}
      onClick={handleBackdropClick}
      onPointerCancel={() => {
        backdropPointerDown.current = false;
        backdropPointerUp.current = false;
      }}
      data-wwid={dataWwid}
      data-inline={inline ? 'true' : undefined}
    >
      {children}
    </div>
  );

  return (
    <>
      <span ref={anchorRef} aria-hidden="true" style={{display: 'none'}} />
      {inline ? modal : ReactDOM.createPortal(modal, document.body)}
    </>
  );
};

export default Modal;
