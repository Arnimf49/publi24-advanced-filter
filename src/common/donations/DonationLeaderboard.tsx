import React, {useState} from 'react';
import styles from './DonationModal.module.scss';
import baseStyles from '../components/Modal/ContentModal.module.scss';
import {IS_MOBILE_VIEW} from '../globals';
import {InlineLoader} from '../components/InlineLoader/InlineLoader';
import ErrorDisplay from '../components/ErrorDisplay/ErrorDisplay';
import {donationFormat} from './donationFormat';
import type {LeaderboardRow, LeaderboardSelf} from './donationsClient';

type DonationLeaderboardProps = {
  rows: LeaderboardRow[];
  self: LeaderboardSelf | null;
  query: string;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  onQueryChange: (query: string) => void;
  onLoadMore: () => void;
};

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7"/>
    <path d="m20 20-3.5-3.5"/>
  </svg>
);

const DonationLeaderboard: React.FC<DonationLeaderboardProps> = ({
  rows,
  self,
  query,
  hasMore,
  loading,
  loadingMore,
  error,
  onQueryChange,
  onLoadMore,
}) => {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const showSearch = !IS_MOBILE_VIEW || isSearchOpen;
  const showSelf = !query.trim() && !!self;
  const entries = [
    ...(showSelf ? [{entry: self.entry, rank: self.rank, isSelf: true}] : []),
    ...rows.map(row => ({...row, isSelf: false})),
  ];

  const toggleSearch = () => {
    if (isSearchOpen) {
      onQueryChange('');
    }
    setIsSearchOpen(open => !open);
  };

  return (
    <section className={styles.leaderboard} data-wwid="donation-leaderboard">
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>Clasament donatori</h3>
        {IS_MOBILE_VIEW && (
          <button
            type="button"
            className={styles.searchToggle}
            data-wwid="donation-search-toggle"
            aria-label={isSearchOpen ? 'Închide căutarea' : 'Caută donatori'}
            aria-expanded={isSearchOpen}
            onClick={toggleSearch}
          >
            <SearchIcon/>
          </button>
        )}
        {showSearch && (
          <div className={styles.searchArea}>
            <input
              type="search"
              className={`${baseStyles.formInput} ${styles.searchInput}`}
              value={query}
              placeholder="Caută un donator după nume"
              aria-label="Caută un donator după nume"
              data-wwid="donation-search"
              autoFocus={IS_MOBILE_VIEW}
              onChange={event => onQueryChange(event.target.value)}
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className={styles.listLoader} data-wwid="donation-leaderboard-loading">
          <InlineLoader color="var(--donation-control-accent, #1177bb)" trackColor="var(--donation-border, #d5dde5)" size={22}/>
        </div>
      ) : entries.length === 0 ? (
        <p className={styles.emptyText} data-wwid="donation-leaderboard-empty">
          {query.trim() ? 'Nu am găsit niciun donator cu acest nume.' : 'Nicio donație încă. Fii primul care contribuie.'}
        </p>
      ) : (
        <ol className={styles.donorList}>
          {entries.map(({entry, rank, isSelf}) => (
            <li
              key={entry.name_normalized}
              className={`${styles.donorRow} ${isSelf ? styles.donorRowSelf : ''}`}
              data-wwid="donation-leaderboard-row"
              data-donor-name={entry.name_normalized}
              data-self={isSelf ? 'true' : undefined}
            >
              <span className={styles.donorRank}>#{rank}</span>
              <span className={styles.donorName}>{entry.name}</span>
              <span className={styles.donorAmount}>{donationFormat.ron(entry.total_ron)}</span>
            </li>
          ))}
        </ol>
      )}

      {error && <ErrorDisplay errorMessage={error} dataWwId="donation-leaderboard-error"/>}

      {hasMore && !loading && (
        <button
          type="button"
          className={styles.loadMoreButton}
          data-wwid="donation-load-more"
          disabled={loadingMore}
          onClick={onLoadMore}
        >
          {loadingMore ? 'Se încarcă...' : 'Încarcă mai mulți'}
        </button>
      )}
    </section>
  );
};

export default DonationLeaderboard;
