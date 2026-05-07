import { createFileRoute } from '@tanstack/react-router'
import TenantUsersPage from './users/-index'

export const Route = createFileRoute('/tenant/users')({
  component: TenantUsersPage,
})
