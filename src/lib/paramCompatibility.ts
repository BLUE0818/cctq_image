import { DEFAULT_PARAMS, type AppSettings, type TaskParams } from '../types'
import { getActiveApiProfile } from './apiProfiles'
import { normalizeImageSize } from './size'

export const MAX_OPENAI_OUTPUT_IMAGES = 10

export function supportsGifOutput(model: string) {
  return model === 'gpt-image-2.6-flare' || model === 'gpt-image-2.6-sunburst'
}

export function outputFormatForModel(format: TaskParams['output_format'], model: string) {
  return format === 'gif' && !supportsGifOutput(model) ? DEFAULT_PARAMS.output_format : format
}

export function getOutputImageLimitForSettings(settings: AppSettings) {
  return MAX_OPENAI_OUTPUT_IMAGES
}

export function normalizeParamsForSettings(
  params: TaskParams,
  settings: AppSettings,
  options: { hasInputImages?: boolean } = {},
): TaskParams {
  const activeProfile = getActiveApiProfile(settings)
  const outputImageLimit = getOutputImageLimitForSettings(settings)
  return {
    // 复用旧任务时，已移除的选项不能带入新任务记录。
    ...DEFAULT_PARAMS,
    output_format: outputFormatForModel(params.output_format, activeProfile.model),
    size: normalizeImageSize(params.size) || DEFAULT_PARAMS.size,
    n: Math.min(outputImageLimit, Math.max(1, params.n || DEFAULT_PARAMS.n)),
  }
}

export function getChangedParams(current: TaskParams, next: TaskParams): Partial<TaskParams> {
  const patch: Partial<TaskParams> = {}
  for (const key of Object.keys(next) as Array<keyof TaskParams>) {
    if (current[key] !== next[key]) {
      ;(patch as Record<keyof TaskParams, TaskParams[keyof TaskParams]>)[key] = next[key]
    }
  }
  return patch
}
