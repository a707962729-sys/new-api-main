# new-api 分站（多租户）功能实施方案

## Context

**需求背景**：为 new-api 项目增加分站功能，实现多租户管理。主站管理员可以创建分站（每个分站有独立的站点名称/Logo、独立客户群体），分站管理员可以自定义对客户的费率倍率、分配额度给用户，但无法修改上游渠道配置。

**数据隔离方式**：共享数据库，通过 `tenant_id` 字段区分分站数据
**访问方式**：独立子域名（如 `station1.new-api.com`）
**额度模式**：预分配模式，站长的额度由主站分配，可自助充值

---

## Architecture Overview

```
┌────────────────────────────────────────────────────────────────────┐
│                      请求入口层                                      │
│  station1.new-api.com ──> TenantResolver 中间件 ──> 分站路由       │
└────────────────────────────────────────────────────────────────────┘
                              │
┌────────────────────────────────────────────────────────────────────┐
│  角色层级：Root(100) > StationOwner(50) > Admin(10) > User(1)       │
└────────────────────────────────────────────────────────────────────┘
```

---

## Data Model

### 1. 新增 Tenant 模型 (`model/tenant.go`)

```go
type Tenant struct {
    Id              int     `gorm:"primaryKey"`
    Name            string  `gorm:"type:varchar(64)"`
    Domain          string  `gorm:"type:varchar(128);uniqueIndex"`  // 子域名
    Status          int     `gorm:"default:1"`                     // 1=启用 2=禁用
    Logo            string  `gorm:"type:text"`                     // 自定义Logo
    Title           string  `gorm:"type:varchar(128)"`             // 自定义站点标题

    // 额度管理
    Quota           int64   `gorm:"default:0"`                     // 站长总额度
    UsedQuota       int64   `gorm:"default:0"`                     // 已消耗
    DistributeQuota int64   `gorm:"default:0"`                     // 已分配

    // 计费倍率
    BaseRatio       float64 `gorm:"type:decimal(5,2);default:1.0"` // 加成倍率
    EnableCustomRatio bool  `gorm:"default:false"`                  // 是否启用

    AllowedGroups   string  `gorm:"type:varchar(255)"`             // 可用渠道分组
    OwnerId         int     `gorm:"type:int;uniqueIndex"`          // 站长用户ID
    CreatedAt       int64
    UpdatedAt       int64
}
```

### 2. 扩展现有模型

**User 模型** (添加字段):
```go
TenantId       *int  `gorm:"type:int;index"`   // 所属分站ID
TenantQuota    int64 `gorm:"default:0"`         // 分站分配额度
TenantUsedQuota int64 `gorm:"default:0"`
```

**Token 模型** (添加字段):
```go
TenantId       *int  `gorm:"type:int;index"`   // 所属分站ID
```

---

## Middleware Implementation

### 1. TenantResolver 中间件 (`middleware/tenant.go`)

```go
func TenantResolver() gin.HandlerFunc {
    return func(c *gin.Context) {
        host := c.Request.Host
        subdomain := extractSubdomain(host)  // station1 from station1.new-api.com

        if subdomain != "" && subdomain != "www" {
            tenant, err := GetTenantByDomain(subdomain)
            if err != nil || tenant.Status != 1 {
                c.JSON(404, gin.H{"message": "分站不存在或已停用"})
                c.Abort()
                return
            }
            c.Set(constant.ContextKeyTenantId, tenant.Id)
            c.Set(constant.ContextKeyTenant, tenant)
        }
        c.Next()
    }
}
```

### 2. StationOwnerAuth 中间件 (`middleware/auth.go`)

```go
func StationOwnerAuth() gin.HandlerFunc {
    return func(c *gin.Context) {
        authHelper(c, common.RoleStationOwner)  // 角色>=50才能通过

        userId := c.GetInt("id")
        tenantId := model.GetUserTenantId(userId)
        if tenantId == nil || *tenantId == 0 {
            c.JSON(403, gin.H{"message": "您不是任何分站的管理员"})
            c.Abort()
            return
        }
        c.Set(constant.ContextKeyTenantId, *tenantId)
        c.Next()
    }
}
```

---

## Core Services

### 1. 分站额度服务 (`service/tenant_quota.go`)

```go
type TenantQuotaService struct{}

// AllocateToTenant    主站分配额度给分站
func (*TenantQuotaService) AllocateToTenant(tenantId, quota, operatorId int) error

// DistributeToUser    分站分配额度给用户
func (*TenantQuotaService) DistributeToUser(tenantId, userId, quota int) error

// Consume              用户消费分站额度
func (*TenantQuotaService) Consume(userId, quota int) error

// Refund               退还额度
func (*TenantQuotaService) Refund(userId, quota int) error
```

### 2. 分站倍率服务 (`setting/tenant_ratio.go`)

```go
// GetTenantRatio 获取分站加成倍率 (默认1.0)
func GetTenantRatio(tenantId int) float64

// 计费时应用: finalRatio = baseRatio * tenantRatio
```

---

## API Routes

### 分站管理员路由 (`/api/tenant`)

```
GET    /info              - 获取分站信息
PUT    /settings          - 更新名称/Logo
GET    /quota             - 查看额度
POST   /quota/distribute  - 分配额度给用户
GET    /users             - 用户列表
POST   /users             - 创建用户
PUT    /users/:id         - 更新用户
DELETE /users/:id         - 删除用户
GET    /logs              - 消费日志
POST   /topup             - 充值
```

### 主站管理员路由 (`/api/admin/tenant`)

```
GET    /                  - 分站列表
POST   /                  - 创建分站
PUT    /:id               - 更新分站
DELETE /:id               - 删除分站
POST   /:id/quota         - 分配额度给分站
GET    /:id/stats         - 分站统计
PUT    /:id/groups        - 设置可用渠道分组
```

---

## Database Migration

### 迁移步骤

1. **创建 tenants 表**
2. **为 User/Token/TopUp/Log 表添加 tenant_id 列**
3. **为 User 表添加 tenant_quota/tenant_used_quota 列**
4. **初始化主站租户记录 (id=1, domain='main')**
5. **将现有 root 用户关联到主站**

### SQLite 兼容性

- 使用 `ALTER TABLE ... ADD COLUMN` 语句
- 需要预先检查列是否存在

---

## 计费流程修改

### 修改点 (`service/quota.go`)

1. 获取请求的 `tenantId` (从 Context)
2. 如果 `tenantId > 0`，应用分站加成倍率:
   ```go
   if tenantId > 0 {
       groupRatio *= setting.GetTenantRatio(tenantId)
   }
   ```
3. 消费时使用 `TenantQuota` 而非 `Quota`

### 信任旁路规则

- 分站用户不允许信任旁路 (`shouldTrust` 返回 false)
- 必须预扣分站额度

---

## Implementation Order

| 阶段 | 任务 | 说明 |
|------|------|------|
| 1 | 数据库迁移 | 创建 tenants 表，扩展现有表 |
| 2 | 模型层 | Tenant 模型 CRUD，租户缓存 |
| 3 | 中间件 | TenantResolver, StationOwnerAuth |
| 4 | 额度系统 | 分站额度分配/消费/充值 |
| 5 | 计费集成 | 分站倍率应用到计费流程 |
| 6 | 路由注册 | 分站 API 路由 + 主站管理路由 |
| 7 | 前端开发 | 分站管理后台 + 站长控制台 |

---

## Critical Files to Modify

| 文件 | 修改内容 |
|------|----------|
| `model/tenant.go` | 新增 Tenant 模型 |
| `model/user.go` | 添加 tenant_id, tenant_quota 字段 |
| `model/token.go` | 添加 tenant_id 字段 |
| `model/main.go` | 添加迁移逻辑，初始化主站租户 |
| `middleware/tenant.go` | 新增 TenantResolver 中间件 |
| `middleware/auth.go` | 新增 StationOwnerAuth 中间件 |
| `router/api-router.go` | 添加分站相关路由 |
| `service/tenant_quota.go` | 新增分站额度服务 |
| `service/quota.go` | 修改计费流程支持分站倍率 |
| `setting/tenant_ratio.go` | 新增分站倍率配置 |
| `constant/context_key.go` | 添加分站相关 Context Key |
| `common/constants.go` | 添加 RoleStationOwner = 50 |

---

## Verification

1. **单元测试**: 测试各服务函数的正确性
2. **集成测试**:
   - 创建分站 → 分配额度 → 分站用户使用 → 验证扣费
   - 子域名访问 → 验证分站识别
   - 分站管理员权限 → 验证仅能访问自己分站
3. **计费验证**: 确认分站倍率正确应用到最终费用

---

## Notes

- 所有新增列必须有默认值，保证向后兼容
- 必须支持 SQLite/MySQL/PostgreSQL 三数据库
- 使用 GORM 进行数据库操作
- 使用 `common.*` 包装函数进行 JSON 操作