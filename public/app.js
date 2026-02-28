/* =========================================
   Quran Code — Client Application
   WebSocket-driven Quran modal controller
   ========================================= */

(function () {
    'use strict';

    // ---- DOM ELEMENTS ----
    const $ = (id) => document.getElementById(id);
    const waitingScreen = $('waitingScreen');
    const connectionDot = $('connectionDot');
    const connectionText = $('connectionText');
    const quranOverlay = $('quranOverlay');
    const closingMessage = $('closingMessage');
    const surahSelect = $('surahSelect');
    const surahNameArabic = $('surahNameArabic');
    const surahNameEnglish = $('surahNameEnglish');
    const bismillah = $('bismillah');
    const versesContainer = $('versesContainer');
    const loadingIndicator = $('loadingIndicator');
    const timerEl = $('timer');
    const verseProgress = $('verseProgress');
    const progressBar = $('progressBar');
    const verseCount = $('verseCount');
    const permissionToast = $('permissionToast');

    // ---- STATE ----
    let ws = null;
    let isModalOpen = false;
    let timerInterval = null;
    let timerStart = 0;
    let currentSurah = null;
    let surahs = [];
    let toastTimeout = null;

    // ---- PREFERENCES (LocalStorage) ----
    const PREF_KEY = 'qurancode_prefs';

    function loadPrefs() {
        try {
            return JSON.parse(localStorage.getItem(PREF_KEY)) || {};
        } catch {
            return {};
        }
    }

    function savePrefs(update) {
        const prefs = { ...loadPrefs(), ...update };
        localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    }

    // ---- WEBSOCKET ----
    function connectWebSocket() {
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${protocol}//${location.host}`);

        ws.onopen = () => {
            console.log('[QuranCode] Connected to server');
            connectionDot.className = 'connection-dot connected';
            connectionText.textContent = 'Waiting for prompt...';
        };

        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                console.log('[QuranCode] Received:', data);

                if (data.action === 'open') {
                    openModal();
                } else if (data.action === 'close') {
                    closeModal();
                } else if (data.action === 'notify') {
                    showPermissionToast();
                }
            } catch (e) {
                console.error('[QuranCode] Parse error:', e);
            }
        };

        ws.onclose = () => {
            console.log('[QuranCode] Disconnected, reconnecting in 2s...');
            connectionDot.className = 'connection-dot disconnected';
            connectionText.textContent = 'Reconnecting...';
            setTimeout(connectWebSocket, 2000);
        };

        ws.onerror = () => {
            ws.close();
        };
    }

    // ---- MODAL CONTROL ----
    function openModal() {
        if (isModalOpen) return;
        isModalOpen = true;

        // Hide closing message if it was showing
        closingMessage.classList.remove('visible');

        // Show overlay
        waitingScreen.classList.add('hidden');
        quranOverlay.classList.add('visible');

        // Start timer
        startTimer();

        // Load last surah or default to Al-Fatiha
        const prefs = loadPrefs();
        const surahNum = prefs.lastSurah || 1;

        if (surahSelect.value != surahNum) {
            surahSelect.value = surahNum;
        }

        loadSurah(surahNum).then(() => {
            // Scroll to last position
            if (prefs.lastAyah && prefs.lastSurah === surahNum) {
                scrollToVerse(prefs.lastAyah);
            }
        });

        console.log('[QuranCode] ✨ Modal opened');
    }

    function closeModal() {
        if (!isModalOpen) return;

        // Save current position
        saveCurrentPosition();

        // Stop timer
        stopTimer();

        // Show closing message
        closingMessage.classList.add('visible');

        // After a brief moment, hide everything
        setTimeout(() => {
            isModalOpen = false;
            quranOverlay.classList.remove('visible');
            waitingScreen.classList.remove('hidden');

            setTimeout(() => {
                closingMessage.classList.remove('visible');
            }, 500);
        }, 2500);

        console.log('[QuranCode] ✅ Modal closing');
    }

    function saveCurrentPosition() {
        // Find which verse is most visible
        const verses = versesContainer.querySelectorAll('.verse');
        const containerRect = versesContainer.getBoundingClientRect();
        const containerCenter = containerRect.top + containerRect.height / 2;

        let closestVerse = null;
        let closestDist = Infinity;

        verses.forEach((v) => {
            const rect = v.getBoundingClientRect();
            const dist = Math.abs(rect.top + rect.height / 2 - containerCenter);
            if (dist < closestDist) {
                closestDist = dist;
                closestVerse = v;
            }
        });

        if (closestVerse) {
            const ayahNum = parseInt(closestVerse.dataset.verseNumber, 10);
            savePrefs({ lastAyah: ayahNum, lastSurah: parseInt(surahSelect.value, 10) });
        }
    }

    // ---- TIMER ----
    function startTimer() {
        timerStart = Date.now();
        timerEl.textContent = '00:00';
        timerInterval = setInterval(updateTimer, 1000);
    }

    function stopTimer() {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
    }

    function updateTimer() {
        const elapsed = Math.floor((Date.now() - timerStart) / 1000);
        const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const secs = String(elapsed % 60).padStart(2, '0');
        timerEl.textContent = `${mins}:${secs}`;
    }

    // ---- SURAH LOADING ----
    async function loadSurahList() {
        try {
            const res = await fetch('/api/surahs');
            surahs = await res.json();

            surahSelect.innerHTML = '';
            surahs.forEach((s) => {
                const opt = document.createElement('option');
                opt.value = s.number;
                opt.textContent = `${s.number}. ${s.englishName} (${s.name})`;
                surahSelect.appendChild(opt);
            });

            // Set to last surah from prefs
            const prefs = loadPrefs();
            if (prefs.lastSurah) {
                surahSelect.value = prefs.lastSurah;
            }

            console.log(`[QuranCode] Loaded ${surahs.length} surahs`);
        } catch (err) {
            console.error('[QuranCode] Failed to load surah list:', err);
        }
    }

    async function loadSurah(number) {
        loadingIndicator.style.display = 'flex';
        versesContainer.querySelectorAll('.verse').forEach((v) => v.remove());

        try {
            const res = await fetch(`/api/surah/${number}`);
            currentSurah = await res.json();

            // Update header
            surahNameArabic.textContent = currentSurah.name || '';
            surahNameEnglish.textContent =
                `${currentSurah.transliteration || ''} — ${currentSurah.translation || ''}`;

            // Show Bismillah for all surahs except At-Tawbah (9) and Al-Fatiha already has it
            if (number !== 9 && number !== 1) {
                bismillah.textContent = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
                bismillah.style.display = 'block';
            } else {
                bismillah.style.display = 'none';
            }

            // Render verses
            renderVerses(currentSurah.verses);

            // Update progress
            updateProgress(0);

            // Save preference
            savePrefs({ lastSurah: number });

            console.log(`[QuranCode] Loaded surah ${number}: ${currentSurah.transliteration}`);
        } catch (err) {
            console.error(`[QuranCode] Failed to load surah ${number}:`, err);
            versesContainer.innerHTML =
                '<div class="loading">Failed to load surah. Check your connection.</div>';
        } finally {
            loadingIndicator.style.display = 'none';
        }
    }

    function renderVerses(verses) {
        const fragment = document.createDocumentFragment();

        verses.forEach((v, i) => {
            const el = document.createElement('div');
            el.className = 'verse';
            el.dataset.verseNumber = v.number;

            el.innerHTML = `
        <div class="verse-number">${v.number}</div>
        <div class="verse-arabic">${v.arabic}</div>
        <div class="verse-translation">${v.translation}</div>
      `;

            // Click to mark as current
            el.addEventListener('click', () => {
                versesContainer.querySelectorAll('.verse.current').forEach((c) =>
                    c.classList.remove('current')
                );
                el.classList.add('current');
                updateProgress(i);
            });

            fragment.appendChild(el);
        });

        versesContainer.appendChild(fragment);
    }

    function scrollToVerse(ayahNum) {
        const el = versesContainer.querySelector(`[data-verse-number="${ayahNum}"]`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('current');
        }
    }

    function updateProgress(currentIndex) {
        if (!currentSurah) return;
        const total = currentSurah.verses.length;
        const percent = ((currentIndex + 1) / total) * 100;

        verseProgress.textContent = `Ayah ${currentIndex + 1}`;
        verseCount.textContent = `of ${total}`;
        progressBar.style.width = `${percent}%`;
    }

    // ---- EVENT LISTENERS ----
    surahSelect.addEventListener('change', () => {
        const num = parseInt(surahSelect.value, 10);
        loadSurah(num);
    });

    // Scroll tracking for progress
    versesContainer.addEventListener('scroll', () => {
        if (!currentSurah) return;

        const verses = versesContainer.querySelectorAll('.verse');
        const containerRect = versesContainer.getBoundingClientRect();

        for (let i = verses.length - 1; i >= 0; i--) {
            const rect = verses[i].getBoundingClientRect();
            if (rect.top <= containerRect.top + containerRect.height / 2) {
                updateProgress(i);
                break;
            }
        }
    });

    // ---- PERMISSION TOAST ----
    function showPermissionToast() {
        // Clear any existing timeout
        if (toastTimeout) clearTimeout(toastTimeout);

        permissionToast.classList.add('visible');
        console.log('[QuranCode] ⚠️ Permission needed — showing toast');

        // Auto-hide after 5 seconds
        toastTimeout = setTimeout(() => {
            permissionToast.classList.remove('visible');
        }, 5000);
    }

    // Click toast to dismiss
    permissionToast.addEventListener('click', () => {
        permissionToast.classList.remove('visible');
        if (toastTimeout) clearTimeout(toastTimeout);
    });

    // ---- INIT ----
    loadSurahList();
    connectWebSocket();

    console.log('[QuranCode] 🕌 Quran Code initialized');
})();
