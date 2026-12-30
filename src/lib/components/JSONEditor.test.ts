import { beforeEach, afterEach, test, describe, expect, vi } from 'vitest'
import '@testing-library/jest-dom'
import JSONEditor from './JSONEditor.svelte'
import { type Content, Mode } from '$lib/types.js'
import { flushSync, mount, unmount } from 'svelte'
import { getByText } from '@testing-library/svelte'

describe('JSONEditor', () => {
  const content: Content = {
    json: [{ id: 1 }, { id: 2, name: 'Joe' }, { id: 3 }]
  }

  beforeEach(() => {
    const ResizeObserverMock = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }

    vi.stubGlobal('ResizeObserver', ResizeObserverMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('render tree mode', () => {
    const target = document.createElement('div')

    mount(JSONEditor, {
      target,
      props: {
        mode: Mode.tree,
        content
      }
    })

    const main = target.getElementsByClassName('jse-main')[0]
    expect(main.children[0]).toHaveClass('jse-tree-mode')
    expect(getByText(target, 'Joe')).toHaveClass('jse-value', 'jse-string')
    expect(target).toMatchSnapshot()
  })

  test('render text mode', async () => {
    const target = document.createElement('div')

    mount(JSONEditor, {
      target,
      props: {
        mode: Mode.text,
        content
      }
    })

    flushSync() // wait until CodeMirror is rendered during onMount

    const main = target.getElementsByClassName('jse-main')[0]
    expect(main.children[0]).toHaveClass('jse-text-mode')
    expect(getByText(target, '"Joe"').parentNode).toHaveClass('cm-line')
    expect(target).toMatchSnapshot()
  })

  test('render a custom aria-label in all modes', () => {
    const ariaLabel = 'Custom label'

    const labelOf = (mode: Mode, selector: string): string | null | undefined => {
      const target = document.createElement('div')

      mount(JSONEditor, {
        target,
        props: { mode, content, ariaLabel }
      })

      flushSync() // wait until CodeMirror is rendered during onMount

      return target.querySelector(selector)?.getAttribute('aria-label')
    }

    expect(labelOf(Mode.tree, '[role="tree"]')).toBe(ariaLabel)
    expect(labelOf(Mode.table, '[role="table"]')).toBe(ariaLabel)
    expect(labelOf(Mode.text, '.cm-content')).toBe(ariaLabel)
  })

  test('render a large object in sections without changing its content', async () => {
    const target = document.createElement('div')
    const json = Object.fromEntries(Array.from({ length: 105 }, (_, i) => ['key' + i, i]))
    const editor = mount(JSONEditor, { target, props: { mode: Mode.tree, content: { json } } })

    try {
      flushSync()
      expect(target.querySelectorAll('.jse-key')).toHaveLength(100)
      target.querySelector<HTMLButtonElement>('.jse-expand-items')!.click()
      flushSync()
      expect(target.querySelectorAll('.jse-key')).toHaveLength(105)
      expect(target.querySelector('.jse-expand-items')).toBeNull()
      expect(editor.get()).toEqual({ json })
    } finally {
      await unmount(editor)
    }
  })

  test('keep a new property visible at the section boundary', async () => {
    const target = document.createElement('div')
    const json = Object.fromEntries(Array.from({ length: 100 }, (_, i) => ['key' + i, i]))
    const editor = mount(JSONEditor, { target, props: { mode: Mode.tree, content: { json } } })

    try {
      flushSync()
      expect(target.querySelector('.jse-expand-items')).toBeNull()
      editor.patch([{ op: 'copy', from: '/key99', path: '/copy' }])
      expect(getByText(target, 'copy', { selector: '.jse-key' })).toBeDefined()
    } finally {
      await unmount(editor)
    }
  })

  test('render table mode', () => {
    const target = document.createElement('div')

    mount(JSONEditor, {
      target,
      props: {
        mode: Mode.table,
        content
      }
    })

    const main = target.getElementsByClassName('jse-main')[0]
    expect(main.children[0]).toHaveClass('jse-table-mode')
    expect(getByText(target, 'Joe')).toHaveClass('jse-value', 'jse-string')
    expect(target).toMatchSnapshot()
  })
})
