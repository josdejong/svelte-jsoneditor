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

  test('keep the context menu open for events inside a shadow root', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    const target = host.attachShadow({ mode: 'open' })
    const editor = mount(JSONEditor, { target, props: { mode: Mode.tree, content } })

    try {
      flushSync()
      target
        .querySelector('.jse-value')!
        .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
      flushSync()

      const menu = target.querySelector('.jse-absolute-popup')!
      for (const type of ['wheel', 'mousedown']) {
        menu
          .querySelector('button')!
          .dispatchEvent(new MouseEvent(type, { bubbles: true, composed: true }))
        flushSync()
        expect(target.contains(menu)).toBe(true)
      }

      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
      flushSync()
      expect(target.contains(menu)).toBe(false)
    } finally {
      await unmount(editor)
      host.remove()
    }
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
