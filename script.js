const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// --- ASSETS ---
const assets = {
    mario: new Image(),
    bg: new Image(),
    hamsi: new Image(),
    tile: new Image(),
    enemy: new Image(),
    fireEnemy: new Image(),
    fireball: new Image(),
    boss: new Image(),
    goal: new Image(),
    heart: new Image()
};
assets.mario.src = 'assets/mario_fixed.png';
assets.bg.src = 'assets/bg.png';
assets.hamsi.src = 'assets/hamsi_v2.png';
assets.tile.src = 'assets/tile.png';
assets.enemy.src = 'assets/enemy_v2.png';
assets.fireEnemy.src = 'assets/fire_enemy.png';
assets.fireball.src = 'assets/fireball.png';
assets.boss.src = 'assets/boss.png';
assets.goal.src = 'assets/goal.png';
assets.heart.src = 'assets/heart.png';

// --- CONFIG & STATE ---
const DIFFICULTIES = {
    easy: { time: 180, enemySpeed: 1, gapChance: 0.1, name: "ACEMİ" },
    medium: { time: 120, enemySpeed: 1.5, gapChance: 0.2, name: "ORTA" },
    hard: { time: 90, enemySpeed: 2.5, gapChance: 0.3, name: "ZOR" }
};

const GAME_STATE = {
    MENU: 0,
    PLAYING: 1,
    LEVEL_COMPLETE: 2,
    GAME_OVER: 3,
    VICTORY: 4
};

let currentState = GAME_STATE.MENU;
let currentDifficulty = DIFFICULTIES.medium;
let level = 1;
let lives = 3;
let score = 0;
let levelTime = 0;
let lastTime = 0;
let timerInterval = null;

// --- GAME OBJECTS ---
const player = {
    x: 100,
    y: 300,
    width: 64,
    height: 64,
    dy: 0,
    speed: 6,
    grounded: false,
    facing: 1,
    invulnerable: false,
    flashTimer: 0
};

let platforms = [];
let collectibles = [];
let enemies = [];
let fireballs = [];
let particles = [];
let boss = null;
let goal = null;
let cameraX = 0;
const tileSize = 64;

// --- CLASSES ---

class FireEnemy {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.w = 64;
        this.h = 64;
        this.shootTimer = 0;
        this.shootInterval = 120; // Frames
    }

    update(dt) {
        // Simple logic: Shoot fireball at player if within range
        let dist = Math.abs((this.x - cameraX) - player.x); // Relative to world
        // Actually simple check: Is on screen?
        if (this.x > cameraX && this.x < cameraX + canvas.width) {
            this.shootTimer += dt;
            if (this.shootTimer > this.shootInterval) {
                this.shootTimer = 0;
                fireballs.push(new Fireball(this.x, this.y + 20, -5));
            }
        }
    }

    draw() {
        if (assets.fireEnemy.complete) {
            ctx.drawImage(assets.fireEnemy, this.x - cameraX, this.y, this.w, this.h);
        } else {
            ctx.fillStyle = 'orange';
            ctx.fillRect(this.x - cameraX, this.y, this.w, this.h);
        }
    }
}

class Fireball {
    constructor(x, y, dx) {
        this.x = x;
        this.y = y;
        this.w = 32;
        this.h = 32;
        this.dx = dx;
        this.active = true;
    }

    update(dt) {
        this.x += this.dx * dt;
        // Destroy if off screen far
        if (Math.abs(this.x - player.x) > 2000) this.active = false;
    }

    draw() {
        if (assets.fireball.complete) {
            ctx.drawImage(assets.fireball, this.x - cameraX, this.y, this.w, this.h);
        } else {
            ctx.fillStyle = 'red';
            ctx.fillRect(this.x - cameraX, this.y, this.w, this.h);
        }
    }
}

class Boss {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.w = 128;
        this.h = 128;
        this.hp = 10; // boss hp
        this.maxHp = 10;
        this.dy = 2;
        this.startY = y;
        this.shootTimer = 0;
    }

    update(dt) {
        this.y += this.dy * dt;
        if (this.y > this.startY + 100 || this.y < this.startY - 100) {
            this.dy *= -1;
        }

        this.shootTimer += dt;
        if (this.shootTimer > 60) { // Fast shooting
            this.shootTimer = 0;
            fireballs.push(new Fireball(this.x, this.y + 50, -7));
        }
    }

    draw() {
        if (assets.boss.complete) {
            ctx.drawImage(assets.boss, this.x - cameraX, this.y, this.w, this.h);
        } else {
            ctx.fillStyle = 'purple';
            ctx.fillRect(this.x - cameraX, this.y, this.w, this.h);
        }

        // HP Bar
        ctx.fillStyle = 'red';
        ctx.fillRect(this.x - cameraX, this.y - 20, this.w, 10);
        ctx.fillStyle = 'green';
        ctx.fillRect(this.x - cameraX, this.y - 20, this.w * (this.hp / this.maxHp), 10);
    }
}

// --- LEVEL GENERATION ---
function generateLevel(levelNum) {
    platforms = [];
    collectibles = [];
    enemies = [];
    fireballs = [];
    boss = null;
    goal = null;
    cameraX = 0;

    player.x = 100;
    player.y = 300;
    player.dy = 0;
    player.grounded = false;

    // Reset Time
    levelTime = currentDifficulty.time;
    updateHUD();

    // Start with safe area
    for (let i = 0; i < 5; i++) {
        platforms.push({ x: i * tileSize, y: window.innerHeight - tileSize, w: tileSize, h: tileSize });
    }

    let currentX = 5 * tileSize;
    let levelLength = 20 + levelNum * 5; // Gets longer

    // Boss Level?
    if (levelNum === 10) {
        levelLength = 15; // Shorter run to boss
    }

    let lastWasGap = false;

    for (let i = 0; i < levelLength; i++) {
        // Gap generation logic
        // Rule: No gaps at start (i<3), no gaps at end (i>length-5), and NO CONSECUTIVE GAPS
        if (!lastWasGap && i > 3 && i < levelLength - 5 && Math.random() < currentDifficulty.gapChance) {
            currentX += tileSize * 1.5; // Smaller gap (96px + 64px from loop = 160px gap, very jumpable)
            lastWasGap = true;
        } else {
            // Height variation
            let yPos = window.innerHeight - tileSize;
            // Only vary height if we didn't just have a gap (safer landing)
            if (!lastWasGap && Math.random() > 0.6) {
                yPos -= tileSize * (Math.floor(Math.random() * 2) + 1); // Max 2 tiles high
            }

            platforms.push({ x: currentX, y: yPos, w: tileSize, h: tileSize });
            lastWasGap = false;

            // Spawns
            // Hamsi
            if (Math.random() < 0.3) {
                collectibles.push({ x: currentX + 10, y: yPos - 50, w: 40, h: 20, collected: false });
            }

            // Enemy
            if (levelNum <= 10 && i > 3 && Math.random() < 0.2) {
                enemies.push({ // Basic enemy object
                    type: 'basic', x: currentX, y: yPos - 50, w: 50, h: 50,
                    speed: currentDifficulty.enemySpeed * (Math.random() < 0.5 ? 1 : -1),
                    startX: currentX, distance: 200
                });
            }
        }
        currentX += tileSize;
    }

    // Final platform and Goal...
    // (Rest of generateLevel is fine)
    for (let i = 0; i < 10; i++) {
        platforms.push({ x: currentX + i * tileSize, y: window.innerHeight - tileSize, w: tileSize, h: tileSize });
    }

    if (levelNum === 10) {
        boss = new Boss(currentX + 5 * tileSize, window.innerHeight - tileSize * 4);
        goal = { x: currentX + 9 * tileSize, y: window.innerHeight - tileSize * 3, w: 64, h: 32 };
    } else {
        goal = { x: currentX + 5 * tileSize, y: window.innerHeight - tileSize * 3, w: 64, h: 32 };
    }
}

// --- GAME LOGIC ---

function takeDamage() {
    if (player.invulnerable) return;

    lives--;
    updateHUD();

    if (lives <= 0) {
        gameOver("CANLARIN TÜKENDİ!");
    } else {
        player.y = 0;
        player.dy = 0;
        player.invulnerable = true;
        player.flashTimer = 60;
    }
}

function updateHUD() {
    // Heart Loop
    let livesDiv = document.getElementById('livesVal');
    livesDiv.innerHTML = ''; // Clear text
    for (let i = 0; i < lives; i++) {
        let img = document.createElement('img');
        img.src = 'assets/heart.png';
        img.style.width = '30px';
        img.style.height = '30px';
        img.style.marginRight = '5px';
        livesDiv.appendChild(img);
    }

    document.getElementById('levelVal').innerText = level;
    document.getElementById('scoreVal').innerText = score;

    let min = Math.floor(levelTime / 60);
    let sec = levelTime % 60;
    document.getElementById('timeVal').innerText = `${min}:${sec < 10 ? '0' + sec : sec}`;
}

function gameOver(msg) {
    currentState = GAME_STATE.GAME_OVER;
    document.getElementById('gameOverTitle').innerText = msg;
    document.getElementById('gameOverScreen').style.display = 'flex';
    document.getElementById('hud').style.display = 'none';
}

function victory() {
    currentState = GAME_STATE.VICTORY;
    document.getElementById('gameOverTitle').innerText = "TEBRİKLER! OYUNU BİTİRDİN!";
    document.getElementById('gameOverTitle').style.color = "gold";
    document.getElementById('gameOverMsg').innerText = "TOPLAM SKOR: " + score;
    document.getElementById('gameOverScreen').style.display = 'flex';
    document.getElementById('hud').style.display = 'none';
}

function update(dt = 1) {
    if (currentState !== GAME_STATE.PLAYING) return;

    // Timer
    // (Handled by setInterval, visual update only in loop? No, better logic)
    // Actually let's decrement timer in interval

    // Player Movement
    if (game.keys['ArrowRight'] || game.keys['KeyD']) {
        player.x += player.speed * dt;
    }
    if (game.keys['ArrowLeft'] || game.keys['KeyA']) {
        player.x -= player.speed * dt;
    }
    if ((game.keys['Space'] || game.keys['ArrowUp']) && player.grounded) {
        player.dy = -18;
        player.grounded = false;
    }

    player.dy += game.gravity * dt;
    player.y += player.dy * dt;

    // Invulnerability
    if (player.invulnerable) {
        player.flashTimer -= dt;
        if (player.flashTimer <= 0) player.invulnerable = false;
    }

    // Platforms Collision
    player.grounded = false;
    for (let p of platforms) {
        if (p.x > player.x - 100 && p.x < player.x + 100) { // Opt
            if (rectIntersect(player.x, player.y, player.width, player.height, p.x, p.y, p.w, p.h)) {
                // Simple physics: only land on top logic heavily simplified for stability
                if (player.dy >= 0 && player.y + player.height < p.y + p.h) {
                    player.grounded = true;
                    player.dy = 0;
                    player.y = p.y - player.height;
                }
            }
        }
    }

    // Fall check
    if (player.y > window.innerHeight) {
        takeDamage();
        if (lives > 0) {
            // Find nearest safe platform
            let safeP = platforms.find(p => p.x > cameraX && p.x < cameraX + window.innerWidth);
            if (safeP) {
                player.x = safeP.x;
                player.y = safeP.y - 100;
            } else {
                player.x = 100; player.y = 300;
            }
        }
    }

    // Collectibles
    for (let c of collectibles) {
        if (!c.collected && rectIntersect(player.x, player.y, player.width, player.height, c.x, c.y, c.w, c.h)) {
            c.collected = true;
            score += 10;
            updateHUD();
        }
    }

    // Enemies
    for (let e of enemies) {
        if (e.update) e.update(dt); // FireEnemy
        else {
            // Basic Enemy logic
            e.x += e.speed * dt;
            if (e.x > e.startX + e.distance || e.x < e.startX) e.speed *= -1;
        }

        // Collsion with player
        let ex = e.x, ey = e.y, ew = e.w, eh = e.h; // normalized
        if (rectIntersect(player.x, player.y, player.width, player.height, ex, ey, ew, eh)) {
            takeDamage();
        }
    }

    // Fireballs
    for (let fb of fireballs) {
        if (fb.active) {
            fb.update(dt); // This was already here but verifying
            if (rectIntersect(player.x, player.y, player.width, player.height, fb.x, fb.y, fb.w, fb.h)) {
                // Check if player is NOT invulnerable? The takeDamage function handles that.
                takeDamage();
                fb.active = false;
            }
        }
    }

    // Boss
    if (boss) {
        boss.update(dt);
        if (rectIntersect(player.x, player.y, player.width, player.height, boss.x, boss.y, boss.w, boss.h)) {
            takeDamage();
        }

        // Player killing boss? (Mario jump style)
        if (player.dy > 0 && rectIntersect(player.x, player.y + player.height, player.width, 10, boss.x, boss.y, boss.w, 10)) {
            boss.hp--;
            player.dy = -10; // bounce
            if (boss.hp <= 0) {
                boss = null; // Killed
                score += 1000;
                updateHUD();
            }
        }
    }

    // Goal
    if (goal) {
        if (rectIntersect(player.x, player.y, player.width, player.height, goal.x, goal.y, goal.w, goal.h)) {
            // Level Complete
            // nextLevel(); -> Changed to trigger animation
            triggerLevelComplete();
        }
    }

    // Camera
    if (player.x > cameraX + canvas.width * 0.4) {
        cameraX = player.x - canvas.width * 0.4;
    }
    if (cameraX < 0) cameraX = 0;
}

function triggerLevelComplete() {
    if (currentState === GAME_STATE.LEVEL_COMPLETE) return; // Already triggered

    currentState = GAME_STATE.LEVEL_COMPLETE;

    // Auto-walk animation logic will be handled in a separate interval or special update state
    // For simplicity, let's just make the player walk right for 2 seconds

    let walkInterval = setInterval(() => {
        player.x += 4;
        player.facing = 1;
        // Update walking sprite logic essentially happens in draw() based on position change, 
        // but we might need to force the "Run" frame.
        // Let's just rely on visual position update.
    }, 16); // 60fps

    setTimeout(() => {
        clearInterval(walkInterval);
        nextLevel();
    }, 2000);
}

function nextLevel() {
    if (level === 10) {
        victory();
        return;
    }

    level++;
    // Show Screen
    document.getElementById('levelScreen').style.display = 'flex';

    setTimeout(() => {
        document.getElementById('levelScreen').style.display = 'none';
        generateLevel(level);
        currentState = GAME_STATE.PLAYING;
    }, 2000);
}

function rectIntersect(x1, y1, w1, h1, x2, y2, w2, h2) {
    return x2 < x1 + w1 && x2 + w2 > x1 && y2 < y1 + h1 && y2 + h2 > y1;
}

function draw() {
    if (currentState === GAME_STATE.MENU) return;

    // Special draw handling for Level Complete (rendering while walking off)
    // We strictly want to draw the game scene even if state is LEVEL_COMPLETE

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Background
    if (assets.bg.complete) {
        // Simple static bg for now or scrolling?
        // Let's keep the scrolling bg from before
        let bgWidth = assets.bg.width;
        let totalWidth = bgWidth * 2;
        let xPos = -(cameraX * 0.5) % totalWidth;
        if (xPos > 0) xPos -= totalWidth;

        for (let i = xPos; i < canvas.width; i += totalWidth) {
            ctx.drawImage(assets.bg, i, 0, bgWidth, canvas.height);
            ctx.save();
            ctx.translate(i + bgWidth + bgWidth, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(assets.bg, 0, 0, bgWidth, canvas.height);
            ctx.restore();
        }
    } else {
        ctx.fillStyle = '#87CEEB';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.save();
    ctx.translate(-cameraX, 0);

    // Platforms & Decor
    if (assets.tile.complete) {
        for (let p of platforms) {
            if (p.x + p.w > cameraX && p.x < cameraX + canvas.width)
                ctx.drawImage(assets.tile, p.x, p.y, p.w, p.h);
        }
    } else {
        ctx.fillStyle = 'green';
        for (let p of platforms) ctx.fillRect(p.x, p.y, p.w, p.h);
    }

    // Collectibles & Goal
    if (assets.hamsi.complete) {
        for (let c of collectibles) {
            if (!c.collected && c.x + c.w > cameraX && c.x < cameraX + canvas.width) {
                ctx.drawImage(assets.hamsi, c.x, c.y, c.w, c.h);
            }
        }
    }

    if (goal) {
        if (assets.goal.complete) ctx.drawImage(assets.goal, goal.x, goal.y, goal.w, goal.h);
        else {
            ctx.fillStyle = 'gold';
            ctx.fillRect(goal.x, goal.y, goal.w, goal.h);
        }
    }

    // Enemies & Projectiles
    for (let e of enemies) {
        if (e.draw) e.draw();
        else {
            if (assets.enemy.complete) {
                ctx.drawImage(assets.enemy, e.x, e.y, e.w, e.h);
            } else {
                ctx.fillStyle = 'red';
                ctx.fillRect(e.x, e.y, e.w, e.h);
            }
        }
    }

    // Fireballs
    for (let fb of fireballs) if (fb.active) fb.draw();

    // Boss
    if (boss) boss.draw();

    // Player
    // Same sprite logic
    // Force running animation if Level Complete
    let isWalkingOff = (currentState === GAME_STATE.LEVEL_COMPLETE);

    if (assets.mario.complete) {
        let cols = 3; let rows = 3;
        let spriteW = assets.mario.width / cols;
        let spriteH = assets.mario.height / rows;
        let row = 0; let col = 0;

        if (isWalkingOff) {
            row = 1; // Run
            col = Math.floor(Date.now() / 100) % 3;
        } else if (Math.abs(player.dy) > 1) {
            row = 2; col = 1;
        } else if (game.keys['ArrowRight'] || game.keys['ArrowLeft'] || game.keys['KeyD'] || game.keys['KeyA']) {
            row = 1; col = Math.floor(Date.now() / 100) % 3;
        }

        if (!player.facing) player.facing = 1;
        if (game.keys['ArrowRight'] || game.keys['KeyD'] || isWalkingOff) player.facing = 1;
        if (game.keys['ArrowLeft'] || game.keys['KeyA']) player.facing = -1; // Cant walk left in cutscene

        // Blink if invuln
        if (!player.invulnerable || Math.floor(Date.now() / 100) % 2 === 0) {
            if (player.facing === -1) {
                ctx.save();
                ctx.translate(player.x + player.width, player.y);
                ctx.scale(-1, 1);
                ctx.drawImage(assets.mario, col * spriteW, row * spriteH, spriteW, spriteH, 0, 0, player.width, player.height);
                ctx.restore();
            } else {
                ctx.drawImage(assets.mario, col * spriteW, row * spriteH, spriteW, spriteH, player.x, player.y, player.width, player.height);
            }
        }
    }

    ctx.restore();
}

// --- GLOBAL FUNCTIONS ---

window.startGame = function (difficultyStr) {
    console.log("Starting game with difficulty:", difficultyStr);
    currentDifficulty = DIFFICULTIES[difficultyStr];
    lives = 3;
    score = 0;
    level = 1;

    document.getElementById('startScreen').style.display = 'none';
    document.getElementById('hud').style.display = 'flex';
    document.getElementById('gameOverScreen').style.display = 'none';

    currentState = GAME_STATE.PLAYING;
    generateLevel(1);

    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        if (currentState === GAME_STATE.PLAYING) {
            levelTime--;
            updateHUD();
            if (levelTime <= 0) {
                takeDamage();
                levelTime = currentDifficulty.time; // Reset time if handled
            }
        }
    }, 1000);
}

const game = {
    keys: {},
    gravity: 0.8,
};

window.addEventListener('keydown', e => game.keys[e.code] = true);
window.addEventListener('keyup', e => game.keys[e.code] = false);

// function loop() {
//     update();
//     draw();
//     requestAnimationFrame(loop);
// }

function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const deltaTime = timestamp - lastTime;
    lastTime = timestamp;

    // Cap deltaTime to prevent huge jumps (e.g. tab switch)
    // Target 60 FPS (16.67ms per frame)
    const dt = Math.min(deltaTime / (1000 / 60), 4);

    update(dt);
    draw();
    requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
