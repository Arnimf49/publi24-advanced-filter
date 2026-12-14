import React, {useEffect, useRef} from 'react';
import styles from './AdsList.module.scss';
import type {AdData} from "../../../../core/adData";
import {misc} from "../../../../core/misc";
import LoadErrors, {LoadErrorGroup} from '../../LoadErrors/LoadErrors';

const NO_IMAGE_LIGHT = 'https://s3.publi24.ro/vertical-ro-f646bd5a/no_img.gif';
const NO_IMAGE_DARK = 'https://s3.publi24.ro/vertical-ro-f646bd5a/no_img.png';

type AdsListProps = {
  adsData: AdData[];
  isMobile: boolean;
  emptyText?: string;
  showDuplicates?: boolean;
  sectionBreaks?: number[];
  errorGroups?: LoadErrorGroup[];
  onRegister?: (context: HTMLElement, showDuplicates: boolean) => void;
};

const CalendarIcon = ({ isHighlighted }: { isHighlighted?: boolean }) => (
  <svg
    className={isHighlighted ? styles.highlightIcon : ''}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 448 512"
  >
    <path
      d="M152 24c0-13.3-10.7-24-24-24s-24 10.7-24 24V64H64C28.7 64 0 92.7 0 128v16 48V448c0 35.3 28.7 64 64 64H384c35.3 0 64-28.7 64-64V192 144 128c0-35.3-28.7-64-64-64H344V24c0-13.3-10.7-24-24-24s-24 10.7-24 24V64H152V24zM48 192H400V448c0 8.8-7.2 16-16 16H64c-8.8 0-16-7.2-16-16V192z"></path>
  </svg>
);

const LocationIcon = ({className}: {className?: string}) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 384 512"
  >
    <path
      d="M215.7 499.2C267 435 384 279.4 384 192C384 86 298 0 192 0S0 86 0 192c0 87.4 117 243 168.3 307.2c12.3 15.3 35.1 15.3 47.4 0zM192 128a64 64 0 1 1 0 128 64 64 0 1 1 0-128z"></path>
  </svg>
);

const getLocationTextClassName = (item: AdData): string => {
  if (item.isDifferentSector) {
    return styles.highlightSectorText;
  }

  return item.isLocationDifferent ? styles.highlightText : '';
};

const getLocationIconClassName = (item: AdData): string => {
  if (item.isDifferentSector) {
    return styles.highlightSectorIcon;
  }

  return item.isLocationDifferent ? styles.highlightIcon : '';
};


const AdsList: React.FC<AdsListProps> = ({
  adsData,
  isMobile,
  emptyText = 'Niciun anunț găsit pentru acest număr.',
  showDuplicates = false,
  sectionBreaks = [],
  errorGroups = [],
  onRegister,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const groupsWithErrors = errorGroups.filter(group => group.errors.length > 0);

  const handleItemClick = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  useEffect(() => {
    if (ref.current && onRegister) {
      onRegister(ref.current, showDuplicates);
    }
  }, [adsData, errorGroups, onRegister, showDuplicates]);

  if (!adsData || adsData.length === 0) {
    if (groupsWithErrors.length > 0) {
      return (
        <div ref={ref}>
          {groupsWithErrors.map((group, index) => (
            <LoadErrors key={index} errors={group.errors} />
          ))}
        </div>
      );
    }

    return <p className={styles.emptyMessage}>{emptyText}</p>;
  }

  const noImage = misc.getPubliTheme() === 'dark' ? NO_IMAGE_DARK : NO_IMAGE_LIGHT;

  return (
    <div ref={ref}>
      {adsData.map((item, index) => (
        <React.Fragment key={item.id}>
          {sectionBreaks.includes(index) && (
            <hr className={styles.sectionSeparator} />
          )}
          {groupsWithErrors.filter(group => group.position === index).map((group, groupIndex) => (
            <LoadErrors key={`errors-${groupIndex}`} errors={group.errors} />
          ))}
          <div
            className={`${styles.articleItem} article-item`}
            data-articleid={item.id}
            data-ww-replica-ad="1"
            data-ww-seen-time={item.timestamp}
            onClick={() => handleItemClick(item.url)}
          >
          <div className={`${styles.articleIndex} ww-article-index`}>
            <span className={styles.indexText}>
              <span className={styles.hash}>#</span>{index + 1}
            </span>
          </div>
          <div className={`${styles.articleTxtWrap} article-txt-wrap`}>
            <div className={`${styles.articleTxt} article-txt`}>
              <div className={`${styles.articleContentWrap} article-content-wrap`}>
                <div className={`${styles.artImg} art-img`}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                    <img
                      src={item.image || noImage}
                      alt={item.title || 'Article image'}
                      width="200"
                      height="200"
                    />
                    {item.imageCount > 0 && (
                      <div className="article-img-count-wrap">
                        <span className={`${styles.articleImgCount} article-img-count`}>
                          <i className="svg-icon svg-icon-article">
                            <svg viewBox="0 0 45 45" aria-hidden="true" style={{padding: "1px"}}>
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M149.1 64.8L138.7 96H64C28.7 96 0 124.7 0 160V416c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V160c0-35.3-28.7-64-64-64H373.3L362.9 64.8C356.4 45.2 338.1 32 317.4 32H194.6c-20.7 0-39 13.2-45.5 32.8zM256 192a96 96 0 1 1 0 192 96 96 0 1 1 0-192z"></path></svg>
                            </svg>
                          </i>
                          <span className="article-img-count-number">{item.imageCount}</span>
                        </span>
                      </div>
                    )}
                  </a>
                </div>

                <div className={`${styles.articleContent} article-content`}>
                  <h2 className={`${styles.articleTitle} article-title`}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.title}
                    </a>
                  </h2>
                  <p
                    className={`${styles.articleDescription} article-description`}
                    dangerouslySetInnerHTML={{ __html: item.description }}
                  />

                  <div className={`${styles.locationDateContainer} location-date-container`}>
                    <p className={`${styles.articleLocation} article-location`}>
                      <i className={`${styles.svgIconArticle} svg-icon svg-icon-article`}>
                        <LocationIcon className={getLocationIconClassName(item)} />
                      </i>
                      &nbsp;
                      <span className={getLocationTextClassName(item)}>
                        {item.location}
                      </span>
                    </p>

                    <p className={`${styles.articleDate} article-date`}>
                      <i className={`${styles.svgIconArticle} svg-icon svg-icon-article`}>
                        <CalendarIcon isHighlighted={item.isDateOld} />
                      </i>
                      &nbsp;
                      <span className={item.isDateOld ? styles.highlightText : ''}>
                        {item.date}
                      </span>
                    </p>
                  </div>

                  {!isMobile && item.qrCode && (
                    <div className={`${styles.qrCode}`}>
                      <img
                        src={item.qrCode}
                        title="scaneaza pt telefon"
                        alt="QR Code for mobile"
                        width="85"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          </div>
        </React.Fragment>
      ))}
      {groupsWithErrors.filter(group => group.position >= adsData.length).map((group, groupIndex) => (
        <LoadErrors key={`errors-end-${groupIndex}`} errors={group.errors} />
      ))}
    </div>
  );
};

export default AdsList;
