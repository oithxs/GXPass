package handler

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/kc3hack/2026_team7/db"
	"github.com/kc3hack/2026_team7/model"
	"gorm.io/gorm"
)

type badgeInput struct {
	Name        string `json:"name" binding:"required"`
	Description string `json:"description"`
	Date        string `json:"date" binding:"required"`
}

type badgeRecipientResponse struct {
	ID          uint      `json:"id"`
	UserID      uint      `json:"user_id"`
	UserName    string    `json:"user_name"`
	DisplayName string    `json:"display_name"`
	GrantedAt   time.Time `json:"granted_at"`
}

type badgeSlotResponse struct {
	ID          uint                     `json:"id"`
	Name        string                   `json:"name"`
	Description string                   `json:"description"`
	Date        string                   `json:"date"`
	CreatedAt   time.Time                `json:"created_at"`
	UpdatedAt   time.Time                `json:"updated_at"`
	Recipients  []badgeRecipientResponse `json:"recipients"`
}

func validateBadgeInput(c *gin.Context) (badgeInput, bool) {
	var input badgeInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "バッジ名とバッジ日を入力してください"})
		return input, false
	}
	input.Name = strings.TrimSpace(input.Name)
	input.Date = strings.TrimSpace(input.Date)
	if input.Name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "バッジ名を入力してください"})
		return input, false
	}
	if _, err := time.Parse("2006-01-02", input.Date); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "バッジ日を正しく入力してください"})
		return input, false
	}
	return input, true
}

func formatBadgeDate(date string) string {
	if len(date) >= len("2006-01-02") {
		if _, err := time.Parse("2006-01-02", date[:len("2006-01-02")]); err == nil {
			return date[:len("2006-01-02")]
		}
	}
	return date
}

func parseBadgeID(c *gin.Context, param string) (uint, bool) {
	id, err := strconv.ParseUint(c.Param(param), 10, 32)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "IDが不正です"})
		return 0, false
	}
	return uint(id), true
}

func HandleListBadges(c *gin.Context) {
	var slots []model.BadgeSlot
	if err := db.DB.Preload("Assignments", "revoked_at IS NULL").
		Preload("Assignments.User").
		Order("date DESC, id DESC").
		Find(&slots).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジ枠の取得に失敗しました"})
		return
	}

	response := make([]badgeSlotResponse, 0, len(slots))
	for _, slot := range slots {
		recipients := make([]badgeRecipientResponse, 0, len(slot.Assignments))
		for _, assignment := range slot.Assignments {
			recipients = append(recipients, badgeRecipientResponse{
				ID:          assignment.ID,
				UserID:      assignment.UserID,
				UserName:    assignment.User.UserName,
				DisplayName: assignment.User.DisplayName,
				GrantedAt:   assignment.GrantedAt,
			})
		}
		response = append(response, badgeSlotResponse{
			ID: slot.ID, Name: slot.Name, Description: slot.Description, Date: formatBadgeDate(slot.Date),
			CreatedAt: slot.CreatedAt, UpdatedAt: slot.UpdatedAt, Recipients: recipients,
		})
	}
	c.JSON(http.StatusOK, gin.H{"badges": response})
}

func HandleCreateBadge(c *gin.Context) {
	input, ok := validateBadgeInput(c)
	if !ok {
		return
	}
	slot := model.BadgeSlot{Name: input.Name, Description: strings.TrimSpace(input.Description), Date: input.Date}
	if err := db.DB.Create(&slot).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジ枠の作成に失敗しました"})
		return
	}
	c.JSON(http.StatusCreated, badgeSlotResponse{
		ID: slot.ID, Name: slot.Name, Description: slot.Description, Date: slot.Date,
		CreatedAt: slot.CreatedAt, UpdatedAt: slot.UpdatedAt, Recipients: []badgeRecipientResponse{},
	})
}

func HandleUpdateBadge(c *gin.Context) {
	id, ok := parseBadgeID(c, "id")
	if !ok {
		return
	}
	input, ok := validateBadgeInput(c)
	if !ok {
		return
	}
	err := db.DB.Transaction(func(tx *gorm.DB) error {
		var slot model.BadgeSlot
		if err := tx.First(&slot, id).Error; err != nil {
			return err
		}
		return tx.Model(&slot).Updates(map[string]interface{}{
			"name": strings.TrimSpace(input.Name), "description": strings.TrimSpace(input.Description), "date": input.Date,
		}).Error
	})
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "バッジ枠が見つかりません"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジ枠の更新に失敗しました"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": true})
}

func HandleDeleteBadge(c *gin.Context) {
	id, ok := parseBadgeID(c, "id")
	if !ok {
		return
	}
	err := db.DB.Transaction(func(tx *gorm.DB) error {
		var slot model.BadgeSlot
		if err := tx.First(&slot, id).Error; err != nil {
			return err
		}
		if err := tx.Where("badge_slot_id = ?", id).Delete(&model.BadgeAssignment{}).Error; err != nil {
			return err
		}
		return tx.Delete(&slot).Error
	})
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "バッジ枠が見つかりません"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジ枠の削除に失敗しました"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": true})
}

func HandleListBadgeUsers(c *gin.Context) {
	var users []model.User
	if err := db.DB.Order("user_name ASC").Find(&users).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "ユーザー一覧の取得に失敗しました"})
		return
	}
	response := make([]gin.H, 0, len(users))
	for _, user := range users {
		response = append(response, gin.H{
			"id": user.ID, "user_name": user.UserName, "display_name": user.DisplayName,
		})
	}
	c.JSON(http.StatusOK, gin.H{"users": response})
}

func HandleGrantBadge(c *gin.Context) {
	badgeID, ok := parseBadgeID(c, "id")
	if !ok {
		return
	}
	userID, ok := parseBadgeID(c, "user_id")
	if !ok {
		return
	}

	err := db.DB.Transaction(func(tx *gorm.DB) error {
		var slot model.BadgeSlot
		if err := tx.First(&slot, badgeID).Error; err != nil {
			return err
		}
		var user model.User
		if err := tx.First(&user, userID).Error; err != nil {
			return err
		}
		var assignment model.BadgeAssignment
		err := tx.Where("badge_slot_id = ? AND user_id = ?", badgeID, userID).First(&assignment).Error
		if err == nil {
			if assignment.RevokedAt == nil {
				return gorm.ErrDuplicatedKey
			}
			return tx.Model(&assignment).Updates(map[string]interface{}{
				"granted_at": time.Now(), "revoked_at": nil,
			}).Error
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		return tx.Create(&model.BadgeAssignment{
			BadgeSlotID: badgeID, UserID: userID, GrantedAt: time.Now(),
		}).Error
	})
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": "バッジ枠またはユーザーが見つかりません"})
	case errors.Is(err, gorm.ErrDuplicatedKey):
		c.JSON(http.StatusConflict, gin.H{"error": "このユーザーには既にバッジが付与されています"})
	case err != nil:
		c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジの付与に失敗しました"})
	default:
		c.JSON(http.StatusOK, gin.H{"status": true})
	}
}

func HandleRevokeBadge(c *gin.Context) {
	badgeID, ok := parseBadgeID(c, "id")
	if !ok {
		return
	}
	userID, ok := parseBadgeID(c, "user_id")
	if !ok {
		return
	}
	now := time.Now()
	result := db.DB.Model(&model.BadgeAssignment{}).
		Where("badge_slot_id = ? AND user_id = ? AND revoked_at IS NULL", badgeID, userID).
		Update("revoked_at", &now)
	if result.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジの取り消しに失敗しました"})
		return
	}
	if result.RowsAffected == 0 {
		var assignment model.BadgeAssignment
		if err := db.DB.Where("badge_slot_id = ? AND user_id = ?", badgeID, userID).First(&assignment).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				c.JSON(http.StatusNotFound, gin.H{"error": "付与履歴が見つかりません"})
			} else {
				c.JSON(http.StatusInternalServerError, gin.H{"error": "付与履歴の確認に失敗しました"})
			}
			return
		}
	}
	c.JSON(http.StatusOK, gin.H{"status": true})
}

func GetActiveBadges(userID uint) ([]model.BadgeHistory, error) {
	var assignments []model.BadgeAssignment
	if err := db.DB.Joins("JOIN badge_slots ON badge_slots.id = badge_assignments.badge_slot_id").
		Preload("BadgeSlot").
		Where("badge_assignments.user_id = ? AND badge_assignments.revoked_at IS NULL", userID).
		Order("badge_slots.date DESC, badge_assignments.granted_at DESC").
		Find(&assignments).Error; err != nil {
		return nil, err
	}
	badges := make([]model.BadgeHistory, 0, len(assignments))
	for _, assignment := range assignments {
		slot := assignment.BadgeSlot
		badges = append(badges, model.BadgeHistory{
			ID: slot.ID, Name: slot.Name, Description: slot.Description, Date: formatBadgeDate(slot.Date),
			GrantedAt: assignment.GrantedAt,
		})
	}
	return badges, nil
}
