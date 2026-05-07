package tenant_setting

import (
	"sync"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
)

type tenantPersistedSettings struct {
	ModelRatios map[string]float64 `json:"model_ratios"`
}

// TenantRatioConfig 分站倍率配置
type TenantRatioConfig struct {
	BaseRatio float64 `json:"base_ratio"` // 基础倍率加成，默认 1.0
	ModelRatios map[string]float64 `json:"model_ratios"` // 模型特定倍率覆盖
}

// TenantRatioSetting 分站倍率设置管理器
type TenantRatioSetting struct {
	configs map[int]*TenantRatioConfig
	mutex   sync.RWMutex
}

var tenantRatioSetting *TenantRatioSetting
var once sync.Once

// GetTenantRatioSetting 获取分站倍率设置单例
func GetTenantRatioSetting() *TenantRatioSetting {
	once.Do(func() {
		tenantRatioSetting = &TenantRatioSetting{
			configs: make(map[int]*TenantRatioConfig),
		}
	})
	return tenantRatioSetting
}

// LoadFromTenants 从数据库加载分站倍率配置
func (s *TenantRatioSetting) LoadFromTenants() error {
	tenants, err := model.GetAllTenants()
	if err != nil {
		return err
	}

	s.mutex.Lock()
	defer s.mutex.Unlock()
	s.configs = make(map[int]*TenantRatioConfig)

	for _, tenant := range tenants {
		settings := tenantPersistedSettings{}
		if tenant.Settings != "" {
			_ = common.UnmarshalJsonStr(tenant.Settings, &settings)
		}
		if settings.ModelRatios == nil {
			settings.ModelRatios = make(map[string]float64)
		}

		config := &TenantRatioConfig{
			BaseRatio:   tenant.BaseRatio,
			ModelRatios: settings.ModelRatios,
		}
		s.configs[tenant.Id] = config
	}

	return nil
}

// GetBaseRatio 获取分站基础倍率
func (s *TenantRatioSetting) GetBaseRatio(tenantId int) float64 {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	if config, ok := s.configs[tenantId]; ok {
		return config.BaseRatio
	}
	return 1.0 // 默认无加成
}

// GetModelRatio 获取分站特定模型倍率
func (s *TenantRatioSetting) GetModelRatio(tenantId int, modelName string) (float64, bool) {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	if config, ok := s.configs[tenantId]; ok {
		if ratio, ok := config.ModelRatios[modelName]; ok {
			return ratio, true
		}
	}
	return 0, false
}

// SetBaseRatio 设置分站基础倍率
func (s *TenantRatioSetting) SetBaseRatio(tenantId int, ratio float64) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if _, ok := s.configs[tenantId]; !ok {
		s.configs[tenantId] = &TenantRatioConfig{
			BaseRatio:   ratio,
			ModelRatios: make(map[string]float64),
		}
	} else {
		s.configs[tenantId].BaseRatio = ratio
	}
}

// SetModelRatio 设置分站特定模型倍率
func (s *TenantRatioSetting) SetModelRatio(tenantId int, modelName string, ratio float64) {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	if _, ok := s.configs[tenantId]; !ok {
		s.configs[tenantId] = &TenantRatioConfig{
			BaseRatio:   1.0,
			ModelRatios: make(map[string]float64),
		}
	}
	s.configs[tenantId].ModelRatios[modelName] = ratio
}

// RemoveTenantConfig 移除分站配置
func (s *TenantRatioSetting) RemoveTenantConfig(tenantId int) {
	s.mutex.Lock()
	defer s.mutex.Unlock()
	delete(s.configs, tenantId)
}

// CalculateTenantRatio 计算分站用户的实际倍率
// 这个函数用于在计费时应用分站加成
func CalculateTenantRatio(tenantId int, baseRatio float64) float64 {
	tenantRatio := GetTenantRatioSetting().GetBaseRatio(tenantId)
	return baseRatio * tenantRatio
}

// GetTenantAllowedGroups 获取分站允许的渠道分组
func GetTenantAllowedGroups(tenantId int) []string {
	cache, err := model.GetTenantCache(tenantId)
	if err != nil {
		return nil
	}
	return cache.AllowedGroups
}

// CanAccessGroup 检查分站是否有权访问某个渠道分组
func CanAccessGroup(tenantId int, group string) bool {
	allowedGroups := GetTenantAllowedGroups(tenantId)
	if tenantId == 1 { // 主站可以访问所有分组
		return true
	}
	for _, allowed := range allowedGroups {
		if allowed == group {
			return true
		}
	}
	return len(allowedGroups) == 0 // 如果没有配置，允许所有分组
}

// TenantQuotaInfo 分站额度信息
type TenantQuotaInfo struct {
	Id              int   `json:"id"`
	Quota           int64 `json:"quota"`
	UsedQuota       int64 `json:"used_quota"`
	DistributeQuota int64 `json:"distribute_quota"`
	AvailableQuota  int64 `json:"available_quota"` // 可分配额度
}

// GetTenantQuotaInfo 获取分站额度信息
func GetTenantQuotaInfo(tenantId int) (*TenantQuotaInfo, error) {
	tenant, err := model.GetTenantById(tenantId)
	if err != nil {
		return nil, err
	}
	return &TenantQuotaInfo{
		Id:              tenant.Id,
		Quota:           tenant.Quota,
		UsedQuota:       tenant.UsedQuota,
		DistributeQuota: tenant.DistributeQuota,
		AvailableQuota:  tenant.Quota - tenant.UsedQuota - tenant.DistributeQuota,
	}, nil
}

// TenantStats 分站统计数据
type TenantStats struct {
	Id              int    `json:"id"`
	Name            string `json:"name"`
	Domain          string `json:"domain"`
	UserCount       int64  `json:"user_count"`
	TokenCount      int64  `json:"token_count"`
	TotalQuota      int64  `json:"total_quota"`
	UsedQuota       int64  `json:"used_quota"`
	DistributeQuota int64  `json:"distribute_quota"`
	AvailableQuota  int64  `json:"available_quota"`
	Status          int    `json:"status"`
}

// GetTenantStats 获取分站统计数据
func GetTenantStats(tenantId int) (*TenantStats, error) {
	tenant, err := model.GetTenantById(tenantId)
	if err != nil {
		return nil, err
	}

	var userCount int64
	model.DB.Model(&model.User{}).Where("tenant_id = ?", tenantId).Count(&userCount)

	var tokenCount int64
	model.DB.Model(&model.Token{}).Where("tenant_id = ?", tenantId).Count(&tokenCount)

	return &TenantStats{
		Id:              tenant.Id,
		Name:            tenant.Name,
		Domain:          tenant.Domain,
		UserCount:        userCount,
		TokenCount:       tokenCount,
		TotalQuota:       tenant.Quota,
		UsedQuota:        tenant.UsedQuota,
		DistributeQuota:  tenant.DistributeQuota,
		AvailableQuota:   tenant.Quota - tenant.UsedQuota - tenant.DistributeQuota,
		Status:          tenant.Status,
	}, nil
}

// SyncFromDatabase 从数据库同步配置
func (s *TenantRatioSetting) SyncFromDatabase() error {
	return s.LoadFromTenants()
}
