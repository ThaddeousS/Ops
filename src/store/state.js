// Shared mutable state: top-level variables that more than one module assigns.
// (ES module imports are read-only, so these live on one object instead.)
export const shared = {};
