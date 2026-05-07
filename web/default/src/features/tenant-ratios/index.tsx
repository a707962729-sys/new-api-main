import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SectionPageLayout } from '@/components/layout'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import { Save } from 'lucide-react'
import { getTenantInfo, updateTenantSettings, type Tenant } from '@/lib/api-tenant'

export function TenantRatios() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['tenant', 'info'],
    queryFn: getTenantInfo,
  })

  const tenant = data?.data

  const updateMutation = useMutation({
    mutationFn: (variables: { base_ratio?: number; model_ratios?: string }) =>
      updateTenantSettings({
        base_ratio: variables.base_ratio,
        model_ratios: variables.model_ratios,
      } as any),
    onSuccess: () => {
      toast.success(t('倍率设置已保存'))
      queryClient.invalidateQueries({ queryKey: ['tenant', 'info'] })
    },
    onError: () => {
      toast.error(t('保存失败'))
    },
  })

  if (isLoading || !tenant) {
    return (
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('自定义倍率')}</SectionPageLayout.Title>
        <SectionPageLayout.Content>
          <div className='space-y-4'>
            <Skeleton className='h-40 w-full' />
            <Skeleton className='h-40 w-full' />
          </div>
        </SectionPageLayout.Content>
      </SectionPageLayout>
    )
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('自定义倍率')}</SectionPageLayout.Title>
      <SectionPageLayout.Description>
        {t('配置分站用户使用 AI 服务的自定义倍率')}
      </SectionPageLayout.Description>
      <SectionPageLayout.Content>
        <div className='space-y-6'>
          <BaseRatioCard
            currentBaseRatio={tenant.base_ratio}
            onSave={(base_ratio) => updateMutation.mutate({ base_ratio })}
            isLoading={updateMutation.isPending}
          />
          <ModelRatiosCard
            currentModelRatios={tenant.model_ratios || '{}'}
            onSave={(model_ratios) => updateMutation.mutate({ model_ratios })}
            isLoading={updateMutation.isPending}
          />
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}

function BaseRatioCard({
  currentBaseRatio,
  onSave,
  isLoading,
}: {
  currentBaseRatio: number
  onSave: (base_ratio: number) => void
  isLoading: boolean
}) {
  const { t } = useTranslation()

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('基础倍率')}</CardTitle>
        <CardDescription>
          {t('设置分站用户使用 AI 服务的基础倍率。基础倍率将应用于所有没有特定模型倍率的请求。')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className='flex items-center gap-4'>
          <div className='flex items-center gap-2'>
            <Label htmlFor='base-ratio'>{t('倍率')}</Label>
            <Input
              id='base-ratio'
              type='number'
              step='0.1'
              min='0.1'
              defaultValue={currentBaseRatio || 1}
              style={{ width: 120 }}
            />
          </div>
          <Button
            onClick={() => {
              const input = document.getElementById('base-ratio') as HTMLInputElement
              if (input) {
                onSave(parseFloat(input.value) || 1)
              }
            }}
            disabled={isLoading}
          >
            <Save className='mr-2 h-4 w-4' />
            {t('保存')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function ModelRatiosCard({
  currentModelRatios,
  onSave,
  isLoading,
}: {
  currentModelRatios: string
  onSave: (model_ratios: string) => void
  isLoading: boolean
}) {
  const { t } = useTranslation()

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('模型倍率')}</CardTitle>
        <CardDescription>
          {t('为特定模型设置单独的倍率，覆盖基础倍率。格式：JSON 对象，键为模型名，值为倍率值。')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className='space-y-4'>
          <textarea
            className='w-full min-h-[200px] p-3 rounded-md border border-input bg-background font-mono text-sm'
            defaultValue={currentModelRatios}
            placeholder='{"gpt-4": 1.5, "claude-3": 1.2}'
          />
          <Button
            onClick={() => {
              const textarea = document.querySelector('textarea') as HTMLTextAreaElement
              if (textarea) {
                onSave(textarea.value)
              }
            }}
            disabled={isLoading}
          >
            <Save className='mr-2 h-4 w-4' />
            {t('保存')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}