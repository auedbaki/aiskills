import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inCategory, type Category } from './category.ts'

const cat: Category = { id: 'spreadsheets', title: '', description: '', status: 'active', match: { keywords: ['xlsx', 'excel', 'spreadsheet'] } }
const s = (name: string, description: string) => ({ id: name, name, description })

test('whole words only', () => {
  assert.equal(inCategory(cat, s('code-review-excellence', 'Pursue excellence in reviews')), false)
  assert.equal(inCategory(cat, s('xlsx', 'Create and edit .xlsx files')), true)
  assert.equal(inCategory(cat, s('sheets', 'Work with Excel workbooks')), true)
})
