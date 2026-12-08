const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const speedEl = document.getElementById("speed");
const highScoreEl = document.getElementById("highScore");
const finalScoreEl = document.getElementById("finalScore");
const finalHighScoreEl = document.getElementById("finalHighScore");
const finalDiffEl = document.getElementById("finalDiff");

const startOverlay = document.getElementById("startOverlay");
const gameOverOverlay = document.getElementById("gameOverOverlay");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const leftBtn = document.getElementById("leftBtn");
const rightBtn = document.getElementById("rightBtn");
const diffButtons = document.querySelectorAll(".diff-btn");

const DIFFICULTIES = {
  easy: {
    label: "Easy",
    baseSpeed: 4.2,
    spawnInterval: 960,
    speedRamp: 0.00035,
    truckChance: 0.12
  },
  medium: {
    label: "Medium",
    baseSpeed: 5.8,
    spawnInterval: 720,
    speedRamp: 0.0005,
    truckChance: 0.24
  },
  hard: {
    label: "Hard",
    baseSpeed: 7.5,
    spawnInterval: 510,
    speedRamp: 0.00075,
    truckChance: 0.36
  }
};

const ROAD_LEFT = 48;
const ROAD_WIDTH = canvas.width - 96;
const LANE_COUNT = 4;
const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;
const STORAGE_KEY = "highway_traffic_high_score_v1";

let difficultyKey = "easy";
let gameState = "menu"; // "menu" | "playing" | "gameover"
let animationId = null;
let lastTime = 0;
let spawnTimer = 0;
let laneDashOffset = 0;

let score = 0;
let highScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
let speedMultiplier = 1.0;

const keys = { left: false, right: false };

const player = {
  width: 44,
  height: 82,
  x: ROAD_LEFT + LANE_WIDTH * 1.5 - 22,
  y: canvas.height - 110,
  speed: 350,
  color: "#ef4444"
};

let enemies = [];
let particles = [];
const enemyColors = ["#3b82f6", "#eab308", "#22c55e", "#a855f7", "#f97316", "#e2e8f0"];

highScoreEl.textContent = highScore;

diffButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    diffButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    difficultyKey = btn.dataset.diff;
  });
});

function resetGame() {
  const cfg = DIFFICULTIES[difficultyKey];
  score = 0;
  speedMultiplier = 1.0;
  spawnTimer = cfg.spawnInterval * 0.65;
  enemies = [];
  particles = [];
  player.x = ROAD_LEFT + LANE_WIDTH * 1.5 - player.width / 2;
  player.y = canvas.height - player.height - 24;
  updateHud();
}

function startGame() {
  resetGame();
  gameState = "playing";
  startOverlay.classList.add("hidden");
  gameOverOverlay.classList.add("hidden");
  lastTime = performance.now();
  cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(loop);
}

function spawnCrashParticles(x, y) {
  const palette = ["#facc15", "#fb923c", "#ef4444", "#ffffff"];
  for (let i = 0; i < 28; i++) {
    const angle = (Math.PI * 2 * i) / 28 + Math.random() * 0.25;
    const speed = 60 + Math.random() * 210;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 3 + Math.random() * 5,
      life: 0.45 + Math.random() * 0.3,
      color: palette[i % palette.length]
    });
  }
}

function endGame(crashX, crashY) {
  gameState = "gameover";
  spawnCrashParticles(crashX, crashY);

  const finalPoints = Math.floor(score);
  if (finalPoints > highScore) {
    highScore = finalPoints;
    localStorage.setItem(STORAGE_KEY, String(highScore));
  }

  highScoreEl.textContent = highScore;
  finalScoreEl.textContent = finalPoints;
  finalHighScoreEl.textContent = highScore;
  finalDiffEl.textContent = DIFFICULTIES[difficultyKey].label;

  // Render crash frame and show overlay shortly after
  draw();
  setTimeout(() => {
    if (gameState === "gameover") {
      gameOverOverlay.classList.remove("hidden");
    }
  }, 260);
}

function updateHud() {
  scoreEl.textContent = Math.floor(score);
  speedEl.textContent = `${speedMultiplier.toFixed(1)}x`;
}

function spawnEnemy() {
  const cfg = DIFFICULTIES[difficultyKey];
  const lane = Math.floor(Math.random() * LANE_COUNT);
  const isTruck = Math.random() < cfg.truckChance;
  const width = isTruck ? 48 : 42;
  const height = isTruck ? 124 : 78;
  const x = ROAD_LEFT + lane * LANE_WIDTH + (LANE_WIDTH - width) / 2;
  const y = -height - 10;

  // Keep lanes fair by avoiding overlapping spawns near the top
  const tooClose = enemies.some((e) => Math.abs(e.x - x) < LANE_WIDTH * 0.8 && e.y < 95);
  if (tooClose) return;

  enemies.push({
    x,
    y,
    width,
    height,
    isTruck,
    speedFactor: 0.82 + Math.random() * 0.35,
    color: isTruck ? "#f1f5f9" : enemyColors[Math.floor(Math.random() * enemyColors.length)]
  });
}

function isColliding(a, b) {
  const pad = 5;
  return (
    a.x + pad < b.x + b.width - pad &&
    a.x + a.width - pad > b.x + pad &&
    a.y + pad < b.y + b.height - pad &&
    a.y + a.height - pad > b.y + pad
  );
}

function update(dt) {
  const cfg = DIFFICULTIES[difficultyKey];
  speedMultiplier = Math.min(12.0, speedMultiplier + cfg.speedRamp * dt * 60);
  const currentRoadSpeed = cfg.baseSpeed * speedMultiplier * 60;

  // Player horizontal movement
  let moveDir = 0;
  if (keys.left) moveDir -= 1;
  if (keys.right) moveDir += 1;

  player.x += moveDir * player.speed * dt;
  const minX = ROAD_LEFT + 6;
  const maxX = ROAD_LEFT + ROAD_WIDTH - player.width - 6;
  if (player.x < minX) player.x = minX;
  if (player.x > maxX) player.x = maxX;

  // Scroll road markings
  laneDashOffset = (laneDashOffset + currentRoadSpeed * dt) % 40;

  // Spawn enemies
  spawnTimer += dt * 1000;
  const adjustedInterval = Math.max(250, cfg.spawnInterval / Math.sqrt(speedMultiplier));
  if (spawnTimer >= adjustedInterval) {
    spawnTimer = 0;
    spawnEnemy();
  }

  // Move enemies & check collision
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.y += currentRoadSpeed * 0.65 * e.speedFactor * dt;

    if (isColliding(player, e)) {
      const cx = (player.x + player.width / 2 + e.x + e.width / 2) / 2;
      const cy = (player.y + player.height / 2 + e.y + e.height / 2) / 2;
      endGame(cx, cy);
      return;
    }

    if (e.y > canvas.height + 40) {
      enemies.splice(i, 1);
      score += 15;
    }
  }

  score += dt * 12 * speedMultiplier;
  updateHud();
}

function drawScenery() {
  // Roadside shoulders
  ctx.fillStyle = "#14532d";
  ctx.fillRect(0, 0, ROAD_LEFT, canvas.height);
  ctx.fillRect(ROAD_LEFT + ROAD_WIDTH, 0, canvas.width - (ROAD_LEFT + ROAD_WIDTH), canvas.height);

  // Asphalt road
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, canvas.height);

  // Outer edge lines
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(ROAD_LEFT, 0, 4, canvas.height);
  ctx.fillRect(ROAD_LEFT + ROAD_WIDTH - 4, 0, 4, canvas.height);

  // Lane dividers
  for (let lane = 1; lane < LANE_COUNT; lane++) {
    const x = ROAD_LEFT + lane * LANE_WIDTH;
    const isCenter = lane === LANE_COUNT / 2;
    ctx.fillStyle = isCenter ? "#facc15" : "rgba(248, 250, 252, 0.6)";

    for (let y = -40 + laneDashOffset; y < canvas.height; y += 40) {
      ctx.fillRect(x - 2, y, 4, 22);
    }
  }
}

function drawVehicle(v, isPlayer = false) {
  ctx.save();

  // Drop shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.roundRect(v.x + 3, v.y + 5, v.width, v.height, 8);
  ctx.fill();

  // Vehicle body
  ctx.fillStyle = v.color;
  ctx.beginPath();
  ctx.roundRect(v.x, v.y, v.width, v.height, 8);
  ctx.fill();

  // Cabin / windshield
  ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
  if (v.isTruck) {
    ctx.fillRect(v.x + 5, v.y + v.height - 28, v.width - 10, 18);
  } else {
    ctx.fillRect(v.x + 6, v.y + 14, v.width - 12, 14);
    ctx.fillRect(v.x + 6, v.y + v.height - 24, v.width - 12, 12);
  }

  if (isPlayer) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.fillRect(v.x + v.width / 2 - 3, v.y + 4, 6, v.height - 8);
  }

  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function draw() {
  drawScenery();
  enemies.forEach((e) => drawVehicle(e, false));
  drawVehicle(player, true);
  drawParticles();
}

function loop(now) {
  if (gameState !== "playing") return;
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  update(dt);
  if (gameState === "playing") {
    draw();
    animationId = requestAnimationFrame(loop);
  }
}

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
  if (e.code === "Space" && gameState !== "playing") {
    e.preventDefault();
    startGame();
  }
});

window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
});

function bindHoldButton(btn, keyName) {
  btn.addEventListener("pointerdown", () => (keys[keyName] = true));
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
    btn.addEventListener(ev, () => (keys[keyName] = false))
  );
}

bindHoldButton(leftBtn, "left");
bindHoldButton(rightBtn, "right");

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);

// Initial road and player preview
resetGame();
draw();