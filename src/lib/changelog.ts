export interface FeatureGroup {
  category: string;
  subtitle: string;
  items: Array<{
    title: string;
    description: string;
    badge?: string;
  }>;
}

export interface DailyChangelogEntry {
  date: string; // YYYY-MM-DD (grouped strictly by day)
  headline: string;
  tag: string;
  highlights: string[];
}

export const FEATURE_CATALOG: FeatureGroup[] = [
  {
    category: "一、賽事建立、權限保護與資料備份",
    subtitle: "一鍵建立獨立短網址，防球友誤改且可完整備份沿用",
    items: [
      {
        title: "8 碼純英文獨立賽事網址（支援自訂代號）",
        description:
          "每次建立賽事都會產生專屬網址（例如 /t/kshpfftp），也可自訂好記的英數代號，方便直接貼進 LINE 群組。",
      },
      {
        title: "管理者密碼保護與防暴力破解鎖定",
        description:
          "公開網址預設為安全唯讀模式；僅持有管理者密碼可解鎖編輯。後端採用 scrypt 加鹽雜湊與漸進式錯誤鎖定（5 次鎖 5 分鐘、8 次鎖 15 分鐘、10 次鎖 60 分鐘）。",
      },
      {
        title: "完整 Config 設定檔（.json）匯出、還原與沿用",
        description:
          "可隨時下載整場賽事的選手名單、分組、比分、多格式備註與配色主題（不含密碼）；下次辦賽可直接上傳「僅沿用固定球友名單」開新一屆。",
      },
      {
        title: "編輯復原（Undo / Redo）與危險操作防呆確認",
        description:
          "編輯模式下支援最多 30 步復原／重做（支援 Ctrl+Z / Ctrl+Y 快捷鍵），重新抽籤、清空分組或重置籤表前均會跳出二次確認。",
        badge: "NEW",
      },
      {
        title: "系統管理後台（/admin）",
        description:
          "獨立密碼保護的系統管理介面：集中檢視全部賽事 Session（名稱、建立時間、網址）、反查／重設賽事密碼、免輸密碼一鍵進入修改賽程、刪除賽程，並即時調整首頁 Live Preview 開關、公開頁向後端查詢頻率與全站公告。",
        badge: "NEW",
      },
    ],
  },
  {
    category: "二、選手名單匯入與視覺化分組",
    subtitle: "適用 8～50 人單打與雙打社團賽事",
    items: [
      {
        title: "Excel / CSV 上傳與 LINE 報名文字一鍵貼上解析",
        description:
          "提供標準 Excel 範本下載，也支援直接複製 LINE 接龍報名清單貼上，自動拆解選手姓名、雙打搭檔、積分與種子順位。",
      },
      {
        title: "拖曳分組、單一選手鎖定與智慧抽籤",
        description:
          "可在待分配名單與各組之間自由拖曳微調，支援鎖定特定選手位置後再執行「隨機抽籤」或「依積分／種子蛇形平衡分組」。",
      },
      {
        title: "球友「找選手高亮」快速搜尋列",
        description:
          "輸入姓名或從選單點選自己，系統立即顯示所屬組別、目前勝敗與桌號狀態，並在循環表、決賽樹狀圖與叫號看板同步高亮標示。",
        badge: "NEW",
      },
      {
        title: "匯出選手分組名單（Excel / PNG / LINE 純文字）",
        description:
          "分組完成後可一鍵匯出 Excel（含「各組對照表」與「分組名單總表」雙工作表）、高解析度分組海報 PNG，或複製整理好的 LINE 純文字分組名單直接貼進群組公告。",
        badge: "NEW",
      },
    ],
  },
  {
    category: "三、分組循環賽與單局小分規則",
    subtitle: "完全貼合桌球社團實際賽制與三方互咬規則",
    items: [
      {
        title: "自動排出甲冠、甲亞等名次標籤（預設開啟）",
        description:
          "依國際桌球規則自動排序：勝場數 → 對戰勝負／互咬局數比 → 互咬單局小分得失率 → 全組局數差；亦支援主辦人手動微調名次順序。",
      },
      {
        title: "單局小分紀錄（選填，自動計局）",
        description:
          "可選填各局小分（如 11:8、9:11、11:6），系統自動加總局數比數並計算小分率，輕鬆化解三人互咬難題。",
        badge: "NEW",
      },
      {
        title: "分組循環積分圖 PNG 匯出 ＋ A4 紙本記分單列印",
        description:
          "賽前可一鍵列印各組「空白 A4 紙本記分單」發至球桌手寫紀錄，賽後可匯出高解析度積分矩陣圖直接貼到 LINE 群組。",
        badge: "NEW",
      },
    ],
  },
  {
    category: "四、決賽淘汰圖、多層分級與高解析度匯出",
    subtitle: "支援單敗／雙敗淘汰與多組別分級決賽",
    items: [
      {
        title: "經典由下往上 ＆ 由左往右現代化賽程圖",
        description:
          "支援 4～64 強賽程，智慧錯位帶入各組名次（4 組取 2 強自動排出經典對稱籤位），內建 8 款賽況圖配色與暗夜／淺色雙介面模式。",
      },
      {
        title: "多層級分級決賽（甲／乙／丙／丁組）與雙敗淘汰",
        description:
          "除主決賽與安慰賽外，可自由新增「丙組決賽（5–6 名）」等自訂分級決賽；每張賽程圖均可切換「單敗淘汰」或「雙敗淘汰（勝部＋自動落入敗部＋總決賽）」。",
        badge: "NEW",
      },
      {
        title: "多格式文字場次備註（比數、場次編號、日期）",
        description:
          "每場比賽皆可加入備註，支援調整字級大小、粗體、斜體、底線與自訂顏色（例如醒目紅字場次編號 43），匯出圖片時完整保留。",
      },
      {
        title: "3 倍解析度 PNG / JPG / PDF 匯出",
        description:
          "匯出時自動隱藏編輯按鈕，產出銳利清晰的成果圖檔，適合社群分享或印出收藏。",
      },
    ],
  },
  {
    category: "五、現場調度、多人協作與社群分享",
    subtitle: "為比賽當天的多桌並行與 LINE 群組互動設計",
    items: [
      {
        title: "球桌調度與叫號看板（含場館大螢幕模式）",
        description:
          "可設定場館 2～20 桌，即時標記各桌「比賽進行中」與「下一場預備（On Deck）」，並可一鍵切換全螢幕大螢幕看板模式。",
        badge: "NEW",
      },
      {
        title: "手機裁判快速記分模式（多人同時記分不覆蓋）",
        description:
          "專為手機單手操作設計的大按鈕卡片介面，搭配後端單場原子更新 API，多位工作人員同時在不同球桌記分也不會互相洗掉資料。",
        badge: "NEW",
      },
      {
        title: "雙人編輯衝突保護與智慧合併",
        description:
          "全頁儲存時自動檢查雲端版本時間戳；若另一台裝置剛更新過，會主動彈出衝突橫幅，提供「智慧合併雙方比分」、「載入最新版」或「覆蓋」三種安全選項。",
        badge: "NEW",
      },
      {
        title: "球館張貼 QR Code 海報 ＋ 公開頁自動即時同步",
        description:
          "一鍵下載或列印 A4 QR Code 海報張貼球館；球友掃碼後每 20 秒透過 CDN 快取自動靜默刷新比分，省流量且免手動重整。",
        badge: "NEW",
      },
      {
        title: "PWA 手機可安裝 Web App（支援 iPhone 與 Android 桌面安裝）",
        description:
          "內建 Web App Manifest、專屬俱樂部高清晰吉祥物圖示組（含 Android 自適應裁切安全區與 iOS 主畫面圖示）、輕量 Service Worker 弱網離線提示頁，以及 Android 一鍵安裝與 iPhone 加入主畫面步驟引導。",
        badge: "NEW",
      },
      {
        title: "首頁頂端定時翻頁跑馬燈與後台順序管理",
        description:
          "首頁與賽事頁頂端狀態欄升級為定時翻頁跑馬燈（支援垂直翻頁動畫、懸停暫停與手動上下頁切換），並可於系統管理後台（/admin）新增、編輯、刪除及拖曳／上下鍵調整顯示順序與翻頁秒數。",
        badge: "NEW",
      },
      {
        title: "LINE / Facebook 分享網址動態賽程預覽圖",
        description:
          "貼上網址到 LINE 對話或 Facebook 貼文時，自動產出 1200×630 繁體中文 PNG 預覽圖，直接顯示最新淘汰樹狀圖（或分組名單／籌備封面）與冠亞季軍摘要。",
        badge: "NEW",
      },
    ],
  },
];

export const DAILY_CHANGELOG: DailyChangelogEntry[] = [
  {
    date: "2026-12-20",
    headline: "全套現場賽務升級、LINE/FB 動態預覽圖與正式雲端上線",
    tag: "正式版大更新",
    highlights: [
      "正式定名為「快樂小周末賽程助手 Friday Night Ping Pong Club Scheduler」，部署至 https://happytt.vercel.app 並建立專屬短網址 https://is.gd/happytt 與 GitHub 儲存庫。",
      "全面改為 8 碼純英文自動短網址（如 /t/kshpfftp），並完成全站台灣本地繁體中文用語潤飾與頁尾版號／著作權標示。",
      "新增 LINE / Facebook 分享網址動態 1200×630 PNG 賽程預覽圖，已排賽程時直接顯示繁體中文淘汰樹狀圖、比數與多格式備註，且隨存檔自動刷新防快取。",
      "新增球館張貼 QR Code 海報（PNG 下載／A4 列印）與球友「找選手高亮」搜尋列，可跨分頁高亮個人賽程與桌號。",
      "新增「球桌調度與叫號看板」（支援場館大螢幕模式）與「手機端裁判快速記分模式」（單場原子同步，支援多人分桌同時記分）。",
      "新增分組循環賽高解析度積分圖 PNG 匯出與 A4 空白／戰報紙本記分單列印。",
      "升級單局小分紀錄與三方互咬小分得失率自動排序；淘汰賽新增「多層分級決賽（丙／丁組）」與「雙敗淘汰（勝部＋敗部＋總決賽）」。",
      "加入編輯復原（Undo/Redo）、危險操作防呆確認、雙人編輯衝突智慧合併保護，以及公開檢視頁 CDN 省流自動即時更新。",
      "新增本「功能說明與每日更新日誌」頁面（/guide）。",
      "建立四層發布前 QA 自動化測試閘門（TypeScript 檢查、Vitest 核心邏輯與安全單元測試、正式環境建置、Playwright 全端互動介面 E2E 測試）與 GitHub Actions CI，確保全數通過才能部署上線。",
      "新增系統管理後台（/admin）：受密碼與防暴力破解保護，集中列出全部賽事 Session 並提供顯示／重設密碼、免密一鍵修改賽程、刪除賽程，以及首頁 Live Preview 開關、後端輪詢頻率（5～300 秒）與全站公告等系統功能開關。",
      "精簡首頁版面移除非必要資訊，並於選手與分組分頁新增「匯出選手分組名單」（支援 Excel 雙工作表、高解析度分組海報 PNG 與一鍵複製 LINE 分組清單）。",
      "首頁頂端狀態欄升級為定時翻頁跑馬燈公告欄（具翻頁動畫、懸停暫停與手動切換），並於 /admin 管理後台新增跑馬燈文字清單編輯、拖曳／上下鍵調整順序與翻頁秒數設定。",
      "全面升級為可安裝至手機主畫面的 PWA（Web App）：依俱樂部吉祥物原圖精簡繪製全尺寸 App 圖示（180 / 192 / 512 與 Android Maskable 版），並加入 Manifest、輕量 Service Worker、弱網離線頁與首頁「安裝 App」一鍵安裝／iOS 加入主畫面引導。",
      "全站深度手機裝置（360px～390px）排版與按鈕最佳化：重構首頁、賽事工作區、功能說明頁與管理後台的雙列響應式標頭與不擠壓按鈕（新增手機端後台卡片視圖、表單防 iOS 縮放、安全區頁尾留白），並於發布前 QA 加入 375px 瀏覽器按鈕防擠壓自動檢測。",
    ],
  },
  {
    date: "2026-12-19",
    headline: "專案啟動：雙視覺風格引擎與核心桌球排程系統完成",
    tag: "初版建立",
    highlights: [
      "完成 Next.js 16 + TypeScript + Tailwind v4 核心架構，實作雲端儲存層（支援 PostgreSQL 與 Vercel Private Blob）與 scrypt 防暴力破解密碼鎖定機制。",
      "完成選手名單匯入（Excel / CSV / LINE 貼上）、拖曳分組、單人鎖定、隨機抽籤與蛇形種子分組。",
      "完成分組循環賽交叉記分矩陣、甲冠／甲亞自動名次計算、智慧錯位帶入決賽淘汰圖、安慰賽與完整 Config JSON 備份還原。",
      "完成現代化由下往上／由左往右 SVG 賽程圖、每場多格式文字備註編輯器，以及 3 倍解析度 PNG / JPG / PDF 匯出。",
      "導入雙介面視覺引擎：預設「競技動感（Kinetic Arena）」暗夜／淺色模式，同時完整保留「宣紙手札（Washi Paper）」風格自由切換與 8 款賽況圖主題。",
    ],
  },
];
