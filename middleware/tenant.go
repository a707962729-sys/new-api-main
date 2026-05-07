package middleware

import (
	"net/http"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"

	"github.com/gin-gonic/gin"
)

// TenantResolver 分站识别中间件
// 根据请求的子域名识别分站，并将分站信息写入 Context
func TenantResolver() gin.HandlerFunc {
	return func(c *gin.Context) {
		// 跳过静态资源路径
		path := c.Request.URL.Path
		if strings.HasPrefix(path, "/dist/") || strings.HasPrefix(path, "/assets/") {
			c.Next()
			return
		}

		// 从 Host 中提取子域名
		host := c.Request.Host
		subdomain := extractSubdomain(host)

		// www 或空子域名表示主站
		if subdomain == "" || subdomain == "www" || subdomain == "api" {
			c.Next()
			return
		}

		// 查找分站信息
		tenant, err := model.GetTenantByDomain(subdomain)
		if err != nil {
			// 分站不存在，返回 404
			c.JSON(http.StatusNotFound, gin.H{
				"success": false,
				"message": "分站不存在或已停用",
			})
			c.Abort()
			return
		}

		// 检查分站状态
		if tenant.Status != model.TenantStatusEnabled {
			c.JSON(http.StatusForbidden, gin.H{
				"success": false,
				"message": "分站已停用",
			})
			c.Abort()
			return
		}

		// 将分站信息写入 Context
		c.Set(string(constant.ContextKeyTenantId), tenant.Id)
		c.Set(string(constant.ContextKeyTenant), tenant)
		c.Set(string(constant.ContextKeyTenantDomain), tenant.Domain)

		c.Next()
	}
}

// extractSubdomain 从 Host 中提取子域名
// 例如: station1.new-api.com -> station1
func extractSubdomain(host string) string {
	// 移除端口号
	if idx := strings.Index(host, ":"); idx != -1 {
		host = host[:idx]
	}

	// 处理 IP 地址的情况
	if strings.Contains(host, ".") {
		parts := strings.Split(host, ".")
		if len(parts) >= 3 {
			// 假设格式为: subdomain.domain.tld
			return parts[0]
		}
	}

	return ""
}

// GetTenantId 获取当前请求的分站ID
func GetTenantId(c *gin.Context) int {
	if v, exists := c.Get(string(constant.ContextKeyTenantId)); exists {
		if tenantId, ok := v.(int); ok {
			return tenantId
		}
	}
	return 0
}

// GetTenant 获取当前请求的分站信息
func GetTenant(c *gin.Context) *model.Tenant {
	if v, exists := c.Get(string(constant.ContextKeyTenant)); exists {
		if tenant, ok := v.(*model.Tenant); ok {
			return tenant
		}
	}
	return nil
}

// RequireTenant 中间件：要求请求必须属于某个分站
func RequireTenant() gin.HandlerFunc {
	return func(c *gin.Context) {
		tenantId := GetTenantId(c)
		if tenantId == 0 {
			c.JSON(http.StatusBadRequest, gin.H{
				"success": false,
				"message": "此接口需要通过分站域名访问",
			})
			c.Abort()
			return
		}
		c.Next()
	}
}

// TenantDataScope 分站数据范围过滤中间件
// 自动为查询添加 tenant_id 过滤条件
type TenantDataScope struct{}

// NewTenantDataScope 创建分站数据范围过滤器
func NewTenantDataScope() *TenantDataScope {
	return &TenantDataScope{}
}

// FilterCondition 返回需要添加的额外过滤条件
// 当 tenantId > 0 时，返回 "tenant_id = ?" 的条件
func (t *TenantDataScope) FilterCondition(tenantId int) (string, []interface{}) {
	if tenantId > 0 {
		return "tenant_id = ?", []interface{}{tenantId}
	}
	return "", nil
}

// IsTenantUser 检查用户是否属于分站
func IsTenantUser(c *gin.Context) bool {
	tenantId := GetTenantId(c)
	return tenantId > 0
}

// GetMainDomain 获取主域名（用于配置子域名解析）
func GetMainDomain() string {
	return common.GetEnvOrDefaultString("MAIN_DOMAIN", "localhost")
}