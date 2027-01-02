package handler

import (
	"errors"
	"fmt"

	"github.com/kc3hack/2026_team7/db"
	"github.com/kc3hack/2026_team7/model"
	"gorm.io/gorm"
)

// RunAdminCommand adds or removes a user from the badge-manager group.
func RunAdminCommand(args []string) error {
	if len(args) != 2 || (args[0] != "add" && args[0] != "remove") {
		return fmt.Errorf("usage: go run . admin <add|remove> <github-user-name>")
	}
	var user model.User
	if err := db.DB.Where("user_name = ?", args[1]).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return fmt.Errorf("ユーザーが見つかりません。先にログインしてください: %s", args[1])
		}
		return fmt.Errorf("ユーザーの検索に失敗しました: %w", err)
	}
	var group model.AdminGroup
	err := db.DB.Where("name = ?", "badge-managers").First(&group).Error
	if errors.Is(err, gorm.ErrRecordNotFound) && args[0] == "add" {
		group = model.AdminGroup{Name: "badge-managers"}
		if err := db.DB.Create(&group).Error; err != nil {
			return fmt.Errorf("管理者グループの作成に失敗しました: %w", err)
		}
	} else if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return fmt.Errorf("管理者グループの取得に失敗しました: %w", err)
	}
	if args[0] == "add" {
		var member model.AdminGroupMember
		err := db.DB.Where("admin_group_id = ? AND user_id = ?", group.ID, user.ID).First(&member).Error
		if err == nil {
			return fmt.Errorf("%s は既に管理者です", user.UserName)
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return fmt.Errorf("管理者所属の確認に失敗しました: %w", err)
		}
		if err := db.DB.Create(&model.AdminGroupMember{AdminGroupID: group.ID, UserID: user.ID}).Error; err != nil {
			return fmt.Errorf("管理者の追加に失敗しました: %w", err)
		}
		fmt.Printf("%s をバッジ管理者に追加しました\n", user.UserName)
		return nil
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return fmt.Errorf("管理者グループが存在しません")
	}
	result := db.DB.Where("admin_group_id = ? AND user_id = ?", group.ID, user.ID).Delete(&model.AdminGroupMember{})
	if result.Error != nil {
		return fmt.Errorf("管理者の削除に失敗しました: %w", result.Error)
	}
	if result.RowsAffected == 0 {
		return fmt.Errorf("%s は管理者ではありません", user.UserName)
	}
	fmt.Printf("%s をバッジ管理者から削除しました\n", user.UserName)
	return nil
}
