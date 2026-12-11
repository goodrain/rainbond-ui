const DESKTOP_MIN_VIEWPORT_WIDTH = 960;
const DESKTOP_MIN_VIEWPORT_HEIGHT = 640;
const DESKTOP_SIDEBAR_COMPACT_BREAKPOINT = 1180;

const DESKTOP_LAYOUT_BREAKPOINTS = {
  minWidth: DESKTOP_MIN_VIEWPORT_WIDTH,
  minHeight: DESKTOP_MIN_VIEWPORT_HEIGHT,
  compact: 1024,
  sidebarCollapse: DESKTOP_SIDEBAR_COMPACT_BREAKPOINT,
  standard: 1280,
  wide: 1600
};

function getDesktopLayoutTier(viewportWidth) {
  if (typeof viewportWidth !== 'number' || Number.isNaN(viewportWidth)) {
    return 'standard';
  }
  const effectiveWidth = Math.max(viewportWidth, DESKTOP_MIN_VIEWPORT_WIDTH);
  if (effectiveWidth >= DESKTOP_LAYOUT_BREAKPOINTS.wide) {
    return 'wide';
  }
  if (effectiveWidth >= DESKTOP_LAYOUT_BREAKPOINTS.standard) {
    return 'standard';
  }
  if (effectiveWidth >= DESKTOP_LAYOUT_BREAKPOINTS.compact) {
    return 'split';
  }
  return 'compact';
}

function getResponsiveSidebarCollapsed({ viewportWidth, savedCollapsed } = {}) {
  if (typeof viewportWidth === 'number' && viewportWidth < DESKTOP_SIDEBAR_COMPACT_BREAKPOINT) {
    return true;
  }
  return savedCollapsed === 'true' || savedCollapsed === true;
}

function subscribeResponsiveSidebar(onChange, win = typeof window !== 'undefined' ? window : null) {
  if (!win || typeof onChange !== 'function') {
    return () => {};
  }

  const readSaved = () => {
    try {
      return win.localStorage ? win.localStorage.getItem('collapsed') : null;
    } catch (e) {
      return null;
    }
  };

  const initialWidth = typeof win.innerWidth === 'number' ? win.innerWidth : DESKTOP_SIDEBAR_COMPACT_BREAKPOINT;
  let lastCompact = initialWidth < DESKTOP_SIDEBAR_COMPACT_BREAKPOINT;

  onChange(
    getResponsiveSidebarCollapsed({
      viewportWidth: initialWidth,
      savedCollapsed: readSaved()
    })
  );

  const handleTransition = isCompact => {
    if (isCompact === lastCompact) {
      return;
    }
    lastCompact = isCompact;
    if (isCompact) {
      onChange(true);
    } else {
      onChange(readSaved() === 'true');
    }
  };

  if (typeof win.matchMedia === 'function') {
    const query = `(max-width: ${DESKTOP_SIDEBAR_COMPACT_BREAKPOINT - 1}px)`;
    const mql = win.matchMedia(query);
    const onMediaChange = event => handleTransition(Boolean(event.matches));
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onMediaChange);
      return () => mql.removeEventListener('change', onMediaChange);
    }
    if (typeof mql.addListener === 'function') {
      mql.addListener(onMediaChange);
      return () => mql.removeListener(onMediaChange);
    }
  }

  const onResize = () => {
    if (typeof win.innerWidth === 'number') {
      handleTransition(win.innerWidth < DESKTOP_SIDEBAR_COMPACT_BREAKPOINT);
    }
  };

  if (typeof win.addEventListener === 'function') {
    win.addEventListener('resize', onResize);
    return () => win.removeEventListener('resize', onResize);
  }

  return () => {};
}

module.exports = {
  DESKTOP_MIN_VIEWPORT_WIDTH,
  DESKTOP_MIN_VIEWPORT_HEIGHT,
  DESKTOP_SIDEBAR_COMPACT_BREAKPOINT,
  DESKTOP_LAYOUT_BREAKPOINTS,
  getDesktopLayoutTier,
  getResponsiveSidebarCollapsed,
  subscribeResponsiveSidebar
};
