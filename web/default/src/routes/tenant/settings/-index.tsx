import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SectionPageLayout } from '@/components/layout'
import { getTenantInfo, updateTenantSettings, type Tenant } from '@/lib/api-tenant'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import { Save, Building2 } from 'lucide-react'

export default function TenantSettings() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [formData, setFormData] = useState({
    name: '',
    logo: '',
    title: '',
    subtitle: '',
  })

  const { data, isLoading } = useQuery({
    queryKey: ['tenant', 'info'],
    queryFn: getTenantInfo,
  })

  const mutation = useMutation({
    mutationFn: updateTenantSettings,
    onSuccess: () => {
      toast.success(t('设置保存成功'))
      queryClient.invalidateQueries({ queryKey: ['tenant', 'info'] })
    },
    onError: () => {
      toast.error(t('设置保存失败'))
    },
  })

  // 初始化表单数据
  if (data?.data && formData.name === '') {
    const tenant = data.data
    setFormData({
      name: tenant.name || '',
      logo: tenant.logo || '',
      title: tenant.title || '',
      subtitle: tenant.subtitle || '',
    })
  }

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const handleSave = () => {
    mutation.mutate(formData)
  }

  const tenant = data?.data

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('站点配置')}</SectionPageLayout.Title>
      <SectionPageLayout.Description>
        {t('配置分站的基本信息和显示样式')}
      </SectionPageLayout.Description>
      <SectionPageLayout.Actions>
        <Button
          onClick={handleSave}
          disabled={mutation.isPending}
        >
          <Save className='mr-2 h-4 w-4' />
          {t('保存设置')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='grid gap-6'>
          {/* 基础信息 */}
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Building2 className='h-5 w-5' />
                {t('基础信息')}
              </CardTitle>
              <CardDescription>
                {t('设置分站的基本显示信息')}
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-4'>
              {isLoading ? (
                <>
                  <Skeleton className='h-10 w-full' />
                  <Skeleton className='h-10 w-full' />
                  <Skeleton className='h-10 w-full' />
                </>
              ) : (
                <>
                  <div className='space-y-2'>
                    <Label htmlFor='name'>{t('分站名称')}</Label>
                    <Input
                      id='name'
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      placeholder={t('输入分站名称')}
                    />
                  </div>

                  <div className='space-y-2'>
                    <Label htmlFor='title'>{t('站点标题')}</Label>
                    <Input
                      id='title'
                      value={formData.title}
                      onChange={(e) => handleChange('title', e.target.value)}
                      placeholder={t('输入站点标题')}
                    />
                  </div>

                  <div className='space-y-2'>
                    <Label htmlFor='subtitle'>{t('站点副标题')}</Label>
                    <Input
                      id='subtitle'
                      value={formData.subtitle}
                      onChange={(e) => handleChange('subtitle', e.target.value)}
                      placeholder={t('输入站点副标题')}
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Logo 配置 */}
          <Card>
            <CardHeader>
              <CardTitle>{t('Logo 配置')}</CardTitle>
              <CardDescription>
                {t('设置分站的 Logo 图片地址')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className='h-10 w-full' />
              ) : (
                <div className='space-y-2'>
                  <Label htmlFor='logo'>{t('Logo URL')}</Label>
                  <Input
                    id='logo'
                    value={formData.logo}
                    onChange={(e) => handleChange('logo', e.target.value)}
                    placeholder={t('输入 Logo 图片 URL')}
                  />
                  {formData.logo && (
                    <div className='mt-2'>
                      <p className='text-sm text-muted-foreground'>{t('预览')}:</p>
                      <img
                        src={formData.logo}
                        alt='Logo Preview'
                        className='mt-1 h-12 w-auto object-contain'
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none'
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 分站信息 */}
          <Card>
            <CardHeader>
              <CardTitle>{t('分站信息')}</CardTitle>
              <CardDescription>
                {t('分站的基本配置信息（只读）')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className='h-32 w-full' />
              ) : (
                <div className='grid gap-4 md:grid-cols-2'>
                  <div className='space-y-1'>
                    <p className='text-sm text-muted-foreground'>{t('子域名')}</p>
                    <p className='font-medium'>{tenant?.domain || '-'}</p>
                  </div>
                  <div className='space-y-1'>
                    <p className='text-sm text-muted-foreground'>{t('状态')}</p>
                    <p className='font-medium'>
                      {tenant?.status === 1 ? t('启用') : t('禁用')}
                    </p>
                  </div>
                  <div className='space-y-1'>
                    <p className='text-sm text-muted-foreground'>{t('基础倍率')}</p>
                    <p className='font-medium'>{tenant?.base_ratio || 1.0}x</p>
                  </div>
                  <div className='space-y-1'>
                    <p className='text-sm text-muted-foreground'>{t('创建时间')}</p>
                    <p className='font-medium'>
                      {tenant?.created_at
                        ? new Date(tenant.created_at * 1000).toLocaleDateString()
                        : '-'}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}