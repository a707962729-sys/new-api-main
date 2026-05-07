import { useTranslation } from 'react-i18next'
import { SectionPageLayout } from '@/components/layout'
import { useQuery } from '@tanstack/react-query'
import {
  getTenantInfo,
  getTenantQuota,
  type Tenant,
  type TenantQuotaInfo,
} from '@/lib/api-tenant'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Building2,
  Users,
  CreditCard,
  TrendingUp,
  Activity,
} from 'lucide-react'

export default function TenantDashboard() {
  const { t } = useTranslation()

  const { data: tenantInfo, isLoading: tenantLoading } = useQuery({
    queryKey: ['tenant', 'info'],
    queryFn: getTenantInfo,
  })

  const { data: quotaInfo, isLoading: quotaLoading } = useQuery({
    queryKey: ['tenant', 'quota'],
    queryFn: getTenantQuota,
  })

  const tenant = tenantInfo?.data
  const quota = quotaInfo?.data

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('分站概览')}</SectionPageLayout.Title>
      <SectionPageLayout.Description>
        {t('查看分站运营状态和额度使用情况')}
      </SectionPageLayout.Description>
      <SectionPageLayout.Content>
        <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-4'>
          {/* 分站信息卡片 */}
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t('站点信息')}
              </CardTitle>
              <Building2 className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              {tenantLoading ? (
                <>
                  <Skeleton className='h-8 w-3/4' />
                  <Skeleton className='mt-2 h-4 w-1/2' />
                </>
              ) : (
                <>
                  <div className='text-2xl font-bold'>{tenant?.name || '-'}</div>
                  <p className='text-xs text-muted-foreground'>
                    {tenant?.title || t('站点标题')}
                  </p>
                  {tenant?.logo && (
                    <img
                      src={tenant.logo}
                      alt='Logo'
                      className='mt-2 h-8 w-auto object-contain'
                    />
                  )}
                </>
              )}
            </CardContent>
          </Card>

          {/* 用户数卡片 */}
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t('用户数量')}
              </CardTitle>
              <Users className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              {tenantLoading ? (
                <>
                  <Skeleton className='h-8 w-3/4' />
                  <Skeleton className='mt-2 h-4 w-1/2' />
                </>
              ) : (
                <>
                  <div className='text-2xl font-bold'>
                    {tenantInfo?.data?.id ? t('已加载') : '-'}
                  </div>
                  <p className='text-xs text-muted-foreground'>
                    {t('分站用户总数')}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {/* 总额度卡片 */}
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t('总额度')}
              </CardTitle>
              <CreditCard className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              {quotaLoading ? (
                <>
                  <Skeleton className='h-8 w-3/4' />
                  <Skeleton className='mt-2 h-4 w-1/2' />
                </>
              ) : (
                <>
                  <div className='text-2xl font-bold'>
                    {quota?.quota?.toLocaleString() || '0'}
                  </div>
                  <p className='text-xs text-muted-foreground'>
                    {t('可用额度')}{' '}
                    {quota?.available_quota?.toLocaleString() || '0'}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {/* 使用率卡片 */}
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t('使用率')}
              </CardTitle>
              <TrendingUp className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              {quotaLoading ? (
                <>
                  <Skeleton className='h-8 w-3/4' />
                  <Skeleton className='mt-2 h-4 w-1/2' />
                </>
              ) : (
                <>
                  <div className='text-2xl font-bold'>
                    {quota?.quota
                      ? Math.round(
                          (Number(quota.used_quota) / Number(quota.quota)) * 100
                        )
                      : 0}
                    %
                  </div>
                  <p className='text-xs text-muted-foreground'>
                    {t('已使用')}{' '}
                    {quota?.used_quota?.toLocaleString() || '0'}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 额度使用进度 */}
        <Card className='mt-4'>
          <CardHeader>
            <CardTitle>{t('额度使用详情')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            {quotaLoading ? (
              <>
                <Skeleton className='h-4 w-full' />
                <Skeleton className='h-4 w-full' />
                <Skeleton className='h-4 w-full' />
              </>
            ) : (
              <>
                <div className='space-y-2'>
                  <div className='flex justify-between text-sm'>
                    <span>{t('已使用额度')}</span>
                    <span className='font-medium'>
                      {quota?.used_quota?.toLocaleString() || '0'}
                    </span>
                  </div>
                  <Progress
                    value={
                      quota?.quota
                        ? (Number(quota.used_quota) / Number(quota.quota)) * 100
                        : 0
                    }
                    className='h-2'
                  />
                </div>

                <div className='space-y-2'>
                  <div className='flex justify-between text-sm'>
                    <span>{t('已分配额度')}</span>
                    <span className='font-medium'>
                      {quota?.distribute_quota?.toLocaleString() || '0'}
                    </span>
                  </div>
                  <Progress
                    value={
                      quota?.quota
                        ? (Number(quota.distribute_quota) / Number(quota.quota)) *
                          100
                        : 0
                    }
                    className='h-2'
                  />
                </div>

                <div className='space-y-2'>
                  <div className='flex justify-between text-sm'>
                    <span>{t('可用额度')}</span>
                    <span className='font-medium text-green-600'>
                      {quota?.available_quota?.toLocaleString() || '0'}
                    </span>
                  </div>
                  <Progress
                    value={
                      quota?.quota
                        ? (Number(quota.available_quota) / Number(quota.quota)) *
                          100
                        : 0
                    }
                    className='h-2'
                    indicatorClassName='bg-green-500'
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* 分站倍率信息 */}
        <Card className='mt-4'>
          <CardHeader>
            <CardTitle>{t('计费倍率')}</CardTitle>
          </CardHeader>
          <CardContent>
            {tenantLoading ? (
              <Skeleton className='h-4 w-3/4' />
            ) : (
              <div className='space-y-2'>
                <div className='flex items-center justify-between'>
                  <span className='text-sm text-muted-foreground'>
                    {t('基础倍率')}
                  </span>
                  <span className='font-medium'>
                    {tenant?.base_ratio || 1.0}x
                  </span>
                </div>
                <div className='flex items-center justify-between'>
                  <span className='text-sm text-muted-foreground'>
                    {t('自定义倍率')}
                  </span>
                  <span className='font-medium'>
                    {tenant?.enable_custom_ratio ? t('已启用') : t('未启用')}
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}