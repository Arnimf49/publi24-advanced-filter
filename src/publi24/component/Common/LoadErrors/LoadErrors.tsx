import React, {useState} from 'react';
import ErrorDisplay from '../ErrorDisplay/ErrorDisplay';
import styles from './LoadErrors.module.scss';

export interface LoadErrorGroup {
  position: number;
  errors: string[];
}

interface LoadErrorsProps {
  errors: string[];
  dataWwId?: string;
}

const LoadErrors: React.FC<LoadErrorsProps> = ({errors, dataWwId = 'load-error'}) => {
  const [isOpen, setIsOpen] = useState(false);

  if (!errors.length) {
    return null;
  }

  const count = errors.length;
  const noun = count === 1 ? 'anunț' : 'anunțuri';
  const verb = count === 1 ? 'a eșuat' : 'au eșuat';

  return (
    <div className={styles.container} data-wwid="load-errors">
      <button
        type="button"
        className={styles.summary}
        data-wwid="load-errors-toggle"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className={styles.summaryMain}>
          <span className={styles.summaryIcon}>!</span>
          <span>{count} {noun} {verb} la încărcare. Vezi eroare.</span>
        </span>
        <span className={`${styles.arrow} ${isOpen ? styles.arrowOpen : ''}`} aria-hidden="true">▾</span>
      </button>
      <div className={styles.details} hidden={!isOpen}>
        {errors.map((error, index) => (
          <ErrorDisplay key={index} errorMessage={error} dataWwId={dataWwId} hideIcon={true} />
        ))}
      </div>
    </div>
  );
};

export default LoadErrors;
