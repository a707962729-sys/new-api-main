package controller

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/QuantumNous/new-api/setting/tenant_setting"

	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
	waffoOrder "github.com/waffo-com/waffo-go/types/order"
)

type tenantPersistedSettings struct {
	ModelRatios map[string]float64 `json:"model_ratios"`
}

type tenantInfoResponse struct {
	model.Tenant
	UserCount   int64  `json:"user_count"`
	TokenCount  int64  `json:"token_count"`
	ModelRatios string `json:"model_ratios"`
}

func getTenantPersistedSettings(raw string) tenantPersistedSettings {
	settings := tenantPersistedSettings{
		ModelRatios: make(map[string]float64),
	}
	if strings.TrimSpace(raw) == "" {
		return settings
	}
	if err := common.UnmarshalJsonStr(raw, &settings); err != nil {
		return tenantPersistedSettings{ModelRatios: make(map[string]float64)}
	}
	if settings.ModelRatios == nil {
		settings.ModelRatios = make(map[string]float64)
	}
	return settings
}

func serializeTenantModelRatios(modelRatios map[string]float64) string {
	if modelRatios == nil {
		modelRatios = make(map[string]float64)
	}
	encoded, err := common.Marshal(modelRatios)
	if err != nil {
		return "{}"
	}
	return string(encoded)
}

func buildTenantInfoResponse(tenant *model.Tenant, stats *tenant_setting.TenantStats) tenantInfoResponse {
	settings := getTenantPersistedSettings(tenant.Settings)
	response := tenantInfoResponse{
		Tenant:      *tenant,
		ModelRatios: serializeTenantModelRatios(settings.ModelRatios),
	}
	if stats != nil {
		response.UserCount = stats.UserCount
		response.TokenCount = stats.TokenCount
	}
	return response
}

// GetAllTenants 获取所有分站 (管理员)
func GetAllTenants(c *gin.Context) {
	tenants, err := model.GetAllTenants()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "获取分站列表失败",
		})
		return
	}

	// 转换为前端需要的格式，包含统计数据
	type TenantResponse struct {
		model.Tenant
		UserCount  int64 `json:"user_count"`
		TokenCount int64 `json:"token_count"`
	}

	responses := make([]TenantResponse, 0, len(tenants))
	for _, t := range tenants {
		stats, _ := tenant_setting.GetTenantStats(t.Id)
		responses = append(responses, TenantResponse{
			Tenant:     *t,
			UserCount:  stats.UserCount,
			TokenCount: stats.TokenCount,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    responses,
	})
}

// GetTenant 获取指定分站
func GetTenant(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无效的分站ID",
		})
		return
	}

	tenant, err := model.GetTenantById(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "分站不存在",
		})
		return
	}

	stats, _ := tenant_setting.GetTenantStats(id)
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"tenant": tenant,
			"stats":  stats,
		},
	})
}

// CreateTenant 创建新分站 (管理员)
func CreateTenant(c *gin.Context) {
	var req struct {
		Name          string  `json:"name" binding:"required"`
		Domain        string  `json:"domain" binding:"required"`
		OwnerUsername string  `json:"owner_username" binding:"required"` // 站长用户名
		Title         string  `json:"title"`
		Logo          string  `json:"logo"`
		Subtitle      string  `json:"subtitle"`
		Quota         int64   `json:"quota"`
		BaseRatio     float64 `json:"base_ratio"`
		AllowedGroups string  `json:"allowed_groups"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "请求参数错误",
		})
		return
	}

	// 查找站长用户
	var owner model.User
	if err := model.DB.Where("username = ?", req.OwnerUsername).First(&owner).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "站长用户不存在",
		})
		return
	}

	// 检查用户是否已经是其他分站的站长
	if owner.TenantId != nil && *owner.TenantId != 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "该用户已经是其他分站的站长",
		})
		return
	}

	// 创建分站
		tenant := &model.Tenant{
			Name:          req.Name,
			Domain:        req.Domain,
			Title:         req.Title,
			Logo:          req.Logo,
			Subtitle:      req.Subtitle,
			Status:        model.TenantStatusEnabled,
			OwnerId:       owner.Id,
			Quota:         req.Quota,
			BaseRatio:     req.BaseRatio,
			AllowedGroups: req.AllowedGroups,
		}

	if err := model.CreateTenant(tenant); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	// 更新用户角色和分站ID
	owner.Role = common.RoleStationOwner
	owner.TenantId = &tenant.Id
	model.DB.Save(&owner)

	// 重新加载分站倍率配置
	tenant_setting.GetTenantRatioSetting().SyncFromDatabase()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    tenant,
	})
}

// UpdateTenant 更新分站配置 (管理员)
func UpdateTenant(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无效的分站ID",
		})
		return
	}

	var req struct {
		Name          string  `json:"name"`
		Domain        string  `json:"domain"`
		Status        int     `json:"status"`
		Title         string  `json:"title"`
		Logo          string  `json:"logo"`
		Subtitle      string  `json:"subtitle"`
		BaseRatio     float64 `json:"base_ratio"`
		AllowedGroups string  `json:"allowed_groups"`
		EnableCustomRatio *bool `json:"enable_custom_ratio"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "请求参数错误",
		})
		return
	}

	tenant, err := model.GetTenantById(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "分站不存在",
		})
		return
	}

	// 更新字段
	if req.Name != "" {
		tenant.Name = req.Name
	}
	if req.Domain != "" {
		tenant.Domain = req.Domain
	}
	if req.Status > 0 {
		tenant.Status = req.Status
	}
	if req.Title != "" {
		tenant.Title = req.Title
	}
	if req.Logo != "" {
		tenant.Logo = req.Logo
	}
	if req.Subtitle != "" {
		tenant.Subtitle = req.Subtitle
	}
	if req.BaseRatio > 0 {
		tenant.BaseRatio = req.BaseRatio
	}
	if req.AllowedGroups != "" {
		tenant.AllowedGroups = req.AllowedGroups
	}
	if req.EnableCustomRatio != nil {
		tenant.EnableCustomRatio = *req.EnableCustomRatio
	}

	if err := model.UpdateTenant(tenant); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	// 重新加载分站倍率配置
	tenant_setting.GetTenantRatioSetting().SyncFromDatabase()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    tenant,
	})
}

// DeleteTenant 删除分站 (管理员)
func DeleteTenant(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无效的分站ID",
		})
		return
	}

	if err := model.DeleteTenant(id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	// 移除分站倍率配置
	tenant_setting.GetTenantRatioSetting().RemoveTenantConfig(id)

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "删除成功",
	})
}

// AllocateQuotaToTenant 分配额度给分站 (管理员)
func AllocateQuotaToTenant(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无效的分站ID",
		})
		return
	}

	var req struct {
		Quota int64 `json:"quota" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "请求参数错误",
		})
		return
	}

	tenant, err := model.GetTenantById(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "分站不存在",
		})
		return
	}

	if err := tenant.IncreaseTenantQuota(req.Quota); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	// 记录管理员操作日志
	operatorId := c.GetInt("id")
	model.RecordLog(operatorId, model.LogTypeSystem, "管理员分配 "+strconv.FormatInt(req.Quota, 10)+" 额度给分站 "+tenant.Name)

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "分配成功",
		"data": gin.H{
			"new_quota": tenant.Quota + req.Quota,
		},
	})
}

// SetTenantAllowedGroups 设置分站可用渠道分组 (管理员)
func SetTenantAllowedGroups(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无效的分站ID",
		})
		return
	}

	var req struct {
		AllowedGroups string `json:"allowed_groups" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "请求参数错误",
		})
		return
	}

	tenant, err := model.GetTenantById(id)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "分站不存在",
		})
		return
	}

	tenant.AllowedGroups = req.AllowedGroups
	if err := model.UpdateTenant(tenant); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "设置成功",
	})
}

// GetTenantInfo 分站管理员获取分站信息
func GetTenantInfo(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	stats, _ := tenant_setting.GetTenantStats(tenant.Id)
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    buildTenantInfoResponse(tenant, stats),
	})
}

// UpdateTenantSettings 分站管理员更新分站设置
func UpdateTenantSettings(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	var req struct {
		Name        *string  `json:"name"`
		Title       *string  `json:"title"`
		Logo        *string  `json:"logo"`
		Subtitle    *string  `json:"subtitle"`
		BaseRatio   *float64 `json:"base_ratio"`
		ModelRatios *string  `json:"model_ratios"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "请求参数错误",
		})
		return
	}

	settings := getTenantPersistedSettings(tenant.Settings)

	// 更新分站设置
	if req.Name != nil {
		tenant.Name = *req.Name
	}
	if req.Title != nil {
		tenant.Title = *req.Title
	}
	if req.Logo != nil {
		tenant.Logo = *req.Logo
	}
	if req.Subtitle != nil {
		tenant.Subtitle = *req.Subtitle
	}
	if req.BaseRatio != nil && *req.BaseRatio > 0 {
		tenant.BaseRatio = *req.BaseRatio
		tenant.EnableCustomRatio = true
	}
	if req.ModelRatios != nil {
		if strings.TrimSpace(*req.ModelRatios) == "" {
			settings.ModelRatios = make(map[string]float64)
		} else {
			parsed := make(map[string]float64)
			if err := common.UnmarshalJsonStr(*req.ModelRatios, &parsed); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"message": "模型倍率 JSON 格式错误",
				})
				return
			}
			settings.ModelRatios = parsed
		}
		tenant.EnableCustomRatio = true
	}

	settingsBytes, err := common.Marshal(settings)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "保存分站设置失败",
		})
		return
	}
	tenant.Settings = string(settingsBytes)

	if err := model.UpdateTenant(tenant); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	// 重新加载分站倍率配置
	tenant_setting.GetTenantRatioSetting().SyncFromDatabase()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    tenant,
	})
}

// GetTenantQuota 分站管理员获取分站额度信息
func GetTenantQuota(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	info, err := tenant_setting.GetTenantQuotaInfo(tenant.Id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "获取额度信息失败",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    info,
	})
}

// DistributeQuota 分站管理员分配额度给用户
func DistributeQuota(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	var req struct {
		UserId int   `json:"user_id" binding:"required"`
		Quota  int64 `json:"quota" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "请求参数错误",
		})
		return
	}

	// 检查用户是否属于此分站
	var user model.User
	if err := model.DB.Where("id = ? AND tenant_id = ?", req.UserId, tenant.Id).First(&user).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "用户不存在或不属于此分站",
		})
		return
	}

	// 检查可分配额度
	if tenant.CalculateDistributableQuota() < req.Quota {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "可分配额度不足",
		})
		return
	}

	// 调用分站的额度分配方法
	if err := tenant.AllocateQuotaToUser(req.UserId, req.Quota); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "分配成功",
	})
}

// GetTenantUsers 分站管理员获取分站用户列表
// 支持 all=true 参数，返回所有用户（用于下拉框，不分页）
func GetTenantUsers(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	// all=true: 返回所有用户（用于下拉框）
	if c.Query("all") == "true" {
		var users []model.User
		model.DB.Where("tenant_id = ?", tenant.Id).Order("id desc").Find(&users)
		// 只返回 Id 和 Username 字段，减少数据传输
		type UserOption struct {
			Id       int    `json:"id"`
			Username string `json:"username"`
			Email    string `json:"email"`
		}
		options := make([]UserOption, len(users))
		for i, u := range users {
			options[i] = UserOption{Id: u.Id, Username: u.Username, Email: u.Email}
		}
		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"data":    options,
		})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	var total int64
	model.DB.Model(&model.User{}).Where("tenant_id = ?", tenant.Id).Count(&total)

	var users []model.User
	offset := (page - 1) * pageSize
	model.DB.Where("tenant_id = ?", tenant.Id).Order("id desc").Limit(pageSize).Offset(offset).Find(&users)

	// 隐藏密码
	for i := range users {
		users[i].Password = ""
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"users": users,
			"total": total,
			"page":  page,
		},
	})
}

// CreateTenantUser 分站管理员创建用户
func CreateTenantUser(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	var req struct {
		Username    string `json:"username" binding:"required"`
		Password    string `json:"password" binding:"required"`
		DisplayName string `json:"display_name"`
		Email       string `json:"email"`
		Quota       int64  `json:"quota"` // 初始分配额度
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "请求参数错误",
		})
		return
	}

	// 检查用户名是否已存在
	exists, _ := model.CheckUserExistOrDeleted(req.Username, req.Email)
	if exists {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "用户名或邮箱已存在",
		})
		return
	}

	// 检查可分配额度
	if req.Quota > 0 && tenant.CalculateDistributableQuota() < req.Quota {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "可分配额度不足",
		})
		return
	}

	// 创建用户
	user := &model.User{
		Username: req.Username,
		Password: req.Password,
		Role:     common.RoleCommonUser,
		Status:   common.UserStatusEnabled,
		Group:    "default",
		Quota:    0, // 分站用户不使用主站额度
	}

	// 设置分站ID
	user.TenantId = &tenant.Id

	if req.DisplayName != "" {
		user.DisplayName = req.DisplayName
	} else {
		user.DisplayName = req.Username
	}
	if req.Email != "" {
		user.Email = req.Email
	}

	if err := user.Insert(0); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	// 如果有初始额度，分配给用户
	if req.Quota > 0 {
		if err := tenant.AllocateQuotaToUser(user.Id, req.Quota); err != nil {
			// 不影响用户创建，只是额度分配失败
			common.SysLog("分配初始额度失败: " + err.Error())
		}
	}

	user.Password = "" // 隐藏密码
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    user,
	})
}

// UpdateTenantUser 分站管理员更新用户
func UpdateTenantUser(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无效的用户ID",
		})
		return
	}

	// 检查用户是否属于此分站
	var user model.User
	if err := model.DB.Where("id = ? AND tenant_id = ?", id, tenant.Id).First(&user).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "用户不存在或不属于此分站",
		})
		return
	}

	var req struct {
		DisplayName string `json:"display_name"`
		Email       string `json:"email"`
		Status      int    `json:"status"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "请求参数错误",
		})
		return
	}

	updates := make(map[string]interface{})
	if req.DisplayName != "" {
		updates["display_name"] = req.DisplayName
	}
	if req.Email != "" {
		updates["email"] = req.Email
	}
	if req.Status > 0 {
		updates["status"] = req.Status
	}

	if len(updates) > 0 {
		model.DB.Model(&user).Updates(updates)
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "更新成功",
	})
}

// DeleteTenantUser 分站管理员删除用户
func DeleteTenantUser(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无效的用户ID",
		})
		return
	}

	// 不能删除自己
	currentUserId := c.GetInt("id")
	if id == currentUserId {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "不能删除自己",
		})
		return
	}

	// 检查用户是否属于此分站
	var user model.User
	if err := model.DB.Where("id = ? AND tenant_id = ?", id, tenant.Id).First(&user).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"success": false,
			"message": "用户不存在或不属于此分站",
		})
		return
	}

	// 删除用户
	if err := model.DeleteUserById(id); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "删除成功",
	})
}

// GetTenantLogs 分站管理员获取消费日志
func GetTenantLogs(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "50"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 50
	}

	// 获取分站所有用户ID
	var userIds []int
	model.DB.Model(&model.User{}).Where("tenant_id = ?", tenant.Id).Pluck("id", &userIds)

	if len(userIds) == 0 {
		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"data": gin.H{
				"logs":  []interface{}{},
				"total": 0,
				"page":  page,
			},
		})
		return
	}

	var total int64
	model.DB.Model(&model.Log{}).Where("user_id IN ?", userIds).Count(&total)

	var logs []model.Log
	offset := (page - 1) * pageSize
	model.DB.Where("user_id IN ?", userIds).Order("id desc").Limit(pageSize).Offset(offset).Find(&logs)

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"logs":  logs,
			"total": total,
			"page":  page,
		},
	})
}

type TenantTopUpRequest struct {
	Amount        int64  `json:"amount"`
	PaymentMethod string `json:"payment_method"`
}

// TopUpRequest 分站管理员充值
func TopUpRequest(c *gin.Context) {
	tenant := middleware.GetTenant(c)
	if tenant == nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "无法获取分站信息",
		})
		return
	}

	var req TenantTopUpRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "参数错误",
		})
		return
	}

	if req.Amount <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "充值金额必须大于0",
		})
		return
	}

	// 验证支付方式
	if !operation_setting.ContainsPayMethod(req.PaymentMethod) && !isStripeTopUpEnabled() && !isCreemTopUpEnabled() && !isWaffoTopUpEnabled() && !isWaffoPancakeTopUpEnabled() {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "支付方式不存在",
		})
		return
	}

	// 根据支付方式处理不同的充值逻辑
	switch req.PaymentMethod {
	case model.PaymentMethodStripe:
		handleStripeTopUp(c, tenant, req.Amount)
	case model.PaymentMethodCreem:
		handleCreemTopUp(c, tenant, req.Amount)
	case model.PaymentMethodWaffo:
		handleWaffoTopUp(c, tenant, req.Amount)
	case model.PaymentMethodWaffoPancake:
		handleWaffoPancakeTopUp(c, tenant, req.Amount)
	default:
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "不支持的支付方式",
		})
	}
}

func handleStripeTopUp(c *gin.Context, tenant *model.Tenant, amount int64) {
	if !isStripeTopUpEnabled() {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Stripe 支付未启用",
		})
		return
	}

	if amount > 10000 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "充值数量不能大于 10000",
		})
		return
	}

	// 计算金额
	payMoney := float64(amount) * setting.StripeUnitPrice
	if payMoney < float64(setting.StripeMinTopUp) {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": fmt.Sprintf("充值金额不能小于 %d USD", setting.StripeMinTopUp),
		})
		return
	}

	// 生成唯一订单号
	reference := fmt.Sprintf("tenant-ref-%d-%d-%s", tenant.Id, time.Now().UnixMilli(), common.GetRandomString(4))
	referenceId := "TNT_" + common.Sha1([]byte(reference))

	// 创建充值记录
	topUp := &model.TopUp{
		UserId:          0,
		TenantId:        &tenant.Id,
		Amount:          amount,
		Money:           payMoney,
		TradeNo:         referenceId,
		PaymentMethod:   model.PaymentMethodStripe,
		PaymentProvider: model.PaymentProviderStripe,
		CreateTime:      time.Now().Unix(),
		Status:          common.TopUpStatusPending,
	}
	err := topUp.Insert()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "创建充值订单失败",
		})
		return
	}

	successURL := system_setting.ServerAddress + "/console/log"
	cancelURL := system_setting.ServerAddress + "/console/topup"

	payLink, err := genStripeLink(referenceId, "", "", amount, successURL, cancelURL)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "创建支付链接失败",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":     true,
		"payment_url": payLink,
		"trade_no":    referenceId,
	})
}

func handleCreemTopUp(c *gin.Context, tenant *model.Tenant, amount int64) {
	if !isCreemTopUpEnabled() {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Creem 支付未启用",
		})
		return
	}

	// 计算金额
	payMoney := float64(amount) * setting.CreemUnitPrice
	if payMoney <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "充值金额过低",
		})
		return
	}

	// 生成唯一订单号
	referenceId := fmt.Sprintf("TNT_CRM-%d-%d-%s", tenant.Id, time.Now().UnixMilli(), common.GetRandomString(4))

	// 创建充值记录
	topUp := &model.TopUp{
		UserId:          0,
		TenantId:        &tenant.Id,
		Amount:          amount,
		Money:           payMoney,
		TradeNo:         referenceId,
		PaymentMethod:   model.PaymentMethodCreem,
		PaymentProvider: model.PaymentProviderCreem,
		CreateTime:      time.Now().Unix(),
		Status:          common.TopUpStatusPending,
	}
	err := topUp.Insert()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "创建充值订单失败",
		})
		return
	}

	// 构建 Creem checkout URL
	product := &CreemProduct{
		ProductId: setting.CreemProductId,
		Name:      fmt.Sprintf("Tenant %s Quota Topup", tenant.Name),
		Price:     payMoney,
		Currency:  "USD",
		Quota:     amount,
	}

	checkoutUrl, err := genCreemLink(c.Request.Context(), referenceId, product, "", tenant.Name)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "创建支付链接失败",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":     true,
		"payment_url": checkoutUrl,
		"trade_no":    referenceId,
	})
}

func handleWaffoTopUp(c *gin.Context, tenant *model.Tenant, amount int64) {
	if !isWaffoTopUpEnabled() {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Waffo 支付未启用",
		})
		return
	}

	if amount < int64(setting.WaffoMinTopUp) {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": fmt.Sprintf("充值数量不能小于 %d", setting.WaffoMinTopUp),
		})
		return
	}

	// 计算金额
	payMoney := float64(amount) * setting.WaffoUnitPrice
	if payMoney < 0.01 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "充值金额过低",
		})
		return
	}

	// 生成唯一订单号
	merchantOrderId := fmt.Sprintf("TENANT_WAFFO-%d-%d-%s", tenant.Id, time.Now().UnixMilli(), common.GetRandomString(6))

	// 创建充值记录
	topUp := &model.TopUp{
		UserId:          0,
		TenantId:        &tenant.Id,
		Amount:          amount,
		Money:           payMoney,
		TradeNo:         merchantOrderId,
		PaymentMethod:   model.PaymentMethodWaffo,
		PaymentProvider: model.PaymentProviderWaffo,
		CreateTime:      time.Now().Unix(),
		Status:          common.TopUpStatusPending,
	}
	err := topUp.Insert()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "创建充值订单失败",
		})
		return
	}

	sdk, err := getWaffoSDK()
	if err != nil {
		topUp.Status = common.TopUpStatusFailed
		_ = topUp.Update()
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "支付配置错误",
		})
		return
	}

	callbackAddr := service.GetCallbackAddress()
	notifyUrl := callbackAddr + "/api/waffo/webhook"
	if setting.WaffoNotifyUrl != "" {
		notifyUrl = setting.WaffoNotifyUrl
	}
	returnUrl := system_setting.ServerAddress + "/console/topup"
	if setting.WaffoReturnUrl != "" {
		returnUrl = setting.WaffoReturnUrl
	}

	currency := getWaffoCurrency()
	createParams := &waffoOrder.CreateOrderParams{
		PaymentRequestID: merchantOrderId,
		MerchantOrderID:  merchantOrderId,
		OrderAmount:      formatWaffoAmount(payMoney, currency),
		OrderCurrency:    currency,
		OrderDescription: fmt.Sprintf("Tenant %s Quota Topup %d", tenant.Name, amount),
		OrderRequestedAt: time.Now().UTC().Format("2006-01-02T15:04:05.000Z"),
		NotifyURL:        notifyUrl,
		MerchantInfo: &waffoOrder.MerchantInfo{
			MerchantID: setting.WaffoMerchantId,
		},
		UserInfo: &waffoOrder.UserInfo{
			UserID:       fmt.Sprintf("tenant_%d", tenant.Id),
			UserTerminal: "WEB",
		},
		PaymentInfo: &waffoOrder.PaymentInfo{
			ProductName: "ONE_TIME_PAYMENT",
		},
		SuccessRedirectURL: returnUrl,
		FailedRedirectURL:  returnUrl,
	}

	resp, err := sdk.Order().Create(c.Request.Context(), createParams, nil)
	if err != nil || !resp.IsSuccess() {
		topUp.Status = common.TopUpStatusFailed
		_ = topUp.Update()
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "拉起支付失败",
		})
		return
	}

	orderData := resp.GetData()
	paymentUrl := orderData.FetchRedirectURL()
	if paymentUrl == "" {
		paymentUrl = orderData.OrderAction
	}

	c.JSON(http.StatusOK, gin.H{
		"success":     true,
		"payment_url": paymentUrl,
		"trade_no":    merchantOrderId,
	})
}

func handleWaffoPancakeTopUp(c *gin.Context, tenant *model.Tenant, amount int64) {
	if !isWaffoPancakeTopUpEnabled() {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "Waffo Pancake 支付未启用",
		})
		return
	}

	if amount < int64(setting.WaffoPancakeMinTopUp) {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": fmt.Sprintf("充值数量不能小于 %d", setting.WaffoPancakeMinTopUp),
		})
		return
	}

	// 计算金额
	payMoney := float64(amount) * setting.WaffoPancakeUnitPrice
	if payMoney < 0.01 {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": "充值金额过低",
		})
		return
	}

	// 生成唯一订单号
	tradeNo := fmt.Sprintf("TENANT_WP-%d-%d-%s", tenant.Id, time.Now().UnixMilli(), common.GetRandomString(6))

	// 创建充值记录
	topUp := &model.TopUp{
		UserId:          0,
		TenantId:        &tenant.Id,
		Amount:          amount,
		Money:           payMoney,
		TradeNo:         tradeNo,
		PaymentMethod:   model.PaymentMethodWaffoPancake,
		PaymentProvider: model.PaymentProviderWaffoPancake,
		CreateTime:      time.Now().Unix(),
		Status:          common.TopUpStatusPending,
	}
	err := topUp.Insert()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "创建充值订单失败",
		})
		return
	}

	expiresInSeconds := 45 * 60
	session, err := service.CreateWaffoPancakeCheckoutSession(c.Request.Context(), &service.WaffoPancakeCreateSessionParams{
		StoreID:     setting.WaffoPancakeStoreID,
		ProductID:   setting.WaffoPancakeProductID,
		ProductType: "onetime",
		Currency:    strings.ToUpper(strings.TrimSpace(setting.WaffoPancakeCurrency)),
		PriceSnapshot: &service.WaffoPancakePriceSnapshot{
			Amount:      decimal.NewFromFloat(payMoney).StringFixed(2),
			TaxIncluded: false,
			TaxCategory: "saas",
		},
		BuyerEmail:       "",
		SuccessURL:       getWaffoPancakeReturnURL(),
		ExpiresInSeconds: &expiresInSeconds,
	})
	if err != nil {
		topUp.Status = common.TopUpStatusFailed
		_ = topUp.Update()
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "拉起支付失败",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":       true,
		"payment_url":   session.CheckoutURL,
		"trade_no":      tradeNo,
		"session_id":    session.SessionID,
		"expires_at":    session.ExpiresAt,
	})
}

// GetUserTenantQuota 获取用户分站额度
func GetUserTenantQuota(c *gin.Context) {
	userId := c.GetInt("id")

	var user model.User
	if err := model.DB.First(&user, userId).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"success": false,
			"message": "获取用户信息失败",
		})
		return
	}

	if user.TenantId == nil || *user.TenantId == 0 {
		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"data": gin.H{
				"has_tenant": false,
			},
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"has_tenant": true,
			"tenant_id":  *user.TenantId,
			"quota":      user.TenantQuota,
			"used_quota": user.TenantUsedQuota,
			"available":  user.TenantQuota - user.TenantUsedQuota,
		},
	})
}
