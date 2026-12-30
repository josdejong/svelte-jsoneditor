import { beforeEach, afterEach, test, describe, expect, vi } from 'vitest'
import '@testing-library/jest-dom'
import JSONEditor from './JSONEditor.svelte'
import { type Content, Mode } from '$lib/types.js'
import { flushSync, mount, unmount } from 'svelte'
import { getByText } from '@testing-library/svelte'
import { createKeySelection } from '$lib/logic/selection.js'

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

  function renderObject(length: number) {
    const target = document.createElement('div')
    const json = Object.fromEntries(Array.from({ length }, (_, i) => ['key' + i, i]))
    const editor = mount(JSONEditor, { target, props: { mode: Mode.tree, content: { json } } })
    flushSync()
    return { target, editor, json }
  }

  test('render a large object in sections without changing its content', async () => {
    const { target, editor, json } = renderObject(105)

    try {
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
    const { target, editor } = renderObject(100)

    try {
      expect(target.querySelector('.jse-expand-items')).toBeNull()
      editor.patch([{ op: 'copy', from: '/key99', path: '/copy' }])
      expect(getByText(target, 'copy', { selector: '.jse-key' })).toBeDefined()
    } finally {
      await unmount(editor)
    }
  })

  test('reveal a property selected by a move or replacement', async () => {
    const { target, editor } = renderObject(305)

    try {
      editor.patch([{ op: 'move', from: '/key0', path: '/moved' }])
      expect(getByText(target, 'moved', { selector: '.jse-key' })).toBeDefined()
      editor.patch([{ op: 'replace', path: '/key150', value: 'new' }])
      expect(getByText(target, 'key150', { selector: '.jse-key' })).toBeDefined()
    } finally {
      await unmount(editor)
    }
  })

  test('keep a selected property visible when a removal shifts it into a gap', async () => {
    const { target, editor } = renderObject(305)

    try {
      editor.select(createKeySelection(['key300']))
      expect(getByText(target, 'key300', { selector: '.jse-key' })).toBeDefined()
      editor.patch([{ op: 'remove', path: '/key0' }])
      expect(getByText(target, 'key300', { selector: '.jse-key' })).toBeDefined()
    } finally {
      await unmount(editor)
    }
  })

  test('reveal the insertion point when deleting the first key after a gap', async () => {
    const { target, editor } = renderObject(205)

    try {
      editor.select(createKeySelection(['key200']))
      expect(target.querySelectorAll('.jse-key')).toHaveLength(105)
      target
        .querySelector('.jse-tree-mode')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }))
      flushSync()

      expect(editor.get()).not.toHaveProperty('json.key200')
      expect(getByText(target, 'key199', { selector: '.jse-key' })).toBeDefined()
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
