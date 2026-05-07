import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SectionPageLayout } from '@/components/layout'
import {
  getAllTenants,
  createTenant,
  updateTenant,
  deleteTenant,
  allocateQuotaToTenant,
  type Tenant,
} from '@/lib/api-tenant'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import {
  Plus,
  Search,
  MoreHorizontal,
  Edit,
  Trash2,
  CreditCard,
  Building2,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'

export default function AdminTenants() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [page] = useState(1)
  const [pageSize] = useState(20)
  const [keyword, setKeyword] = useState('')

  // Edit dialog state
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null)
  const [editForm, setEditForm] = useState({
    name: '',
    domain: '',
    title: '',
    subtitle: '',
    allowed_groups: '',
    base_ratio: 1,
    enable_custom_ratio: false,
  })

  // Allocate quota dialog state
  const [allocateDialogOpen, setAllocateDialogOpen] = useState(false)
  const [allocatingTenant, setAllocatingTenant] = useState<Tenant | null>(null)
  const [allocateAmount, setAllocateAmount] = useState('')

  // Create dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    name: '',
    domain: '',
    owner_username: '',
    quota: '',
    base_ratio: '1',
    subtitle: '',
    allowed_groups: '',
  })

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'tenants', keyword],
    queryFn: () => getAllTenants(),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteTenant,
    onSuccess: () => {
      toast.success(t('分站删除成功'))
      queryClient.invalidateQueries({ queryKey: ['admin', 'tenants'] })
    },
    onError: () => {
      toast.error(t('分站删除失败'))
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<Tenant> }) =>
      updateTenant(id, data),
    onSuccess: () => {
      toast.success(t('分站更新成功'))
      queryClient.invalidateQueries({ queryKey: ['admin', 'tenants'] })
      setEditDialogOpen(false)
    },
    onError: () => {
      toast.error(t('分站更新失败'))
    },
  })

  const allocateMutation = useMutation({
    mutationFn: ({ tenantId, quota }: { tenantId: number; quota: number }) =>
      allocateQuotaToTenant(tenantId, quota),
    onSuccess: () => {
      toast.success(t('额度分配成功'))
      queryClient.invalidateQueries({ queryKey: ['admin', 'tenants'] })
      setAllocateDialogOpen(false)
      setAllocateAmount('')
    },
    onError: () => {
      toast.error(t('额度分配失败'))
    },
  })

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string
      domain: string
      owner_username: string
      quota?: number
      base_ratio?: number
      subtitle?: string
      allowed_groups?: string
    }) => createTenant(data),
    onSuccess: () => {
      toast.success(t('分站创建成功'))
      queryClient.invalidateQueries({ queryKey: ['admin', 'tenants'] })
      setCreateDialogOpen(false)
      setCreateForm({
        name: '',
        domain: '',
        owner_username: '',
        quota: '',
        base_ratio: '1',
        subtitle: '',
        allowed_groups: '',
      })
    },
    onError: () => {
      toast.error(t('分站创建失败'))
    },
  })

  const tenants = (data?.data || []).filter((tenant: Tenant) => {
    if (!keyword) return true
    return (
      tenant.name.toLowerCase().includes(keyword.toLowerCase()) ||
      tenant.domain.toLowerCase().includes(keyword.toLowerCase()) ||
      tenant.title.toLowerCase().includes(keyword.toLowerCase())
    )
  })

  const handleEdit = (tenant: Tenant) => {
    setEditingTenant(tenant)
    setEditForm({
      name: tenant.name,
      domain: tenant.domain,
      title: tenant.title,
      subtitle: tenant.subtitle,
      allowed_groups: tenant.allowed_groups,
      base_ratio: tenant.base_ratio,
      enable_custom_ratio: tenant.enable_custom_ratio,
    })
    setEditDialogOpen(true)
  }

  const handleAllocate = (tenant: Tenant) => {
    setAllocatingTenant(tenant)
    setAllocateAmount('')
    setAllocateDialogOpen(true)
  }

  const handleDelete = (tenant: Tenant) => {
    if (confirm(t('确定要删除此分站吗？'))) {
      deleteMutation.mutate(tenant.id)
    }
  }

  const handleCreateTenant = () => {
    setCreateForm({
      name: '',
      domain: '',
      owner_username: '',
      quota: '',
      base_ratio: '1',
      subtitle: '',
      allowed_groups: '',
    })
    setCreateDialogOpen(true)
  }

  const handleUpdateTenant = () => {
    if (!editingTenant) return
    updateMutation.mutate({
      id: editingTenant.id,
      data: {
        name: editForm.name,
        domain: editForm.domain,
        title: editForm.title,
        subtitle: editForm.subtitle,
        allowed_groups: editForm.allowed_groups,
        base_ratio: editForm.base_ratio,
        enable_custom_ratio: editForm.enable_custom_ratio,
      },
    })
  }

  const handleAllocateSubmit = () => {
    if (!allocatingTenant) return
    const quota = parseFloat(allocateAmount)
    if (isNaN(quota) || quota <= 0) {
      toast.error(t('请输入有效的额度值'))
      return
    }
    allocateMutation.mutate({ tenantId: allocatingTenant.id, quota })
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('分站管理')}</SectionPageLayout.Title>
      <SectionPageLayout.Description>
        {t('管理所有分站，创建、编辑、删除分站并分配额度')}
      </SectionPageLayout.Description>
      <SectionPageLayout.Actions>
        <Button onClick={handleCreateTenant}>
          <Plus className='mr-2 h-4 w-4' />
          {t('创建分站')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <Card>
          <CardHeader>
            <div className='flex items-center justify-between'>
              <CardTitle>{t('分站列表')}</CardTitle>
              <div className='flex items-center gap-2'>
                <div className='relative'>
                  <Search className='absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
                  <Input
                    placeholder={t('搜索分站...')}
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    className='pl-8'
                  />
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className='space-y-4'>
                <Skeleton className='h-10 w-full' />
                <Skeleton className='h-64 w-full' />
              </div>
            ) : (
              <div className='overflow-x-auto'>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('ID')}</TableHead>
                      <TableHead>{t('名称')}</TableHead>
                      <TableHead>{t('域名')}</TableHead>
                      <TableHead>{t('标题')}</TableHead>
                      <TableHead>{t('总额度')}</TableHead>
                      <TableHead>{t('已用')}</TableHead>
                      <TableHead>{t('状态')}</TableHead>
                      <TableHead>{t('倍率')}</TableHead>
                      <TableHead>{t('操作')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tenants.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className='text-center py-8'>
                          {t('暂无分站')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      tenants.map((tenant: Tenant) => (
                        <TableRow key={tenant.id}>
                          <TableCell>{tenant.id}</TableCell>
                          <TableCell className='font-medium'>
                            {tenant.name || '-'}
                          </TableCell>
                          <TableCell className='text-muted-foreground'>
                            {tenant.domain}
                          </TableCell>
                          <TableCell>{tenant.title || '-'}</TableCell>
                          <TableCell>
                            {tenant.quota?.toLocaleString() || '0'}
                          </TableCell>
                          <TableCell>
                            {tenant.used_quota?.toLocaleString() || '0'}
                          </TableCell>
                          <TableCell>
                            <Badge variant={tenant.status === 1 ? 'default' : 'secondary'}>
                              {tenant.status === 1 ? t('启用') : t('禁用')}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {tenant.base_ratio?.toFixed(2) || '1.00'}
                          </TableCell>
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant='ghost' size='icon'>
                                  <MoreHorizontal className='h-4 w-4' />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align='end'>
                                <DropdownMenuItem onClick={() => handleEdit(tenant)}>
                                  <Edit className='mr-2 h-4 w-4' />
                                  {t('编辑')}
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleAllocate(tenant)}>
                                  <CreditCard className='mr-2 h-4 w-4' />
                                  {t('分配额度')}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleDelete(tenant)}
                                  className='text-destructive'
                                >
                                  <Trash2 className='mr-2 h-4 w-4' />
                                  {t('删除')}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </SectionPageLayout.Content>

      {/* 编辑分站对话框 */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className='max-w-lg'>
          <DialogHeader>
            <DialogTitle>{t('编辑分站')}</DialogTitle>
            <DialogDescription>
              {t('修改分站信息')}
            </DialogDescription>
          </DialogHeader>
          <div className='grid grid-cols-2 gap-4 py-4'>
            <div className='space-y-2 col-span-2'>
              <Label htmlFor='edit-name'>{t('分站名称')}</Label>
              <Input
                id='edit-name'
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                placeholder={t('请输入分站名称')}
              />
            </div>
            <div className='space-y-2 col-span-2'>
              <Label htmlFor='edit-domain'>{t('子域名')}</Label>
              <Input
                id='edit-domain'
                value={editForm.domain}
                onChange={(e) => setEditForm({ ...editForm, domain: e.target.value })}
                placeholder={t('请输入子域名')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-title'>{t('标题')}</Label>
              <Input
                id='edit-title'
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                placeholder={t('请输入标题')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-subtitle'>{t('副标题')}</Label>
              <Input
                id='edit-subtitle'
                value={editForm.subtitle}
                onChange={(e) => setEditForm({ ...editForm, subtitle: e.target.value })}
                placeholder={t('请输入副标题')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-ratio'>{t('基础倍率')}</Label>
              <Input
                id='edit-ratio'
                type='number'
                step='0.1'
                min='0'
                value={editForm.base_ratio}
                onChange={(e) => setEditForm({ ...editForm, base_ratio: parseFloat(e.target.value) || 1 })}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-groups'>{t('允许的渠道分组')}</Label>
              <Input
                id='edit-groups'
                value={editForm.allowed_groups}
                onChange={(e) => setEditForm({ ...editForm, allowed_groups: e.target.value })}
                placeholder={t('如: openai,claude,gemini')}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setEditDialogOpen(false)}>
              {t('取消')}
            </Button>
            <Button
              onClick={handleUpdateTenant}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? t('保存中...') : t('保存')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 分配额度对话框 */}
      <Dialog open={allocateDialogOpen} onOpenChange={setAllocateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('分配额度')}</DialogTitle>
            <DialogDescription>
              {t('为分站')} {allocatingTenant?.name} {t('分配额度')}
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-4 py-4'>
            <div className='space-y-2'>
              <Label htmlFor='allocate-amount'>{t('分配额度')}</Label>
              <Input
                id='allocate-amount'
                type='number'
                min='1'
                value={allocateAmount}
                onChange={(e) => setAllocateAmount(e.target.value)}
                placeholder={t('请输入分配额度')}
              />
            </div>
            <p className='text-sm text-muted-foreground'>
              {t('当前总额度')}: {allocatingTenant?.quota?.toLocaleString() || '0'}
            </p>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setAllocateDialogOpen(false)}>
              {t('取消')}
            </Button>
            <Button
              onClick={handleAllocateSubmit}
              disabled={allocateMutation.isPending || !allocateAmount}
            >
              {allocateMutation.isPending ? t('分配中...') : t('确认分配')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 创建分站对话框 */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className='max-w-lg'>
          <DialogHeader>
            <DialogTitle>{t('创建分站')}</DialogTitle>
            <DialogDescription>
              {t('创建一个新的分站')}
            </DialogDescription>
          </DialogHeader>
          <div className='grid grid-cols-2 gap-4 py-4'>
            <div className='space-y-2 col-span-2'>
              <Label htmlFor='create-name'>{t('分站名称')}</Label>
              <Input
                id='create-name'
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                placeholder={t('请输入分站名称')}
              />
            </div>
            <div className='space-y-2 col-span-2'>
              <Label htmlFor='create-domain'>{t('子域名')}</Label>
              <Input
                id='create-domain'
                value={createForm.domain}
                onChange={(e) => setCreateForm({ ...createForm, domain: e.target.value })}
                placeholder={t('请输入子域名')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='create-owner'>{t('站长用户名')}</Label>
              <Input
                id='create-owner'
                value={createForm.owner_username}
                onChange={(e) => setCreateForm({ ...createForm, owner_username: e.target.value })}
                placeholder={t('请输入站长用户名')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='create-quota'>{t('初始额度')}</Label>
              <Input
                id='create-quota'
                type='number'
                min='0'
                value={createForm.quota}
                onChange={(e) => setCreateForm({ ...createForm, quota: e.target.value })}
                placeholder={t('请输入额度')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='create-ratio'>{t('基础倍率')}</Label>
              <Input
                id='create-ratio'
                type='number'
                step='0.1'
                min='0'
                value={createForm.base_ratio}
                onChange={(e) => setCreateForm({ ...createForm, base_ratio: e.target.value })}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='create-subtitle'>{t('副标题')}</Label>
              <Input
                id='create-subtitle'
                value={createForm.subtitle}
                onChange={(e) => setCreateForm({ ...createForm, subtitle: e.target.value })}
                placeholder={t('请输入副标题')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='create-groups'>{t('允许的渠道分组')}</Label>
              <Input
                id='create-groups'
                value={createForm.allowed_groups}
                onChange={(e) => setCreateForm({ ...createForm, allowed_groups: e.target.value })}
                placeholder={t('如: openai,claude,gemini')}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setCreateDialogOpen(false)}>
              {t('取消')}
            </Button>
            <Button
              onClick={() =>
                createMutation.mutate({
                  name: createForm.name,
                  domain: createForm.domain,
                  owner_username: createForm.owner_username,
                  quota: parseFloat(createForm.quota) || 0,
                  base_ratio: parseFloat(createForm.base_ratio) || 1,
                  subtitle: createForm.subtitle || undefined,
                  allowed_groups: createForm.allowed_groups || undefined,
                })
              }
              disabled={
                createMutation.isPending ||
                !createForm.name ||
                !createForm.domain ||
                !createForm.owner_username
              }
            >
              {createMutation.isPending ? t('创建中...') : t('创建')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionPageLayout>
  )
}
