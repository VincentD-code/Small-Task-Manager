import '@testing-library/jest-dom/vitest'

// jsdom has no canvas. Its default getContext logs "Not implemented" for
// every call; the app already treats a null context as "no canvas", so
// answer null quietly and keep test output readable.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
