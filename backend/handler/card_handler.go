package handler

import (
	"fmt"
	"log"
	"net/http"
	"sort"
	"time"

	"github.com/gin-contrib/sessions"
	"github.com/gin-gonic/gin"
	"github.com/kc3hack/2026_team7/config"
	"github.com/kc3hack/2026_team7/db"
	"github.com/kc3hack/2026_team7/model"
	"github.com/kc3hack/2026_team7/service"
	"github.com/skip2/go-qrcode"
	"gorm.io/gorm"
)

// CardResponse はカードAPIのレスポンス
type CardResponse struct {
	UserInfo *UserInfoResponse    `json:"user_info"`
	CardInfo *CardInfoResponse    `json:"card_info,omitempty"`
	Badges   []model.BadgeHistory `json:"badges"`
}

// UserInfoResponse はユーザー情報レスポンス
type UserInfoResponse struct {
	AvatarURL      string              `json:"avatar_url"`
	UserName       string              `json:"user_name"`
	DisplayName    string              `json:"display_name"`
	GithubJoinedAt string              `json:"github_joined_at"`
	Bio            *string             `json:"bio"`
	Company        *string             `json:"company"`
	Location       *string             `json:"location"`
	Website        *string             `json:"website"`
	SocialAccounts []SocialAccountResp `json:"social_accounts"`
	IsSelf         bool                `json:"is_self"`
	IsUpdate       bool                `json:"is_update"`
}

// SocialAccountResp はソーシャルアカウントレスポンス
type SocialAccountResp struct {
	URL string `json:"url"`
}

// CardInfoResponse はカード情報レスポンス
type CardInfoResponse struct {
	AliasTitle     string             `json:"alias_title"`
	TechnicalLevel int                `json:"technical_level"`
	LastUpdatedAt  string             `json:"last_updated_at"`
	Stats          StatsResponse      `json:"stats"`
	Languages      []LanguageResponse `json:"languages"`
	ActivityScore  int                `json:"activity_score"`
	CharmScore     int                `json:"charm_score"`
}

// StatsResponse は統計情報レスポンス
type StatsResponse struct {
	RepoCount      int   `json:"repo_count"`
	TotalCharCount int64 `json:"total_char_count"`
}

// LanguageResponse は言語情報レスポンス
type LanguageResponse struct {
	Name      string `json:"name"`
	CharCount int64  `json:"char_count"`
}

// HandleGetCard はユーザーのスキルカードを取得する
func HandleGetCard(c *gin.Context) {
	userName := c.Param("user_name")

	// ユーザーを検索
	var user model.User
	if err := db.DB.Where("user_name = ?", userName).First(&user).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "ユーザーが見つかりません"})
		return
	}

	// カード情報を検索
	var card model.UserCard
	cardFound := false
	badgeHistoryChanged := false
	if err := db.DB.Where("user_id = ?", user.ID).Preload("Languages").First(&card).Error; err == nil {
		cardFound = true
		// キャッシュ切れチェック（カードがある場合のみ）
		if time.Since(card.LastUpdatedAt) > 15*time.Minute {
			// ここでは isUpdate フラグを立てるだけで、エラーにはしない
		}
		var err error
		badgeHistoryChanged, err = hasBadgeHistoryChanged(card)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジ履歴の確認に失敗しました"})
			return
		}
	}

	// 自分のカードかどうか
	session := sessions.Default(c)
	sessionUserID := session.Get("user_id")
	isSelf := false
	if sessionUserID != nil {
		if id, ok := sessionUserID.(uint); ok {
			isSelf = (id == user.ID)
		}
	}

	// 更新可能か
	isUpdate := false
	if !cardFound || badgeHistoryChanged || time.Since(card.LastUpdatedAt) > 15*time.Minute {
		isUpdate = true
	}

	resp := CardResponse{
		UserInfo: &UserInfoResponse{
			AvatarURL:      user.AvatarURL,
			UserName:       user.UserName,
			DisplayName:    user.DisplayName,
			GithubJoinedAt: formatTimePtr(user.GithubJoinedAt, "2006-01-02"),
			Bio:            nullableString(user.Bio),
			Company:        nullableString(user.Company),
			Location:       nullableString(user.Location),
			Website:        nullableString(user.Website),
			SocialAccounts: []SocialAccountResp{},
			IsSelf:         isSelf,
			IsUpdate:       isUpdate,
		},
		Badges: []model.BadgeHistory{},
	}

	if cardFound {
		badges, err := loadBadgeSnapshot(card.ID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジ履歴の読み込みに失敗しました"})
			return
		}
		resp.Badges = badges
	}

	if cardFound {
		languages := make([]LanguageResponse, 0, len(card.Languages))
		for _, lang := range card.Languages {
			languages = append(languages, LanguageResponse{
				Name:      lang.Name,
				CharCount: lang.CharCount,
			})
		}

		// 言語をバイト数の降順でソート
		sort.Slice(languages, func(i, j int) bool {
			return languages[i].CharCount > languages[j].CharCount
		})

		resp.CardInfo = &CardInfoResponse{
			AliasTitle:     card.AliasTitle,
			TechnicalLevel: card.TechnicalLevel,
			LastUpdatedAt:  card.LastUpdatedAt.Format(time.RFC3339),
			Stats: StatsResponse{
				RepoCount:      card.RepoCount,
				TotalCharCount: card.TotalCharCount,
			},
			Languages:     languages,
			ActivityScore: card.ActivityScore,
			CharmScore:    card.CharmScore,
		}
	}

	// ソーシャルアカウント取得（アクセストークンがある場合）
	if user.AccessToken != "" {
		ghService := service.NewGitHubServiceWithToken(user.AccessToken)
		socialAccounts, err := ghService.GetSocialAccounts()
		if err == nil {
			for _, acc := range socialAccounts {
				resp.UserInfo.SocialAccounts = append(resp.UserInfo.SocialAccounts, SocialAccountResp{
					URL: acc.URL,
				})
			}
		}
	}

	c.JSON(http.StatusOK, resp)
}

// HandleUpdateCard はカード情報を更新する（認証必須、自分のみ）
func HandleUpdateCard(c *gin.Context) {
	idParam := c.Param("id")

	// セッションからユーザー情報取得
	session := sessions.Default(c)
	sessionUserID := session.Get("user_id")
	accessToken := session.Get("access_token")

	if sessionUserID == nil || accessToken == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "認証が必要です"})
		return
	}

	// 自分のカードのみ更新可能
	if fmt.Sprintf("%v", sessionUserID) != idParam {
		c.JSON(http.StatusForbidden, gin.H{"error": "自分自身のカードのみ更新可能です"})
		return
	}

	// 15分以内の更新は拒否
	var card model.UserCard
	if err := db.DB.Where("user_id = ?", sessionUserID).First(&card).Error; err == nil {
		badgeHistoryChanged, err := hasBadgeHistoryChanged(card)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "バッジ履歴の確認に失敗しました"})
			return
		}
		if !badgeHistoryChanged && time.Since(card.LastUpdatedAt) < 15*time.Minute {
			c.JSON(http.StatusTooManyRequests, gin.H{"error": "15分以内にカードを更新することはできません"})
			return
		}
	}

	// ユーザーを検索
	var user model.User
	if err := db.DB.Where("id = ?", idParam).First(&user).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "ユーザーが見つかりません"})
		return
	}

	// GitHub APIからデータ取得などの重い処理を別関数に切り出し
	if err := UpdateUserCardData(&user, accessToken.(string)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": true})
}

// UpdateUserCardData は指定されたユーザーのカード情報をGitHub APIから取得しDBを更新する
func UpdateUserCardData(user *model.User, accessToken string) error {
	// GitHub APIからデータ取得
	ghService := service.NewGitHubServiceWithToken(accessToken)

	// プロフィール取得・更新
	profile, err := ghService.GetUserProfile()
	if err != nil {
		log.Printf("ユーザープロフィールの取得に失敗しました: %v\n", err)
		return fmt.Errorf("GitHubプロフィールの取得に失敗しました")
	}

	// ユーザー情報を更新
	user.DisplayName = profile.Name
	user.AvatarURL = profile.AvatarURL
	user.Bio = profile.Bio
	user.Company = profile.Company
	user.Location = profile.Location
	user.Website = profile.Blog
	if profile.CreatedAt != "" {
		joinedAt, err := parseGitHubTimeStr(profile.CreatedAt)
		if err == nil {
			user.GithubJoinedAt = &joinedAt
		}
	}
	db.DB.Save(user)

	// 全リポジトリ取得
	repos, err := ghService.GetAllRepos()
	if err != nil {
		log.Printf("リポジトリ情報の取得に失敗しました: %v\n", err)
		return fmt.Errorf("リポジトリ情報の取得に失敗しました")
	}

	// 言語集約
	langMap, totalCharCount := ghService.GetAllLanguages(repos)

	// コミット数・PR数取得
	commitCount := ghService.GetCommitCount(user.UserName)
	prCount := ghService.GetPRCount(user.UserName)

	// スター合計
	totalStars := ghService.GetTotalStars(repos)

	// コミット時刻取得 → 二つ名生成
	commitHours := ghService.GetRecentCommitHours(user.UserName)
	alias := service.GenerateAliasConsistent(commitHours, user.GitHubID)

	// スコア計算
	langCount := len(langMap)
	var joinedAt time.Time
	if user.GithubJoinedAt != nil {
		joinedAt = *user.GithubJoinedAt
	}
	technicalLevel := service.CalculateTechnicalLevel(langCount, totalCharCount, joinedAt)
	activityScore := service.CalculateActivityScore(commitCount, prCount)
	charmScore := service.CalculateCharmScore(totalStars, profile.Followers)

	// リポジトリ数（フォーク除外）
	repoCount := 0
	for _, repo := range repos {
		if !repo.Fork {
			repoCount++
		}
	}

	badges, err := GetActiveBadges(user.ID)
	if err != nil {
		return fmt.Errorf("バッジ履歴の取得に失敗しました: %w", err)
	}
	// カード情報をDBに保存（upsert）
	var card model.UserCard
	result := db.DB.Where("user_id = ?", user.ID).First(&card)
	if result.Error != nil {
		card = model.UserCard{UserID: user.ID}
	}

	card.AliasTitle = alias
	card.TechnicalLevel = technicalLevel
	card.RepoCount = repoCount
	card.TotalCharCount = totalCharCount
	card.ActivityScore = activityScore
	card.CharmScore = charmScore
	card.LastUpdatedAt = time.Now()

	if err := db.DB.Transaction(func(tx *gorm.DB) error {
		if card.ID == 0 {
			if err := tx.Create(&card).Error; err != nil {
				return err
			}
		} else if err := tx.Save(&card).Error; err != nil {
			return err
		}
		return replaceBadgeSnapshot(tx, card.ID, badges)
	}); err != nil {
		return fmt.Errorf("カード情報の保存に失敗しました: %w", err)
	}

	// 既存の言語データを削除して再作成
	db.DB.Where("card_id = ?", card.ID).Delete(&model.UserLanguage{})
	for name, charCount := range langMap {
		lang := model.UserLanguage{
			CardID:    card.ID,
			Name:      name,
			CharCount: charCount,
		}
		db.DB.Create(&lang)
	}

	log.Printf("ユーザーのカードを更新しました: %s (tech=%d, activity=%d, charm=%d, alias=%s)\n",
		user.UserName, technicalLevel, activityScore, charmScore, alias)

	return nil
}

func hasBadgeHistoryChanged(card model.UserCard) (bool, error) {
	badges, err := GetActiveBadges(card.UserID)
	if err != nil {
		return false, err
	}
	currentSnapshot, err := loadBadgeSnapshot(card.ID)
	if err != nil {
		return false, err
	}
	return !badgeHistoriesEqual(badges, currentSnapshot), nil
}

func badgeHistoriesEqual(first, second []model.BadgeHistory) bool {
	if len(first) != len(second) {
		return false
	}
	for i := range first {
		if first[i].ID != second[i].ID ||
			first[i].Name != second[i].Name ||
			first[i].Description != second[i].Description ||
			formatBadgeDate(first[i].Date) != formatBadgeDate(second[i].Date) ||
			!first[i].GrantedAt.Equal(second[i].GrantedAt) {
			return false
		}
	}
	return true
}

func loadBadgeSnapshot(cardID uint) ([]model.BadgeHistory, error) {
	var snapshots []model.CardBadgeSnapshot
	if err := db.DB.Where("card_id = ?", cardID).Order("id ASC").Find(&snapshots).Error; err != nil {
		return nil, err
	}

	badges := make([]model.BadgeHistory, 0, len(snapshots))
	for _, snapshot := range snapshots {
		badges = append(badges, model.BadgeHistory{
			ID: snapshot.BadgeID, Name: snapshot.Name, Description: snapshot.Description,
			Date: formatBadgeDate(snapshot.Date), GrantedAt: snapshot.GrantedAt,
		})
	}
	return badges, nil
}

func replaceBadgeSnapshot(tx *gorm.DB, cardID uint, badges []model.BadgeHistory) error {
	if err := tx.Where("card_id = ?", cardID).Delete(&model.CardBadgeSnapshot{}).Error; err != nil {
		return err
	}

	snapshots := make([]model.CardBadgeSnapshot, 0, len(badges))
	for _, badge := range badges {
		snapshots = append(snapshots, model.CardBadgeSnapshot{
			CardID: cardID, BadgeID: badge.ID, Name: badge.Name,
			Description: badge.Description, Date: badge.Date, GrantedAt: badge.GrantedAt,
		})
	}
	if len(snapshots) == 0 {
		return nil
	}
	return tx.CreateInBatches(&snapshots, 100).Error
}

// HandleGetQR はユーザーのカードQRコードを生成する
func HandleGetQR(c *gin.Context) {
	userName := c.Param("user_name")

	// ユーザーの存在確認
	var user model.User
	if err := db.DB.Where("user_name = ?", userName).First(&user).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "ユーザーが見つかりません"})
		return
	}

	// カードURLからQRコードを生成
	frontendURL := config.GetFrontendURL()
	cardURL := fmt.Sprintf("%s/cards/%s/", frontendURL, userName)

	qr, err := qrcode.Encode(cardURL, qrcode.Medium, 256)
	if err != nil {
		log.Printf("QRコードの生成に失敗しました: %v\n", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "QRコードの生成に失敗しました"})
		return
	}

	c.Data(http.StatusOK, "image/png", qr)
}

// nullableString は空文字列をnilに変換する
func nullableString(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// formatTimePtr はtime.Timeポインタを安全にフォーマットする
func formatTimePtr(t *time.Time, layout string) string {
	if t == nil {
		return ""
	}
	return t.Format(layout)
}

// parseGitHubTimeStr はGitHubの日時文字列をtime.Timeにパースする
func parseGitHubTimeStr(s string) (time.Time, error) {
	layouts := []string{
		time.RFC3339,
		"2006-01-02T15:04:05Z",
		"2006-01-02",
	}
	for _, layout := range layouts {
		t, err := time.Parse(layout, s)
		if err == nil {
			return t, nil
		}
	}
	return time.Time{}, fmt.Errorf("日時の解析に失敗しました: %s", s)
}
