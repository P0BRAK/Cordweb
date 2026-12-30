import { useEffect, useState } from 'react';

interface OrientationState {
  isLandscape: boolean;
  isCompactLandscape: boolean;
}

function readOrientation(): OrientationState {
  if (typeof window === 'undefined') {
    return { isLandscape: false, isCompactLandscape: false };
  }
  const mediaLandscape = window.matchMedia?.('(orientation: landscape)').matches ?? false;
  const dimensionLandscape =
    window.innerWidth > window.innerHeight && window.innerWidth >= 560;
  const isLandscape = mediaLandscape && dimensionLandscape;
  const isCompactLandscape = isLandscape && window.innerHeight <= 540;
  return { isLandscape, isCompactLandscape };
}

export function useOrientation(): OrientationState {
  const [state, setState] = useState<OrientationState>(readOrientation);

  useEffect(() => {
    const update = () => setState(readOrientation());
    const media = window.matchMedia('(orientation: landscape)');

    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    media.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      media.removeEventListener?.('change', update);
    };
  }, []);

  return state;
}
