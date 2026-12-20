const WIDTH = 600;
const HEIGHT = 800;
const TICK_INTERVAL = 20;
const MAX_FRAME_TIME = 50;
const EXPLOSION_DURATION = 560;
const STARTING_LIVES = 3;
const EAT_SOUND = "./javaGameOne/music/1.wav";
const EXPLOSION_SOUND = "./javaGameOne/music/explosion.wav";
const GAME_OVER_MUSIC = "./javaGameOne/music/gameover.wav?v=3";
const START_SOUND = "./javaGameOne/music/start.wav";
const GAME_MUSIC = "./javaGameOne/music/bgm.wav";
const COVER_MUSIC = "./javaGameOne/music/theme.wav";
const MUSIC_VOLUMES = { cover: 0.22, game: 0.26, gameOver: 0.40 };
const HIGH_SCORE_KEY = "congcong-hotdog-high-score";
const UI_FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
const NUMBER_FONT = '"Avenir Next", "DIN Alternate", system-ui, sans-serif';
const CONTROL_KEYS = new Set([
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
  "KeyA", "KeyD", "KeyW", "KeyS",
]);

const PLAYER_WIDTH = 92;
const PLAYER_HEIGHT = 91;
const PLAYER_EDGE_MARGIN = 10;
const PLAYER_BOTTOM_MARGIN = 26;
const PLAYER_TOP_LIMIT = 88;

const PLAYER_BOUNDS = {
  minX: PLAYER_EDGE_MARGIN,
  maxX: WIDTH - PLAYER_WIDTH - PLAYER_EDGE_MARGIN,
  minY: PLAYER_TOP_LIMIT,
  maxY: HEIGHT - PLAYER_HEIGHT - PLAYER_BOTTOM_MARGIN,
};

const BOMB_SIZE = 70;
const HOTDOG_WIDTH = 41;
const HOTDOG_HEIGHT = 69;
const HOTDOG_COUNT = 20;
const SIDE_MARGIN = 16;

const PLAYER_HITBOX = { x: 18, y: 40, width: 56, height: 46 };
const BOMB_HITBOX = { x: 20, y: 16, width: 32, height: 38 };
const HOTDOG_HITBOX = { x: 8, y: 12, width: 26, height: 46 };

const DIFFICULTY = {
  scorePerLevel: 6,
  baseBombs: 2,
  bombsPerLevel: 2,
  maxBombs: 48,
  baseBombSpeed: 2.2,
  bombSpeedPerLevel: 0.28,
  maxBombSpeed: 6.4,
  baseHotdogSpeed: 3,
  hotdogSpeedPerLevel: 0.08,
  maxHotdogSpeed: 4.6,
};

function intersects(a, b) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y;
}

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function loadAssets() {
  const sources = {
    background: "./javaGameOne/image/bg.png",
    coverBackground: "./javaGameOne/image/gobg.png",
    title: "./javaGameOne/image/begin.png",
    gameOver: "./javaGameOne/image/gameover2.png",
    player: "./javaGameOne/image/player1.jpg",
    hotdog: "./javaGameOne/image/hotdog.jpg",
    coverHotdog: "./javaGameOne/image/beginHotdog.jpg",
    life: "./javaGameOne/image/life.jpg",
  };
  const assets = {};

  await Promise.all(Object.entries(sources).map(async ([name, src]) => {
    assets[name] = await loadImage(src);
  }));

  assets.play = await Promise.all([
    loadImage("./javaGameOne/begin/begin1.png"),
    loadImage("./javaGameOne/begin/begin2.png"),
  ]);
  assets.booms = await Promise.all(
    [1, 2, 3, 4, 5].map((index) => loadImage(`./javaGameOne/image/boom/boom${index}.jpg`)),
  );
  assets.bursts = await Promise.all(
    [0, 1, 2, 3, 4, 5].map((index) => loadImage(`./javaGameOne/image/burst/burst${index}.jpg`)),
  );

  return assets;
}

class Animation {
  constructor(frames, delay) {
    this.frames = frames;
    this.frameDuration = delay * TICK_INTERVAL;
    this.elapsed = 0;
  }

  update(deltaMs) {
    const duration = this.frameDuration * this.frames.length;
    this.elapsed = (this.elapsed + deltaMs) % duration;
  }

  reset() {
    this.elapsed = 0;
  }

  currentImage() {
    const index = Math.floor(this.elapsed / this.frameDuration) % this.frames.length;
    return this.frames[index];
  }
}

class Game {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = WIDTH * this.pixelRatio;
    this.canvas.height = HEIGHT * this.pixelRatio;
    this.context = canvas.getContext("2d");
    this.context.imageSmoothingEnabled = true;
    this.context.imageSmoothingQuality = "high";
    this.assets = assets;
    this.keys = new Set();
    this.state = {
      isBegin: 0,
      life: STARTING_LIVES,
      highestScore: this.loadHighestScore(),
    };
    this.player = { x: 200, y: 650 };
    this.background = { x: -400, y: -100 };
    this.score = 0;
    this.burstX = 0;
    this.burstY = 0;
    this.burstTime = 0;
    this.screenShake = 0;
    this.scorePopups = [];
    this.elapsed = 0;
    this.lastTimestamp = 0;
    this.currentView = "";
    this.transitionTime = 0;
    this.playAnimation = new Animation(assets.play, 10);
    this.burstAnimation = new Animation(assets.bursts, 4);
    this.soundSources = { eat: EAT_SOUND, explosion: EXPLOSION_SOUND };
    this.soundCooldowns = { eat: 70, explosion: 150 };
    this.lastPlayedAt = { eat: 0, explosion: 0 };
    this.soundPools = {};
    this.soundPoolIndex = {};
    for (const [name, src] of Object.entries(this.soundSources)) {
      const poolSize = name === "explosion" ? 2 : 3;
      this.soundPools[name] = Array.from({ length: poolSize }, () => {
        const audio = new Audio(src);
        audio.preload = "auto";
        audio.load();
        return audio;
      });
      this.soundPoolIndex[name] = 0;
    }
    this.gameOverMusic = new Audio(GAME_OVER_MUSIC);
    this.gameOverMusic.volume = MUSIC_VOLUMES.gameOver;
    this.gameOverMusic.preload = "auto";
    this.gameOverMusic.load();
    this.gameOverMusicPlayed = false;
    this.startSound = new Audio(START_SOUND);
    this.startSound.volume = 0.45;
    this.startSound.preload = "auto";
    this.startSound.load();
    this.gameMusic = new Audio(GAME_MUSIC);
    this.gameMusic.loop = true;
    this.gameMusic.volume = MUSIC_VOLUMES.game;
    this.gameMusic.preload = "auto";
    this.gameMusic.load();
    this.gameMusicStarted = false;
    this.coverMusic = new Audio(COVER_MUSIC);
    this.coverMusic.loop = true;
    this.coverMusic.volume = MUSIC_VOLUMES.cover;
    this.coverMusic.preload = "auto";
    this.coverMusic.load();
    this.coverMusicStarted = false;

    this.hotdogs = Array.from({ length: HOTDOG_COUNT }, () => this.createHotdog());
    this.bombs = Array.from({ length: DIFFICULTY.maxBombs }, () => this.createBomb());
    this.coverHotdogs = Array.from({ length: 10 }, (_, index) => ({
      x: 80 * index,
      y: 400,
    }));
    this.coverHotdogsReverse = Array.from({ length: 10 }, (_, index) => ({
      x: 80 * index,
      y: 550,
    }));

    this.bindInput();
    this.initCoverMusic();
    requestAnimationFrame((timestamp) => this.loop(timestamp));
  }

  loop(timestamp) {
    requestAnimationFrame((nextTimestamp) => this.loop(nextTimestamp));
    const deltaMs = this.lastTimestamp
      ? Math.min(timestamp - this.lastTimestamp, MAX_FRAME_TIME)
      : TICK_INTERVAL;
    this.lastTimestamp = timestamp;
    this.elapsed += deltaMs;
    try {
      this.update(deltaMs);
      this.draw();
    } catch (error) {
      if (!this.reportedError) {
        this.reportedError = true;
        console.error(error);
      }
    }
  }

  loadHighestScore() {
    try {
      const stored = Number(window.localStorage.getItem(HIGH_SCORE_KEY));
      return Number.isFinite(stored) && stored > 0 ? stored : 0;
    } catch (error) {
      return 0;
    }
  }

  saveHighestScore() {
    try {
      window.localStorage.setItem(HIGH_SCORE_KEY, String(this.state.highestScore));
    } catch (error) {
      // 隐私模式禁止写入时忽略，最高分仅本次有效
    }
  }

  createBomb() {
    return {
      x: SIDE_MARGIN + randomInt(WIDTH - BOMB_SIZE - SIDE_MARGIN * 2),
      y: -BOMB_SIZE - randomInt(600),
      animation: new Animation(this.assets.booms, 6),
    };
  }

  createHotdog() {
    return {
      x: SIDE_MARGIN + randomInt(WIDTH - HOTDOG_WIDTH - SIDE_MARGIN * 2),
      y: -HOTDOG_HEIGHT - randomInt(700),
    };
  }

  bindInput() {
    window.addEventListener("keydown", (event) => {
      if (!CONTROL_KEYS.has(event.code)) return;
      event.preventDefault();
      this.keys.add(event.code);
    });
    window.addEventListener("keyup", (event) => {
      if (!CONTROL_KEYS.has(event.code)) return;
      event.preventDefault();
      this.keys.delete(event.code);
    });
    window.addEventListener("blur", () => this.keys.clear());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.keys.clear();
        this.gameMusic.pause();
        this.gameOverMusic.pause();
        this.coverMusic.pause();
        return;
      }
      if (this.gameMusicStarted) this.safePlay(this.gameMusic);
      if (this.gameOverMusicPlayed) this.safePlay(this.gameOverMusic);
      if (this.coverMusicStarted) this.safePlay(this.coverMusic);
    });

    this.canvas.addEventListener("click", () => {
      this.canvas.focus();
      this.handleClick();
    });
    this.canvas.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      this.canvas.focus();
      this.restartIfGameOver();
    });
  }

  restartIfGameOver() {
    if (this.state.isBegin === 1 && this.state.life <= 0 && this.burstTime === 0) {
      this.resetAfterReplay();
      this.startRunAudio();
    }
  }

  handleClick() {
    if (this.state.isBegin === 0) {
      this.state.isBegin = 1;
      this.startRunAudio();
      return;
    }
    this.restartIfGameOver();
  }

  updateBackground() {
    this.background.x = -this.player.x;
    if (this.player.y > 600 && this.player.y < 900) {
      this.background.y = -this.player.y + 600;
    }
  }

  clampPlayer() {
    this.player.x = Math.min(Math.max(this.player.x, PLAYER_BOUNDS.minX), PLAYER_BOUNDS.maxX);
    this.player.y = Math.min(Math.max(this.player.y, PLAYER_BOUNDS.minY), PLAYER_BOUNDS.maxY);
  }

  updatePlayer(speedScale) {
    if (this.state.isBegin !== 1 || this.state.life <= 0) return;

    const step = 5 * speedScale;
    if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) {
      this.player.x -= step;
    }
    if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) {
      this.player.x += step;
    }
    if (this.keys.has("ArrowDown") || this.keys.has("KeyS")) {
      this.player.y += step;
    }
    if (this.keys.has("ArrowUp") || this.keys.has("KeyW")) {
      this.player.y -= step;
    }
    this.clampPlayer();
  }

  playSound(name, volume) {
    const now = performance.now();
    if (now - this.lastPlayedAt[name] < this.soundCooldowns[name]) return;
    this.lastPlayedAt[name] = now;

    const pool = this.soundPools[name];
    const sound = pool[this.soundPoolIndex[name]];
    this.soundPoolIndex[name] = (this.soundPoolIndex[name] + 1) % pool.length;
    sound.volume = volume;
    if (sound.readyState > 0) sound.currentTime = 0;
    this.safePlay(sound);
  }

  safePlay(audio) {
    const played = audio.play();
    if (played && typeof played.catch === "function") played.catch(() => {});
  }

  startRunAudio() {
    this.stopCoverMusic();
    this.safePlay(this.startSound);
    this.gameMusicStarted = true;
    if (this.gameMusic.readyState > 0) this.gameMusic.currentTime = 0;
    this.safePlay(this.gameMusic);
  }

  initCoverMusic() {
    this.startCoverMusic();
    const startOnGesture = () => {
      if (this.state.isBegin === 0) this.startCoverMusic();
    };
    window.addEventListener("pointerdown", startOnGesture, { once: true });
    window.addEventListener("keydown", startOnGesture, { once: true });
  }

  startCoverMusic() {
    if (this.coverMusicStarted || this.state.isBegin === 1) return;
    this.coverMusicStarted = true;
    if (this.coverMusic.readyState > 0) this.coverMusic.currentTime = 0;
    const played = this.coverMusic.play();
    if (played && typeof played.catch === "function") {
      // 浏览器禁止自动播放时回退标记，等待首次交互重试
      played.catch(() => { this.coverMusicStarted = false; });
    }
  }

  stopCoverMusic() {
    if (!this.coverMusicStarted) return;
    this.coverMusicStarted = false;
    this.coverMusic.pause();
    if (this.coverMusic.readyState > 0) this.coverMusic.currentTime = 0;
  }

  stopGameMusic() {
    this.gameMusicStarted = false;
    this.gameMusic.pause();
    if (this.gameMusic.readyState > 0) this.gameMusic.currentTime = 0;
  }

  playEatSound() {
    this.playSound("eat", 0.35);
  }

  playExplosionSound() {
    this.playSound("explosion", 0.85);
  }

  getDifficulty() {
    const level = 1 + Math.floor(this.score / DIFFICULTY.scorePerLevel);
    const steps = level - 1;
    return {
      level,
      bombCount: Math.min(
        DIFFICULTY.baseBombs + steps * DIFFICULTY.bombsPerLevel,
        DIFFICULTY.maxBombs,
      ),
      bombSpeed: Math.min(
        DIFFICULTY.baseBombSpeed + steps * DIFFICULTY.bombSpeedPerLevel,
        DIFFICULTY.maxBombSpeed,
      ),
      hotdogSpeed: Math.min(
        DIFFICULTY.baseHotdogSpeed + steps * DIFFICULTY.hotdogSpeedPerLevel,
        DIFFICULTY.maxHotdogSpeed,
      ),
    };
  }

  playerHitbox() {
    return {
      x: this.player.x + PLAYER_HITBOX.x,
      y: this.player.y + PLAYER_HITBOX.y,
      width: PLAYER_HITBOX.width,
      height: PLAYER_HITBOX.height,
    };
  }

  bombHitbox(bomb) {
    return {
      x: bomb.x + BOMB_HITBOX.x,
      y: bomb.y + BOMB_HITBOX.y,
      width: BOMB_HITBOX.width,
      height: BOMB_HITBOX.height,
    };
  }

  hotdogHitbox(hotdog) {
    return {
      x: hotdog.x + HOTDOG_HITBOX.x,
      y: hotdog.y + HOTDOG_HITBOX.y,
      width: HOTDOG_HITBOX.width,
      height: HOTDOG_HITBOX.height,
    };
  }

  respawnBomb(bomb) {
    bomb.x = SIDE_MARGIN + randomInt(WIDTH - BOMB_SIZE - SIDE_MARGIN * 2);
    bomb.y = -BOMB_SIZE - randomInt(500);
  }

  respawnHotdog(hotdog) {
    hotdog.x = SIDE_MARGIN + randomInt(WIDTH - HOTDOG_WIDTH - SIDE_MARGIN * 2);
    hotdog.y = -HOTDOG_HEIGHT - randomInt(600);
  }

  updateBombs(speedScale, difficulty) {
    const playerHitbox = this.playerHitbox();

    for (let index = 0; index < difficulty.bombCount; index += 1) {
      const bomb = this.bombs[index];
      bomb.y += difficulty.bombSpeed * speedScale;

      if (intersects(playerHitbox, this.bombHitbox(bomb)) && this.state.life > 0) {
        this.state.life = Math.max(0, this.state.life - 1);
        this.burstX = this.player.x;
        this.burstY = this.player.y;
        this.burstTime = EXPLOSION_DURATION;
        this.screenShake = 8;
        this.burstAnimation.reset();
        this.playExplosionSound();
        this.respawnBomb(bomb);
        if (this.state.life <= 0) return;
        continue;
      }

      if (bomb.y > HEIGHT) this.respawnBomb(bomb);
    }
  }

  updateHotdogs(speedScale, difficulty) {
    const playerHitbox = this.playerHitbox();

    for (const hotdog of this.hotdogs) {
      hotdog.y += difficulty.hotdogSpeed * speedScale;

      if (intersects(playerHitbox, this.hotdogHitbox(hotdog))) {
        this.score += 1;
        this.scorePopups.push({ x: hotdog.x + HOTDOG_WIDTH / 2, y: hotdog.y + 20, life: 650 });
        this.playEatSound();
        this.respawnHotdog(hotdog);
        continue;
      }

      if (hotdog.y > HEIGHT) this.respawnHotdog(hotdog);
    }
  }

  updateCoverHotdogs(speedScale) {
    for (const hotdog of this.coverHotdogs) {
      if (hotdog.x < WIDTH + 100) hotdog.x += 3 * speedScale;
      else hotdog.x = -100;
    }
    for (const hotdog of this.coverHotdogsReverse) {
      if (hotdog.x > -100) hotdog.x -= 3 * speedScale;
      else hotdog.x = WIDTH + 100;
    }
  }

  resetAfterReplay() {
    this.state.life = STARTING_LIVES;
    this.score = 0;
    this.player.x = 200;
    this.player.y = 650;
    this.clampPlayer();
    this.burstTime = 0;
    this.screenShake = 0;
    this.scorePopups = [];
    this.bombs.forEach((bomb) => this.respawnBomb(bomb));
    this.hotdogs.forEach((hotdog) => this.respawnHotdog(hotdog));
    this.stopGameOverMusic();
    this.stopGameMusic();
  }

  updateCollisions(speedScale) {
    if (this.state.isBegin === 0) {
      this.updateCoverHotdogs(speedScale);
      return;
    }
    if (this.state.life <= 0) return;

    const difficulty = this.getDifficulty();
    this.updateBombs(speedScale, difficulty);
    if (this.state.life <= 0) return;
    this.updateHotdogs(speedScale, difficulty);
  }

  updateAnimations(deltaMs) {
    if (this.state.isBegin === 0) {
      this.playAnimation.update(deltaMs);
    }
    if (this.state.isBegin === 1 && this.state.life > 0) {
      for (const bomb of this.bombs) bomb.animation.update(deltaMs);
    }
    if (this.burstTime > 0) this.burstAnimation.update(deltaMs);
  }

  updateEffects(deltaMs) {
    this.burstTime = Math.max(0, this.burstTime - deltaMs);
    this.screenShake = Math.max(0, this.screenShake - deltaMs * 0.04);
    this.transitionTime = Math.max(0, this.transitionTime - deltaMs);
    for (const popup of this.scorePopups) {
      popup.y -= deltaMs * 0.045;
      popup.life -= deltaMs;
    }
    this.scorePopups = this.scorePopups.filter((popup) => popup.life > 0);
  }

  update(deltaMs) {
    const speedScale = deltaMs / TICK_INTERVAL;
    this.updateBackground();
    this.updatePlayer(speedScale);
    this.updateCollisions(speedScale);
    this.updateAnimations(deltaMs);
    this.updateEffects(deltaMs);
    this.updateGameOverMusic();
    this.updateHighScore();
  }

  updateGameOverMusic() {
    const isGameOver = this.state.isBegin === 1
      && this.state.life <= 0
      && this.burstTime === 0;
    if (!isGameOver || this.gameOverMusicPlayed) return;

    this.gameOverMusicPlayed = true;
    this.stopGameMusic();
    if (this.gameOverMusic.readyState > 0) this.gameOverMusic.currentTime = 0;
    this.safePlay(this.gameOverMusic);
  }

  stopGameOverMusic() {
    this.gameOverMusicPlayed = false;
    this.gameOverMusic.pause();
    if (this.gameOverMusic.readyState > 0) this.gameOverMusic.currentTime = 0;
  }

  updateHighScore() {
    if (this.state.isBegin !== 1 || this.state.life > 0) return;
    if (this.score <= this.state.highestScore) return;
    this.state.highestScore = this.score;
    this.saveHighestScore();
  }

  drawPanel(x, y, width, height, radius = 18) {
    const ctx = this.context;
    ctx.save();
    ctx.shadowColor = "rgba(87, 58, 34, 0.12)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = "rgba(255, 252, 244, 0.88)";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  drawCover() {
    const ctx = this.context;
    ctx.drawImage(this.assets.coverBackground, 0, 0);
    const shade = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    shade.addColorStop(0, "rgba(255, 248, 224, 0.02)");
    shade.addColorStop(1, "rgba(255, 244, 215, 0.32)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const titleOffset = Math.sin(this.elapsed / 700) * 4;
    ctx.drawImage(this.assets.title, 0, -180 + titleOffset, 500, 700);

    ctx.save();
    ctx.shadowColor = "rgba(100, 57, 23, 0.2)";
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
    for (const hotdog of this.coverHotdogs) {
      ctx.drawImage(this.assets.coverHotdog, hotdog.x, hotdog.y, 50, 30);
    }
    for (const hotdog of this.coverHotdogsReverse) {
      ctx.drawImage(this.assets.coverHotdog, hotdog.x, hotdog.y, 50, 30);
    }

    const pulse = 1 + Math.sin(this.elapsed / 260) * 0.025;
    const playWidth = 150 * pulse;
    const playHeight = 88 * pulse;
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    ctx.drawImage(
      this.playAnimation.currentImage(),
      275 - playWidth / 2,
      490 - playHeight / 2,
      playWidth,
      playHeight,
    );
    ctx.restore();

    this.drawPanel(190, 574, 220, 52, 16);
    ctx.save();
    ctx.fillStyle = "#8a7665";
    ctx.font = `600 14px ${UI_FONT}`;
    ctx.fillText("历史最高", 210, 606);
    ctx.fillStyle = "#55463b";
    ctx.font = `700 24px ${NUMBER_FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(String(this.state.highestScore), 388, 608);
    ctx.textAlign = "center";
    ctx.fillStyle = "#5e493c";
    ctx.font = `700 24px ${UI_FONT}`;
    ctx.fillText("单击左键开始", 300, 688);
    ctx.fillStyle = "#857263";
    ctx.font = `500 14px ${UI_FONT}`;
    ctx.fillText("方向键 / WASD 移动", 300, 724);
    ctx.restore();
  }

  drawPlaying() {
    const ctx = this.context;
    ctx.save();
    ctx.shadowColor = "rgba(82, 46, 20, 0.22)";
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 4;
    for (const hotdog of this.hotdogs) {
      if (hotdog.y + HOTDOG_HEIGHT < 0 || hotdog.y > HEIGHT) continue;
      ctx.drawImage(this.assets.hotdog, hotdog.x, hotdog.y, HOTDOG_WIDTH, HOTDOG_HEIGHT);
    }
    ctx.restore();

    ctx.save();
    ctx.shadowColor = "rgba(54, 42, 34, 0.2)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;
    for (const bomb of this.bombs) {
      if (bomb.y + BOMB_SIZE < 0 || bomb.y > HEIGHT) continue;
      ctx.drawImage(bomb.animation.currentImage(), bomb.x, bomb.y, BOMB_SIZE, BOMB_SIZE);
    }
    ctx.restore();

    if (this.burstTime > 0) {
      const progress = 1 - this.burstTime / EXPLOSION_DURATION;
      const size = 110 + Math.sin(progress * Math.PI) * 45;
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.burstTime / 100);
      ctx.shadowColor = "rgba(255, 126, 45, 0.65)";
      ctx.shadowBlur = 24;
      ctx.drawImage(
        this.burstAnimation.currentImage(),
        this.burstX + 46 - size / 2,
        this.burstY + 45 - size / 2,
        size,
        size,
      );
      ctx.restore();
    }

    for (const popup of this.scorePopups) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, popup.life / 180);
      ctx.textAlign = "center";
      ctx.font = `700 22px ${NUMBER_FONT}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(255, 252, 239, 0.9)";
      ctx.strokeText("+1", popup.x, popup.y);
      ctx.fillStyle = "#cf7135";
      ctx.fillText("+1", popup.x, popup.y);
      ctx.restore();
    }
  }

  drawHUD() {
    const ctx = this.context;
    this.drawPanel(16, 16, 176, 66);
    this.drawPanel(376, 16, 208, 66);
    ctx.drawImage(this.assets.life, 28, 31, 34, 28);

    ctx.save();
    ctx.fillStyle = "#8a7665";
    ctx.font = `600 13px ${UI_FONT}`;
    ctx.fillText("生命", 76, 40);
    ctx.fillStyle = "#55463b";
    ctx.font = `700 24px ${NUMBER_FONT}`;
    ctx.fillText(`× ${Math.max(0, this.state.life)}`, 74, 67);
    ctx.fillStyle = "#8a7665";
    ctx.font = `600 13px ${UI_FONT}`;
    ctx.fillText("得分", 396, 40);
    ctx.fillStyle = "#55463b";
    ctx.font = `700 30px ${NUMBER_FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(String(this.score), 560, 62);
    ctx.restore();
  }

  drawGameOver() {
    const ctx = this.context;
    ctx.drawImage(this.assets.coverBackground, 0, 0);
    ctx.fillStyle = "rgba(255, 244, 215, 0.12)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const entrance = 0.96 + (1 - this.transitionTime / 180) * 0.04;
    ctx.save();
    ctx.translate(300, 400);
    ctx.scale(entrance, entrance);
    ctx.drawImage(this.assets.gameOver, -250, -250, 500, 500);
    ctx.restore();

    this.drawPanel(150, 246, 300, 124, 20);
    ctx.save();
    ctx.fillStyle = "#8a7665";
    ctx.font = `600 14px ${UI_FONT}`;
    ctx.fillText("本次得分", 178, 279);
    ctx.fillText("历史最高", 178, 339);
    ctx.fillStyle = "#55463b";
    ctx.font = `700 26px ${NUMBER_FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(String(this.score), 422, 282);
    ctx.fillText(String(this.state.highestScore), 422, 342);
    ctx.strokeStyle = "rgba(127, 102, 79, 0.13)";
    ctx.beginPath();
    ctx.moveTo(178, 304);
    ctx.lineTo(422, 304);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#5e493c";
    ctx.font = `700 24px ${UI_FONT}`;
    ctx.fillText("单击左键重新开始", 300, 650);
    ctx.restore();
  }

  getView() {
    if (this.state.isBegin === 0) return "cover";
    return this.state.life > 0 || this.burstTime > 0 ? "playing" : "gameover";
  }

  draw() {
    const ctx = this.context;
    const view = this.getView();
    if (view !== this.currentView) {
      this.currentView = view;
      this.transitionTime = 180;
    }

    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#f7edc8";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    if (view === "playing" && this.screenShake > 0) {
      ctx.translate(
        Math.sin(this.elapsed * 0.09) * this.screenShake,
        Math.cos(this.elapsed * 0.12) * this.screenShake * 0.6,
      );
    }

    ctx.drawImage(this.assets.background, this.background.x, this.background.y);
    ctx.save();
    ctx.shadowColor = "rgba(69, 43, 20, 0.22)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    ctx.drawImage(this.assets.player, this.player.x, this.player.y);
    ctx.restore();

    if (view === "cover") {
      this.drawCover();
    } else if (view === "playing") {
      this.drawPlaying();
    } else if (view === "gameover") {
      this.drawGameOver();
    }
    ctx.restore();

    if (view === "playing") {
      this.drawHUD();
      if (this.burstTime > EXPLOSION_DURATION - 90) {
        const alpha = (this.burstTime - (EXPLOSION_DURATION - 90)) / 90 * 0.28;
        ctx.fillStyle = `rgba(255, 248, 221, ${alpha})`;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }
    }
    if (this.transitionTime > 0) {
      ctx.fillStyle = `rgba(255, 250, 235, ${this.transitionTime / 180 * 0.28})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }
}

async function main() {
  const assets = await loadAssets();
  window.game = new Game(document.getElementById("game"), assets);
}

main();
