import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SectionPageLayout } from '@/components/layout'
import {
  getTenantUsers,
  createTenantUser,
  updateTenantUser,
  deleteTenantUser,
  distributeQuotaToUser,
  type TenantUser,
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

export default function TenantUsers() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [pageSize] = useState(20)
  const [keyword, setKeyword] = useState('')

  // Edit dialog state
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<TenantUser | null>(null)
  const [editForm, setEditForm] = useState({ display_name: '', email: '' })

  // Distribute dialog state
  const [distributeDialogOpen, setDistributeDialogOpen] = useState(false)
  const [distributingUser, setDistributingUser] = useState<TenantUser | null>(null)
  const [distributeAmount, setDistributeAmount] = useState('')

  // Create dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createForm, setCreateForm] = useState({ username: '', email: '', password: '', display_name: '' })

  const { data, isLoading } = useQuery({
    queryKey: ['tenant', 'users', page, pageSize, keyword],
    queryFn: () => getTenantUsers({ page, page_size: pageSize, keyword }),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteTenantUser,
    onSuccess: () => {
      toast.success(t('用户删除成功'))
      queryClient.invalidateQueries({ queryKey: ['tenant', 'users'] })
    },
    onError: () => {
      toast.error(t('用户删除失败'))
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number
      data: { display_name?: string; email?: string }
    }) =>
      updateTenantUser(id, data),
    onSuccess: () => {
      toast.success(t('用户更新成功'))
      queryClient.invalidateQueries({ queryKey: ['tenant', 'users'] })
      setEditDialogOpen(false)
    },
    onError: () => {
      toast.error(t('用户更新失败'))
    },
  })

  const distributeMutation = useMutation({
    mutationFn: ({ userId, amount }: { userId: number; amount: number }) =>
      distributeQuotaToUser(userId, amount),
    onSuccess: () => {
      toast.success(t('额度分配成功'))
      queryClient.invalidateQueries({ queryKey: ['tenant', 'users'] })
      setDistributeDialogOpen(false)
      setDistributeAmount('')
    },
    onError: () => {
      toast.error(t('额度分配失败'))
    },
  })

  const createMutation = useMutation({
    mutationFn: (data: {
      username: string
      password: string
      display_name?: string
      email?: string
      quota?: number
    }) =>
      createTenantUser(data),
    onSuccess: () => {
      toast.success(t('用户创建成功'))
      queryClient.invalidateQueries({ queryKey: ['tenant', 'users'] })
      setCreateDialogOpen(false)
      setCreateForm({ username: '', email: '', password: '', display_name: '' })
    },
    onError: () => {
      toast.error(t('用户创建失败'))
    },
  })

  const users = data?.data?.users || []
  const total = data?.data?.total || 0

  const handleEdit = (user: TenantUser) => {
    setEditingUser(user)
    setEditForm({
      display_name: user.display_name || user.name || '',
      email: user.email || '',
    })
    setEditDialogOpen(true)
  }

  const handleDistribute = (user: TenantUser) => {
    setDistributingUser(user)
    setDistributeAmount('')
    setDistributeDialogOpen(true)
  }

  const handleDelete = (user: TenantUser) => {
    if (confirm(t('确定要删除此用户吗？'))) {
      deleteMutation.mutate(user.id)
    }
  }

  const handleCreateUser = () => {
    setCreateForm({ username: '', email: '', password: '', display_name: '' })
    setCreateDialogOpen(true)
  }

  const handleUpdateUser = () => {
    if (!editingUser) return
    updateMutation.mutate({
      id: editingUser.id,
      data: {
        display_name: editForm.display_name || undefined,
        email: editForm.email || undefined,
      },
    })
  }

  const handleDistributeSubmit = () => {
    if (!distributingUser) return
    const amount = parseFloat(distributeAmount)
    if (isNaN(amount) || amount <= 0) {
      toast.error(t('请输入有效的额度值'))
      return
    }
    distributeMutation.mutate({ userId: distributingUser.id, amount })
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('分站用户')}</SectionPageLayout.Title>
      <SectionPageLayout.Description>
        {t('管理分站下的用户账户和额度分配')}
      </SectionPageLayout.Description>
      <SectionPageLayout.Actions>
        <Button onClick={handleCreateUser}>
          <Plus className='mr-2 h-4 w-4' />
          {t('添加用户')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <Card>
          <CardHeader>
            <div className='flex items-center justify-between'>
              <CardTitle>{t('用户列表')}</CardTitle>
              <div className='flex items-center gap-2'>
                <div className='relative'>
                  <Search className='absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
                  <Input
                    placeholder={t('搜索用户...')}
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
                      <TableHead>{t('用户名')}</TableHead>
                      <TableHead>{t('邮箱')}</TableHead>
                      <TableHead>{t('分站额度')}</TableHead>
                      <TableHead>{t('已使用')}</TableHead>
                      <TableHead>{t('创建时间')}</TableHead>
                      <TableHead>{t('操作')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className='text-center py-8'>
                          {t('暂无用户')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      users.map((user: TenantUser) => (
                        <TableRow key={user.id}>
                          <TableCell>{user.id}</TableCell>
                          <TableCell className='font-medium'>
                            {user.name || '-'}
                          </TableCell>
                          <TableCell>{user.email || '-'}</TableCell>
                          <TableCell>
                            {user.tenant_quota?.toLocaleString() || '0'}
                          </TableCell>
                          <TableCell>
                            {user.tenant_used_quota?.toLocaleString() || '0'}
                          </TableCell>
                          <TableCell>
                            {user.created_at
                              ? new Date(user.created_at * 1000).toLocaleDateString()
                              : '-'}
                          </TableCell>
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant='ghost' size='icon'>
                                  <MoreHorizontal className='h-4 w-4' />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align='end'>
                                <DropdownMenuItem onClick={() => handleEdit(user)}>
                                  <Edit className='mr-2 h-4 w-4' />
                                  {t('编辑')}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleDistribute(user)}
                                >
                                  <CreditCard className='mr-2 h-4 w-4' />
                                  {t('分配额度')}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleDelete(user)}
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

            {/* 分页 */}
            {total > 0 && (
              <div className='mt-4 flex items-center justify-between'>
                <p className='text-sm text-muted-foreground'>
                  {t('共')}{' '}
                  <span className='font-medium'>{total}</span>{' '}
                  {t('条记录')}
                </p>
                <div className='flex items-center gap-2'>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    {t('上一页')}
                  </Button>
                  <span className='text-sm'>
                    {page} / {Math.ceil(total / pageSize)}
                  </span>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => setPage((p) => p + 1)}
                    disabled={page * pageSize >= total}
                  >
                    {t('下一页')}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </SectionPageLayout.Content>

      {/* 编辑用户对话框 */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('编辑用户')}</DialogTitle>
            <DialogDescription>
              {t('修改用户信息')}
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-4 py-4'>
            <div className='space-y-2'>
              <Label htmlFor='edit-name'>{t('用户名')}</Label>
              <Input
                id='edit-name'
                value={editForm.display_name}
                onChange={(e) => setEditForm({ ...editForm, display_name: e.target.value })}
                placeholder={t('请输入显示名称')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='edit-email'>{t('邮箱')}</Label>
              <Input
                id='edit-email'
                type='email'
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                placeholder={t('请输入邮箱')}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setEditDialogOpen(false)}>
              {t('取消')}
            </Button>
            <Button
              onClick={handleUpdateUser}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? t('保存中...') : t('保存')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 分配额度对话框 */}
      <Dialog open={distributeDialogOpen} onOpenChange={setDistributeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('分配额度')}</DialogTitle>
            <DialogDescription>
              {t('为用户')} {distributingUser?.name || distributingUser?.email} {t('分配额度')}
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-4 py-4'>
            <div className='space-y-2'>
              <Label htmlFor='distribute-amount'>{t('分配额度')}</Label>
              <Input
                id='distribute-amount'
                type='number'
                min='1'
                value={distributeAmount}
                onChange={(e) => setDistributeAmount(e.target.value)}
                placeholder={t('请输入分配额度')}
              />
            </div>
            <p className='text-sm text-muted-foreground'>
              {t('当前额度')}: {distributingUser?.tenant_quota?.toLocaleString() || '0'}
            </p>
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setDistributeDialogOpen(false)}>
              {t('取消')}
            </Button>
            <Button
              onClick={handleDistributeSubmit}
              disabled={distributeMutation.isPending || !distributeAmount}
            >
              {distributeMutation.isPending ? t('分配中...') : t('确认分配')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 创建用户对话框 */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('添加用户')}</DialogTitle>
            <DialogDescription>
              {t('创建一个新的分站用户')}
            </DialogDescription>
          </DialogHeader>
          <div className='space-y-4 py-4'>
            <div className='space-y-2'>
              <Label htmlFor='create-name'>{t('用户名')}</Label>
              <Input
                id='create-name'
                value={createForm.username}
                onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                placeholder={t('请输入用户名')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='create-display-name'>{t('显示名称')}</Label>
              <Input
                id='create-display-name'
                value={createForm.display_name}
                onChange={(e) => setCreateForm({ ...createForm, display_name: e.target.value })}
                placeholder={t('请输入显示名称')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='create-email'>{t('邮箱')}</Label>
              <Input
                id='create-email'
                type='email'
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                placeholder={t('请输入邮箱')}
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='create-password'>{t('密码')}</Label>
              <Input
                id='create-password'
                type='password'
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                placeholder={t('请输入密码')}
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
                  username: createForm.username,
                  password: createForm.password,
                  display_name: createForm.display_name || undefined,
                  email: createForm.email || undefined,
                })
              }
              disabled={
                createMutation.isPending ||
                !createForm.username ||
                !createForm.password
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
