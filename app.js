/**
 * Baysic Music — Main Application Logic
 */
(() => {
  const STORAGE_KEYS = {
    USER: 'vibestream_user_v1',
    FAVORITES: 'vibestream_favorites_v1',
    RECENT: 'vibestream_recent_v1',
    SETTINGS: 'vibestream_settings_v1'
  };

  const state = {
    user: loadJSON(STORAGE_KEYS.USER, null),
    favorites: loadJSON(STORAGE_KEYS.FAVORITES, ['trk-1', 'trk-13', 'trk-29', 'trk-35']).filter((id) =>
      MUSIC_CATALOG.some((t) => t.id === id)
    ),
    recentIds: loadJSON(STORAGE_KEYS.RECENT, []),
    settings: loadJSON(STORAGE_KEYS.SETTINGS, {
      autoplay: true,
      defaultVisualMode: 'album',
      theme: 'blue',
      audioQuality: 'high'
    }),
    tracks: [...MUSIC_CATALOG],
    albums: [...ALBUMS_CATALOG],
    artists: [...ARTISTS_CATALOG],
    currentView: 'home', // 'home' | 'albums' | 'album-detail' | 'favorites' | 'recent' | 'settings'
    selectedAlbumId: null,
    selectedArtist: null,
    activeGenre: 'Semua',
    searchQuery: '',
    currentTrackId: null,
    queue: MUSIC_CATALOG.map((t) => t.id),
    visualMode: 'album', // 'album' | 'video'
    shuffle: false,
    repeat: false,
    activePanelTab: 'lyrics' // 'lyrics' | 'queue'
  };

  const engine = new VibeAudioEngine();
  let visualizer = null;
  let toastTimeout = null;
  let isSeeking = false;

  // DOM References
  const el = {
    splash: document.getElementById('splash-screen'),
    loginScreen: document.getElementById('login-screen'),
    loginForm: document.getElementById('gmail-login-form'),
    loginName: document.getElementById('login-name'),
    loginEmail: document.getElementById('login-email'),
    loginPassword: document.getElementById('login-password'),
    loginError: document.getElementById('login-error'),
    savedAccounts: document.getElementById('saved-accounts-list'),

    appShell: document.getElementById('app-shell'),
    themeSceneryLayer: document.getElementById('theme-scenery-layer'),
    menuToggleBtn: document.getElementById('menu-toggle-btn'),
    brandHomeBtn: document.getElementById('brand-home-btn'),
    drawer: document.getElementById('sidebar-drawer'),
    drawerBackdrop: document.getElementById('drawer-backdrop'),
    drawerCloseBtn: document.getElementById('drawer-close-btn'),
    navItems: document.querySelectorAll('.nav-item'),
    navFavCount: document.getElementById('nav-fav-count'),

    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    localFileInput: document.getElementById('local-file-input'),

    profileBtn: document.getElementById('profile-btn'),
    headerAvatar: document.getElementById('header-avatar'),
    headerUsername: document.getElementById('header-username'),
    drawerAvatar: document.getElementById('drawer-avatar'),
    drawerUsername: document.getElementById('drawer-username'),
    drawerEmail: document.getElementById('drawer-email'),
    drawerLogoutBtn: document.getElementById('drawer-logout-btn'),

    mainContent: document.getElementById('main-content'),

    miniPlayer: document.getElementById('mini-player'),
    miniProgressTrack: document.getElementById('mini-progress-track'),
    miniProgressFill: document.getElementById('mini-progress-fill'),
    openFullPlayerArea: document.getElementById('open-full-player-area'),
    expandPlayerBtn: document.getElementById('expand-player-btn'),
    miniCover: document.getElementById('mini-cover'),
    miniTitle: document.getElementById('mini-title'),
    miniArtist: document.getElementById('mini-artist'),
    miniPlayBtn: document.getElementById('mini-play-btn'),
    miniPlayIcon: document.getElementById('mini-play-icon'),
    miniPrevBtn: document.getElementById('mini-prev-btn'),
    miniNextBtn: document.getElementById('mini-next-btn'),
    miniFavBtn: document.getElementById('mini-fav-btn'),
    miniVolume: document.getElementById('mini-volume'),

    fullPlayer: document.getElementById('full-player'),
    closeFullPlayerBtn: document.getElementById('close-full-player-btn'),
    modeAlbumBtn: document.getElementById('mode-album-btn'),
    modeVideoBtn: document.getElementById('mode-video-btn'),
    fullFavBtn: document.getElementById('full-fav-btn'),
    albumArtStage: document.getElementById('album-art-stage'),
    videoStage: document.getElementById('video-stage'),
    ytPlayerHost: document.getElementById('yt-player-host'),
    fullCover: document.getElementById('full-cover'),
    fullArtistPhoto: document.getElementById('full-artist-photo'),
    videoCanvas: document.getElementById('music-video-canvas'),
    localVideoEl: document.getElementById('local-video-el'),
    fullTitle: document.getElementById('full-title'),
    fullArtist: document.getElementById('full-artist'),
    fullGenreBadge: document.getElementById('full-genre-badge'),
    fullSeekBar: document.getElementById('full-seek-bar'),
    currentTimeLabel: document.getElementById('current-time-label'),
    totalTimeLabel: document.getElementById('total-time-label'),
    shuffleBtn: document.getElementById('shuffle-btn'),
    repeatBtn: document.getElementById('repeat-btn'),
    fullPrevBtn: document.getElementById('full-prev-btn'),
    fullPlayBtn: document.getElementById('full-play-btn'),
    fullPlayIcon: document.getElementById('full-play-icon'),
    fullNextBtn: document.getElementById('full-next-btn'),
    tabLyricsBtn: document.getElementById('tab-lyrics-btn'),
    tabQueueBtn: document.getElementById('tab-queue-btn'),
    lyricsContainer: document.getElementById('lyrics-container'),
    queueContainer: document.getElementById('queue-container'),

    toast: document.getElementById('toast')
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 2400);
  }

  const SCENIC_THEMES = {
    brown: {
      id: 'brown',
      name: 'Tema Coklat Pegunungan',
      desc: 'Gradasi coklat hangat dengan siluet pegunungan, pepohonan & dedaunan beranimasi',
      svg: `
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="brSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2b180e" stop-opacity="0.58"/>
              <stop offset="55%" stop-color="#4a2816" stop-opacity="0.42"/>
              <stop offset="100%" stop-color="#170c06" stop-opacity="0.9"/>
            </linearGradient>
            <radialGradient id="brSun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.5"/>
              <stop offset="100%" stop-color="#d97706" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <rect width="1440" height="900" fill="url(#brSky)"/>
          <circle cx="960" cy="290" r="195" fill="url(#brSun)"/>
          <!-- Awan Pegunungan Bergerak -->
          <g class="anim-cloud-slow" opacity="0.28">
            <ellipse cx="320" cy="200" rx="135" ry="34" fill="#d6a57a"/>
            <ellipse cx="390" cy="186" rx="85" ry="28" fill="#e7c3a1"/>
          </g>
          <g class="anim-cloud-med" opacity="0.22">
            <ellipse cx="1090" cy="165" rx="150" ry="32" fill="#d6a57a"/>
            <ellipse cx="1170" cy="180" rx="90" ry="24" fill="#c08b5c"/>
          </g>
          <!-- Gunung Belakang (Coklat Muda Hangat) -->
          <path d="M0 720 L180 500 L360 620 L580 410 L800 585 L1030 385 L1270 565 L1440 460 L1440 900 L0 900 Z" fill="#6b3f23" opacity="0.58"/>
          <!-- Kabut Lembah Gunung Beranimasi -->
          <g class="anim-mist-drift">
            <ellipse cx="480" cy="610" rx="340" ry="32" fill="#e7c3a1" opacity="0.24"/>
            <ellipse cx="1060" cy="585" rx="310" ry="28" fill="#d6a57a" opacity="0.22"/>
          </g>
          <!-- Gunung Tengah (Dominan Coklat Tanah) -->
          <path d="M0 775 L140 605 L320 705 L510 525 L740 695 L960 510 L1180 675 L1380 550 L1440 610 L1440 900 L0 900 Z" fill="#4f2c17" opacity="0.8"/>
          <!-- Siluet Pepohonan Cemara di Lereng Gunung -->
          <g fill="#3a1e0e" opacity="0.88">
            <polygon points="85,785 110,700 135,785"/><polygon points="92,745 110,675 128,745"/>
            <polygon points="145,795 168,720 190,795"/><polygon points="150,760 168,698 186,760"/>
            <polygon points="210,805 240,705 270,805"/><polygon points="218,755 240,678 262,755"/>
            <polygon points="480,795 505,715 530,795"/><polygon points="486,758 505,692 524,758"/>
            <polygon points="915,790 942,702 968,790"/><polygon points="922,748 942,678 962,748"/>
            <polygon points="1180,795 1212,690 1244,795"/><polygon points="1188,745 1212,662 1236,745"/>
            <polygon points="1265,788 1295,698 1325,788"/><polygon points="1272,745 1295,672 1318,745"/>
            <polygon points="1335,795 1362,715 1390,795"/>
          </g>
          <!-- Gunung Depan (Coklat Tua) -->
          <path d="M0 845 Q 240 740 510 808 T 1040 768 T 1440 812 L 1440 900 L 0 900 Z" fill="#2b1509" opacity="0.94"/>
          <!-- Pohon & Ranting Dedaunan Coklat Bergoyang di Depan -->
          <g class="anim-sway-grass">
            <rect x="64" y="745" width="12" height="150" rx="5" fill="#2b1509"/>
            <ellipse cx="70" cy="725" rx="44" ry="30" fill="#5c3419" opacity="0.9"/>
            <ellipse cx="42" cy="748" rx="28" ry="20" fill="#7c4722" opacity="0.82"/>
            <ellipse cx="98" cy="748" rx="30" ry="22" fill="#4f2c17" opacity="0.88"/>
            <rect x="1352" y="735" width="14" height="165" rx="6" fill="#2b1509"/>
            <ellipse cx="1359" cy="712" rx="48" ry="32" fill="#5c3419" opacity="0.9"/>
            <ellipse cx="1326" cy="738" rx="30" ry="22" fill="#7c4722" opacity="0.82"/>
            <ellipse cx="1392" cy="738" rx="32" ry="22" fill="#4f2c17" opacity="0.88"/>
          </g>
          <!-- Dedaunan Coklat & Emas Senja Melayang Pelan -->
          <g class="anim-float-petal">
            <path d="M250 360 Q 264 348 276 360 Q 264 372 250 360 Z" fill="#d97706" opacity="0.72"/>
            <path d="M540 430 Q 552 420 564 432 Q 550 442 540 430 Z" fill="#b45309" opacity="0.68"/>
            <path d="M840 380 Q 854 368 866 382 Q 852 392 840 380 Z" fill="#f59e0b" opacity="0.62"/>
            <path d="M1170 330 Q 1184 318 1196 332 Q 1182 342 1170 330 Z" fill="#d97706" opacity="0.7"/>
          </g>
        </svg>
      `
    },
    green: {
      id: 'green',
      name: 'Tema Hijau Padang Rumput',
      desc: 'Padang rumput hijau segar dengan animasi bunga putih kecil & dedaunan bergoyang',
      svg: `
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="grSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0b2b1c" stop-opacity="0.5"/>
              <stop offset="65%" stop-color="#113b25" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#071a10" stop-opacity="0.88"/>
            </linearGradient>
          </defs>
          <rect width="1440" height="900" fill="url(#grSky)"/>
          <!-- Awan Lembut di Langit -->
          <g class="anim-cloud-slow" opacity="0.22">
            <ellipse cx="300" cy="180" rx="140" ry="34" fill="#d1fae5"/>
            <ellipse cx="385" cy="170" rx="85" ry="26" fill="#ecfdf5"/>
          </g>
          <g class="anim-cloud-med" opacity="0.18">
            <ellipse cx="1120" cy="155" rx="150" ry="30" fill="#d1fae5"/>
          </g>
          <!-- Bukit Padang Rumput Belakang -->
          <path d="M0 680 Q 340 605 720 675 T 1440 645 L 1440 900 L 0 900 Z" fill="#166534" opacity="0.48"/>
          <!-- Padang Rumput Tengah -->
          <path d="M0 745 Q 380 685 780 745 T 1440 715 L 1440 900 L 0 900 Z" fill="#15803d" opacity="0.62"/>
          <!-- Padang Rumput Depan -->
          <path d="M0 815 Q 420 770 880 815 T 1440 790 L 1440 900 L 0 900 Z" fill="#0d4f27" opacity="0.88"/>
          <!-- Helai Rumput, Dedaunan & Bunga Putih Kecil Bergoyang -->
          <g class="anim-sway-grass">
            <path d="M120 845 Q 112 790 95 755 Q 118 785 128 845 Z" fill="#4ade80" opacity="0.6"/>
            <path d="M145 848 Q 152 785 170 748 Q 145 788 138 848 Z" fill="#22c55e" opacity="0.65"/>
            <path d="M295 842 Q 286 792 272 766 Q 294 790 304 842 Z" fill="#4ade80" opacity="0.55"/>
            <path d="M460 830 Q 452 780 438 750 Q 458 778 468 830 Z" fill="#4ade80" opacity="0.55"/>
            <path d="M625 835 Q 635 788 652 762 Q 630 788 618 835 Z" fill="#22c55e" opacity="0.58"/>
            <path d="M980 835 Q 988 780 1008 748 Q 982 782 972 835 Z" fill="#4ade80" opacity="0.56"/>
            <path d="M1135 838 Q 1125 790 1110 762 Q 1132 788 1144 838 Z" fill="#86efac" opacity="0.52"/>
            <path d="M1290 830 Q 1280 775 1265 742 Q 1288 778 1300 830 Z" fill="#22c55e" opacity="0.65"/>
            <!-- Rumpun Dedaunan Segar -->
            <ellipse cx="90" cy="830" rx="22" ry="10" transform="rotate(-24 90 830)" fill="#22c55e" opacity="0.65"/>
            <ellipse cx="176" cy="832" rx="20" ry="9" transform="rotate(22 176 832)" fill="#4ade80" opacity="0.6"/>
            <ellipse cx="1245" cy="822" rx="22" ry="10" transform="rotate(-20 1245 822)" fill="#4ade80" opacity="0.6"/>
            <ellipse cx="1328" cy="825" rx="20" ry="9" transform="rotate(25 1328 825)" fill="#22c55e" opacity="0.65"/>
            <!-- Bunga Putih Kecil 1 -->
            <g transform="translate(135, 765)">
              <circle cx="0" cy="-10" r="6.5" fill="#ffffff"/><circle cx="9.5" cy="-3" r="6.5" fill="#f8fafc"/>
              <circle cx="6" cy="8.5" r="6.5" fill="#ffffff"/><circle cx="-6" cy="8.5" r="6.5" fill="#f8fafc"/>
              <circle cx="-9.5" cy="-3" r="6.5" fill="#ffffff"/><circle cx="0" cy="0" r="4.5" fill="#fde047"/>
            </g>
            <!-- Bunga Putih Kecil 2 -->
            <g transform="translate(310, 795) scale(0.85)">
              <circle cx="0" cy="-10" r="6.5" fill="#ffffff"/><circle cx="9.5" cy="-3" r="6.5" fill="#f1f5f9"/>
              <circle cx="6" cy="8.5" r="6.5" fill="#ffffff"/><circle cx="-6" cy="8.5" r="6.5" fill="#f1f5f9"/>
              <circle cx="-9.5" cy="-3" r="6.5" fill="#ffffff"/><circle cx="0" cy="0" r="4.5" fill="#facc15"/>
            </g>
            <!-- Bunga Putih Kecil 3 -->
            <g transform="translate(640, 785) scale(0.78)">
              <circle cx="0" cy="-10" r="6.5" fill="#ffffff"/><circle cx="9.5" cy="-3" r="6.5" fill="#f8fafc"/>
              <circle cx="6" cy="8.5" r="6.5" fill="#ffffff"/><circle cx="-6" cy="8.5" r="6.5" fill="#f8fafc"/>
              <circle cx="-9.5" cy="-3" r="6.5" fill="#ffffff"/><circle cx="0" cy="0" r="4.5" fill="#fde047"/>
            </g>
            <!-- Bunga Putih Kecil 4 -->
            <g transform="translate(835, 800) scale(0.7)">
              <circle cx="0" cy="-10" r="6.5" fill="#ffffff"/><circle cx="9.5" cy="-3" r="6.5" fill="#f8fafc"/>
              <circle cx="6" cy="8.5" r="6.5" fill="#ffffff"/><circle cx="-6" cy="8.5" r="6.5" fill="#f8fafc"/>
              <circle cx="-9.5" cy="-3" r="6.5" fill="#ffffff"/><circle cx="0" cy="0" r="4.5" fill="#fde047"/>
            </g>
            <!-- Bunga Putih Kecil 5 -->
            <g transform="translate(995, 768) scale(0.9)">
              <circle cx="0" cy="-10" r="6.5" fill="#ffffff"/><circle cx="9.5" cy="-3" r="6.5" fill="#f8fafc"/>
              <circle cx="6" cy="8.5" r="6.5" fill="#ffffff"/><circle cx="-6" cy="8.5" r="6.5" fill="#f8fafc"/>
              <circle cx="-9.5" cy="-3" r="6.5" fill="#ffffff"/><circle cx="0" cy="0" r="4.5" fill="#fde047"/>
            </g>
            <!-- Bunga Putih Kecil 6 -->
            <g transform="translate(1275, 755) scale(1)">
              <circle cx="0" cy="-10" r="6.5" fill="#ffffff"/><circle cx="9.5" cy="-3" r="6.5" fill="#f8fafc"/>
              <circle cx="6" cy="8.5" r="6.5" fill="#ffffff"/><circle cx="-6" cy="8.5" r="6.5" fill="#f8fafc"/>
              <circle cx="-9.5" cy="-3" r="6.5" fill="#ffffff"/><circle cx="0" cy="0" r="4.5" fill="#fde047"/>
            </g>
          </g>
          <!-- Kelopak Bunga Putih & Daun Kecil Melayang -->
          <g class="anim-float-petal">
            <ellipse cx="240" cy="520" rx="8" ry="4" transform="rotate(20 240 520)" fill="#ffffff" opacity="0.65"/>
            <ellipse cx="520" cy="480" rx="9" ry="4" transform="rotate(-28 520 480)" fill="#86efac" opacity="0.58"/>
            <ellipse cx="760" cy="460" rx="7" ry="4" transform="rotate(-15 760 460)" fill="#ffffff" opacity="0.55"/>
            <ellipse cx="1180" cy="510" rx="8" ry="4" transform="rotate(30 1180 510)" fill="#ffffff" opacity="0.62"/>
          </g>
        </svg>
      `
    },
    blue: {
      id: 'blue',
      name: 'Tema Biru Pantai & Kelapa',
      desc: 'Langit biru cerah dengan pasir pantai, pohon kelapa, ombak laut & awan bergerak',
      svg: `
        <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="blSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0284c7" stop-opacity="0.45"/>
              <stop offset="60%" stop-color="#0ea5e9" stop-opacity="0.34"/>
              <stop offset="100%" stop-color="#0369a1" stop-opacity="0.68"/>
            </linearGradient>
          </defs>
          <rect width="1440" height="900" fill="url(#blSky)"/>
          <!-- Animasi Awan Bergerak di Langit Pantai -->
          <g class="anim-cloud-slow" opacity="0.36">
            <ellipse cx="260" cy="175" rx="135" ry="34" fill="#e0f2fe"/>
            <ellipse cx="340" cy="162" rx="85" ry="28" fill="#ffffff"/>
          </g>
          <g class="anim-cloud-med" opacity="0.3">
            <ellipse cx="1080" cy="150" rx="155" ry="35" fill="#bae6fd"/>
            <ellipse cx="1165" cy="165" rx="95" ry="26" fill="#e0f2fe"/>
          </g>
          <!-- Animasi Air Laut & Ombak -->
          <g class="anim-wave-1">
            <path d="M-80 680 Q 240 645 520 680 T 1040 675 T 1540 670 L 1540 900 L -80 900 Z" fill="#0284c7" opacity="0.46"/>
          </g>
          <g class="anim-wave-2">
            <path d="M-80 730 Q 280 700 600 735 T 1180 725 T 1540 735 L 1540 900 L -80 900 Z" fill="#38bdf8" opacity="0.35"/>
            <path d="M-80 765 Q 300 735 620 770 T 1240 760 T 1540 775" fill="none" stroke="#e0f2fe" stroke-width="4.5" opacity="0.48"/>
          </g>
          <!-- Pasir Pantai di Bawah -->
          <path d="M0 805 Q 380 770 820 805 T 1440 785 L 1440 900 L 0 900 Z" fill="#d9a05b" opacity="0.6"/>
          <path d="M0 845 Q 460 820 960 845 T 1440 830 L 1440 900 L 0 900 Z" fill="#eab364" opacity="0.56"/>
          <!-- Pohon Kelapa Kiri Bergoyang -->
          <g class="anim-sway-palm">
            <path d="M62 885 Q 92 680 148 510 L 166 515 Q 116 690 92 885 Z" fill="#5c3a21" opacity="0.78"/>
            <path d="M155 512 Q 70 460 15 510 Q 90 505 155 520 Z" fill="#15803d" opacity="0.78"/>
            <path d="M158 512 Q 90 415 35 425 Q 105 455 158 512 Z" fill="#22c55e" opacity="0.68"/>
            <path d="M160 512 Q 210 425 280 445 Q 215 470 160 512 Z" fill="#16a34a" opacity="0.74"/>
            <path d="M158 514 Q 245 480 295 540 Q 225 518 158 522 Z" fill="#15803d" opacity="0.76"/>
            <circle cx="152" cy="524" r="9" fill="#78350f"/>
            <circle cx="166" cy="526" r="9" fill="#78350f"/>
          </g>
          <!-- Pohon Kelapa Kanan Bergoyang -->
          <g class="anim-sway-palm">
            <path d="M1370 890 Q 1340 670 1285 485 L 1266 490 Q 1314 675 1340 890 Z" fill="#5c3a21" opacity="0.78"/>
            <path d="M1275 488 Q 1360 440 1420 490 Q 1345 485 1275 496 Z" fill="#15803d" opacity="0.78"/>
            <path d="M1273 488 Q 1340 390 1395 405 Q 1325 435 1273 488 Z" fill="#22c55e" opacity="0.68"/>
            <path d="M1270 488 Q 1210 400 1145 425 Q 1210 448 1270 488 Z" fill="#16a34a" opacity="0.74"/>
            <path d="M1273 490 Q 1185 458 1135 520 Q 1205 498 1273 498 Z" fill="#15803d" opacity="0.76"/>
            <circle cx="1276" cy="500" r="9" fill="#78350f"/>
            <circle cx="1263" cy="502" r="9" fill="#78350f"/>
          </g>
        </svg>
      `
    }
  };

  function applyTheme(themeId) {
    const validId = SCENIC_THEMES[themeId] ? themeId : 'blue';
    document.body.classList.remove('theme-brown', 'theme-green', 'theme-blue');
    document.body.classList.add(`theme-${validId}`);
    const themeMetaColors = {
      brown: '#24150c',
      green: '#0b2618',
      blue: '#072038'
    };
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', themeMetaColors[validId] || '#072038');
    }
    if (el.themeSceneryLayer) {
      el.themeSceneryLayer.innerHTML = SCENIC_THEMES[validId].svg;
    }
    document.querySelectorAll('.theme-dot').forEach((dot) => {
      dot.classList.toggle('active', dot.dataset.quickTheme === validId);
    });
  }

  // =====================================================
  // SPLASH & AUTH FLOW
  // =====================================================
  function initApp() {
    if (
      state.user &&
      (state.user.email === 'musiclover.id@gmail.com' || state.user.email === 'nadia.kpop@gmail.com')
    ) {
      state.user = null;
      localStorage.removeItem(STORAGE_KEYS.USER);
    }
    if (state.user && state.user.avatarUrl) {
      state.user.avatarUrl = '';
      saveJSON(STORAGE_KEYS.USER, state.user);
    }
    if (state.user) {
      const quickNameMap = {
        'daniby1min@gmail.com': 'Arodani Arif Wicaksono',
        'nandaby1min@gmail.com': 'Fernanda Rahadiyanti',
        'triaby1min@gmail.com': 'Tria Yuliana'
      };
      const mapped = quickNameMap[state.user.email];
      if (mapped && state.user.name !== mapped) {
        state.user.name = mapped;
        saveJSON(STORAGE_KEYS.USER, state.user);
      }
    }

    if (
      window.location.protocol !== 'file:' &&
      (window.location.pathname === '/' || window.location.pathname === '/index.html')
    ) {
      try {
        window.history.replaceState(null, '', '/baysicmusicbykelANT');
      } catch {
        // Ignore history API restrictions
      }
    }

    applyTheme(state.settings.theme || 'blue');
    state.visualMode = state.settings.defaultVisualMode || 'album';
    visualizer = new MusicVideoVisualizer(el.videoCanvas, engine);

    bindEvents();
    bindEngineEvents();

    // Splash intro animation (~2.1 detik)
    setTimeout(() => {
      el.splash.classList.add('fade-out');
      setTimeout(() => {
        el.splash.classList.add('hidden');
        if (state.user) {
          enterApp();
        } else {
          el.loginScreen.classList.remove('hidden');
        }
      }, 650);
    }, 2100);
  }

  function completeLogin(name, email) {
    const cleanName = name.trim() || email.split('@')[0];
    state.user = {
      name: cleanName,
      email: email.trim().toLowerCase(),
      avatarUrl: ''
    };
    saveJSON(STORAGE_KEYS.USER, state.user);
    el.loginScreen.classList.add('hidden');
    enterApp();
    showToast(`Selamat datang, ${state.user.name}!`);
  }

  function enterApp() {
    el.appShell.classList.remove('hidden');
    updateUserUI();
    updateFavBadge();
    renderCurrentView();
  }

  function logout() {
    engine.pause();
    state.user = null;
    localStorage.removeItem(STORAGE_KEYS.USER);
    closeDrawer();
    el.fullPlayer.classList.add('soft-hidden');
    el.appShell.classList.add('hidden');
    el.loginScreen.classList.remove('hidden');
    el.loginPassword.value = '';
    showToast('Berhasil keluar dari akun Gmail.');
  }

  function renderAvatarContent(container, user) {
    const initial = ((user && (user.name || user.email)) || 'U')[0].toUpperCase();
    container.textContent = initial;
  }

  function updateUserUI() {
    if (!state.user) return;
    renderAvatarContent(el.headerAvatar, state.user);
    el.headerUsername.textContent = state.user.name;
    renderAvatarContent(el.drawerAvatar, state.user);
    el.drawerUsername.textContent = state.user.name;
    el.drawerEmail.textContent = state.user.email;
  }

  // =====================================================
  // DRAWER MENU (3 GARIS) & NAVIGATION
  // =====================================================
  function openDrawer() {
    el.drawer.classList.add('open');
    el.drawerBackdrop.classList.remove('hidden');
  }

  function closeDrawer() {
    el.drawer.classList.remove('open');
    el.drawerBackdrop.classList.add('hidden');
  }

  function navigateTo(view, albumId = null) {
    state.currentView = view;
    state.selectedAlbumId = albumId;
    el.navItems.forEach((btn) => {
      const target = btn.dataset.view;
      const active = target === view || (view === 'album-detail' && target === 'albums');
      btn.classList.toggle('active', active);
    });
    closeDrawer();
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // =====================================================
  // RENDERING VIEWS
  // =====================================================
  function renderCurrentView() {
    if (state.searchQuery.trim()) {
      renderSearchResults();
      return;
    }

    switch (state.currentView) {
      case 'home':
        renderHomeView();
        break;
      case 'albums':
        renderAlbumsView();
        break;
      case 'album-detail':
        renderAlbumDetailView();
        break;
      case 'favorites':
        renderFavoritesView();
        break;
      case 'recent':
        renderRecentView();
        break;
      case 'settings':
        renderSettingsView();
        break;
      default:
        renderHomeView();
    }
  }

  function matchesGenre(item, genre) {
    if (!item) return false;
    if (Array.isArray(item.genres) && item.genres.includes(genre)) return true;
    return item.genre === genre;
  }

  function getAlbumTracks(albumId) {
    if (albumId === 'alb-ipop-hits') {
      return state.tracks.filter((t) => matchesGenre(t, 'I-Pop'));
    }
    return state.tracks.filter((t) => t.albumId === albumId);
  }

  function getTrendingTracks() {
    return state.tracks
      .filter((t) => typeof t.trendingRank === 'number' || matchesGenre(t, 'Trending'))
      .sort((a, b) => (a.trendingRank || 999) - (b.trendingRank || 999))
      .slice(0, 10);
  }

  function renderHomeView() {
    const genres = [
      { id: 'Semua', label: 'SEMUA' },
      { id: 'Trending', label: 'TRENDING' },
      { id: 'I-Pop', label: 'INDONESIA' },
      { id: 'K-Pop', label: 'KOREA' },
      { id: 'T-Pop', label: 'THAILAND' },
      { id: 'Filipina', label: 'FILIPHINA' },
      { id: 'Inggris', label: 'INGGRIS' }
    ];
    const chipsHtml = genres
      .map(
        (g) =>
          `<button class="genre-chip ${state.activeGenre === g.id ? 'active' : ''}" data-genre="${g.id}">${g.label}</button>`
      )
      .join('');

    const trendingTracks = getTrendingTracks();
    const ipopTracks = state.tracks.filter((t) => matchesGenre(t, 'I-Pop'));
    const kpopTracks = state.tracks.filter((t) => matchesGenre(t, 'K-Pop'));
    const tpopTracks = state.tracks.filter((t) => matchesGenre(t, 'T-Pop'));
    const filipinaTracks = state.tracks.filter((t) => matchesGenre(t, 'Filipina'));
    const inggrisTracks = state.tracks.filter((t) => matchesGenre(t, 'Inggris'));

    const genreHeadings = {
      Trending: 'TRENDING #1 – #10',
      'I-Pop': 'INDONESIA (I-Pop & Legendaris)',
      'K-Pop': 'KOREA (K-Pop)',
      'T-Pop': 'T-Pop / Thailand',
      Filipina: 'FILIPHINA (P-Pop & OPM)',
      Inggris: 'INGGRIS (Global Pop)'
    };

    let sectionsHtml = '';
    if (state.selectedArtist) {
      const artistTracks = state.tracks.filter(
        (t) =>
          (t.artistKey && t.artistKey.toLowerCase() === state.selectedArtist.toLowerCase()) ||
          t.artist.toLowerCase().includes(state.selectedArtist.toLowerCase())
      );
      const artistScope = state.activeGenre === 'Semua' ? null : state.activeGenre;
      sectionsHtml = `
        <div style="margin-bottom:18px;">
          <button class="btn-secondary" id="clear-artist-filter-btn">← Tampilkan Semua Artis</button>
        </div>
        ${renderArtistsSection(artistScope)}
        ${renderSongSection(`Semua Lagu ${state.selectedArtist}`, `${artistTracks.length} lagu tersedia`, artistTracks)}
      `;
    } else if (state.activeGenre === 'Semua') {
      sectionsHtml = `
        ${renderHeroBanner()}
        ${renderArtistsSection()}
        ${renderSongSection('TRENDING', '10 lagu teratas berurutan dari #1 hingga #10', trendingTracks, { isTrending: true })}
        ${renderSongSection('INDONESIA', 'Nike Ardilla, Dewa 19, Sheila on 7, NOAH, Geisha, Nidji, D\'Masiv, Tulus, Bernadya & lainnya', ipopTracks)}
        ${renderSongSection('KOREA', 'ROSÉ, BLACKPINK, NewJeans, BTS, aespa, IVE, SEVENTEEN, izna & GFRIEND', kpopTracks)}
        ${renderSongSection('T-Pop / Thailand', 'LYKN, JASP.ER, Dew Jirawat, Tee Teeradech, Jeff Satur, 4EVE, BUS, Tilly Birds & BOWKYLION', tpopTracks)}
        ${renderSongSection('FILIPHINA', 'Cup of Joe, BINI, SB19, Zack Tabudlo, Moira & Ben&Ben', filipinaTracks)}
        ${renderSongSection('INGGRIS', 'Billie Eilish, Sabrina Carpenter, NIKI, The Weeknd, Taylor Swift, Bruno Mars & Olivia Rodrigo', inggrisTracks)}
      `;
    } else if (state.activeGenre === 'Trending') {
      sectionsHtml = `
        ${renderArtistsSection('Trending')}
        ${renderSongSection(
          genreHeadings.Trending,
          'Peringkat resmi lagu paling banyak diputar (#1 sampai #10)',
          trendingTracks,
          { isTrending: true }
        )}
      `;
    } else {
      const filtered = state.tracks.filter((t) => matchesGenre(t, state.activeGenre));
      const genreHeading = genreHeadings[state.activeGenre] || state.activeGenre;
      sectionsHtml = `
        ${renderArtistsSection(state.activeGenre)}
        ${renderSongSection(
          genreHeading,
          `${filtered.length} lagu pilihan untukmu`,
          filtered
        )}
      `;
    }

    el.mainContent.innerHTML = `
      <div class="genre-chips-bar">${chipsHtml}</div>
      ${sectionsHtml}
    `;

    el.mainContent.querySelectorAll('.genre-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.selectedArtist = null;
        state.activeGenre = chip.dataset.genre;
        renderHomeView();
      });
    });

    document.getElementById('clear-artist-filter-btn')?.addEventListener('click', () => {
      state.selectedArtist = null;
      renderHomeView();
    });

    el.mainContent.querySelectorAll('.artist-circle-card').forEach((card) => {
      card.addEventListener('click', () => {
        const name = card.dataset.artistName;
        state.selectedArtist = state.selectedArtist === name ? null : name;
        renderHomeView();
      });
    });

    bindHeroButtons();
    bindSongCardActions();
  }

  function renderArtistsSection(filterGenre = null) {
    let list;
    if (filterGenre === 'Trending') {
      const trendingArtistKeys = new Set(getTrendingTracks().map((t) => (t.artistKey || '').toLowerCase()));
      list = state.artists.filter(
        (a) => matchesGenre(a, 'Trending') || trendingArtistKeys.has(a.name.toLowerCase())
      );
    } else {
      list = filterGenre
        ? state.artists.filter((a) => matchesGenre(a, filterGenre))
        : state.artists;
    }
    if (!list.length) return '';
    return `
      <section class="music-section">
        <div class="section-header">
          <div>
            <h2>Artis Populer</h2>
            <p class="section-sub">Klik foto artis untuk memfilter lagu favorit mereka</p>
          </div>
        </div>
        <div class="artists-strip">
          ${list
            .map(
              (a) => `
            <button type="button" class="artist-circle-card ${state.selectedArtist === a.name ? 'active' : ''}" data-artist-name="${escapeHtml(a.name)}">
              <img src="${a.photo}" alt="${escapeHtml(a.name)}" />
              <strong>${escapeHtml(a.name)}</strong>
              <span>${escapeHtml(a.genre)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </section>
    `;
  }

  function renderHeroBanner() {
    const featured = state.tracks[0];
    const second = state.tracks[3] || state.tracks[1];
    return `
      <section class="hero-banner">
        <div class="hero-text">
          <span class="hero-tag">REKOMENDASI UTAMA</span>
          <h1>Putar Lagu Trending, Indonesia, Korea, Thailand, Filiphina &amp; Inggris</h1>
          <p>Setiap artis hadir dengan banyak lagu berdurasi penuh, foto artis asli, latar album atau visual video, serta lirik sinkron.</p>
          <div class="hero-actions">
            <button class="btn-primary" id="hero-play-btn">▶ Putar ${escapeHtml(featured.title)}</button>
            <button class="btn-secondary" id="hero-video-btn">🎬 Mode Video &amp; Lirik</button>
          </div>
        </div>
        <div class="hero-art-stack">
          <img src="${featured.cover}" alt="${escapeHtml(featured.title)}" class="hero-cover-preview" />
          <img src="${second.cover}" alt="${escapeHtml(second.title)}" class="hero-cover-preview secondary" />
        </div>
      </section>
    `;
  }

  function renderSongSection(title, subtitle, tracks, options = {}) {
    if (!tracks.length) return '';
    const isTrending = Boolean(options.isTrending);
    const queueCsv = escapeHtml(tracks.map((t) => t.id).join(','));
    return `
      <section class="music-section ${isTrending ? 'trending-section' : ''}">
        <div class="section-header">
          <div>
            <h2>${escapeHtml(title)}</h2>
            <p class="section-sub">${escapeHtml(subtitle)}</p>
          </div>
        </div>
        <div class="cards-grid ${isTrending ? 'trending-grid' : ''}" data-section-queue="${queueCsv}">
          ${tracks.map((t, idx) => renderSongCard(t, isTrending ? { trendingRank: t.trendingRank || idx + 1 } : {})).join('')}
        </div>
      </section>
    `;
  }

  function renderSongCard(track, options = {}) {
    const isPlayingThis = state.currentTrackId === track.id;
    const isFav = state.favorites.includes(track.id);
    const artistThumb = track.artistPhoto || track.cover;
    const rank = options.trendingRank || null;
    const rankClass = rank ? `trending-card ${rank <= 3 ? 'trending-top-3' : ''}` : '';
    return `
      <article class="song-card ${rankClass} ${isPlayingThis ? 'playing' : ''}" data-track-id="${track.id}">
        <div class="card-cover-wrap ${rank ? 'trending-cover-frame' : ''}">
          <img src="${track.cover}" alt="${escapeHtml(track.title)}" class="card-cover" />
          ${
            rank
              ? `<span class="trending-rank-badge">#${rank}</span>`
              : track.badge
                ? `<span class="card-badge">${escapeHtml(track.badge)}</span>`
                : ''
          }
          <button class="card-play-overlay" aria-label="Putar ${escapeHtml(track.title)}">
            ${isPlayingThis && engine.isPlaying ? '❚❚' : '▶'}
          </button>
        </div>
        <div class="card-title-row">
          <div style="min-width:0;">
            <div class="card-title">${escapeHtml(track.title)}</div>
            <div class="card-artist card-artist-inline">
              <img src="${artistThumb}" alt="${escapeHtml(track.artist)}" class="card-artist-thumb" />
              <span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(track.artist)} • ${escapeHtml(track.genre)}</span>
            </div>
          </div>
          <button class="card-fav-btn ${isFav ? 'active' : ''}" data-fav-id="${track.id}" title="Favorit">
            ${isFav ? '♥' : '♡'}
          </button>
        </div>
      </article>
    `;
  }

  function renderSearchResults() {
    const q = state.searchQuery.trim().toLowerCase();
    const aliasGenres = [];
    if ('indonesia'.includes(q) || 'i-pop'.includes(q) || 'ipop'.includes(q)) aliasGenres.push('i-pop');
    if ('korea'.includes(q) || 'k-pop'.includes(q) || 'kpop'.includes(q)) aliasGenres.push('k-pop');
    if ('thailand'.includes(q) || 't-pop'.includes(q) || 'tpop'.includes(q)) aliasGenres.push('t-pop');
    if ('filipina'.includes(q) || 'filiphina'.includes(q) || 'p-pop'.includes(q) || 'ppop'.includes(q)) aliasGenres.push('filipina');
    if ('inggris'.includes(q) || 'barat'.includes(q)) aliasGenres.push('inggris');
    if ('trending'.includes(q)) aliasGenres.push('trending');

    const matchedTracks = state.tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.artistKey && t.artistKey.toLowerCase().includes(q)) ||
        t.genre.toLowerCase().includes(q) ||
        aliasGenres.includes(t.genre.toLowerCase()) ||
        (Array.isArray(t.genres) &&
          t.genres.some((g) => g.toLowerCase().includes(q) || aliasGenres.includes(g.toLowerCase()))) ||
        t.albumName.toLowerCase().includes(q)
    );

    const matchedAlbums = state.albums.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.artist.toLowerCase().includes(q) ||
        a.genre.toLowerCase().includes(q) ||
        aliasGenres.includes(a.genre.toLowerCase())
    );

    el.mainContent.innerHTML = `
      <div class="section-header">
        <div>
          <h2>Hasil Pencarian: "${escapeHtml(state.searchQuery)}"</h2>
          <p class="section-sub">Ditemukan ${matchedTracks.length} lagu dan ${matchedAlbums.length} album</p>
        </div>
      </div>
      ${
        matchedTracks.length
          ? `<div class="cards-grid" style="margin-bottom:32px;">${matchedTracks.map((t) => renderSongCard(t)).join('')}</div>`
          : `<div class="empty-state"><h3>Lagu tidak ditemukan</h3><p>Coba kata kunci lain seperti K-Pop, T-Pop, Trending, atau nama artis.</p></div>`
      }
      ${
        matchedAlbums.length
          ? `<div class="section-header"><h2>Album Terkait</h2></div>
             <div class="albums-grid">${matchedAlbums.map(renderAlbumCard).join('')}</div>`
          : ''
      }
    `;

    bindSongCardActions();
    bindAlbumCardActions();
  }

  function renderAlbumsView() {
    el.mainContent.innerHTML = `
      <div class="section-header">
        <div>
          <h2>Daftar Album</h2>
          <p class="section-sub">Pilih album untuk melihat dan memutar seluruh daftar lagunya</p>
        </div>
      </div>
      <div class="albums-grid">
        ${state.albums.map(renderAlbumCard).join('')}
      </div>
    `;
    bindAlbumCardActions();
  }

  function renderAlbumCard(album) {
    const count = getAlbumTracks(album.id).length;
    return `
      <article class="album-card" data-album-id="${album.id}">
        <img src="${album.cover}" alt="${escapeHtml(album.title)}" />
        <h3>${escapeHtml(album.title)}</h3>
        <p>${escapeHtml(album.artist)} • ${count} Lagu</p>
      </article>
    `;
  }

  function renderAlbumDetailView() {
    const album = state.albums.find((a) => a.id === state.selectedAlbumId);
    if (!album) {
      navigateTo('albums');
      return;
    }
    const albumTracks = getAlbumTracks(album.id);
    el.mainContent.innerHTML = `
      <button class="btn-secondary" id="back-to-albums-btn" style="margin-bottom:20px;">← Kembali ke Album</button>
      <div class="hero-banner" style="margin-bottom:24px;">
        <div class="hero-text">
          <span class="hero-tag">ALBUM • ${escapeHtml(album.genre)}</span>
          <h1>${escapeHtml(album.title)}</h1>
          <p>${escapeHtml(album.artist)} • ${album.year} • ${albumTracks.length} lagu</p>
          <button class="btn-primary" id="play-album-btn">▶ Putar Semua Lagu Album</button>
        </div>
        <img src="${album.cover}" alt="${escapeHtml(album.title)}" class="hero-cover-preview" />
      </div>
      <div class="track-list">
        ${albumTracks.map((t, i) => renderTrackRow(t, i)).join('')}
      </div>
    `;

    document.getElementById('back-to-albums-btn')?.addEventListener('click', () => navigateTo('albums'));
    document.getElementById('play-album-btn')?.addEventListener('click', () => {
      if (albumTracks.length) {
        playTrack(albumTracks[0].id, albumTracks.map((t) => t.id));
      }
    });
    bindTrackRowActions(albumTracks.map((t) => t.id));
  }

  function renderFavoritesView() {
    const favTracks = state.tracks.filter((t) => state.favorites.includes(t.id));
    el.mainContent.innerHTML = `
      <div class="section-header">
        <div>
          <h2>Lagu Favorit</h2>
          <p class="section-sub">${favTracks.length} lagu yang kamu sukai</p>
        </div>
        ${
          favTracks.length
            ? `<button class="btn-primary" id="play-all-fav-btn">▶ Putar Semua</button>`
            : ''
        }
      </div>
      ${
        favTracks.length
          ? `<div class="track-list">${favTracks.map((t, i) => renderTrackRow(t, i)).join('')}</div>`
          : `<div class="empty-state"><h3>Belum ada lagu favorit</h3><p>Tekan ikon hati (♡) pada lagu mana saja untuk menyimpannya di sini.</p></div>`
      }
    `;

    document.getElementById('play-all-fav-btn')?.addEventListener('click', () => {
      playTrack(favTracks[0].id, favTracks.map((t) => t.id));
    });
    bindTrackRowActions(favTracks.map((t) => t.id));
  }

  function renderRecentView() {
    const recentTracks = state.recentIds
      .map((id) => state.tracks.find((t) => t.id === id))
      .filter(Boolean);

    el.mainContent.innerHTML = `
      <div class="section-header">
        <div>
          <h2>Terakhir Diputar</h2>
          <p class="section-sub">Riwayat pemutaran terbarumu</p>
        </div>
        ${
          recentTracks.length
            ? `<button class="btn-secondary" id="clear-recent-btn">Hapus Riwayat</button>`
            : ''
        }
      </div>
      ${
        recentTracks.length
          ? `<div class="track-list">${recentTracks.map((t, i) => renderTrackRow(t, i)).join('')}</div>`
          : `<div class="empty-state"><h3>Belum ada riwayat putar</h3><p>Lagu yang baru kamu dengarkan akan muncul otomatis di sini.</p></div>`
      }
    `;

    document.getElementById('clear-recent-btn')?.addEventListener('click', () => {
      state.recentIds = [];
      saveJSON(STORAGE_KEYS.RECENT, state.recentIds);
      renderRecentView();
      showToast('Riwayat terakhir didengar dibersihkan.');
    });
    bindTrackRowActions(recentTracks.map((t) => t.id));
  }

  function renderTrackRow(track, idx) {
    const isPlayingThis = state.currentTrackId === track.id;
    const isFav = state.favorites.includes(track.id);
    return `
      <div class="track-row ${isPlayingThis ? 'playing' : ''}" data-track-id="${track.id}">
        <span class="track-index">${isPlayingThis ? '▶' : idx + 1}</span>
        <img src="${track.cover}" alt="${escapeHtml(track.title)}" class="track-row-cover" />
        <div class="track-row-meta">
          <h4>${escapeHtml(track.title)}</h4>
          <p>${escapeHtml(track.artist)} • ${escapeHtml(track.albumName)}</p>
        </div>
        <span class="track-row-genre">${escapeHtml(track.genre)}</span>
        <button class="card-fav-btn ${isFav ? 'active' : ''}" data-fav-id="${track.id}" title="Favorit">
          ${isFav ? '♥' : '♡'}
        </button>
        <span class="track-row-duration">${formatTime(track.duration)}</span>
      </div>
    `;
  }

  function renderSettingsView() {
    const currentTheme = state.settings.theme || 'blue';
    const themeCardsHtml = Object.values(SCENIC_THEMES)
      .map(
        (th) => `
        <button type="button" class="theme-choice-card ${currentTheme === th.id ? 'active' : ''}" data-theme-id="${th.id}">
          <div class="theme-preview-art">${th.svg}</div>
          <div class="theme-choice-meta">
            <strong>${escapeHtml(th.name)}</strong>
            <span>${escapeHtml(th.desc)}</span>
          </div>
        </button>
      `
      )
      .join('');

    el.mainContent.innerHTML = `
      <div class="section-header">
        <div>
          <h2>Pengaturan Aplikasi</h2>
          <p class="section-sub">Sesuaikan akun Gmail, tema pemandangan aplikasi, tampilan video/album, dan kualitas audio</p>
        </div>
      </div>

      <div class="settings-grid">
        <div class="settings-card">
          <h3>Akun Gmail Terhubung</h3>
          <div class="setting-row">
            <div style="display:flex;align-items:center;gap:12px;">
              <div id="settings-avatar-box" class="profile-avatar" style="width:42px;height:42px;"></div>
              <div>
                <strong>${escapeHtml(state.user?.name || 'Pengguna')}</strong>
                <p class="setting-desc">${escapeHtml(state.user?.email || '-')}</p>
              </div>
            </div>
            <button class="btn-logout-small" id="settings-logout-btn">Ganti / Keluar Akun</button>
          </div>
          <div class="setting-row">
            <div>
              <strong>Avatar Inisial Otomatis</strong>
              <p class="setting-desc">Semua akun memakai avatar inisial dengan warna yang otomatis mengikuti tema aktif</p>
            </div>
          </div>
        </div>

        <div class="settings-card">
          <h3>Tema Tampilan Aplikasi (3 Tema Dekoratif)</h3>
          <p class="setting-desc" style="margin-bottom:12px;">Pilih nuansa warna lengkap dengan elemen gambar pohon, daun, bunga, pasir pantai, air laut &amp; pohon kelapa.</p>
          <div class="theme-cards-grid">
            ${themeCardsHtml}
          </div>
        </div>

        <div class="settings-card">
          <h3>Pemutar &amp; Tampilan Lagu</h3>
          <div class="setting-row">
            <div>
              <strong>Putar Otomatis Lagu Berikutnya</strong>
              <p class="setting-desc">Lanjutkan ke lagu selanjutnya saat lagu selesai</p>
            </div>
            <label class="switch-toggle">
              <input type="checkbox" id="setting-autoplay" ${state.settings.autoplay ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="setting-row">
            <div>
              <strong>Tampilan Default Pemutar</strong>
              <p class="setting-desc">Pilih antara Latar Album atau Visual Video saat membuka lagu</p>
            </div>
            <select id="setting-visual-mode" class="select-dark">
              <option value="album" ${state.settings.defaultVisualMode === 'album' ? 'selected' : ''}>Latar Album</option>
              <option value="video" ${state.settings.defaultVisualMode === 'video' ? 'selected' : ''}>Video</option>
            </select>
          </div>

          <div class="setting-row">
            <div>
              <strong>Kualitas Audio Streaming</strong>
              <p class="setting-desc">Pilih kualitas output audio</p>
            </div>
            <select id="setting-audio-quality" class="select-dark">
              <option value="normal" ${state.settings.audioQuality === 'normal' ? 'selected' : ''}>Normal (128 kbps)</option>
              <option value="high" ${state.settings.audioQuality === 'high' ? 'selected' : ''}>Tinggi (320 kbps)</option>
              <option value="lossless" ${state.settings.audioQuality === 'lossless' ? 'selected' : ''}>HD Lossless</option>
            </select>
          </div>
        </div>
      </div>
    `;

    document.getElementById('settings-logout-btn')?.addEventListener('click', logout);
    const settingsAvatarBox = document.getElementById('settings-avatar-box');
    if (settingsAvatarBox) {
      renderAvatarContent(settingsAvatarBox, state.user);
    }
    el.mainContent.querySelectorAll('.theme-choice-card').forEach((card) => {
      card.addEventListener('click', () => {
        const themeId = card.dataset.themeId;
        state.settings.theme = themeId;
        applyTheme(themeId);
        saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
        renderSettingsView();
        showToast(`${SCENIC_THEMES[themeId].name} diterapkan!`);
      });
    });
    document.getElementById('setting-autoplay')?.addEventListener('change', (e) => {
      state.settings.autoplay = e.target.checked;
      saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
      showToast('Pengaturan putar otomatis disimpan.');
    });
    document.getElementById('setting-visual-mode')?.addEventListener('change', (e) => {
      state.settings.defaultVisualMode = e.target.value;
      setVisualMode(e.target.value);
      saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
      showToast(`Tampilan default diubah ke mode ${e.target.value === 'video' ? 'Video' : 'Latar Album'}.`);
    });
    document.getElementById('setting-audio-quality')?.addEventListener('change', (e) => {
      state.settings.audioQuality = e.target.value;
      saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
      showToast('Kualitas audio diperbarui.');
    });
  }

  // =====================================================
  // PLAYBACK, FAVORITES & RECENTLY PLAYED
  // =====================================================
  function syncActiveTrackHighlights() {
    document.querySelectorAll('.song-card').forEach((card) => {
      const isThis = card.dataset.trackId === state.currentTrackId;
      card.classList.toggle('playing', isThis);
      const overlay = card.querySelector('.card-play-overlay');
      if (overlay) {
        overlay.textContent = isThis && engine.isPlaying ? '❚❚' : '▶';
      }
    });
    document.querySelectorAll('.track-row').forEach((row, idx) => {
      const isThis = row.dataset.trackId === state.currentTrackId;
      row.classList.toggle('playing', isThis);
      const idxEl = row.querySelector('.track-index');
      if (idxEl) {
        idxEl.textContent = isThis ? '▶' : String(idx + 1);
      }
    });
  }

  function playTrack(trackId, customQueue = null) {
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track) return;

    if (customQueue && customQueue.length) {
      state.queue = [...customQueue];
    }

    // If clicking currently active track, toggle play/pause
    if (state.currentTrackId === track.id) {
      engine.togglePlay();
      return;
    }

    state.currentTrackId = track.id;
    recordRecent(track.id);

    engine.loadTrack(track, el.localVideoEl);
    engine.play();

    // If local video file, automatically switch to video mode
    if (track.isVideo) {
      setVisualMode('video');
    } else {
      setVisualMode(state.visualMode);
    }

    updatePlayerUI(track);
    if (state.currentView === 'recent' && !state.searchQuery.trim()) {
      renderRecentView();
    } else {
      syncActiveTrackHighlights();
    }
  }

  function recordRecent(trackId) {
    state.recentIds = [trackId, ...state.recentIds.filter((id) => id !== trackId)].slice(0, 20);
    saveJSON(STORAGE_KEYS.RECENT, state.recentIds);
  }

  function toggleFavorite(trackId) {
    const exists = state.favorites.includes(trackId);
    if (exists) {
      state.favorites = state.favorites.filter((id) => id !== trackId);
      showToast('Dihapus dari Lagu Favorit');
    } else {
      state.favorites = [trackId, ...state.favorites];
      showToast('Ditambahkan ke Lagu Favorit ♥');
    }
    saveJSON(STORAGE_KEYS.FAVORITES, state.favorites);
    updateFavBadge();
    updateFavButtons();
    renderCurrentView();
  }

  function updateFavBadge() {
    el.navFavCount.textContent = state.favorites.length;
  }

  function updateFavButtons() {
    const isFav = state.currentTrackId && state.favorites.includes(state.currentTrackId);
    [el.miniFavBtn, el.fullFavBtn].forEach((btn) => {
      btn.textContent = isFav ? '♥' : '♡';
      btn.classList.toggle('active', Boolean(isFav));
    });
  }

  function playNext(autoTriggered = false) {
    if (!state.queue.length) return;
    if (autoTriggered && state.repeat) {
      engine.seek(0);
      engine.play();
      return;
    }

    let nextId;
    if (state.shuffle && state.queue.length > 1) {
      const candidates = state.queue.filter((id) => id !== state.currentTrackId);
      nextId = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      const idx = state.queue.indexOf(state.currentTrackId);
      const nextIdx = idx === -1 ? 0 : (idx + 1) % state.queue.length;
      nextId = state.queue[nextIdx];
    }
    state.currentTrackId = null; // force fresh load
    playTrack(nextId);
  }

  function playPrev() {
    if (engine.currentTime > 3) {
      engine.seek(0);
      return;
    }
    if (!state.queue.length) return;
    const idx = state.queue.indexOf(state.currentTrackId);
    const prevIdx = idx <= 0 ? state.queue.length - 1 : idx - 1;
    const prevId = state.queue[prevIdx];
    state.currentTrackId = null;
    playTrack(prevId);
  }

  function updatePlayerUI(track) {
    el.miniPlayer.classList.remove('hidden');
    el.miniCover.src = track.cover;
    el.miniTitle.textContent = track.title;
    el.miniArtist.textContent = `${track.artist} • ${track.genre}`;

    el.fullCover.src = track.cover;
    if (el.fullArtistPhoto) {
      el.fullArtistPhoto.src = track.artistPhoto || track.cover;
    }
    el.fullTitle.textContent = track.title;
    el.fullArtist.textContent = `${track.artist} • ${track.albumName}`;
    el.fullGenreBadge.textContent = track.genre.toUpperCase();
    el.totalTimeLabel.textContent = formatTime(track.duration);

    updateFavButtons();
    renderLyrics(track);
    renderQueue();
  }

  function updatePlayPauseIcons(isPlaying) {
    const playSvg = '<path d="M8 5v14l11-7z"/>';
    const pauseSvg = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';
    el.miniPlayIcon.innerHTML = isPlaying ? pauseSvg : playSvg;
    el.fullPlayIcon.innerHTML = isPlaying ? pauseSvg : playSvg;
    el.fullCover.classList.toggle('playing-pulse', isPlaying);

    if (isPlaying && state.visualMode === 'video' && engine.mode !== 'yt') {
      visualizer?.start();
    } else if (!isPlaying && el.fullPlayer.classList.contains('soft-hidden')) {
      visualizer?.stop();
    }
  }

  // =====================================================
  // FULL PLAYER: VIDEO / ALBUM & SYNCED LYRICS
  // =====================================================
  function openFullPlayer(forceMode = null) {
    if (!state.currentTrackId) {
      playTrack(state.tracks[0].id);
    }
    if (forceMode) {
      setVisualMode(forceMode);
    }
    el.fullPlayer.classList.remove('soft-hidden');
    el.fullPlayer.setAttribute('aria-hidden', 'false');
    if (state.visualMode === 'video' && engine.mode !== 'yt') {
      visualizer?.start();
    }
  }

  function closeFullPlayer() {
    el.fullPlayer.classList.add('soft-hidden');
    el.fullPlayer.setAttribute('aria-hidden', 'true');
    visualizer?.stop();
  }

  function setVisualMode(mode) {
    state.visualMode = mode;
    el.modeAlbumBtn.classList.toggle('active', mode === 'album');
    el.modeVideoBtn.classList.toggle('active', mode === 'video');

    const track = state.tracks.find((t) => t.id === state.currentTrackId);
    const hasNativeVideo = Boolean(track?.isVideo);
    const hasYtVideo = Boolean(track?.youtubeId && engine.mode === 'yt');

    if (mode === 'video') {
      el.albumArtStage.classList.add('hidden');
      el.videoStage.classList.remove('stage-inactive');

      if (hasNativeVideo) {
        el.ytPlayerHost?.classList.add('yt-background-host');
        el.videoCanvas.classList.add('hidden');
        el.localVideoEl.classList.remove('hidden');
        visualizer?.stop();
      } else if (hasYtVideo) {
        el.localVideoEl.classList.add('hidden');
        el.videoCanvas.classList.add('hidden');
        el.ytPlayerHost?.classList.remove('yt-background-host');
        el.ytPlayerHost?.classList.remove('hidden');
        visualizer?.stop();
      } else {
        el.ytPlayerHost?.classList.add('yt-background-host');
        el.localVideoEl.classList.add('hidden');
        el.videoCanvas.classList.remove('hidden');
        visualizer?.start();
      }
    } else {
      el.videoStage.classList.add('stage-inactive');
      el.ytPlayerHost?.classList.add('yt-background-host');
      el.albumArtStage.classList.remove('hidden');
      visualizer?.stop();
    }
  }

  function renderLyrics(track) {
    const lines = track.lyrics || [];
    if (!lines.length) {
      el.lyricsContainer.innerHTML = `<p class="lyric-line active">Lirik belum tersedia untuk lagu lokal ini.</p>`;
      return;
    }
    el.lyricsContainer.innerHTML = lines
      .map((line, idx) => {
        const raw = line.text || '';
        const partMatch = raw.match(/^(\[[^\]]+\])\s*(.*)$/);
        const formatted = partMatch
          ? `<span class="lyric-part-tag">${escapeHtml(partMatch[1])}</span> ${escapeHtml(partMatch[2])}`
          : escapeHtml(raw);
        return `<div class="lyric-line ${idx === 0 ? 'active' : ''}" data-time="${line.time}" data-idx="${idx}">${formatted}</div>`;
      })
      .join('');

    el.lyricsContainer.scrollTop = 0;
    el.lyricsContainer.querySelectorAll('.lyric-line').forEach((lineEl) => {
      lineEl.addEventListener('click', () => {
        const t = Number(lineEl.dataset.time);
        engine.seek(t);
        if (!engine.isPlaying) engine.play();
      });
    });
  }

  function syncLyricsHighlight(currentTime) {
    const track = state.tracks.find((t) => t.id === state.currentTrackId);
    if (!track || !track.lyrics || !track.lyrics.length) return;

    const adjustedTime = currentTime + (Number(track.lyricOffset) || 0);
    let activeIdx = 0;
    for (let i = 0; i < track.lyrics.length; i++) {
      if (adjustedTime >= track.lyrics[i].time) {
        activeIdx = i;
      }
    }

    const lines = el.lyricsContainer.querySelectorAll('.lyric-line');
    lines.forEach((node, idx) => {
      const shouldBeActive = idx === activeIdx;
      if (shouldBeActive && !node.classList.contains('active')) {
        node.classList.add('active');
        const container = el.lyricsContainer;
        if (container) {
          const targetTop = node.offsetTop - container.clientHeight / 2 + node.clientHeight / 2;
          container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
        }
      } else if (!shouldBeActive) {
        node.classList.remove('active');
      }
    });
  }

  function renderQueue() {
    el.queueContainer.innerHTML = state.queue
      .map((id, idx) => {
        const t = state.tracks.find((item) => item.id === id);
        return t ? renderTrackRow(t, idx) : '';
      })
      .join('');

    el.queueContainer.querySelectorAll('.track-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.card-fav-btn')) return;
        playTrack(row.dataset.trackId, state.queue);
      });
    });
  }

  // =====================================================
  // LOCAL FILE UPLOAD (MP3 / MP4)
  // =====================================================
  function handleLocalFileUpload(file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');
    const cleanName = file.name.replace(/\.[^/.]+$/, '');

    const localCoverSvg =
      'data:image/svg+xml;charset=UTF-8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" fill="#18181b"/><circle cx="200" cy="180" r="95" fill="#0ea5e9" opacity="0.3"/><text x="200" y="340" text-anchor="middle" fill="#fff" font-family="Arial" font-size="22" font-weight="700">${cleanName.slice(0, 20).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`
      );

    const localTrack = {
      id: 'local-' + Date.now(),
      title: cleanName,
      artist: 'File Lokal Perangkat',
      artistPhoto: localCoverSvg,
      albumId: 'local',
      albumName: 'Musik Lokal',
      genre: isVideo ? 'Video Lokal' : 'Audio Lokal',
      duration: 60,
      badge: isVideo ? '🎬 MP4 LOKAL' : '🎵 MP3 LOKAL',
      palette: ['#ff0033', '#3b82f6', '#06d6a0'],
      cover: localCoverSvg,
      localUrl: url,
      isVideo,
      lyrics: [
        { time: 0, text: `♪ Memutar file lokal: ${cleanName} ♪` },
        { time: 5, text: 'Nikmati audio/video langsung dari perangkatmu.' }
      ]
    };

    state.tracks.unshift(localTrack);
    state.queue = state.tracks.map((t) => t.id);
    playTrack(localTrack.id, state.queue);
    openFullPlayer(isVideo ? 'video' : state.visualMode);
    showToast(`Memutar file lokal: ${cleanName}`);
  }

  // =====================================================
  // EVENT BINDINGS
  // =====================================================
  function bindHeroButtons() {
    document.getElementById('hero-play-btn')?.addEventListener('click', () => {
      playTrack(state.tracks[0].id, state.tracks.map((t) => t.id));
    });
    document.getElementById('hero-video-btn')?.addEventListener('click', () => {
      if (!state.currentTrackId) {
        playTrack(state.tracks[0].id, state.tracks.map((t) => t.id));
      }
      openFullPlayer('video');
    });
  }

  function bindSongCardActions() {
    el.mainContent.querySelectorAll('.song-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        const favBtn = e.target.closest('.card-fav-btn');
        if (favBtn) {
          e.stopPropagation();
          toggleFavorite(favBtn.dataset.favId);
          return;
        }
        const sectionGrid = card.closest('[data-section-queue]');
        const sectionQueue = sectionGrid
          ? sectionGrid.dataset.sectionQueue.split(',').filter(Boolean)
          : state.tracks.map((t) => t.id);
        playTrack(card.dataset.trackId, sectionQueue);
      });
    });
  }

  function bindAlbumCardActions() {
    el.mainContent.querySelectorAll('.album-card').forEach((card) => {
      card.addEventListener('click', () => {
        state.searchQuery = '';
        el.searchInput.value = '';
        el.clearSearchBtn.classList.add('hidden');
        navigateTo('album-detail', card.dataset.albumId);
      });
    });
  }

  function bindTrackRowActions(queueIds) {
    el.mainContent.querySelectorAll('.track-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        const favBtn = e.target.closest('.card-fav-btn');
        if (favBtn) {
          e.stopPropagation();
          toggleFavorite(favBtn.dataset.favId);
          return;
        }
        playTrack(row.dataset.trackId, queueIds);
      });
    });
  }

  function bindEvents() {
    // Quick theme switcher on login screen
    document.querySelectorAll('.theme-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        const themeId = dot.dataset.quickTheme;
        state.settings.theme = themeId;
        applyTheme(themeId);
        saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
      });
    });

    // Saved Gmail quick login
    el.savedAccounts.querySelectorAll('.saved-account-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        completeLogin(btn.dataset.name, btn.dataset.email);
      });
    });

    // Manual Gmail login form
    el.loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = el.loginName.value.trim();
      const email = el.loginEmail.value.trim();
      const pass = el.loginPassword.value;

      if (!name) {
        el.loginError.textContent = 'Masukkan nama tampilan kamu.';
        el.loginError.classList.remove('hidden');
        return;
      }
      if (!/^[^\s@]+@gmail\.com$/i.test(email)) {
        el.loginError.textContent = 'Gunakan alamat email berakhiran @gmail.com (contoh: nama@gmail.com).';
        el.loginError.classList.remove('hidden');
        return;
      }
      if (pass.length < 4) {
        el.loginError.textContent = 'Kata sandi minimal 4 karakter.';
        el.loginError.classList.remove('hidden');
        return;
      }

      el.loginError.classList.add('hidden');
      completeLogin(name, email);
    });

    // Drawer 3-garis toggle
    el.menuToggleBtn.addEventListener('click', openDrawer);
    el.drawerCloseBtn.addEventListener('click', closeDrawer);
    el.drawerBackdrop.addEventListener('click', closeDrawer);
    el.brandHomeBtn.addEventListener('click', () => {
      state.searchQuery = '';
      el.searchInput.value = '';
      el.clearSearchBtn.classList.add('hidden');
      navigateTo('home');
    });

    el.navItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.searchQuery = '';
        el.searchInput.value = '';
        el.clearSearchBtn.classList.add('hidden');
        navigateTo(btn.dataset.view);
      });
    });

    el.profileBtn.addEventListener('click', () => navigateTo('settings'));
    el.drawerLogoutBtn.addEventListener('click', logout);

    // Search
    el.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      el.clearSearchBtn.classList.toggle('hidden', !state.searchQuery.trim());
      renderCurrentView();
    });
    el.clearSearchBtn.addEventListener('click', () => {
      state.searchQuery = '';
      el.searchInput.value = '';
      el.clearSearchBtn.classList.add('hidden');
      renderCurrentView();
    });

    // Local file upload
    el.localFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        handleLocalFileUpload(e.target.files[0]);
        e.target.value = '';
      }
    });

    // Mini & Full Player controls
    el.miniPlayBtn.addEventListener('click', () => engine.togglePlay());
    el.fullPlayBtn.addEventListener('click', () => engine.togglePlay());
    el.miniNextBtn.addEventListener('click', () => playNext(false));
    el.fullNextBtn.addEventListener('click', () => playNext(false));
    el.miniPrevBtn.addEventListener('click', playPrev);
    el.fullPrevBtn.addEventListener('click', playPrev);

    el.miniFavBtn.addEventListener('click', () => {
      if (state.currentTrackId) toggleFavorite(state.currentTrackId);
    });
    el.fullFavBtn.addEventListener('click', () => {
      if (state.currentTrackId) toggleFavorite(state.currentTrackId);
    });

    el.miniVolume.addEventListener('input', (e) => engine.setVolume(e.target.value));

    const startSeek = () => { isSeeking = true; };
    const commitSeek = () => {
      if (!isSeeking) return;
      isSeeking = false;
      const targetSec = (Number(el.fullSeekBar.value) / 100) * (engine.duration || 1);
      engine.seek(targetSec);
    };
    el.fullSeekBar.addEventListener('pointerdown', startSeek);
    el.fullSeekBar.addEventListener('touchstart', startSeek, { passive: true });
    el.fullSeekBar.addEventListener('input', (e) => {
      isSeeking = true;
      const pct = Number(e.target.value);
      const targetSec = (pct / 100) * (engine.duration || 1);
      el.currentTimeLabel.textContent = formatTime(targetSec);
      el.miniProgressFill.style.width = `${pct}%`;
      syncLyricsHighlight(targetSec);
    });
    el.fullSeekBar.addEventListener('change', commitSeek);
    window.addEventListener('pointerup', commitSeek);
    window.addEventListener('touchend', commitSeek);

    const seekMiniFromClientX = (clientX) => {
      const rect = el.miniProgressTrack.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / (rect.width || 1)));
      engine.seek(ratio * (engine.duration || 1));
    };
    el.miniProgressTrack.addEventListener('click', (e) => {
      seekMiniFromClientX(e.clientX);
    });
    el.miniProgressTrack.addEventListener('touchend', (e) => {
      const touch = e.changedTouches?.[0];
      if (touch) seekMiniFromClientX(touch.clientX);
    }, { passive: true });

    el.openFullPlayerArea.addEventListener('click', () => openFullPlayer());
    el.expandPlayerBtn.addEventListener('click', () => openFullPlayer());
    el.closeFullPlayerBtn.addEventListener('click', closeFullPlayer);

    el.modeAlbumBtn.addEventListener('click', () => setVisualMode('album'));
    el.modeVideoBtn.addEventListener('click', () => setVisualMode('video'));

    el.shuffleBtn.addEventListener('click', () => {
      state.shuffle = !state.shuffle;
      el.shuffleBtn.classList.toggle('active', state.shuffle);
      showToast(state.shuffle ? 'Mode Acak aktif' : 'Mode Acak dimatikan');
    });
    el.repeatBtn.addEventListener('click', () => {
      state.repeat = !state.repeat;
      el.repeatBtn.classList.toggle('active', state.repeat);
      showToast(state.repeat ? 'Ulangi lagu aktif' : 'Ulangi lagu dimatikan');
    });

    el.tabLyricsBtn.addEventListener('click', () => {
      el.tabLyricsBtn.classList.add('active');
      el.tabQueueBtn.classList.remove('active');
      el.lyricsContainer.classList.remove('hidden');
      el.queueContainer.classList.add('hidden');
    });
    el.tabQueueBtn.addEventListener('click', () => {
      el.tabQueueBtn.classList.add('active');
      el.tabLyricsBtn.classList.remove('active');
      el.queueContainer.classList.remove('hidden');
      el.lyricsContainer.classList.add('hidden');
    });
  }

  function bindEngineEvents() {
    engine.onPlayStateChange = (playing) => {
      updatePlayPauseIcons(playing);
      if (state.visualMode === 'video') {
        setVisualMode('video');
      }
      syncActiveTrackHighlights();
    };

    engine.onTimeUpdate = (curr, dur) => {
      const pct = dur > 0 ? Math.min(100, (curr / dur) * 100) : 0;
      if (!isSeeking) {
        el.miniProgressFill.style.width = `${pct}%`;
        el.fullSeekBar.value = pct;
        el.currentTimeLabel.textContent = formatTime(curr);
      }
      el.totalTimeLabel.textContent = formatTime(dur);
      syncLyricsHighlight(curr);
    };

    engine.onEnded = () => {
      if (state.settings.autoplay || state.repeat) {
        playNext(true);
      }
    };
  }

  initApp();
})();
