import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { AuthenticatedLayout } from '@/components/layout'
import { getTenantInfo } from '@/lib/api-tenant'
import { getSelf } from '@/lib/api'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

function TenantLayout() {
  const userRole = useAuthStore((state) => state.auth.user?.role)
  const { data: tenantInfo } = useQuery({
    queryKey: ['tenant', 'info'],
    queryFn: getTenantInfo,
    enabled: Boolean(userRole && userRole >= ROLE.STATION_OWNER),
    staleTime: 5 * 60 * 1000,
  })

  useEffect(() => {
    if (typeof document === 'undefined') return

    const tenantTitle =
      tenantInfo?.data?.title?.trim() || tenantInfo?.data?.name?.trim()
    if (!tenantTitle) return

    const previousTitle = document.title
    const metaTitle = document.querySelector(
      'meta[name="title"]'
    ) as HTMLMetaElement | null
    const previousMetaTitle = metaTitle?.getAttribute('content') ?? null

    document.title = tenantTitle
    metaTitle?.setAttribute('content', tenantTitle)

    return () => {
      document.title = previousTitle
      if (metaTitle && previousMetaTitle !== null) {
        metaTitle.setAttribute('content', previousMetaTitle)
      }
    }
  }, [tenantInfo?.data?.title, tenantInfo?.data?.name])

  return <AuthenticatedLayout />
}

// 分站管理工作区布局路由
export const Route = createFileRoute('/tenant')({
  beforeLoad: async ({ location }) => {
    const { auth } = useAuthStore.getState()

    if (!auth.user) {
      throw redirect({
        to: '/sign-in',
        search: { redirect: location.href },
      })
    }

    if (!sessionVerified) {
      const res = await getSelf().catch(() => null)
      if (res?.success && res.data) {
        auth.setUser(res.data)
        sessionVerified = true
      } else {
        auth.reset()
        throw redirect({
          to: '/sign-in',
          search: { redirect: location.href },
        })
      }
    }

    const currentUser = useAuthStore.getState().auth.user
    if (!currentUser || currentUser.role < ROLE.STATION_OWNER) {
      throw redirect({ to: '/403' })
    }

    if (location.pathname === '/tenant' || location.pathname === '/tenant/') {
      throw redirect({ to: '/tenant/dashboard' })
    }
  },
  component: TenantLayout,
})

let sessionVerified = false
