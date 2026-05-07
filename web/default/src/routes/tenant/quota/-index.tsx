import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SectionPageLayout } from '@/components/layout'
import {
  getTenantQuota,
  getTenantUsers,
  distributeQuotaToUser,
  type TenantQuotaInfo,
  type TenantUser,
} from '@/lib/api-tenant'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import { CreditCard, Plus, ArrowUpCircle, ArrowDownCircle, RefreshCw } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export default function TenantQuota() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [selectedUser, setSelectedUser] = useState<string>('')
  const [quotaAmount, setQuotaAmount] = useState<number>(0)

  const { data, isLoading } = useQuery({
    queryKey: ['tenant', 'quota'],
    queryFn: getTenantQuota,
  })

  // 获取分站用户列表用于下拉框
  const { data: usersData } = useQuery({
    queryKey: ['tenant', 'users'],
    queryFn: () =>
      getTenantUsers({
        page: 1,
        page_size: 100, // 获取足够多的用户
      }),
  })

  const distributeMutation = useMutation({
    mutationFn: ({ userId, quota }: { userId: number; quota: number }) =>
      distributeQuotaToUser(userId, quota),
    onSuccess: () => {
      toast.success(t('额度分配成功'))
      queryClient.invalidateQueries({ queryKey: ['tenant', 'quota'] })
      setSelectedUser('')
      setQuotaAmount(0)
    },
    onError: () => {
      toast.error(t('额度分配失败'))
    },
  })

  const quota = data?.data
  const users: TenantUser[] = usersData?.data?.users ?? []

  const handleDistribute = () => {
    if (!selectedUser || quotaAmount <= 0) {
      toast.error(t('请选择用户并输入额度'))
      return
    }
    distributeMutation.mutate({
      userId: parseInt(selectedUser),
      quota: quotaAmount,
    })
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('额度管理')}</SectionPageLayout.Title>
      <SectionPageLayout.Description>
        {t('查看分站额度状态并进行分配')}
      </SectionPageLayout.Description>
      <SectionPageLayout.Content>
        {/* 额度概览卡片 */}
        <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-4'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>{t('总额度')}</CardTitle>
              <CreditCard className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className='h-8 w-3/4' />
              ) : (
                <>
                  <div className='text-2xl font-bold'>
                    {quota?.quota?.toLocaleString() || '0'}
                  </div>
                  <p className='text-xs text-muted-foreground'>{t('分站总配额')}</p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>{t('已分配')}</CardTitle>
              <ArrowUpCircle className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className='h-8 w-3/4' />
              ) : (
                <>
                  <div className='text-2xl font-bold'>
                    {quota?.distribute_quota?.toLocaleString() || '0'}
                  </div>
                  <p className='text-xs text-muted-foreground'>{t('已分配给用户')}</p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>{t('已使用')}</CardTitle>
              <ArrowDownCircle className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className='h-8 w-3/4' />
              ) : (
                <>
                  <div className='text-2xl font-bold'>
                    {quota?.used_quota?.toLocaleString() || '0'}
                  </div>
                  <p className='text-xs text-muted-foreground'>{t('用户消耗总量')}</p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>{t('可用额度')}</CardTitle>
              <RefreshCw className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className='h-8 w-3/4' />
              ) : (
                <>
                  <div className='text-2xl font-bold text-green-600'>
                    {quota?.available_quota?.toLocaleString() || '0'}
                  </div>
                  <p className='text-xs text-muted-foreground'>{t('可分配额度')}</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 额度分配面板 */}
        <Card className='mt-4'>
          <CardHeader>
            <CardTitle>{t('快速分配')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className='grid gap-4 md:grid-cols-3'>
              <div className='space-y-2'>
                <label className='text-sm font-medium'>{t('选择用户')}</label>
                <Select onValueChange={setSelectedUser}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('请选择用户')} />
                  </SelectTrigger>
                  <SelectContent>
                    {users.map((user) => (
                      <SelectItem key={user.id} value={String(user.id)}>
                        {user.name || user.email || `用户 ${user.id}`}
                        {user.tenant_quota > 0 && (
                          <span className='ml-2 text-muted-foreground'>
                            ({t('额度')}: {user.tenant_quota.toLocaleString()})
                          </span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className='space-y-2'>
                <label className='text-sm font-medium'>{t('分配额度')}</label>
                <Input
                  type='number'
                  placeholder={t('输入额度数量')}
                  value={quotaAmount || ''}
                  onChange={(e) => setQuotaAmount(parseInt(e.target.value) || 0)}
                />
              </div>
              <div className='flex items-end'>
                <Button
                  onClick={handleDistribute}
                  disabled={distributeMutation.isPending}
                  className='w-full'
                >
                  <Plus className='mr-2 h-4 w-4' />
                  {t('确认分配')}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 额度使用分布 */}
        <Card className='mt-4'>
          <CardHeader>
            <CardTitle>{t('额度使用统计')}</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className='h-32 w-full' />
            ) : (
              <div className='space-y-4'>
                <div className='space-y-2'>
                  <div className='flex justify-between text-sm'>
                    <span>{t('已分配占比')}</span>
                    <span className='font-medium'>
                      {quota?.quota
                        ? Math.round(
                            (Number(quota.distribute_quota) / Number(quota.quota)) * 100
                          )
                        : 0}
                      %
                    </span>
                  </div>
                  <Progress
                    value={
                      quota?.quota
                        ? (Number(quota.distribute_quota) / Number(quota.quota)) * 100
                        : 0
                    }
                    className='h-3'
                  />
                </div>
                <div className='space-y-2'>
                  <div className='flex justify-between text-sm'>
                    <span>{t('已使用占比')}</span>
                    <span className='font-medium'>
                      {quota?.quota
                        ? Math.round(
                            (Number(quota.used_quota) / Number(quota.quota)) * 100
                          )
                        : 0}
                      %
                    </span>
                  </div>
                  <Progress
                    value={
                      quota?.quota
                        ? (Number(quota.used_quota) / Number(quota.quota)) * 100
                        : 0
                    }
                    className='h-3'
                    indicatorClassName='bg-orange-500'
                  />
                </div>
                <div className='space-y-2'>
                  <div className='flex justify-between text-sm'>
                    <span>{t('可用占比')}</span>
                    <span className='font-medium'>
                      {quota?.quota
                        ? Math.round(
                            (Number(quota.available_quota) / Number(quota.quota)) * 100
                          )
                        : 0}
                      %
                    </span>
                  </div>
                  <Progress
                    value={
                      quota?.quota
                        ? (Number(quota.available_quota) / Number(quota.quota)) * 100
                        : 0
                    }
                    className='h-3'
                    indicatorClassName='bg-green-500'
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}