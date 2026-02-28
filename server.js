const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { exec } = require('child_process');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = 3031;
const DATA_DIR = path.join(__dirname, 'data');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Track connected clients
const clients = new Set();

wss.on('connection', (ws) => {
    clients.add(ws);
    console.log(`[QuranCode] Client connected (${clients.size} total)`);

    ws.on('close', () => {
        clients.delete(ws);
        console.log(`[QuranCode] Client disconnected (${clients.size} total)`);
    });
});

// Broadcast to all connected WebSocket clients
function broadcast(data) {
    const message = JSON.stringify(data);
    for (const client of clients) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    }
}

// ---- HOOK ENDPOINTS ----

// Called by UserPromptSubmit hook — open the Quran modal
app.post('/open', (req, res) => {
    console.log('[QuranCode] ✨ Prompt submitted — opening Quran');
    broadcast({ action: 'open', timestamp: Date.now() });
    res.json({ status: 'ok', action: 'open' });
});

// Called by Stop hook — close the Quran modal
app.post('/close', (req, res) => {
    console.log('[QuranCode] ✅ Claude finished — closing Quran');
    broadcast({ action: 'close', timestamp: Date.now() });
    res.json({ status: 'ok', action: 'close' });
});

// Called by Notification hook — permission prompt alert
app.post('/notify', (req, res) => {
    console.log('[QuranCode] ⚠️ Claude needs permission — alerting user');
    broadcast({ action: 'notify', timestamp: Date.now() });
    res.json({ status: 'ok', action: 'notify' });
});

// ---- QURAN DATA API ----

// Helper: fetch JSON from URL
function fetchJSON(url) {
    return new Promise((resolve, reject) => {
        https.get(url, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (e) {
                    reject(new Error(`Failed to parse JSON from ${url}`));
                }
            });
        }).on('error', reject);
    });
}

// Helper: get or fetch surah data
async function getSurahData(surahNumber) {
    const cacheFile = path.join(DATA_DIR, `surah_${surahNumber}.json`);

    // Return cached if available
    if (fs.existsSync(cacheFile)) {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    }

    // Fetch Arabic text
    const arabicUrl = `https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/${surahNumber}.json`;
    const arabicData = await fetchJSON(arabicUrl);

    // Fetch English translation (Sahih International via alquran.cloud)
    const englishUrl = `https://api.alquran.cloud/v1/surah/${surahNumber}/en.sahih`;
    const englishData = await fetchJSON(englishUrl);

    // Combine into our format
    const surahData = {
        number: surahNumber,
        name: arabicData.name,
        transliteration: arabicData.transliteration,
        translation: arabicData.translation,
        type: arabicData.type,
        total_verses: arabicData.total_verses,
        verses: arabicData.verses.map((verse, i) => ({
            number: verse.id,
            arabic: verse.text,
            translation: englishData.data && englishData.data.ayahs && englishData.data.ayahs[i]
                ? englishData.data.ayahs[i].text
                : '',
        })),
    };

    // Cache locally
    fs.writeFileSync(cacheFile, JSON.stringify(surahData, null, 2));
    console.log(`[QuranCode] Cached surah ${surahNumber}: ${surahData.transliteration}`);

    return surahData;
}

// GET /api/surahs — list all 114 surahs
app.get('/api/surahs', async (req, res) => {
    const cacheFile = path.join(DATA_DIR, 'surahs_meta.json');

    if (fs.existsSync(cacheFile)) {
        return res.json(JSON.parse(fs.readFileSync(cacheFile, 'utf8')));
    }

    try {
        const data = await fetchJSON('https://api.alquran.cloud/v1/surah');
        const surahs = data.data.map((s) => ({
            number: s.number,
            name: s.name,
            englishName: s.englishName,
            englishNameTranslation: s.englishNameTranslation,
            numberOfAyahs: s.numberOfAyahs,
            revelationType: s.revelationType,
        }));

        fs.writeFileSync(cacheFile, JSON.stringify(surahs, null, 2));
        console.log('[QuranCode] Cached surah metadata');
        res.json(surahs);
    } catch (err) {
        console.error('[QuranCode] Error fetching surahs:', err.message);
        res.status(500).json({ error: 'Failed to fetch surah list' });
    }
});

// GET /api/surah/:number — get a specific surah with Arabic + English
app.get('/api/surah/:number', async (req, res) => {
    const num = parseInt(req.params.number, 10);
    if (isNaN(num) || num < 1 || num > 114) {
        return res.status(400).json({ error: 'Surah number must be between 1 and 114' });
    }

    try {
        const surah = await getSurahData(num);
        res.json(surah);
    } catch (err) {
        console.error(`[QuranCode] Error fetching surah ${num}:`, err.message);
        res.status(500).json({ error: `Failed to fetch surah ${num}` });
    }
});

// ---- START SERVER ----

server.listen(PORT, () => {
    console.log('');
    console.log('  ╔══════════════════════════════════════════╗');
    console.log('  ║         🕌  Quran Code is running         ║');
    console.log('  ║                                          ║');
    console.log(`  ║   Open: http://localhost:${PORT}             ║`);
    console.log('  ║   Keep this tab open while coding        ║');
    console.log('  ║                                          ║');
    console.log('  ║   Quran will appear when you prompt      ║');
    console.log('  ║   Claude Code, and close when it\'s done  ║');
    console.log('  ╚══════════════════════════════════════════╝');
    console.log('');

    // Auto-open in default browser (Comet on macOS)
    exec(`open http://localhost:${PORT}`);
});

