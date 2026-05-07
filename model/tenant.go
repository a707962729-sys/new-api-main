package model

import (
	"errors"
	"strconv"
	"strings"
	"sync"

	"github.com/QuantumNous/new-api/common"

	"gorm.io/gorm"
)

// TenantStatusEnabled 分站启用状态
const TenantStatusEnabled = 1

// TenantStatusDisabled 分站禁用状态
const TenantStatusDisabled = 2

// Tenant 分站模型
type Tenant struct {
	Id       int    `json:"id" gorm:"primaryKey"`
	Name     string `json:"name" gorm:"type:varchar(64);not null"` // 分站名称
	Domain   string `json:"domain" gorm:"type:varchar(128);uniqueIndex"` // 子域名，如 station1
	Status   int    `json:"status" gorm:"type:int;default:1"`        // 1=启用 2=禁用
	Logo     string `json:"logo" gorm:"type:text"`                  // 自定义Logo URL
	Title    string `json:"title" gorm:"type:varchar(128)"`          // 自定义站点标题
	Subtitle string `json:"subtitle" gorm:"type:varchar(255)"`      // 自定义副标题

	// 额度管理 (站长自用额度)
	Quota           int64 `json:"quota" gorm:"type:bigint;default:0"`            // 站长的总额度
	UsedQuota       int64 `json:"used_quota" gorm:"type:bigint;default:0"`        // 站长已使用额度
	DistributeQuota int64 `json:"distribute_quota" gorm:"type:bigint;default:0"` // 站长已分配给用户的额度

	// 计费倍率
	BaseRatio         float64 `json:"base_ratio" gorm:"default:1.0"` // 基础倍率加成
	EnableCustomRatio bool    `json:"enable_custom_ratio" gorm:"default:false"`           // 是否启用自定义倍率

	// 分站可用渠道分组 (逗号分隔，从主站配置继承)
	AllowedGroups string `json:"allowed_groups" gorm:"type:varchar(255)"`

	// 关联的站长用户ID
	OwnerId int `json:"owner_id" gorm:"type:int;uniqueIndex"`

	// 其他配置
	Settings string `json:"settings" gorm:"type:text"` // 其他JSON配置

	CreatedAt int64 `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt int64 `json:"updated_at" gorm:"autoUpdateTime"`
}

// TenantCache 租户信息缓存
type TenantCache struct {
	Id                int
	Name              string
	Domain            string
	Status            int
	Logo              string
	Title             string
	Subtitle          string
	Quota             int64
	UsedQuota         int64
	DistributeQuota   int64
	AllowedGroups     []string
	BaseRatio         float64
	EnableCustomRatio bool
	OwnerId           int
	Settings          string
	CreatedAt         int64
	UpdatedAt         int64
}

var (
	tenantCache   = make(map[int]*TenantCache)
	tenantDomainCache = make(map[string]*TenantCache)
	tenantCacheMutex  sync.RWMutex
)

func (t *Tenant) ToCache() *TenantCache {
	allowedGroups := strings.Split(t.AllowedGroups, ",")
	groups := make([]string, 0)
	for _, g := range allowedGroups {
		g = strings.TrimSpace(g)
		if g != "" {
			groups = append(groups, g)
		}
	}
	return &TenantCache{
		Id:                t.Id,
		Name:              t.Name,
		Domain:            t.Domain,
		Status:            t.Status,
		Logo:              t.Logo,
		Title:             t.Title,
		Subtitle:          t.Subtitle,
		Quota:             t.Quota,
		UsedQuota:         t.UsedQuota,
		DistributeQuota:   t.DistributeQuota,
		AllowedGroups:     groups,
		BaseRatio:         t.BaseRatio,
		EnableCustomRatio: t.EnableCustomRatio,
		OwnerId:           t.OwnerId,
		Settings:          t.Settings,
		CreatedAt:         t.CreatedAt,
		UpdatedAt:         t.UpdatedAt,
	}
}

// GetTenantByDomain 根据子域名获取分站
func GetTenantByDomain(domain string) (*Tenant, error) {
	tenantCacheMutex.RLock()
	if cache, ok := tenantDomainCache[domain]; ok {
		tenantCacheMutex.RUnlock()
		tenant := &Tenant{
			Id:                cache.Id,
			Name:              cache.Name,
			Domain:            cache.Domain,
			Status:            cache.Status,
			Logo:              cache.Logo,
			Title:             cache.Title,
			Subtitle:          cache.Subtitle,
			Quota:             cache.Quota,
			UsedQuota:         cache.UsedQuota,
			DistributeQuota:   cache.DistributeQuota,
			AllowedGroups:     strings.Join(cache.AllowedGroups, ","),
			BaseRatio:         cache.BaseRatio,
			EnableCustomRatio: cache.EnableCustomRatio,
			OwnerId:           cache.OwnerId,
			Settings:          cache.Settings,
			CreatedAt:         cache.CreatedAt,
			UpdatedAt:         cache.UpdatedAt,
		}
		return tenant, nil
	}
	tenantCacheMutex.RUnlock()

	var tenant Tenant
	err := DB.Where("domain = ?", domain).First(&tenant).Error
	if err != nil {
		return nil, err
	}
	cache := tenant.ToCache()
	tenantCacheMutex.Lock()
	tenantCache[tenant.Id] = cache
	tenantDomainCache[domain] = cache
	tenantCacheMutex.Unlock()
	return &tenant, nil
}

// GetTenantById 根据ID获取分站
func GetTenantById(id int) (*Tenant, error) {
	if id == 0 {
		return nil, errors.New("tenant id is empty")
	}

	tenantCacheMutex.RLock()
	if cache, ok := tenantCache[id]; ok {
		tenantCacheMutex.RUnlock()
		tenant := &Tenant{
			Id:                cache.Id,
			Name:              cache.Name,
			Domain:            cache.Domain,
			Status:            cache.Status,
			Logo:              cache.Logo,
			Title:             cache.Title,
			Subtitle:          cache.Subtitle,
			Quota:             cache.Quota,
			UsedQuota:         cache.UsedQuota,
			DistributeQuota:   cache.DistributeQuota,
			AllowedGroups:     strings.Join(cache.AllowedGroups, ","),
			BaseRatio:         cache.BaseRatio,
			EnableCustomRatio: cache.EnableCustomRatio,
			OwnerId:           cache.OwnerId,
			Settings:          cache.Settings,
			CreatedAt:         cache.CreatedAt,
			UpdatedAt:         cache.UpdatedAt,
		}
		return tenant, nil
	}
	tenantCacheMutex.RUnlock()

	var tenant Tenant
	err := DB.First(&tenant, id).Error
	if err != nil {
		return nil, err
	}
	cache := tenant.ToCache()
	tenantCacheMutex.Lock()
	tenantCache[tenant.Id] = cache
	tenantDomainCache[tenant.Domain] = cache
	tenantCacheMutex.Unlock()
	return &tenant, nil
}

// GetTenantCache 获取分站缓存
func GetTenantCache(tenantId int) (*TenantCache, error) {
	tenantCacheMutex.RLock()
	if cache, ok := tenantCache[tenantId]; ok {
		tenantCacheMutex.RUnlock()
		return cache, nil
	}
	tenantCacheMutex.RUnlock()

	tenant, err := GetTenantById(tenantId)
	if err != nil {
		return nil, err
	}
	return tenant.ToCache(), nil
}

// InvalidateTenantCache 使分站缓存失效
func InvalidateTenantCache(tenantId int) {
	tenantCacheMutex.Lock()
	if cache, ok := tenantCache[tenantId]; ok {
		delete(tenantDomainCache, cache.Domain)
		delete(tenantCache, tenantId)
	}
	tenantCacheMutex.Unlock()
}

// InvalidateTenantCacheByDomain 根据域名使分站缓存失效
func InvalidateTenantCacheByDomain(domain string) {
	tenantCacheMutex.Lock()
	if cache, ok := tenantDomainCache[domain]; ok {
		delete(tenantCache, cache.Id)
		delete(tenantDomainCache, domain)
	}
	tenantCacheMutex.Unlock()
}

// GetAllTenants 获取所有分站
func GetAllTenants() ([]*Tenant, error) {
	var tenants []*Tenant
	err := DB.Order("id asc").Find(&tenants).Error
	return tenants, err
}

// CreateTenant 创建分站
func CreateTenant(tenant *Tenant) error {
	if tenant.Domain == "" {
		return errors.New("domain is required")
	}
	// 检查域名是否已存在
	var existing Tenant
	if err := DB.Where("domain = ?", tenant.Domain).First(&existing).Error; err == nil {
		return errors.New("domain already exists")
	}
	result := DB.Create(tenant)
	if result.Error != nil {
		return result.Error
	}
	// 更新缓存
	cache := tenant.ToCache()
	tenantCacheMutex.Lock()
	tenantCache[tenant.Id] = cache
	tenantDomainCache[tenant.Domain] = cache
	tenantCacheMutex.Unlock()
	return nil
}

// UpdateTenant 更新分站
func UpdateTenant(tenant *Tenant) error {
	if tenant.Id == 0 {
		return errors.New("tenant id is empty")
	}
	oldTenant, err := GetTenantById(tenant.Id)
	if err != nil {
		return err
	}
	result := DB.Save(tenant)
	if result.Error != nil {
		return result.Error
	}
	// 使旧缓存失效
	InvalidateTenantCacheByDomain(oldTenant.Domain)
	InvalidateTenantCache(tenant.Id)
	// 重新加载缓存
	cache := tenant.ToCache()
	tenantCacheMutex.Lock()
	tenantCache[tenant.Id] = cache
	tenantDomainCache[tenant.Domain] = cache
	tenantCacheMutex.Unlock()
	return nil
}

// DeleteTenant 删除分站
func DeleteTenant(id int) error {
	tenant, err := GetTenantById(id)
	if err != nil {
		return err
	}
	if tenant.Id == 1 {
		return errors.New("cannot delete main tenant")
	}
	// 检查是否有分站用户
	var count int64
	DB.Model(&User{}).Where("tenant_id = ?", id).Count(&count)
	if count > 0 {
		return errors.New("tenant has users, cannot delete")
	}
	result := DB.Delete(&Tenant{}, id)
	if result.Error != nil {
		return result.Error
	}
	// 使缓存失效
	InvalidateTenantCacheByDomain(tenant.Domain)
	InvalidateTenantCache(id)
	return nil
}

// CalculateDistributableQuota 计算可分配给用户的额度
func (t *Tenant) CalculateDistributableQuota() int64 {
	return t.Quota - t.UsedQuota - t.DistributeQuota
}

// AllocateQuotaToUser 分配额度给用户
func (t *Tenant) AllocateQuotaToUser(userId int, quota int64) error {
	if t.Id == 0 {
		return errors.New("tenant id is empty")
	}
	if quota <= 0 {
		return errors.New("quota must be positive")
	}
	if t.CalculateDistributableQuota() < quota {
		return errors.New("insufficient distributable quota")
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		// 更新分站已分配额度
		if err := tx.Model(&Tenant{}).Where("id = ?", t.Id).Update("distribute_quota", gorm.Expr("distribute_quota + ?", quota)).Error; err != nil {
			return err
		}
		// 更新用户分站额度
		if err := tx.Model(&User{}).Where("id = ?", userId).Updates(map[string]interface{}{
			"tenant_id":        t.Id,
			"tenant_quota":     gorm.Expr("tenant_quota + ?", quota),
		}).Error; err != nil {
			return err
		}
		// 记录日志
		RecordLog(userId, LogTypeSystem, "分站 "+t.Name+" 分配额度 "+strconv.FormatInt(quota, 10))
		return nil
	})
}

// IncreaseTenantQuota 增加分站额度 (站长充值)
func (t *Tenant) IncreaseTenantQuota(quota int64) error {
	if t.Id == 0 {
		return errors.New("tenant id is empty")
	}
	if quota <= 0 {
		return errors.New("quota must be positive")
	}
	return DB.Model(&Tenant{}).Where("id = ?", t.Id).Update("quota", gorm.Expr("quota + ?", quota)).Error
}

// DecreaseTenantUsedQuota 减少分站已用额度
func (t *Tenant) DecreaseTenantUsedQuota(quota int64) error {
	if t.Id == 0 {
		return errors.New("tenant id is empty")
	}
	return DB.Model(&Tenant{}).Where("id = ?", t.Id).Updates(map[string]interface{}{
		"used_quota": gorm.Expr("used_quota - ?", quota),
	}).Error
}

// IncreaseTenantDistributeQuota 增加分站已分配额度
func (t *Tenant) IncreaseTenantDistributeQuota(quota int64) error {
	if t.Id == 0 {
		return errors.New("tenant id is empty")
	}
	return DB.Model(&Tenant{}).Where("id = ?", t.Id).Updates(map[string]interface{}{
		"distribute_quota": gorm.Expr("distribute_quota + ?", quota),
	}).Error
}

// DecreaseTenantDistributeQuota 减少分站已分配额度
func (t *Tenant) DecreaseTenantDistributeQuota(quota int64) error {
	if t.Id == 0 {
		return errors.New("tenant id is empty")
	}
	return DB.Model(&Tenant{}).Where("id = ?", t.Id).Updates(map[string]interface{}{
		"distribute_quota": gorm.Expr("distribute_quota - ?", quota),
	}).Error
}

// ConsumeUserTenantQuota 消费用户分站额度
func ConsumeUserTenantQuota(userId int, quota int64) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		// 获取用户信息
		var user User
		if err := tx.First(&user, userId).Error; err != nil {
			return err
		}
		if user.TenantId == nil || *user.TenantId == 0 {
			return errors.New("user does not belong to any tenant")
		}
		if user.TenantQuota < quota {
			return errors.New("insufficient tenant quota")
		}
		// 更新用户分站额度
		if err := tx.Model(&User{}).Where("id = ?", userId).Updates(map[string]interface{}{
			"tenant_quota":       gorm.Expr("tenant_quota - ?", quota),
			"tenant_used_quota":  gorm.Expr("tenant_used_quota + ?", quota),
		}).Error; err != nil {
			return err
		}
		// 更新分站已使用额度
		if err := tx.Model(&Tenant{}).Where("id = ?", *user.TenantId).Updates(map[string]interface{}{
			"used_quota":         gorm.Expr("used_quota + ?", quota),
		}).Error; err != nil {
			return err
		}
		return nil
	})
}

// RefundUserTenantQuota 退还用户分站额度
func RefundUserTenantQuota(userId int, quota int64) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		// 获取用户信息
		var user User
		if err := tx.First(&user, userId).Error; err != nil {
			return err
		}
		if user.TenantId == nil || *user.TenantId == 0 {
			return errors.New("user does not belong to any tenant")
		}
		// 更新用户分站额度
		if err := tx.Model(&User{}).Where("id = ?", userId).Updates(map[string]interface{}{
			"tenant_quota":       gorm.Expr("tenant_quota + ?", quota),
			"tenant_used_quota":  gorm.Expr("tenant_used_quota - ?", quota),
		}).Error; err != nil {
			return err
		}
		// 更新分站已使用额度
		if err := tx.Model(&Tenant{}).Where("id = ?", *user.TenantId).Updates(map[string]interface{}{
			"used_quota":         gorm.Expr("used_quota - ?", quota),
		}).Error; err != nil {
			return err
		}
		return nil
	})
}

// GetUserTenantId 获取用户所属分站ID
func GetUserTenantId(userId int) *int {
	var user User
	if err := DB.Select("tenant_id").Where("id = ?", userId).First(&user).Error; err != nil {
		return nil
	}
	return user.TenantId
}

// GetTenantOwner 获取分站站长
func GetTenantOwner(tenantId int) (*User, error) {
	var tenant Tenant
	if err := DB.Select("owner_id").First(&tenant, tenantId).Error; err != nil {
		return nil, err
	}
	if tenant.OwnerId == 0 {
		return nil, errors.New("tenant has no owner")
	}
	return GetUserById(tenant.OwnerId, false)
}

// IsStationOwner 检查用户是否为某分站管理员
func IsStationOwner(userId int, tenantId int) bool {
	var user User
	if err := DB.Where("id = ? AND role = ?", userId, common.RoleStationOwner).First(&user).Error; err != nil {
		return false
	}
	if user.TenantId == nil || *user.TenantId != tenantId {
		return false
	}
	return true
}

// EnsureMainTenant 确保主站分站存在
func EnsureMainTenant() error {
	var count int64
	DB.Model(&Tenant{}).Count(&count)
	if count > 0 {
		return nil
	}

	mainTenant := &Tenant{
		Id:       1,
		Name:     "主站",
		Domain:   "main",
		Status:   TenantStatusEnabled,
		Title:    common.SystemName,
		Logo:     common.Logo,
		OwnerId:  0, // 主站没有站长
	}
	if err := DB.Create(mainTenant).Error; err != nil {
		// 如果已经存在则忽略
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return nil
		}
		return err
	}
	return nil
}
