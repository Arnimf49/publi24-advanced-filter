import React, {ChangeEventHandler, useEffect, useState} from 'react';
import GeneralModal from '../../../../../common/components/Modal/GeneralModal';
import modalStyles from '../../../../../common/components/Modal/ContentModal.module.scss';
import styles from './AdsModal.module.scss';
import type {AdData} from "../../../../core/adData";
import MissingPermissionsMessage from "../MissingPermissions/MissingPermissionsMessage";
import {InlineLoader} from "../../../../../common/components/InlineLoader/InlineLoader";
import type {LoadErrorGroup} from "../../LoadErrors/LoadErrors";

type AdsModalProps = {
  close: () => void;
  title?: string | React.ReactNode;
  onInputChange?: ChangeEventHandler;
  phone?: string;
  removed?: number;
  adsData: AdData[] | null;
  onCleanup?: () => void;
  source?: 'inspector-escorte';
  sourcePhone?: string;
  errorGroups?: LoadErrorGroup[];
  totalCount?: number;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  isLoading?: boolean;
  onLoadMore?: () => void;
  sectionBreaks?: number[];
  renderAds: (adsData: AdData[], sectionBreaks?: number[], errorGroups?: LoadErrorGroup[]) => React.ReactNode;
  inline?: boolean;
  pageSize?: number;
  showInspectorPermissionWarning?: boolean;
};

const useLoadingDots = (isLoading: boolean | undefined) => {
  const [dots, setDots] = useState('.');

  useEffect(() => {
    if (!isLoading) {
      return;
    }

    const interval = setInterval(() => {
      setDots((prev) => {
        if (prev === '.') {
          return '..';
        }
        if (prev === '..') {
          return '...';
        }
        return '.';
      });
    }, 500);

    return () => {
      clearInterval(interval);
    };
  }, [isLoading]);

  return dots;
};

const AdsModal: React.FC<AdsModalProps> = ({
  close,
  title = "Anunțuri",
  phone,
  onInputChange,
  removed,
  adsData,
  onCleanup,
  source,
  sourcePhone,
  errorGroups,
  totalCount,
  hasMore,
  isLoadingMore,
  isLoading,
  onLoadMore,
  sectionBreaks,
  renderAds,
  inline = false,
  pageSize = 15,
  showInspectorPermissionWarning = false,
}) => {
  const removedCount = removed ?? 0;
  const displayCount = totalCount != null
    ? totalCount - removedCount
    : (adsData ? adsData.length : null);
  const nextChunk = (!isLoading && hasMore && adsData && totalCount)
    ? Math.min(pageSize, totalCount - removedCount - adsData.length)
    : 0;
  const loadingDots = useLoadingDots(isLoading);

  return (
    <GeneralModal
      title={title}
      onClose={close}
      dataWwid="ads-modal"
      onCleanup={onCleanup}
      prose={false}
      inline={inline}
    >
      <input
        type="text"
        className={`${modalStyles.formInput} ${styles.phoneInput}`}
        data-wwid="phone-input"
        placeholder="Număr telefon"
        onChange={onInputChange}
        value={phone || undefined}
        disabled={!!phone}
        readOnly={!!phone}
      />
      <p className={styles.resultsInfo}>
        <strong className={styles.resultsCount} data-wwid="results-count">
          {isLoading ? (
            <>Rezultate {loadingDots}</>
          ) : (
            <>Rezultate: <span data-wwid="count">{displayCount !== null ? displayCount : '...'}</span></>
          )}
        </strong>
        {(removed && removed > 0) ? (
          <span key={removed} className={styles.removedInfo}>
            ({removed} {removed > 1 ? 'anunțuri' : 'anunț'} nu mai există)
          </span>
        ) : null}
        <span className={styles.infoText}>
          {source === 'inspector-escorte' ? (
            <span className={styles.sourceBanner} data-wwid="source-banner">
              <img src="https://inspector-escorte.com/static/favicon-96x96.png" alt="" />
              Sursă: <a href={`https://inspector-escorte.com/phone/${sourcePhone || phone}`} target="_blank" rel="noreferrer">inspector-escorte.com</a> + date locale
            </span>
          ) : 'Pot să fie mai multe care încă nu au fost analizate.'}
        </span>
      </p>

      {showInspectorPermissionWarning && (
        <div className={styles.permissionsWarning}>
          <MissingPermissionsMessage dataWwid="inspector-permissions-missing" />
        </div>
      )}

      <div className={styles.contentContainer} data-wwid="content">
        {adsData && renderAds(adsData, sectionBreaks, errorGroups)}
        {!isLoading && (hasMore || isLoadingMore) && (
          <div className={styles.loadMoreContainer}>
            <button
              type="button"
              className={styles.loadMoreButton}
              onClick={onLoadMore}
              disabled={isLoadingMore}
              data-wwid="load-more"
            >
              {isLoadingMore && (
                <InlineLoader size={14} color="currentColor" trackColor="rgba(128, 128, 128, 0.35)" style={{marginRight: 0}}/>
              )}
              {isLoadingMore ? 'Se încarcă' : `încarcă mai multe (+${nextChunk})`}
            </button>
          </div>
        )}
      </div>
    </GeneralModal>
  );
};

export default AdsModal;
