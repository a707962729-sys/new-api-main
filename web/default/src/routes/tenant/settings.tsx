import { createFileRoute } from '@tanstack/react-router'
import TenantSettingsPage from './settings/-index'

export const Route = createFileRoute('/tenant/settings')({
  component: TenantSettingsPage,
})
