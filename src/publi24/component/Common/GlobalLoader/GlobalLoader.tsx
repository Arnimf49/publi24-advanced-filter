import React, {ReactNode, useEffect} from 'react';
import styles from './GlobalLoader.module.scss';
import {createPortal} from "react-dom";
import {ProgressLoader} from "../../../../common/components/ProgressLoader/ProgressLoader";

type GlobalLoaderProps = {
  message?: string;
  progress: number;
  bottomAction?: ReactNode;
};

const GlobalLoader: React.FC<GlobalLoaderProps> = ({ message, progress, bottomAction }) => {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'initial';
    }
  }, []);

  return (
    <>
      {createPortal(<div
        className={styles.loaderOverlay}
        data-wwid="loader"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <div className={styles.backdrop}></div>
        <div className={styles.content}>
          <ProgressLoader progress={progress} size={44}/>
          {message && (
            <div className={styles.loaderMessage} data-wwid="ww-loader-message">
              {message}
            </div>
          )}
        </div>
        {bottomAction && (
          <div className={styles.bottomAction}>
            {bottomAction}
          </div>
        )}
      </div>, document.body)}
    </>
  );
};

export default GlobalLoader;
