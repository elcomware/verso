import {families} from '../projects/model.ts'
import type {Campaign} from '../catalog/Campaigns.ts'

export type Series = Omit<Campaign, 'colors' | 'markers'> & { kind: [string, string] }
const pair = (v: unknown) =>
  Array.isArray(v) && v.length === 2 && v.every(s => typeof s === 'string' && s.trim() && s.length <= 350)

export function validSeries(value: unknown): value is Series[] {
  const fields = ['kind', 'label', 'title', 'lead', 'subject', 'close', 'body', 'action']
  return Array.isArray(value) && value.length > 0 && value.length <= 20 && value.every(item =>
    item && typeof item === 'object' &&
    Object.keys(item).every(k => [...fields, 'layout', 'styles', 'steps'].includes(k)) &&
    ['plan', 'reflection'].includes(item.layout) && Array.isArray(item.styles) &&
    item.styles.length === 2 && item.styles.every((s: number) => Number.isInteger(s) && s >= 0 && s < families.length) &&
    Array.isArray(item.steps) && item.steps.length === 3 && item.steps.every(pair) &&
    fields.every(k => pair(item[k])) && item.kind.every((s: string) => s.length <= 60))
}
