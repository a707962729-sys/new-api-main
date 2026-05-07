import { createFileRoute } from '@tanstack/react-router'
import TenantDashboardPage from './dashboard/-index'

export const Route = createFileRoute('/tenant/dashboard')({
  component: TenantDashboardPage,
})
