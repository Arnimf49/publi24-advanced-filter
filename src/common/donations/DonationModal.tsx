import React, {useEffect, useLayoutEffect, useMemo, useState} from 'react';
import GeneralModal from '../components/Modal/GeneralModal';
import {DonationIcon} from '../components/Icons/DonationIcon';
import {InlineLoader} from '../components/InlineLoader/InlineLoader';
import styles from './DonationModal.module.scss';
import baseStyles from '../components/Modal/ContentModal.module.scss';
import DonationStats from './DonationStats';
import DonationLeaderboard from './DonationLeaderboard';
import DonationIntentForm from './DonationIntentForm';
import DonationPending from './DonationPending';
import DonationSuccess from './DonationSuccess';
import {donationsClient, type DonationChain, type DonationIntent, type DonationPaymentMethod, type LeaderboardEntry, type LeaderboardRow, type LeaderboardSelf} from './donationsClient';
import {donationStorage, type SavedDonationIntent} from './donationStorage';
import {donorName} from './donorName';
import {donationFormat} from './donationFormat';
import {utils} from '../utils';

type DonationModalProps = {
  onClose: () => void;
};

type Screen = 'main' | 'intent' | 'pending' | 'success';

type SuccessState = {
  chain: DonationChain;
  nameAlreadyDonor: boolean;
};

const PAGE_SIZE = 20;

const mergeUniqueRows = (existing: LeaderboardRow[], incoming: LeaderboardRow[]): LeaderboardRow[] => {
  const seen = new Set(existing.map(row => row.entry.name_normalized));
  return [
    ...existing,
    ...incoming.filter(row => {
      if (seen.has(row.entry.name_normalized)) {
        return false;
      }
      seen.add(row.entry.name_normalized);
      return true;
    }),
  ];
};


const DonationModal: React.FC<DonationModalProps> = ({onClose}) => {
  const initialIntentState = useMemo(() => ({
    expired: donationStorage.getExpiredIntent(),
    pending: donationStorage.getPendingIntent(),
  }), []);
  const [screen, setScreen] = useState<Screen>(initialIntentState.pending ? 'pending' : 'main');
  const [pending, setPending] = useState<SavedDonationIntent | null>(initialIntentState.pending);
  const [expiredIntent] = useState<SavedDonationIntent | null>(initialIntentState.expired);
  const [success, setSuccess] = useState<SuccessState | null>(null);
  const [savedName, setSavedName] = useState<string | null>(() => donationStorage.getDonorName());
  const [cancelled, setCancelled] = useState(false);

  const [totalRon, setTotalRon] = useState<number | null>(null);
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [self, setSelf] = useState<LeaderboardSelf | null>(null);
  const [search, setSearch] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [loadedRawCount, setLoadedRawCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useLayoutEffect(() => {
    const modal = document.querySelector<HTMLElement>('[data-wwid="donation-modal"]');
    if (modal) {
      utils.scrollTo(modal, 0);
    }
  }, [screen]);

  useEffect(() => {
    if (screen !== 'main') {
      return;
    }

    let cancelledRequest = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);

      const query = search.trim();
      const normalizedSavedName = savedName ? donorName.normalizeForComparison(savedName) : null;

      try {
        const [total, leaderboard] = await Promise.all([
          donationsClient.getCampaignTotalRon(),
          donationsClient.getLeaderboard({limit: PAGE_SIZE, offset: 0, query}),
        ]);

        let selfEntry: LeaderboardEntry | null = null;
        let selfRank = 0;

        if (normalizedSavedName && !query) {
          selfEntry = await donationsClient.getDonor(normalizedSavedName);

          if (selfEntry) {
            const indexInPage = leaderboard.findIndex(entry => entry.name_normalized === normalizedSavedName);
            selfRank = indexInPage >= 0
              ? indexInPage + 1
              : await donationsClient.getDonorRankAbove(selfEntry.total_ron) + 1;
          }
        }

        if (cancelledRequest) {
          return;
        }

        const rankedRows = leaderboard.map((entry, index) => ({entry, rank: index + 1}));
        const visibleRows = normalizedSavedName && !query
          ? rankedRows.filter(row => row.entry.name_normalized !== normalizedSavedName)
          : rankedRows;

        setTotalRon(total);
        setRows(visibleRows);
        setSelf(selfEntry && !query ? {entry: selfEntry, rank: selfRank} : null);
        setLoadedRawCount(leaderboard.length);
        setHasMore(leaderboard.length === PAGE_SIZE);
      } catch (loadError) {
        console.error('Failed to load donation leaderboard:', loadError);
        if (!cancelledRequest) {
          setError('Nu am putut încărca donațiile. Încearcă din nou.');
        }
      } finally {
        if (!cancelledRequest) {
          setLoading(false);
        }
      }
    }, search.trim() ? 300 : 0);

    return () => {
      cancelledRequest = true;
      clearTimeout(timer);
    };
  }, [screen, search, refreshKey, savedName]);

  const handleLoadMore = async () => {
    if (loadingMore) {
      return;
    }

    setLoadingMore(true);
    setError(null);

    try {
      const offset = loadedRawCount;
      const entries = await donationsClient.getLeaderboard({
        limit: PAGE_SIZE,
        offset,
        query: search.trim(),
      });

      const rankedRows = entries.map((entry, index) => ({entry, rank: offset + index + 1}));
      const normalizedSavedName = savedName ? donorName.normalizeForComparison(savedName) : null;
      const visibleRows = normalizedSavedName && !search.trim()
        ? rankedRows.filter(row => row.entry.name_normalized !== normalizedSavedName)
        : rankedRows;

      setRows(previous => mergeUniqueRows(previous, visibleRows));
      setLoadedRawCount(previous => previous + entries.length);
      setHasMore(entries.length === PAGE_SIZE);
    } catch (loadError) {
      console.error('Failed to load more donations:', loadError);
      setError('Nu am putut încărca mai multe donații. Încearcă din nou.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleIntentCreated = (
    intent: DonationIntent,
    paymentMethod: DonationPaymentMethod,
    nameAlreadyDonor: boolean,
  ) => {
    const saved: SavedDonationIntent = {
      intent,
      paymentMethod,
      nameAlreadyDonor,
      savedAt: Date.now(),
    };

    donationStorage.savePendingIntent(saved);
    setPending(saved);
    setScreen('pending');
  };

  const handleCancelled = () => {
    donationStorage.clearPendingIntent();
    setPending(null);
    setCancelled(true);
    setScreen('main');
    setRefreshKey(key => key + 1);
  };

  const handleSent = () => {
    if (!pending) {
      return;
    }

    donationStorage.saveDonorName(pending.intent.donorName);
    donationStorage.clearPendingIntent();
    setSavedName(pending.intent.donorName);
    setSuccess({
      chain: pending.intent.chain,
      nameAlreadyDonor: pending.nameAlreadyDonor,
    });
    setPending(null);
    setScreen('success');
  };

  return (
    <GeneralModal
      title="Donații"
      onClose={onClose}
      maxWidth={760}
      dataWwid="donation-modal"
      prose={false}
    >
      {screen === 'main' && (
        <>
          <div className={styles.mainBody} data-wwid="donation-main-screen">
            {cancelled && (
              <div className={styles.notice} data-wwid="donation-cancelled-notice">
                Donația a fost anulată cu succes.
              </div>
            )}

            {expiredIntent && (
              <div className={styles.warningNotice} data-wwid="donation-expired-notice">
                <span>
                  Intenția de donație a expirat după 24 de ore. Ca referință, adresa către care trebuia trimisă a fost:
                </span>
                <code className={styles.expiredAddress}>{expiredIntent.intent.recipient}</code>
              </div>
            )}

            <DonationStats/>

            <div className={styles.totalCard} data-wwid="donation-total">
              <span className={styles.totalLabel}>Total donat</span>
              <span className={styles.totalValue}>
                {totalRon === null
                  ? <InlineLoader color="#fff" trackColor="rgba(255,255,255,0.3)" size={20}/>
                  : donationFormat.ron(totalRon)}
              </span>
            </div>

            <DonationLeaderboard
              rows={rows}
              self={self}
              query={search}
              hasMore={hasMore}
              loading={loading}
              loadingMore={loadingMore}
              error={error}
              onQueryChange={setSearch}
              onLoadMore={handleLoadMore}
            />
          </div>

          <div className={baseStyles.formFooter}>
            <span/>
            <button
              type="button"
              className={baseStyles.formPrimaryButton}
              data-wwid="donation-open-intent"
              onClick={() => setScreen('intent')}
            >
              <DonationIcon fill="currentColor"/>
              Donează
            </button>
          </div>
        </>
      )}

      {screen === 'intent' && (
        <DonationIntentForm
          savedName={savedName}
          onCancel={() => setScreen('main')}
          onCreated={handleIntentCreated}
        />
      )}

      {screen === 'pending' && pending && (
        <DonationPending
          saved={pending}
          onCancelled={handleCancelled}
          onSent={handleSent}
        />
      )}

      {screen === 'success' && success && (
        <DonationSuccess
          chain={success.chain}
          nameAlreadyDonor={success.nameAlreadyDonor}
          onClose={onClose}
        />
      )}
    </GeneralModal>
  );
};

export default DonationModal;
