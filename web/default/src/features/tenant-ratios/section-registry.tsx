/**
 * 分站倍率设置模块注册表
 */

export const TENANT_RATIOS_SECTIONS = ['base', 'models'] as const

export type TenantRatiosSection = (typeof TENANT_RATIOS_SECTIONS)[number]

export const TENANT_RATIOS_DEFAULT_SECTION: TenantRatiosSection = 'base'

export const TENANT_RATIOS_SECTION_LABELS: Record<TenantRatiosSection, string> = {
  base: '基础倍率',
  models: '模型倍率',
}