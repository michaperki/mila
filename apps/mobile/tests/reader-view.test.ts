import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ENGLISH_CHOICES, readerTitle, revealDelta } from '../src/lib/reader-view.ts'

const firstLine = (text: string) => text.split('\n')[0]

test('the header shows the passage title, else its first line, else Reader', () => {
  assert.equal(readerTitle({ title: 'הנסיך הקטן', text: 'x' }, firstLine), 'הנסיך הקטן')
  assert.equal(readerTitle({ title: '  ', text: 'שלום עולם\nעוד' }, firstLine), 'שלום עולם')
  assert.equal(readerTitle({ text: '' }, firstLine), 'Reader')
  assert.equal(readerTitle(null, firstLine), 'Reader')
})

test('English choices keep the saved values, labelled On tap, Always, Off', () => {
  assert.deepEqual(ENGLISH_CHOICES.map(choice => choice.value), ['tap', 'all', 'off'])
  assert.deepEqual(ENGLISH_CHOICES.map(choice => choice.label), ['On tap', 'Always', 'Off'])
})

const view = { top: 100, bottom: 500 }

test('a selection already in view does not move the passage', () => {
  assert.equal(revealDelta({ top: 200, bottom: 300 }, view), 0)
  assert.equal(revealDelta({ top: 100, bottom: 500 }, view), 0)
})

test('a sentence under the sheet moves up only as far as its last row needs', () => {
  assert.equal(revealDelta({ top: 450, bottom: 560 }, view), 60)
})

test('a sentence above the header moves down to just below it', () => {
  assert.equal(revealDelta({ top: 40, bottom: 140 }, view), -60)
})

test('a sentence taller than the room keeps the selected word in view, moving as little as it needs', () => {
  const long = { top: 50, bottom: 900 }
  assert.equal(revealDelta(long, view, { top: 300, bottom: 332 }), 0)
  assert.equal(revealDelta(long, view, { top: 520, bottom: 552 }), 52)
  assert.equal(revealDelta(long, view, { top: 60, bottom: 92 }), -40)
  // No word measured: the sentence's start goes to the top, as before.
  assert.equal(revealDelta(long, view), -50)
})
