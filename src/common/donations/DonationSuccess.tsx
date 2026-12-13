import React from 'react';
import styles from './DonationModal.module.scss';
import baseStyles from '../components/Modal/ContentModal.module.scss';
import {donationFormat} from './donationFormat';
import type {DonationChain} from './donationsClient';

type DonationSuccessProps = {
  chain: DonationChain;
  nameAlreadyDonor: boolean;
  onClose: () => void;
};

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m4 12.5 5 5L20 6.5"/>
  </svg>
);

const DonationSuccess: React.FC<DonationSuccessProps> = ({
  chain,
  nameAlreadyDonor,
  onClose,
}) => {
  const processingTime = donationFormat.processingTime(chain);

  return (
    <>
      <div className={styles.successBody} data-wwid="donation-success-screen">
        <div className={styles.successIcon}><CheckIcon/></div>
        <p className={styles.successText}>
          Donația se procesează în mod normal sub <strong>{processingTime}</strong>, după care{' '}
          {nameAlreadyDonor
            ? 'cantitatea donată va crește sub numele tău în lista de donatori.'
            : 'numele tău va apărea în lista de donatori.'
          }
        </p>
      </div>

      <div className={baseStyles.formFooter}>
        <span/>
        <button
          type="button"
          className={baseStyles.formPrimaryButton}
          data-wwid="donation-success-close"
          onClick={onClose}
        >
          Închide
        </button>
      </div>
    </>
  );
};

export default DonationSuccess;
