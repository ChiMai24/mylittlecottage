// Graphics presets. "low" is the default on phones and small screens and
// turns down grass density, shadows and post-processing.

export type QualityLevel = 'high' | 'low'

export type QualitySettings = {
  level: QualityLevel
  grassTufts: number
  flowers: number
  clouds: number
  shadows: boolean
  postFX: boolean
  dpr: [number, number]
}

export const QUALITY: Record<QualityLevel, QualitySettings> = {
  high: { level: 'high', grassTufts: 38000, flowers: 9000, clouds: 14, shadows: true, postFX: true, dpr: [1, 2] },
  low: { level: 'low', grassTufts: 9000, flowers: 2800, clouds: 8, shadows: false, postFX: false, dpr: [1, 1.25] },
}

const KEY = 'chi-room:quality'

export function initialQuality(): QualityLevel {
  const saved = localStorage.getItem(KEY)
  if (saved === 'high' || saved === 'low') return saved
  const small = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
  return small ? 'low' : 'high'
}

export function saveQuality(level: QualityLevel) {
  localStorage.setItem(KEY, level)
}
