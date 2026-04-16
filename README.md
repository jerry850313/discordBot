# 🤖 AGX Discord Bot (Multimodal & Context Isolation)

這是一個基於 **Node.js** 開發的 Discord 智慧助手機器人，核心特色在於整合了本地端 LLM（透過 **Ollama**）並具備多模態（影像識別）處理能力，且支援多頻道對話隔離。

---

## 🚀 核心功能與技術特色

### 🧠 獨立頻道對話記憶 (Context Isolation)
*   **狀態管理**：利用 `Map` 物件以 `channelId` 為鍵值實作對話記憶隔離，確保不同伺服器或頻道的對話不會互相干擾。
*   **記憶滾動機制**：設定 `MAX_MEMORY = 10` 的滑動窗口，自動清理舊對話以節省 Token 消耗並維持回覆反應速度，同時永久保留 `System Prompt`。

### 🖼️ 多模態視覺識別
*   **影像處理**：整合 `axios` 抓取 Discord 附件並進行 Base64 編碼，支援具備視覺能力的模型（如 LLaVA）。
*   **SSRF 安全防護**：內建網域過濾機制（`allowedDomains`），僅允許處理來自 Discord 官方網域的圖片，防止伺服器端請求偽造攻擊。

### 📋 Discord 深度輸出優化
*   **擬真表格**：針對 Discord 不支援 Markdown 表格的特性，內建 System Prompt 指引模型使用 `code block` 與等寬字元手動對齊，生成美觀的純文字表格。
*   **智慧分段發送**：針對超過 Discord 2000 字元限制的長回覆，實作了自動切分發送邏輯，確保內容完整不被截斷。
*   **技術分析報告**：每次回覆皆附帶 `Embed` 報告，顯示**推論耗時**、**使用模型**以及**記憶狀態**。

---

## 🛠️ 技術棧 (Tech Stack)
*   **Runtime**: Node.js
*   **Discord Framework**: `discord.js` v14
*   **AI SDK**: `openai` (Ollama compatible mode)
*   **Security**: `dotenv`, SSRF filtering

---

## 📦 安裝與設定

### 1. 環境變數配置
請在專案根目錄建立 `.env` 檔案並填入以下資訊：
```env
DISCORD_TOKEN=你的_DISCORD_BOT_TOKEN
OLLAMA_BASE_URL=http://localhost:11434/v1
OLLAMA_MODEL=llava (或其他支援的模型)
```

### 2. 安裝依賴
```bash
npm install
```

### 3. 啟動機器人
```bash
node index.js
```

---

## 📄 專案依賴
| 套件 | 用途 |
| :--- | :--- |
| `discord.js` | Discord API 互動 |
| `openai` | 與 Ollama API 通訊 |
| `axios` | 下載圖片附件 |
| `dotenv` | 環境變數管理 |

---
*Developed by jerry850313*