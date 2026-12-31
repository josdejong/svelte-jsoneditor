import { jsonquery, type JSONQuery, parse, stringify } from '@jsonquerylang/jsonquery'
import { parseString } from '$lib/utils/stringUtils.js'
import type { JSONParser, QueryLanguage, QueryLanguageOptions } from '$lib/types.js'
import type { JSONPath } from 'immutable-json-patch'
import { isEqualParser } from '$lib/utils/jsonUtils'

const description = `
<p>
  Enter a <a href="https://jsonquerylang.org" target="_blank" 
  rel="noopener noreferrer">JSON Query</a> function to filter, sort, or transform the data.
  You can use functions like <code>get</code>, <code>filter</code>,
  <code>sort</code>, <code>pick</code>, <code>groupBy</code>, <code>uniq</code>, etcetera. 
  Example query: <code>filter(.age >= 18)</code>
</p>
`

export const jsonQueryLanguage: QueryLanguage = {
  id: 'jsonquery',
  name: 'JSONQuery',
  description,
  createQuery,
  executeQuery
}

function createQuery(json: unknown, queryOptions: QueryLanguageOptions): string {
  const { filter, sort, projection } = queryOptions
  const queryFunctions: JSONQuery[] = []

  if (filter && filter.path && filter.relation && filter.value) {
    queryFunctions.push([
      'filter',
      [
        getOperatorName(filter.relation),
        getter(filter.path),
        parseFilterValue(json, filter.path, filter.relation, filter.value) as JSONQuery
      ]
    ])
  }

  if (sort && sort.path && sort.direction) {
    queryFunctions.push(['sort', getter(sort.path), sort.direction === 'desc' ? 'desc' : 'asc'])
  }

  if (projection && projection.paths) {
    if (projection.paths.length > 1) {
      queryFunctions.push(['pick', ...projection.paths.map(getter)])
    } else {
      queryFunctions.push(['map', getter(projection.paths[0])])
    }
  }

  return stringify(['pipe', ...queryFunctions])
}

/**
 * JSONQuery compares strictly, so "90210" (text) is not equal to 90210 (a number).
 * Therefore, keep a number or boolean as text when the field only contains text.
 *
 * This is not done for relations like > and <, since comparing numbers as text
 * gives wrong results: "100" comes before "20".
 */
function parseFilterValue(json: unknown, path: JSONPath, relation: string, value: string): unknown {
  const parsedValue = parseString(value)
  const isNumberOrBoolean = typeof parsedValue === 'number' || typeof parsedValue === 'boolean'
  const isEquality = relation === '==' || relation === '!='

  return isNumberOrBoolean && isEquality && containsOnlyText(json, path) ? value : parsedValue
}

/**
 * Test whether all values of a field are text, ignoring items where the field is missing or null
 */
function containsOnlyText(json: unknown, path: JSONPath): boolean {
  if (!Array.isArray(json)) {
    return false
  }

  let hasText = false
  for (const item of json) {
    // read the field like JSONQuery does: getIn doesn't support data with a key named "constructor"
    const value = path.reduce<unknown>((obj, key) => (obj as Record<string, unknown>)?.[key], item)

    if (typeof value === 'string') {
      hasText = true
    } else if (value !== null && value !== undefined) {
      return false
    }
  }

  return hasText
}

function getter(path: JSONPath): ['get', ...path: JSONPath] {
  return ['get', ...path]
}

function executeQuery(json: unknown, query: string, parser: JSONParser): unknown {
  function stringifyAndParse(json: unknown) {
    const text = parser.stringify(json)
    return text !== undefined ? JSON.parse(text) : undefined
  }

  const preprocessedJson = isEqualParser(parser, JSON) ? json : stringifyAndParse(json)

  return query.trim() !== '' ? jsonquery(preprocessedJson, query) : preprocessedJson
}

function getOperatorName(operator: string): string {
  // a trick to get the name of the operator by parsing the operator in a temporary query
  return (parse(`1 ${operator} 1`) as [string, number, number])[0]
}
