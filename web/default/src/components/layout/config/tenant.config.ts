import { type TFunction } from 'i18next'
import {
  Building2,
  Users,
  Settings,
  CreditCard,
  Activity,
  LogOut,
} from 'lucide-react'
import type { NavItem } from '../types'

/**
 * 分站管理工作区 ID
 */
export const WORKSPACE_TENANT_ID = 'tenant'

/**
 * 分站管理导航组配置
 * 包含站长端和平台管理员端两套菜单
 */
export function getTenantNavGroups(t: TFunction): import('../types').NavGroup[] {
  return [
    {
      id: 'tenant-dashboard',
      title: t('概览'),
      items: [
        {
          title: t('分站概览'),
          url: '/tenant/dashboard',
          icon: Activity,
        },
      ],
    },
    {
      id: 'tenant-users',
      title: t('用户管理'),
      items: [
        {
          title: t('分站用户'),
          url: '/tenant/users',
          icon: Users,
        },
      ],
    },
    {
      id: 'tenant-quota',
      title: t('额度管理'),
      items: [
        {
          title: t('额度分配'),
          url: '/tenant/quota',
          icon: CreditCard,
        },
      ],
    },
    {
      id: 'tenant-settings',
      title: t('分站设置'),
      items: [
        {
          title: t('站点配置'),
          url: '/tenant/settings',
          icon: Building2,
        },
        {
          title: t('自定义倍率'),
          url: '/tenant/ratios',
          icon: Settings,
        },
      ],
    },
  ]
}

/**
 * 获取站点所有者（站长）导航项
 */
export function getStationOwnerNavItems(t: TFunction): NavItem[] {
  return [
    {
      title: t('分站概览'),
      url: '/tenant/dashboard',
      icon: Activity,
    },
    {
      title: t('分站用户'),
      url: '/tenant/users',
      icon: Users,
    },
    {
      title: t('额度管理'),
      url: '/tenant/quota',
      icon: CreditCard,
    },
    {
      title: t('站点配置'),
      url: '/tenant/settings',
      icon: Building2,
    },
  ]
}