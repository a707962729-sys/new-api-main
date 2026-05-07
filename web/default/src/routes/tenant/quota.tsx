import { createFileRoute } from '@tanstack/react-router'
import TenantQuotaPage from './quota/-index'

export const Route = createFileRoute('/tenant/quota')({
  component: TenantQuotaPage,
})
