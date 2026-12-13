import React from 'react';
import styles from './DonationModal.module.scss';
import {donationStats} from './stats.generated';
import {donationFormat} from './donationFormat';

const ClockIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9"/>
    <path d="M12 7v5l3 2"/>
  </svg>
);

const UsersIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
    <circle cx="9" cy="7" r="4"/>
    <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
    <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
);

const VersionsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16"/>
    <path d="M6 3h12l2 4H4l2-4z"/>
    <path d="M5 7v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7"/>
    <path d="M9 11h6"/>
    <path d="M9 15h4"/>
  </svg>
);

const CodeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m8 8-5 4 5 4"/>
    <path d="m16 8 5 4-5 4"/>
    <path d="m14 4-4 16"/>
  </svg>
);

const TestsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 3h6"/>
    <path d="M10 3v6l-5 9a2 2 0 0 0 1.75 3h10.5A2 2 0 0 0 19 18l-5-9V3"/>
    <path d="M7.5 15h9"/>
  </svg>
);

const STATS = [
  {icon: <ClockIcon/>, value: `${donationFormat.number(donationStats.developmentHours)}+`, label: 'ore dezvoltare'},
  {icon: <UsersIcon/>, value: `~${donationFormat.number(donationStats.monthlyUsers)}`, label: 'utilizatori lunar'},
  {icon: <VersionsIcon/>, value: donationFormat.number(donationStats.versions), label: 'versiuni'},
  {icon: <CodeIcon/>, value: donationFormat.number(donationStats.linesOfCode), label: 'linii de cod'},
  {icon: <TestsIcon/>, value: donationFormat.number(donationStats.tests), label: 'teste'},
];

const DonationStats: React.FC = () => {
  return (
    <div className={styles.stats} data-wwid="donation-stats">
      {STATS.map(stat => (
        <div key={stat.label} className={styles.statCard}>
          <span className={styles.statIcon}>{stat.icon}</span>
          <span className={styles.statText}>
            <span className={styles.statValue}>{stat.value}</span>
            <span className={styles.statLabel}>{stat.label}</span>
          </span>
        </div>
      ))}
    </div>
  );
};

export default DonationStats;
