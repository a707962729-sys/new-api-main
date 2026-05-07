import { api } from './api'

// ============================================================================
// Common Types
// ============================================================================

export interface ApiResponse<T = unknown> {
  success: boolean
  message?: string
  data?: T
}

// ============================================================================
// Tenant APIs - 分站管理相关接口
// ============================================================================

export interface Tenant {
  id: number
  name: string
  domain: string
  status: number // 1=启用 2=禁用
  logo: string
  title: string
  subtitle: string
  quota: number // 站长总额度
  used_quota: number // 已使用额度
  distribute_quota: number // 已分配给用户的额度
  base_ratio: number // 基础倍率
  enable_custom_ratio: boolean
  model_ratios?: string
  allowed_groups: string
  owner_id: number
  user_count?: number
  token_count?: number
  created_at: number
  updated_at: number
}

function normalizeTenantInfoPayload(payload: unknown): Tenant {
  const record = (payload ?? {}) as Record<string, any>
  const tenant = (record.tenant ?? record) as Record<string, any>
  const stats = (record.stats ?? {}) as Record<string, any>

  return {
    ...tenant,
    user_count: tenant.user_count ?? stats.user_count,
    token_count: tenant.token_count ?? stats.token_count,
    model_ratios: record.model_ratios ?? tenant.model_ratios ?? '{}',
  } as Tenant
}

export interface TenantUser {
  id: number
  username?: string
  display_name?: string
  email: string
  name: string
  quota: number
  used_quota: number
  tenant_quota: number
  tenant_used_quota: number
  status?: number
  created_at: number
}

function normalizeTenantUser(user: Record<string, any>): TenantUser {
  return {
    id: user.id ?? 0,
    ...user,
    name: user.display_name || user.username || user.name || '',
    username: user.username,
    display_name: user.display_name,
    email: user.email || '',
    quota: user.quota ?? 0,
    used_quota: user.used_quota ?? 0,
    tenant_quota: user.tenant_quota ?? 0,
    tenant_used_quota: user.tenant_used_quota ?? 0,
    status: user.status,
    created_at: user.created_at ?? 0,
  }
}

export interface TenantStats {
  id: number
  name: string
  domain: string
  user_count: number
  token_count: number
  total_quota: number
  used_quota: number
  distribute_quota: number
  available_quota: number
  status: number
}

export interface TenantQuotaInfo {
  quota: number
  used_quota: number
  distribute_quota: number
  available_quota: number
}

// 分站管理员 API - 获取分站信息
export async function getTenantInfo(): Promise<ApiResponse<Tenant>> {
  const res = await api.get('/api/tenant/info')
  return {
    ...res.data,
    data: normalizeTenantInfoPayload(res.data.data),
  }
}

// 分站管理员 API - 更新分站设置
export async function updateTenantSettings(data: {
  name?: string
  logo?: string
  title?: string
  subtitle?: string
  base_ratio?: number
  model_ratios?: string
}): Promise<ApiResponse<void>> {
  const res = await api.put('/api/tenant/settings', data)
  return res.data
}

// 分站管理员 API - 获取分站额度信息
export async function getTenantQuota(): Promise<ApiResponse<TenantQuotaInfo>> {
  const res = await api.get('/api/tenant/quota')
  return res.data
}

// 分站管理员 API - 获取分站用户列表
export async function getTenantUsers(params?: {
  page?: number
  page_size?: number
  keyword?: string
}): Promise<ApiResponse<{ users: TenantUser[]; total: number }>> {
  const res = await api.get('/api/tenant/users', { params })
  return {
    ...res.data,
    data: {
      ...res.data.data,
      users: (res.data.data?.users || []).map((user: Record<string, any>) =>
        normalizeTenantUser(user)
      ),
    },
  }
}

// 分站管理员 API - 创建分站用户
export async function createTenantUser(data: {
  username: string
  password: string
  display_name?: string
  email?: string
  quota?: number
}): Promise<ApiResponse<TenantUser>> {
  const res = await api.post('/api/tenant/users', data)
  return {
    ...res.data,
    data: normalizeTenantUser(res.data.data || {}),
  }
}

// 分站管理员 API - 更新分站用户
export async function updateTenantUser(
  userId: number,
  data: { display_name?: string; email?: string; status?: number }
): Promise<ApiResponse<TenantUser>> {
  const res = await api.put(`/api/tenant/users/${userId}`, data)
  return {
    ...res.data,
    data: normalizeTenantUser(res.data.data || {}),
  }
}

// 分站管理员 API - 删除分站用户
export async function deleteTenantUser(
  userId: number
): Promise<ApiResponse<void>> {
  const res = await api.delete(`/api/tenant/users/${userId}`)
  return res.data
}

// 分站管理员 API - 分配额度给用户
export async function distributeQuotaToUser(
  userId: number,
  quota: number
): Promise<ApiResponse<void>> {
  const res = await api.post('/api/tenant/quota/distribute', {
    user_id: userId,
    quota,
  })
  return res.data
}

// 分站管理员 API - 获取用户分站额度
export async function getUserTenantQuota(
  userId?: number
): Promise<ApiResponse<{ quota: number; used_quota: number }>> {
  const res = await api.get('/api/user/tenant-quota', {
    params: userId ? { user_id: userId } : undefined,
  })
  return res.data
}

// 分站管理员 API - 获取分站日志
export async function getTenantLogs(params?: {
  page?: number
  page_size?: number
  type?: string
}): Promise<ApiResponse<{ logs: unknown[]; total: number }>> {
  const res = await api.get('/api/tenant/logs', { params })
  return res.data
}

// 分站管理员 API - 申请充值
export async function topUpRequest(data: {
  amount: number
  payment_method: string
}): Promise<ApiResponse<{ payment_url: string }>> {
  const res = await api.post('/api/tenant/topup', data)
  return res.data
}

// 管理员 API - 获取所有分站
export async function getAllTenants(): Promise<ApiResponse<Tenant[]>> {
  const res = await api.get('/api/admin/tenant')
  return res.data
}

// 管理员 API - 创建分站
export async function createTenant(data: {
  name: string
  domain: string
  owner_username: string
  quota?: number
  base_ratio?: number
  subtitle?: string
  allowed_groups?: string
}): Promise<ApiResponse<Tenant>> {
  const res = await api.post('/api/admin/tenant', data)
  return res.data
}

// 管理员 API - 更新分站
export async function updateTenant(
  id: number,
  data: Partial<Tenant>
): Promise<ApiResponse<Tenant>> {
  const res = await api.put(`/api/admin/tenant/${id}`, data)
  return res.data
}

// 管理员 API - 删除分站
export async function deleteTenant(id: number): Promise<ApiResponse<void>> {
  const res = await api.delete(`/api/admin/tenant/${id}`)
  return res.data
}

// 管理员 API - 分配额度给分站
export async function allocateQuotaToTenant(
  tenantId: number,
  quota: number
): Promise<ApiResponse<void>> {
  const res = await api.post(`/api/admin/tenant/${tenantId}/quota`, { quota })
  return res.data
}

// 管理员 API - 获取分站统计
export async function getTenantStats(
  tenantId: number
): Promise<ApiResponse<TenantStats>> {
  const res = await api.get(`/api/admin/tenant/${tenantId}/stats`)
  return res.data
}
