import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  TENANT_RATIOS_DEFAULT_SECTION,
} from '@/features/tenant-ratios/section-registry'

export const Route = createFileRoute('/tenant/ratios/')({
  beforeLoad: () => {
    throw redirect({
      to: '/tenant/ratios/$section',
      params: { section: TENANT_RATIOS_DEFAULT_SECTION },
    })
  },
})
