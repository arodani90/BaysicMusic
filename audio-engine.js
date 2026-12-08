/**
 * Hybrid Full-Length Audio & Video Engine
 * 1. Memutar lagu utuh dari detik 0:00 sampai selesai via YouTube IFrame Player API (jika tersedia youtubeId)
 * 2. Fallback ke stream audio / Web Audio API synthesizer jika offline atau video dibatasi
 * 3. Mendukung file MP3 / MP4 lokal dari perangkat user
 */
class VibeAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;
    this.volume = 0.75;

    this.currentTrack = null;
    this.isPlaying = false;
    this.currentTime = 0;
    this.duration = 200;
    this.mode = 'synth'; // 'yt' | 'local' | 'stream-full' | 'synth'

    this.mediaEl = null;
    this.streamDuration = 30;
    this.stepTimer = null;
    this.progressTimer = null;
    this.stepIndex = 0;

    // YouTube IFrame Player
    this.ytPlayer = null;
    this.ytReady = false;
    this.pendingYtVideoId = null;
    this.pendingYtAutoplay = false;
    this.needsInitialZeroCheck = false;
    this.ytWatchdog = null;
    this.seekLockUntil = 0;
    this.justLoadedYt = false;

    this.onTimeUpdate = null;
    this.onEnded = null;
    this.onPlayStateChange = null;

    this.initYouTubeBridge();
  }

  initYouTubeBridge() {
    const createPlayer = () => {
      if (this.ytPlayer || !window.YT || !window.YT.Player) return;
      const targetEl = document.getElementById('yt-iframe-target');
      if (!targetEl) return;

      this.ytPlayer = new window.YT.Player('yt-iframe-target', {
        height: '100%',
        width: '100%',
        playerVars: {
          autoplay: 0,
          controls: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin && window.location.origin !== 'null' ? window.location.origin : undefined
        },
        events: {
          onReady: () => {
            this.ytReady = true;
            this.ytPlayer.setVolume(Math.round(this.volume * 100));
            if (this.pendingYtVideoId) {
              const vid = this.pendingYtVideoId;
              const auto = this.pendingYtAutoplay;
              this.pendingYtVideoId = null;
              this.pendingYtAutoplay = false;
              if (auto) {
                this.ytPlayer.loadVideoById({ videoId: vid, startSeconds: 0 });
                this.scheduleYtWatchdog();
              } else {
                this.ytPlayer.cueVideoById({ videoId: vid, startSeconds: 0 });
              }
            }
          },
          onStateChange: (e) => {
            if (this.mode !== 'yt' || !window.YT) return;
            const YTState = window.YT.PlayerState;
            if (e.data === YTState.PLAYING) {
              clearTimeout(this.ytWatchdog);
              this.justLoadedYt = false;
              if (this.needsInitialZeroCheck) {
                this.needsInitialZeroCheck = false;
                const pos = this.ytPlayer.getCurrentTime();
                if (isFinite(pos) && pos > 2.5) {
                  this.ytPlayer.seekTo(0, true);
                  this.currentTime = 0;
                }
              }
              this.isPlaying = true;
              const d = this.ytPlayer.getDuration();
              if (d && isFinite(d) && d > 0) this.duration = d;
              if (this.onPlayStateChange) this.onPlayStateChange(true);
              this.startYtClock();
            } else if (e.data === YTState.BUFFERING) {
              clearTimeout(this.ytWatchdog);
            } else if (e.data === YTState.PAUSED) {
              clearTimeout(this.ytWatchdog);
              this.isPlaying = false;
              clearInterval(this.progressTimer);
              if (this.onPlayStateChange) this.onPlayStateChange(false);
            } else if (e.data === YTState.ENDED) {
              clearTimeout(this.ytWatchdog);
              this.isPlaying = false;
              clearInterval(this.progressTimer);
              if (this.onPlayStateChange) this.onPlayStateChange(false);
              if (this.onEnded) this.onEnded();
            }
          },
          onError: () => {
            if (this.mode === 'yt' && this.currentTrack) {
              this.fallbackFromYouTube();
            }
          }
        }
      });
    };

    if (window.YT && window.YT.Player) {
      createPlayer();
    } else {
      const prevCb = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prevCb === 'function') prevCb();
        createPlayer();
      };
    }
  }

  scheduleYtWatchdog() {
    clearTimeout(this.ytWatchdog);
    this.ytWatchdog = setTimeout(() => {
      if (this.mode !== 'yt' || this.isPlaying || !this.currentTrack) return;
      if (this.ytReady && this.ytPlayer && window.YT && typeof this.ytPlayer.getPlayerState === 'function') {
        const st = this.ytPlayer.getPlayerState();
        // Jangan potong jika player sedang buffering atau sudah playing
        if (st === window.YT.PlayerState.BUFFERING || st === window.YT.PlayerState.PLAYING) {
          return;
        }
      }
      this.fallbackFromYouTube();
    }, 6500);
  }

  fallbackFromYouTube() {
    const track = this.currentTrack;
    if (!track) return;
    clearTimeout(this.ytWatchdog);
    clearInterval(this.progressTimer);
    if (this.ytPlayer && this.ytReady) {
      try { this.ytPlayer.stopVideo(); } catch {}
    }
    this.isPlaying = false;
    if (track.previewUrl) {
      this.mode = 'stream-full';
      this.duration = track.duration || 200;
      this.mediaEl = new Audio();
      this.mediaEl.src = track.previewUrl;
      this.mediaEl.volume = this.volume;
      this.mediaEl.loop = true;
      this.mediaEl.onerror = () => {
        if (this.mode === 'stream-full') {
          this.stopInternal();
          this.mode = 'synth';
          this.play();
        }
      };
      this.play();
    } else {
      this.mode = 'synth';
      this.duration = track.duration || 200;
      this.play();
    }
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, Number(val)));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
    if (this.mediaEl) {
      this.mediaEl.volume = this.volume;
    }
    if (this.ytPlayer && this.ytReady) {
      this.ytPlayer.setVolume(Math.round(this.volume * 100));
    }
  }

  loadTrack(track, localVideoEl) {
    const willUseYt = window.location.protocol !== 'file:' && !track.localUrl && Boolean(track.youtubeId);
    this.stopInternal(willUseYt);
    this.currentTrack = track;
    this.currentTime = 0;
    this.stepIndex = 0;
    this.seekLockUntil = 0;
    this.justLoadedYt = false;

    if (track.localUrl) {
      this.mode = 'local';
      this.mediaEl = track.isVideo && localVideoEl ? localVideoEl : new Audio();
      this.mediaEl.src = track.localUrl;
      this.mediaEl.volume = this.volume;
      this.duration = track.duration || 60;

      this.mediaEl.onloadedmetadata = () => {
        if (!this.mediaEl) return;
        this.duration = this.mediaEl.duration || track.duration || 60;
        if (this.onTimeUpdate) this.onTimeUpdate(0, this.duration);
      };
      this.mediaEl.ontimeupdate = () => {
        if (!this.mediaEl) return;
        this.currentTime = this.mediaEl.currentTime;
        this.duration = this.mediaEl.duration || this.duration;
        if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime, this.duration);
      };
      this.mediaEl.onended = () => {
        this.isPlaying = false;
        if (this.onPlayStateChange) this.onPlayStateChange(false);
        if (this.onEnded) this.onEnded();
      };
      return;
    }

    // Prioritas 1: YouTube Official Audio/Video utuh dari detik 0:00 (hanya di HTTP/HTTPS)
    const canUseYouTube = window.location.protocol !== 'file:';
    if (canUseYouTube && track.youtubeId) {
      this.mode = 'yt';
      this.duration = track.duration || 200;
      this.needsInitialZeroCheck = true;
      if (this.ytReady && this.ytPlayer) {
        this.justLoadedYt = true;
        this.ytPlayer.loadVideoById({ videoId: track.youtubeId, startSeconds: 0 });
      } else {
        this.pendingYtVideoId = track.youtubeId;
        this.pendingYtAutoplay = true;
        this.initYouTubeBridge();
      }
      if (this.onTimeUpdate) this.onTimeUpdate(0, this.duration);
      return;
    }

    // Prioritas 2: Stream audio fallback
    if (track.previewUrl) {
      this.mode = 'stream-full';
      this.duration = track.duration || 200;
      this.streamDuration = 29;
      this.mediaEl = new Audio();
      this.mediaEl.src = track.previewUrl;
      this.mediaEl.volume = this.volume;
      this.mediaEl.loop = true;

      this.mediaEl.onloadedmetadata = () => {
        if (!this.mediaEl) return;
        if (this.mediaEl.duration && isFinite(this.mediaEl.duration)) {
          this.streamDuration = this.mediaEl.duration;
        }
      };

      this.mediaEl.onerror = () => {
        if (track.synth && this.mode === 'stream-full') {
          const wasPlaying = this.isPlaying;
          this.stopInternal();
          this.mode = 'synth';
          this.duration = track.duration || 200;
          if (wasPlaying) this.play();
        }
      };

      if (this.onTimeUpdate) this.onTimeUpdate(0, this.duration);
      return;
    }

    // Prioritas 3: Web Audio synth offline
    this.mode = 'synth';
    this.duration = track.duration || 200;
    if (this.onTimeUpdate) this.onTimeUpdate(0, this.duration);
  }

  play() {
    if (!this.currentTrack) return;

    if (this.mode === 'yt') {
      if (this.ytReady && this.ytPlayer) {
        if (!this.justLoadedYt) {
          this.ytPlayer.playVideo();
        }
        this.justLoadedYt = false;
        this.scheduleYtWatchdog();
      } else {
        this.pendingYtAutoplay = true;
      }
      return;
    }

    if (this.mode === 'local' && this.mediaEl) {
      this.mediaEl.play().catch(() => {});
      this.isPlaying = true;
      if (this.onPlayStateChange) this.onPlayStateChange(true);
      return;
    }

    if (this.mode === 'stream-full' && this.mediaEl) {
      if (this.isPlaying) return;
      this.mediaEl.play().catch(() => {
        if (this.mode === 'stream-full') {
          this.stopInternal();
          this.mode = 'synth';
          this.play();
        }
      });
      this.isPlaying = true;
      if (this.onPlayStateChange) this.onPlayStateChange(true);
      this.startFullDurationClock();
      return;
    }

    this.ensureContext();
    if (this.isPlaying) return;
    this.isPlaying = true;
    if (this.onPlayStateChange) this.onPlayStateChange(true);

    const bpm = this.currentTrack.synth?.bpm || 110;
    const stepMs = (60 / bpm / 2) * 1000;

    this.triggerSynthStep();
    this.stepTimer = setInterval(() => {
      if (this.isPlaying) this.triggerSynthStep();
    }, stepMs);

    this.startFullDurationClock();
  }

  startYtClock() {
    clearInterval(this.progressTimer);
    this.progressTimer = setInterval(() => {
      if (!this.isPlaying || this.mode !== 'yt' || !this.ytPlayer || !this.ytReady) return;
      if (performance.now() < this.seekLockUntil) return;
      const t = this.ytPlayer.getCurrentTime();
      const d = this.ytPlayer.getDuration();
      if (isFinite(t)) this.currentTime = t;
      if (d && isFinite(d) && d > 0) this.duration = d;
      if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime, this.duration);
    }, 80);
  }

  startFullDurationClock() {
    clearInterval(this.progressTimer);
    let lastTick = performance.now();
    this.progressTimer = setInterval(() => {
      if (!this.isPlaying) return;
      const now = performance.now();
      const dt = (now - lastTick) / 1000;
      lastTick = now;
      this.currentTime += dt;

      if (this.currentTime >= this.duration) {
        this.currentTime = this.duration;
        if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime, this.duration);
        this.pause();
        if (this.onEnded) this.onEnded();
        return;
      }
      if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime, this.duration);
    }, 80);
  }

  pause() {
    this.isPlaying = false;
    if (this.mode === 'yt' && this.ytPlayer && this.ytReady) {
      this.ytPlayer.pauseVideo();
    }
    if (this.mediaEl) {
      this.mediaEl.pause();
    }
    clearInterval(this.stepTimer);
    clearInterval(this.progressTimer);
    this.stepTimer = null;
    this.progressTimer = null;
    if (this.onPlayStateChange) this.onPlayStateChange(false);
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  seek(seconds) {
    const clamped = Math.max(0, Math.min(this.duration || 1, Number(seconds)));
    this.currentTime = clamped;
    this.needsInitialZeroCheck = false;
    if (clamped === 0) {
      this.stepIndex = 0;
    }
    if (this.mode === 'yt' && this.ytPlayer && this.ytReady) {
      this.seekLockUntil = performance.now() + 750;
      this.ytPlayer.seekTo(clamped, true);
    } else if (this.mode === 'local' && this.mediaEl) {
      this.mediaEl.currentTime = clamped;
    } else if (this.mode === 'stream-full' && this.mediaEl && this.streamDuration > 1) {
      this.mediaEl.currentTime = clamped % this.streamDuration;
    }
    if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime, this.duration);
  }

  stopInternal(preserveYt = false) {
    clearTimeout(this.ytWatchdog);
    clearInterval(this.stepTimer);
    clearInterval(this.progressTimer);
    this.ytWatchdog = null;
    this.stepTimer = null;
    this.progressTimer = null;
    this.justLoadedYt = false;
    if (!preserveYt && this.ytPlayer && this.ytReady && this.mode === 'yt') {
      try { this.ytPlayer.stopVideo(); } catch {}
    }
    if (this.mediaEl) {
      this.mediaEl.pause();
      this.mediaEl.ontimeupdate = null;
      this.mediaEl.onended = null;
      this.mediaEl.onerror = null;
      this.mediaEl = null;
    }
    this.isPlaying = false;
  }

  triggerSynthStep() {
    if (!this.ctx || !this.currentTrack) return;
    const now = this.ctx.currentTime;
    const synthCfg = this.currentTrack.synth || {
      root: 261.63,
      scale: [0, 2, 4, 7, 9],
      chords: [0, 5, 7, 4],
      style: 'chill'
    };
    const { root, scale, chords, style } = synthCfg;
    const step = this.stepIndex++;

    const chordIdx = Math.floor(step / 8) % chords.length;
    const chordSemi = chords[chordIdx];

    if (step % 4 === 0) {
      const bassFreq = (root / 2) * Math.pow(2, chordSemi / 12);
      this.playTone(bassFreq, now, 0.45, 'triangle', 0.18);
    }

    const pattern = [0, 2, 1, 3, 2, 4, 3, 1];
    const scaleDeg = scale[pattern[step % pattern.length] % scale.length];
    const melodyFreq = root * Math.pow(2, (chordSemi + scaleDeg) / 12);

    if (step % 2 === 0 || style === 'dance') {
      const wave = style === 'chill' ? 'sine' : style === 'synth' ? 'sawtooth' : 'triangle';
      const gain = style === 'synth' ? 0.08 : 0.12;
      this.playTone(melodyFreq, now, 0.24, wave, gain);
    }

    if (step % 4 === 0) this.playKick(now);
    if (step % 2 === 1 && style !== 'chill') this.playHat(now);
  }

  playTone(freq, startTime, dur, type, peakGain) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + dur + 0.03);
  }

  playKick(startTime) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.12);

    gain.gain.setValueAtTime(0.26, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.16);
  }

  playHat(startTime) {
    const bufferSize = this.ctx.sampleRate * 0.04;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.04);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(startTime);
  }

  getFrequencyData() {
    if (!this.analyser) return null;
    const arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(arr);
    return arr;
  }
}

/**
 * Canvas Music Video Visualizer (aktif saat mode "Video" untuk lagu lokal/offline)
 */
class MusicVideoVisualizer {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.rafId = null;
    this.particles = Array.from({ length: 36 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 2 + (i % 5),
      speed: 0.0015 + Math.random() * 0.003
    }));
  }

  start() {
    if (this.rafId) return;
    const render = (ts) => {
      this.drawFrame(ts * 0.001);
      this.rafId = requestAnimationFrame(render);
    };
    this.rafId = requestAnimationFrame(render);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  drawFrame(t) {
    const { width: w, height: h } = this.canvas;
    const ctx = this.ctx;
    const track = this.engine.currentTrack;
    const palette = track?.palette || ['#ff004c', '#6c5ce7', '#00bbf9'];
    const playing = this.engine.isPlaying;
    const freqData = this.engine.getFrequencyData();

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#090910');
    grad.addColorStop(0.5, palette[0] + '44');
    grad.addColorStop(1, palette[1] + '55');
    ctx.fillStyle = '#08080c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    let energy = playing ? 0.35 + 0.15 * Math.sin(t * 4) : 0.1;
    if (freqData && playing) {
      let sum = 0;
      for (let i = 0; i < freqData.length; i++) sum += freqData[i];
      const avg = sum / (freqData.length * 255);
      if (avg > 0.01) energy = Math.min(1, avg * 1.9);
    }

    const cx = w / 2;
    const cy = h * 0.44;
    const baseR = 62 + energy * 38;

    for (let ring = 3; ring >= 1; ring--) {
      ctx.beginPath();
      ctx.arc(cx, cy, baseR + ring * 24 + Math.sin(t * 2 + ring) * 6, 0, Math.PI * 2);
      ctx.strokeStyle = palette[ring % palette.length] + (playing ? '66' : '22');
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    const orbGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, baseR);
    orbGrad.addColorStop(0, '#ffffff');
    orbGrad.addColorStop(0.35, palette[0]);
    orbGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
    ctx.fill();

    this.particles.forEach((p, idx) => {
      if (playing) {
        p.y -= p.speed * (1 + energy * 1.5);
        p.x += Math.sin(t + idx) * 0.0008;
        if (p.y < -0.05) {
          p.y = 1.05;
          p.x = Math.random();
        }
      }
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.r * (0.8 + energy * 0.6), 0, Math.PI * 2);
      ctx.fillStyle = palette[idx % palette.length] + '99';
      ctx.fill();
    });

    const barCount = 32;
    const barW = (w - 80) / barCount;
    for (let i = 0; i < barCount; i++) {
      let val = playing
        ? 0.22 + 0.55 * Math.abs(Math.sin(t * 5.2 + i * 0.45)) * energy
        : 0.08;
      if (freqData && playing) {
        const bin = freqData[i % freqData.length] / 255;
        if (bin > 0.02) val = Math.max(val * 0.4, bin);
      }
      const barH = Math.max(8, val * 110);
      const x = 40 + i * barW;
      const y = h - 38 - barH;
      ctx.fillStyle = i % 2 === 0 ? palette[0] : palette[2] || palette[1];
      ctx.fillRect(x, y, Math.max(4, barW - 5), barH);
    }

    if (track) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '700 19px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(track.title, cx, cy + baseR + 42);
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = '500 13px Plus Jakarta Sans, sans-serif';
      ctx.fillText(track.artist, cx, cy + baseR + 63);
    }
  }
}
