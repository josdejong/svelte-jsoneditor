import { beforeEach, afterEach, test, describe, expect, vi } from 'vitest'
import '@testing-library/jest-dom'
import JSONEditor from './JSONEditor.svelte'
import { type Content, Mode } from '$lib/types.js'
import { flushSync, mount } from 'svelte'
import { getByText } from '@testing-library/svelte'
import { transformModalStates } from './modals/transformModalStates.js'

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

  test('should use the data when restoring the filter of the transform modal', () => {
    HTMLDialogElement.prototype.showModal = vi.fn() // not implemented by jsdom

    const target = document.createElement('div')
    const editor = mount(JSONEditor, {
      target,
      props: {
        content: { json: [{ zip: '90210' }] }
      }
    })

    flushSync() // wait until the editor is rendered

    transformModalStates['test:'] = {
      queryLanguageId: 'jsonquery',
      queryOptions: {
        filter: { path: ['zip'], relation: '==', value: '90210' },
        sort: { direction: 'asc' }
      },
      query: '',
      isManual: false
    }
    editor.transform({ id: 'test' })

    const query = target.querySelector<HTMLTextAreaElement>('textarea.jse-query')
    expect(query?.value).toEqual('filter(.zip == "90210")')
  })
})
