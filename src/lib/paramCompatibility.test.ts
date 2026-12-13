import { describe, expect, it } from 'vitest'
import { DEFAULT_PARAMS } from '../types'
import { DEFAULT_SETTINGS, normalizeSettings } from './apiProfiles'
import { getOutputImageLimitForSettings, normalizeParamsForSettings } from './paramCompatibility'

describe('parameter compatibility', () => {
  it('does not attribute retired settings to new tasks when reusing a WebP task', () => {
    const saved = { ...DEFAULT_PARAMS, output_format: 'webp', quality: 'high', output_compression: 55, moderation: 'low', n: 2 } as const
    expect(normalizeParamsForSettings(saved, DEFAULT_SETTINGS)).toEqual({ ...DEFAULT_PARAMS, output_format: 'webp', n: 2 })
  })
  it('drops GIF when leaving 2.6, but keeps GIF between supported models', () => {
    const gif = { ...DEFAULT_PARAMS, output_format: 'gif', output_compression: 55 } as const
    for (const model of ['gpt-image-2.6-flare', 'gpt-image-2.6-sunburst']) {
      expect(normalizeParamsForSettings(gif, normalizeSettings({ model }))).toMatchObject({ output_format: 'gif', output_compression: null })
    }
    for (const model of ['gpt-image-2', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst']) {
      const fallback = normalizeParamsForSettings(gif, normalizeSettings({ model }))
      expect(fallback).toMatchObject({ output_format: 'png', output_compression: null })
      expect(normalizeParamsForSettings(fallback, DEFAULT_SETTINGS).output_format).toBe('png')
    }
  })
  it('limits OpenAI output count to 10', () => {
    const settings = normalizeSettings(DEFAULT_SETTINGS)

    expect(getOutputImageLimitForSettings(settings)).toBe(10)
    expect(normalizeParamsForSettings({ ...DEFAULT_PARAMS, n: 12 }, settings).n).toBe(10)
  })
})
