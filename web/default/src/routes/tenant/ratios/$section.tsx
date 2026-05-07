import { createFileRoute } from '@tanstack/react-router'
import { TenantRatios } from '@/features/tenant-ratios'

export const Route = createFileRoute('/tenant/ratios/$section')({
  component: TenantRatios,
})