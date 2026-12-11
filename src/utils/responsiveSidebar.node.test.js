const assert = require('assert');
const {
  DESKTOP_MIN_VIEWPORT_WIDTH,
  DESKTOP_MIN_VIEWPORT_HEIGHT,
  DESKTOP_SIDEBAR_COMPACT_BREAKPOINT,
  DESKTOP_LAYOUT_BREAKPOINTS,
  getDesktopLayoutTier,
  getResponsiveSidebarCollapsed,
  subscribeResponsiveSidebar
} = require('./responsiveSidebar');

assert.strictEqual(DESKTOP_MIN_VIEWPORT_WIDTH, 960);
assert.strictEqual(DESKTOP_MIN_VIEWPORT_HEIGHT, 640);
assert.strictEqual(DESKTOP_SIDEBAR_COMPACT_BREAKPOINT, 1180);
assert.strictEqual(DESKTOP_LAYOUT_BREAKPOINTS.wide, 1600);
assert.strictEqual(DESKTOP_LAYOUT_BREAKPOINTS.standard, 1280);
assert.strictEqual(DESKTOP_LAYOUT_BREAKPOINTS.compact, 1024);

// Desktop layout tiers across distinct resolutions (and clamped below 960 floor)
assert.strictEqual(getDesktopLayoutTier(1920), 'wide');
assert.strictEqual(getDesktopLayoutTier(1600), 'wide');
assert.strictEqual(getDesktopLayoutTier(1440), 'standard');
assert.strictEqual(getDesktopLayoutTier(1280), 'standard');
assert.strictEqual(getDesktopLayoutTier(1120), 'split');
assert.strictEqual(getDesktopLayoutTier(1024), 'split');
assert.strictEqual(getDesktopLayoutTier(960), 'compact');
assert.strictEqual(getDesktopLayoutTier(720), 'compact');

// Narrow desktop windows always collapse regardless of wide saved preference
assert.strictEqual(
  getResponsiveSidebarCollapsed({ viewportWidth: 1024, savedCollapsed: 'false' }),
  true
);
assert.strictEqual(
  getResponsiveSidebarCollapsed({ viewportWidth: 1179, savedCollapsed: null }),
  true
);

// Standard/wide desktop windows honor saved preference (default expanded)
assert.strictEqual(
  getResponsiveSidebarCollapsed({ viewportWidth: 1180, savedCollapsed: null }),
  false
);
assert.strictEqual(
  getResponsiveSidebarCollapsed({ viewportWidth: 1440, savedCollapsed: 'false' }),
  false
);
assert.strictEqual(
  getResponsiveSidebarCollapsed({ viewportWidth: 1440, savedCollapsed: 'true' }),
  true
);

// Subscribe transitions cleanly across breakpoint without clobbering saved preference
let mediaListener = null;
const events = [];
const fakeWin = {
  innerWidth: 1440,
  localStorage: {
    getItem: () => 'false'
  },
  matchMedia: () => ({
    matches: false,
    addEventListener: (_type, cb) => {
      mediaListener = cb;
    },
    removeEventListener: (_type, cb) => {
      if (mediaListener === cb) {
        mediaListener = null;
      }
    }
  })
};

const unsubscribe = subscribeResponsiveSidebar(val => events.push(val), fakeWin);
assert.deepStrictEqual(events, [false]);

mediaListener({ matches: true });
assert.deepStrictEqual(events, [false, true]);

// Redundant event in same state does not fire again
mediaListener({ matches: true });
assert.deepStrictEqual(events, [false, true]);

// Returning to wide desktop restores saved preference ('false')
mediaListener({ matches: false });
assert.deepStrictEqual(events, [false, true, false]);

unsubscribe();
assert.strictEqual(mediaListener, null);

console.log('responsive sidebar tests passed');
