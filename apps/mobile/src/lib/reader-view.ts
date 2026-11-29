// The Reader's header and how it keeps the selection in view (2026-11-29, READ-6).

// The header's title: the passage's own, else the one the Library and Home give it (its first
// line), else "Reader". `titleOf` is ocr-cleanup's titleFrom, passed in so this stays plain.
export function readerTitle(passage: { title?: string; text?: string } | null | undefined, titleOf: (text: string) => string) {
  return passage?.title?.trim() || (passage?.text ? titleOf(passage.text).trim() : '') || 'Reader'
}

// English in Reader settings, by the setting kept (prefs `english`), in the order shown.
export const ENGLISH_CHOICES = [
  { value: 'tap', label: 'On tap' },
  { value: 'all', label: 'Always' },
  { value: 'off', label: 'Off' },
] as const

// How far to scroll so the selection shows between `top` and `bottom` (window coordinates; the
// bottom is above the word sheet or sentence bar): 0 when it already does. `span` is the whole
// selected sentence (with its English); `word` the selected word's row, kept in view when the
// sentence is too tall to fit, so a long sentence moves only as far as the word needs. Positive
// scrolls the passage up.
export type Span = { top: number; bottom: number }
export function revealDelta(span: Span, view: Span, word?: Span | null): number {
  const room = view.bottom - view.top
  const target = span.bottom - span.top > room && word ? word : span
  if (target.top >= view.top && target.bottom <= view.bottom) return 0
  if (target.top < view.top || target.bottom - target.top > room) return target.top - view.top
  return target.bottom - view.bottom
}
