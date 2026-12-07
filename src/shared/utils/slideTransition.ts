import { flushSync } from 'react-dom'

type SlideDirection = 'forward' | 'back'

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => unknown
}

export function setSlideDirection(direction: SlideDirection) {
  document.documentElement.dataset.slideDirection = direction
}

export function startSlideTransition(update: () => void, direction: SlideDirection) {
  setSlideDirection(direction)
  const startViewTransition = (document as ViewTransitionDocument).startViewTransition

  if (!startViewTransition) {
    update()
    return
  }

  startViewTransition.call(document, () => flushSync(update))
}
