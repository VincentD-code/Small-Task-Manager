import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// Some screens load their code when opened; on a busy computer that takes
// longer than the usual second. Waiting ends as soon as they are there.
configure({ asyncUtilTimeout: 5000 })

// jsdom has no canvas. Its default getContext logs "Not implemented" for
// every call; the app already treats a null context as "no canvas", so
// answer null quietly and keep test output readable.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
