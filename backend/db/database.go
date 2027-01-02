package db

import (
	"log"
	"time"

	"github.com/kc3hack/2026_team7/config"
	"github.com/kc3hack/2026_team7/model"
	"gorm.io/driver/mysql"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

var DB *gorm.DB

func InitDB() {
	var err error
	driver := config.GetDBDriver()
	dsn := config.GetDBDSN()

	maxRetries := 10
	var retryCount int
	for retryCount = 0; retryCount < maxRetries; retryCount++ {
		switch driver {
		case "sqlite":
			log.Printf("SQLiteデータベースに接続中: %s", dsn)
			DB, err = gorm.Open(sqlite.Open(dsn), &gorm.Config{})
		default:
			log.Printf("MySQLデータベースに接続中 (試行回数: %d/%d)", retryCount+1, maxRetries)
			DB, err = gorm.Open(mysql.Open(dsn), &gorm.Config{})
		}

		if err == nil {
			break
		}

		log.Printf("データベースへの接続に失敗しました: %v. 3秒後に再試行します...", err)
		time.Sleep(3 * time.Second)
	}

	if err != nil {
		log.Fatalf("データベースへの接続に失敗しました(%d回試行後): %v", maxRetries, err)
	}

	// オートマイグレーション
	if err := DB.AutoMigrate(
		&model.User{},
		&model.UserCard{},
		&model.CardBadgeSnapshot{},
		&model.UserLanguage{},
		&model.AdminGroup{},
		&model.AdminGroupMember{},
		&model.BadgeSlot{},
		&model.BadgeAssignment{},
	); err != nil {
		log.Fatalf("AutoMigrateに失敗しました: %v", err)
	}

	sqlDB, err := DB.DB()
	if driver == "sqlite" {
		sqlDB.SetMaxOpenConns(1) // SQLiteはシングルスレッドで動作するため、接続数を1に制限
	}

	log.Printf("データベースの初期化が完了しました (ドライバ: %s)", driver)
}
