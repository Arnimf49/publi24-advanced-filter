import React, {FC} from "react";
import styles from "./ProgressLoader.module.scss";
import {InlineLoader} from "../InlineLoader/InlineLoader";

interface ProgressLoaderProps {
  progress: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export const ProgressLoader: FC<ProgressLoaderProps> = ({
  progress,
  size = 44,
  strokeWidth = 3,
  className,
}) => {
  const clampedProgress = Math.min(1, Math.max(0, progress));
  const center = size / 2;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedProgress);

  return (
    <div
      className={`${styles.loader} ${className || ''}`}
      data-wwid="progress-loader"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clampedProgress * 100)}
      style={{width: size, height: size}}
    >
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <circle
          className={styles.track}
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
        />
        <circle
          className={styles.progress}
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </svg>
      <div className={styles.innerSpinner}>
        <InlineLoader
          size={Math.max(12, Math.round(size * 0.32))}
          color="currentColor"
          trackColor="var(--ww-progress-loader-track)"
          style={{marginRight: 0}}
        />
      </div>
    </div>
  );
};
