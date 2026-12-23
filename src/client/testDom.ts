import { JSDOM } from 'jsdom'
import { afterEach } from 'node:test'

const { window } = new JSDOM('', { url: 'http://localhost' })
Object.assign(globalThis, {
  window,
  Event: window.Event,
  document: window.document,
  FormData: window.FormData,
})
// jsdom lacks modal methods. React unmounts the dialog on close.
window.HTMLDialogElement.prototype.showModal = () =>
  document.querySelector('dialog')?.setAttribute('open', '')
window.HTMLDialogElement.prototype.close = () => {}

// React DOM detects input event support at import time.
const TESTING = await import('@testing-library/react/pure')
export const { render, screen, waitFor, within } = TESTING
afterEach(TESTING.cleanup)

export const enter = (input: HTMLElement, value: string) =>
  TESTING.fireEvent.change(input, { target: { value } })
export const click = (name: string) => TESTING.fireEvent.click(screen.getByRole('button', { name }))
