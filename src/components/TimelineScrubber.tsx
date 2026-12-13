import React from 'react';
import { calculateProgressPercent, formatTime } from '../utils/playerLogic';

interface TimelineScrubberProps {
  currentTime: number;
  duration: number;
  disabled?: boolean;
  onSeek: (nextTime: number) => void;
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = React.memo(
  ({ currentTime, duration, disabled = false, onSeek }) => {
    const safeMax = duration > 0 ? duration : 1;
    const progress = calculateProgressPercent(currentTime, safeMax);

    return (
      <div className="timeline-row">
        <span className="time-readout" id="currentTime">
          {formatTime(currentTime)}
        </span>
        <div className="groove-slot">
          <input
            type="range"
            className="hardware-range"
            id="timelineRange"
            min={0}
            max={safeMax}
            value={Math.min(currentTime, safeMax)}
            step={1}
            disabled={disabled}
            aria-label="Track progress"
            style={{ '--progress': `${progress}%` } as React.CSSProperties}
            onChange={(e) => onSeek(Number(e.target.value))}
          />
        </div>
        <span className="time-readout" id="totalTime">
          {formatTime(duration)}
        </span>
      </div>
    );
  }
);
