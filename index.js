const { Client, GatewayIntentBits, EmbedBuilder, Partials } = require('discord.js');
const OpenAI = require('openai');
const axios = require('axios');
require('dotenv').config();

// --- 設定區 ---
const openai = new OpenAI({ 
    baseURL: process.env.OLLAMA_BASE_URL || 'http://localhost:11434/v1', 
    apiKey: process.env.OLLAMA_API_KEY || 'ollama' 
});

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds, 
        GatewayIntentBits.GuildMessages, 
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.DirectMessages // 支援私訊
    ],
    partials: [Partials.Channel, Partials.Message, Partials.User], // 支援私訊必備
});

// 建立頻道記憶體 (Key: channelId, Value: Array of messages)
const conversationMemory = new Map();
const MAX_MEMORY = 10; // 每個頻道保留最近 10 則對話

// --- 工具函式 ---
async function getBase64(url) {
    // SSRF 防護：僅允許 Discord 官方網域的附件 URL
    const allowedDomains = ['cdn.discordapp.com', 'media.discordapp.net'];
    const parsedUrl = new URL(url);
    if (!allowedDomains.includes(parsedUrl.hostname)) {
        throw new Error('❌ 禁止存取外部非 Discord 來源的 URL (SSRF 防護)');
    }

    const response = await axios.get(url, { responseType: 'arraybuffer' });
    return Buffer.from(response.data, 'binary').toString('base64');
}

client.once('ready', (c) => {
    console.log(`✅ 多頻道隔離版已上線: ${c.user.tag}`);
    
    // 列出所有伺服器與頻道資訊
    console.log("\n--- 目前所在的伺服器與頻道清單 ---");
    client.guilds.cache.forEach(guild => {
        console.log(`🏠 伺服器: ${guild.name} (ID: ${guild.id})`);
        
        // 只列出文字頻道
        const textChannels = guild.channels.cache.filter(ch => ch.type === 0);
        textChannels.forEach(ch => {
            const canSee = ch.permissionsFor(c.user).has('ViewChannel');
            const canSend = ch.permissionsFor(c.user).has('SendMessages');
            console.log(`   # ${ch.name} [可看: ${canSee}, 可傳: ${canSend}]`);
        });
    });
    console.log("----------------------------------\n");
});

client.on('messageCreate', async (message) => {
    if (message.author.bot) return;

    // 🌟 核心修正區：檢查是否被提及或是私訊
    const isMentioned = message.mentions.has(client.user.id) && !message.mentions.everyone;
    const isDM = message.guild === null;

    if (isMentioned || isDM) {
        try {
            await message.channel.sendTyping();

            const channelId = message.channel.id;
            const startTime = Date.now();

            // --- 初始化記憶體 ---
            if (!conversationMemory.has(channelId)) {
                conversationMemory.set(channelId, [
                    {
                        role: 'system',
                        content: `你是一位優秀的 AI 女助手，專門在 Discord 上提供清楚且格式良好的回覆。
                        ### Discord 排版規範（必須遵守）
                        1. 標題：
                           - 使用 ### 作為段落標題
                        2. 程式碼：
                           - 長程式碼必須使用 code block（\`\`\`）
                           - 並加上語言標籤（例如 \`\`\`python）
                        3. 表格（非常重要）：
                           - Discord 不支援真正的表格
                           - 當需要顯示表格時，必須使用 code block（\`\`\`）
                           - 使用空格對齊（monospaced）
                           - 每一欄寬度必須一致
                           - 使用空格補齊到最長欄位
                           - 禁止使用 Markdown 表格（|---|）
                           - 禁止使用 Tab
                           - 表格前後不得出現任何額外文字
                        4. 表格範例（必須遵守）：
                        \`\`\`
                        Name      Score   Rank
                        Alice     95      A
                        Bob       88      B
                        Charlie   100     S
                        \`\`\`
                        5. 彩色輸出：
                           - 僅在狀態提示時使用 ANSI
                           - 不可用於表格內（會破壞對齊）
                        6. 輸出控制：
                           - 若使用者要求表格 → 只輸出表格
                           - 不要解釋
                           - 不要多餘內容
                        7. 字元規範：
                           - 儘量使用 ASCII 字元
                           - 避免全形字（防止對齊錯誤）
                        8. 時間戳記用法：
				<t:1774407780:d>,26-03-25
				<t:1774407780:D>,2026年3月25日
				<t:1774407780:t>,上午 11:03
				<t:1774407780:T>,上午 11:03:00
				<t:1774407780:f>,2026年3月25日 上午 11:03
				<t:1774407780:F>,2026年3月25日 星期三 上午 11:03
				<t:1774407780:s>,26-03-25 上午 11:03
				<t:1774407780:S>,26-03-25 上午 11:03:00
				<t:1774407780:R>,2 分鐘前
                        9. 如果需要通知所有人記得使用\" @everyone \" 做標記`
                    }
                ]);
            }

            // --- 提取並維護記憶體 ---
            let history = conversationMemory.get(channelId);

            // 確保總是保留索引 0 的 System Prompt，並限制記憶長度
            if (history.length > MAX_MEMORY * 2 + 1) { 
                history.splice(1, 2); 
            }

            // 2. 處理當前訊息內容 (文字 + 圖片)
            const promptText = message.content.replace(/<@!?[0-9]+>/g, '').trim();
            let currentMessageContent = [{ type: 'text', text: promptText || "請針對此圖進行技術分析。" }];

            const image = message.attachments.first();
            if (image && image.contentType?.startsWith('image/')) {
                const base64Image = await getBase64(image.proxyURL);
                currentMessageContent.push({
                    type: 'image_url',
                    image_url: { url: `data:${image.contentType};base64,${base64Image}` }
                });
            }

            // 將使用者訊息加入
            history.push({ role: 'user', content: currentMessageContent });

            // 3. 呼叫 Ollama 推論
            const completion = await openai.chat.completions.create({
                model: process.env.OLLAMA_MODEL,
                messages: history,
            });

            const response = completion.choices[0].message.content;
            const duration = ((Date.now() - startTime) / 1000).toFixed(2);

            // 4. 更新歷史紀錄
            history.push({ role: 'assistant', content: response });

            // 5. 發送 Embed 報告
            const summaryEmbed = new EmbedBuilder()
                .setColor(0x5865F2)
                .setTitle('📄 技術分析報告 (獨立頻道模式)')
                .setDescription(`本頻道對話已隔離，記憶長度：${Math.floor((history.length - 1) / 2)}/${MAX_MEMORY}`)
                .setFooter({ 
                    text: `耗時: ${duration}s | 模型: ${process.env.OLLAMA_MODEL}`,
                    iconURL: client.user.displayAvatarURL() 
                });

            await message.reply({ embeds: [summaryEmbed] });

            // 6. 智慧分段發送內容
            if (response.length <= 2000) {
                await message.reply(response);
            } else {
                const chunks = response.match(/[\s\S]{1,1900}/g);
                for (const chunk of chunks) {
                    await message.channel.send(chunk);
                }
            }

        } catch (error) {
            console.error('❌ 推論出錯:', error);
            await message.reply('抱歉，處理請求時發生技術錯誤。');
        }
    }
});

client.login(process.env.DISCORD_TOKEN);
