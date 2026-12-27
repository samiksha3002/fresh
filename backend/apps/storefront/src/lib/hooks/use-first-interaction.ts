import { useEffect } from "react"

const EVENTS = ["pointerdown", "pointermove", "touchstart", "keydown", "scroll"]

// Runs once, at the visitor's first touch, scroll, mouse move or key press.
export const useFirstInteraction = (run: () => void) => {
  useEffect(() => {
    const stop = () =>
      EVENTS.forEach((name) => window.removeEventListener(name, once))
    const once = () => {
      stop()
      run()
    }
    EVENTS.forEach((name) =>
      window.addEventListener(name, once, { passive: true })
    )
    return stop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
