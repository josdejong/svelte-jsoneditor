import { test, describe } from 'vitest'
import assert from 'assert'
import { cloneDeep } from 'lodash-es'
import { LosslessNumber, parse, stringify } from 'lossless-json'
import type { QueryLanguageOptions } from '$lib/types'
import { jsonQueryLanguage } from '$lib/plugins/query/jsonQueryLanguage'

const LosslessJSON = { parse, stringify }

const { createQuery, executeQuery } = jsonQueryLanguage

const user1 = { _id: '1', user: { name: 'Stuart', age: 6, registered: true } }
const user3 = { _id: '3', user: { name: 'Kevin', age: 8, registered: false } }
const user2 = { _id: '2', user: { name: 'Bob', age: 7, registered: true, extra: true } }

const users = [user1, user3, user2]
const originalUsers = cloneDeep([user1, user3, user2])

describe('jsonQueryLanguage', () => {
  describe('createQuery and executeQuery', () => {
    test('should create a and execute an empty query', () => {
      const query = createQuery(users, {})
      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(query, '')
      assert.deepStrictEqual(result, users)
      assert.deepStrictEqual(users, originalUsers) // must not touch the original users
    })

    test('should create and execute a filter query for a nested property', () => {
      const query = createQuery(users, {
        filter: {
          path: ['user', 'name'],
          relation: '==',
          value: 'Bob'
        }
      })
      assert.deepStrictEqual(query, 'filter(.user.name == "Bob")')

      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(result, [user2])
      assert.deepStrictEqual(users, originalUsers) // must not touch the original data
    })

    test('should create and execute a filter query for a property with special characters in the name', () => {
      const data = users.map((item) => ({ 'user name"': item.user.name }))
      const originalData = cloneDeep(data)

      const query = createQuery(data, {
        filter: {
          path: ['user name"'],
          relation: '==',
          value: 'Bob'
        }
      })
      assert.deepStrictEqual(query, 'filter(."user name\\"" == "Bob")')

      const result = executeQuery(data, query, JSON)
      assert.deepStrictEqual(result, [{ 'user name"': 'Bob' }])
      assert.deepStrictEqual(data, originalData) // must not touch the original data
    })

    test('should create and execute a filter query for the whole array item', () => {
      const data = [2, 3, 1]
      const originalData = cloneDeep(data)
      const query = createQuery(data, {
        filter: {
          path: [],
          relation: '==',
          value: '1'
        }
      })
      assert.deepStrictEqual(query, 'filter(get() == 1)')

      const result = executeQuery(data, query, JSON)
      assert.deepStrictEqual(result, [1])
      assert.deepStrictEqual(data, originalData) // must not touch the original data
    })

    test('should create and execute a filter with booleans', () => {
      const query = createQuery(users, {
        filter: {
          path: ['user', 'registered'],
          relation: '==',
          value: 'true'
        }
      })
      assert.deepStrictEqual(query, 'filter(.user.registered == true)')

      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(result, [user1, user2])
      assert.deepStrictEqual(users, originalUsers) // must not touch the original users
    })

    test.each([
      { value: '90210', other: '10001' },
      { value: '02134', other: '2134' },
      { value: '1.0', other: '1' },
      { value: 'true', other: 'false' }
    ])('should filter a text field on a value like $value', ({ value, other }) => {
      const data = [{ field: null }, {}, { field: value }, { field: other }]

      const equal = createQuery(data, { filter: { path: ['field'], relation: '==', value } })
      assert.deepStrictEqual(equal, `filter(.field == "${value}")`)
      assert.deepStrictEqual(executeQuery(data, equal, JSON), [data[2]])

      const notEqual = createQuery(data, { filter: { path: ['field'], relation: '!=', value } })
      assert.deepStrictEqual(notEqual, `filter(.field != "${value}")`)
      assert.deepStrictEqual(executeQuery(data, notEqual, JSON), [data[0], data[1], data[3]])
    })

    test('should filter a nested text field on a numeric value', () => {
      const query = createQuery([{ user: null }, { user: { zip: '90210' } }], {
        filter: { path: ['user', 'zip'], relation: '==', value: '90210' }
      })
      assert.deepStrictEqual(query, 'filter(.user.zip == "90210")')
    })

    test('should filter data containing a key named constructor', () => {
      const queryOptions: QueryLanguageOptions = {
        filter: { path: ['zip'], relation: '==', value: '90210' }
      }
      const text = JSON.parse('[{ "constructor": null, "zip": "90210" }, { "constructor": "a" }]')
      const mixed = JSON.parse('[{ "constructor": "a", "zip": 90210 }, { "zip": "90210" }]')

      assert.deepStrictEqual(createQuery(text, queryOptions), 'filter(.zip == "90210")')
      assert.deepStrictEqual(createQuery(mixed, queryOptions), 'filter(.zip == 90210)')
    })

    test.each([
      { name: 'a field with numbers and text', data: ['N/A', 5], relation: '==', value: '5' },
      {
        name: 'a LosslessNumber',
        data: ['N/A', new LosslessNumber('5')],
        relation: '==',
        value: '5'
      },
      { name: 'a field without values', data: [null, null], relation: '==', value: '5' },
      { name: 'null', data: ['null', 'a'], relation: '==', value: 'null' },
      { name: 'an ordering relation', data: ['100', '30'], relation: '>', value: '20' },
      { name: 'data that is not an array', data: {}, relation: '==', value: '5' }
    ] as const)('should not turn the filter value into text for $name', (item) => {
      const { data, relation, value } = item
      const query = createQuery(data, { filter: { path: [], relation, value } })
      assert.deepStrictEqual(query, `filter(get() ${relation} ${value})`)
    })

    test('should create and execute a filter with null', () => {
      const query = 'filter(exists(.user.extra))'

      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(result, [user2])
      assert.deepStrictEqual(users, originalUsers) // must not touch the original users
    })

    test('should create and execute a sort query in ascending direction', () => {
      const query = createQuery(users, {
        sort: {
          path: ['user', 'age'],
          direction: 'asc'
        }
      })
      assert.deepStrictEqual(query, 'sort(.user.age, "asc")')

      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(result, [user1, user2, user3])
      assert.deepStrictEqual(users, originalUsers) // must not touch the original users
    })

    test('should create and execute a sort query in descending direction', () => {
      const query = createQuery(users, {
        sort: {
          path: ['user', 'age'],
          direction: 'desc'
        }
      })

      assert.deepStrictEqual(query, 'sort(.user.age, "desc")')

      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(result, [user3, user2, user1])
      assert.deepStrictEqual(users, originalUsers) // must not touch the original users
    })

    test('should create and execute a project query for a single property', () => {
      const query = createQuery(users, {
        projection: {
          paths: [['user', 'name']]
        }
      })

      assert.deepStrictEqual(query, 'map(.user.name)')

      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(result, ['Stuart', 'Kevin', 'Bob'])
      assert.deepStrictEqual(users, originalUsers) // must not touch the original users
    })

    test('should create and execute a project query for a multiple properties', () => {
      const query = createQuery(users, {
        projection: {
          paths: [['user', 'name'], ['_id']]
        }
      })

      assert.deepStrictEqual(query, 'pick(.user.name, ._id)')

      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(result, [
        { name: 'Stuart', _id: '1' },
        { name: 'Kevin', _id: '3' },
        { name: 'Bob', _id: '2' }
      ])
      assert.deepStrictEqual(users, originalUsers) // must not touch the original users
    })

    test('should create and execute a query with filter, sort and project', () => {
      const query = createQuery(users, {
        filter: {
          path: ['user', 'age'],
          relation: '<=',
          value: '7'
        },
        sort: {
          path: ['user', 'name'],
          direction: 'asc'
        },
        projection: {
          paths: [['user', 'name']]
        }
      })

      assert.deepStrictEqual(
        query,
        'filter(.user.age <= 7)\n  | sort(.user.name, "asc")\n  | map(.user.name)'
      )

      const result = executeQuery(users, query, JSON)
      assert.deepStrictEqual(result, ['Bob', 'Stuart'])
      assert.deepStrictEqual(users, originalUsers) // must not touch the original users
    })

    test('should convert alternative parsers into regular JSON', () => {
      const data = [new LosslessNumber('4'), new LosslessNumber('7'), new LosslessNumber('5')]
      const query = createQuery(data, {
        sort: {
          path: [],
          direction: 'asc'
        }
      })

      const result = executeQuery(data, query, LosslessJSON)
      assert.deepStrictEqual(result, [4, 5, 7])
    })

    test('should throw an exception the query is not valid', () => {
      assert.throws(() => {
        const data = {}
        const query = 'filter('
        executeQuery(data, query, JSON)
      }, /SyntaxError: Value expected \(pos: 7\)/)
    })

    test('should throw an exception when trying to use a non existing function', () => {
      assert.throws(() => {
        const data = {}
        const query = 'foo(.bar)'
        executeQuery(data, query, JSON)
      }, /TypeError: Unknown function 'foo'/)
    })
  })
})
