import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'

beforeAll(() => {
  window.eval(readFileSync('public/annotations.js', 'utf8'))
})

function highlighted(html: string, start: number, end: number, text: string) {
  const el = document.createElement('div')
  el.innerHTML = html
  window.GoWikiAnnotations!.apply(el, [{ id: 1, start_offset: start, end_offset: end, selected_text: text, color: 'yellow' }])
  const mark = el.querySelector('mark')
  return { text: mark?.textContent, parent: mark?.parentElement?.id }
}

it('keeps a highlight whose offsets are right', () => {
  expect(highlighted('<p id="a">one two</p><p id="b">two</p>', 4, 7, 'two')).toEqual({ text: 'two', parent: 'a' })
})

it('moves a highlight to the nearest match when text was added before it', () => {
  expect(highlighted('<p id="a">two</p><p>Hover to interact</p><p id="b">two</p>', 15, 18, 'two')).toEqual({ text: 'two', parent: 'b' })
})
