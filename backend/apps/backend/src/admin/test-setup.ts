import { TextDecoder, TextEncoder } from "node:util"

Object.assign(globalThis, { TextDecoder, TextEncoder })
Object.assign(window, { PointerEvent: MouseEvent, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } })
HTMLElement.prototype.hasPointerCapture = () => false
HTMLElement.prototype.setPointerCapture = () => {}
HTMLElement.prototype.releasePointerCapture = () => {}
HTMLElement.prototype.scrollIntoView = () => {}
