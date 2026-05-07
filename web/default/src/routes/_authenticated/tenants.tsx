import { createFileRoute } from '@tanstack/react-router'
import AdminTenantsPage from './tenants/-index'

export const Route = createFileRoute('/_authenticated/tenants')({
  component: AdminTenantsPage,
})
