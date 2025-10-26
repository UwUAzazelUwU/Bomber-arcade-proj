class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // Larger field size (15x15 to 25x25)
        this.gridSize = Math.floor(Math.random() * 11) + 15;
        
        // Adaptive tile size based on screen size
        const minDimension = Math.min(window.innerWidth, window.innerHeight);
        this.tileSize = Math.floor((minDimension * 0.9) / this.gridSize);
        
        // Set canvas size
        this.canvas.width = this.gridSize * this.tileSize;
        this.canvas.height = this.gridSize * this.tileSize;
        
        // Initialize game state
        this.player = new Player(this.tileSize, this.tileSize, this.tileSize);
        this.walls = this.generateWalls();
        this.bombs = [];
        this.explosions = [];
        this.bombCount = 0;
        this.startTime = Date.now();

        // final time when game ended (to freeze timer)
        this.endTime = null;

        // Score system
        this.score = 0;
        this.scoreDecayCount = 0;

        // Lives and game over state
        this.lives = 3;
        this.gameOver = false;

        // Level system
        this.level = 1;
        // enemies allowed on field equals current level
        this.maxEnemies = this.level;
        // spawn one enemy every 60 seconds
        this.enemySpawnInterval = 60000;
        this.lastEnemySpawn = Date.now();
        this.enemies = [];

        // Pause/menu state (timer freeze)
        this.paused = false;
        this.pauseStart = 0;
        this.accumulatedPause = 0;

        // Click to restart on game over
        this.canvas.addEventListener('click', () => {
            if (this.gameOver) this.restartGame();
        });

        // Menu elements
        this.menuButton = document.getElementById('menuButton');
        this.menuOverlay = document.getElementById('menuOverlay');
        this.resumeButton = document.getElementById('resumeButton');
        this.restartButton = document.getElementById('restartButton');
        if (this.menuButton) this.menuButton.addEventListener('click', () => this.toggleMenu(true));
        if (this.resumeButton) this.resumeButton.addEventListener('click', () => this.toggleMenu(false));
        if (this.restartButton) this.restartButton.addEventListener('click', () => {
            this.toggleMenu(false);
            this.restartGame();
        });

        // Add resize handler
        window.addEventListener('resize', () => this.handleResize());
        
        // Setup input handlers
        this.setupInputs();
        
        // Start game loop
        this.gameLoop();
    }
    generateWalls() {
        const walls = [];

        // Create border walls (indestructible)
        for (let x = 0; x < this.gridSize; x++) {
            walls.push(new Wall(x * this.tileSize, 0, this.tileSize, true));
            walls.push(new Wall(x * this.tileSize, (this.gridSize - 1) * this.tileSize, this.tileSize, true));
        }
        for (let y = 1; y < this.gridSize - 1; y++) {
            walls.push(new Wall(0, y * this.tileSize, this.tileSize, true));
            walls.push(new Wall((this.gridSize - 1) * this.tileSize, y * this.tileSize, this.tileSize, true));
        }

        // Indestructible internal pattern (classic Bomberman-style grid)
        // Density adapts for mobile (smaller tiles) vs desktop (larger tiles)
        const patternStep = this.tileSize < 36 ? 3 : 2; // mobile: sparser pattern
        for (let x = 1; x < this.gridSize - 1; x++) {
            for (let y = 1; y < this.gridSize - 1; y++) {
                // keep the starting area clear (top-left)
                if (x <= 2 && y <= 2) continue;
                if (x % patternStep === 0 && y % patternStep === 0) {
                    walls.push(new Wall(x * this.tileSize, y * this.tileSize, this.tileSize, true));
                }
            }
        }

        // Add destructible walls in remaining empty cells
        for (let x = 1; x < this.gridSize - 1; x++) {
            for (let y = 1; y < this.gridSize - 1; y++) {
                // keep the starting area clear
                if (x <= 2 && y <= 2) continue;

                const px = x * this.tileSize;
                const py = y * this.tileSize;

                // Skip if an indestructible wall already occupies this cell
                const occupied = walls.some(w => w.x === px && w.y === py);
                if (occupied) continue;

                // Random destructible walls (40% chance)
                if (Math.random() < 0.4) {
                    walls.push(new Wall(px, py, this.tileSize, false));
                }
            }
        }

        return walls;
    }

    handleResize() {
        const minDimension = Math.min(window.innerWidth, window.innerHeight);
        this.tileSize = Math.floor((minDimension * 0.9) / this.gridSize);
        this.canvas.width = this.gridSize * this.tileSize;
        this.canvas.height = this.gridSize * this.tileSize;
        // Update player size and snap position to grid to avoid misalignment after resize
        if (this.player) {
            this.player.size = this.tileSize;
            // snap player to nearest tile, but keep at least one tile from the border
            const snappedX = Math.floor(this.player.x / this.tileSize) * this.tileSize;
            const snappedY = Math.floor(this.player.y / this.tileSize) * this.tileSize;
            this.player.x = Math.max(this.tileSize, snappedX);
            this.player.y = Math.max(this.tileSize, snappedY);
        }
        // Regenerate walls so the pattern adapts to new tile size
        this.walls = this.generateWalls();
    }

    setupInputs() {
        // Keyboard controls
        document.addEventListener('keydown', (e) => {
            // If game over, allow restart with Space
            if (this.gameOver) {
                if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Space') {
                    this.restartGame();
                }
                return;
            }

            // If paused (menu open), block player controls; allow Esc to close menu
            if (this.paused) {
                if (e.key === 'Escape') this.toggleMenu(false);
                return;
            }

            switch(e.key) {
                case 'ArrowUp':
                case 'w':
                case 'ц':
                    this.player.move(0, -this.tileSize, this.walls);
                    break;
                case 'ArrowDown':
                case 's':
                case 'ы':
                    this.player.move(0, this.tileSize, this.walls);
                    break;
                case 'ArrowLeft':
                case 'a':
                case 'ф':
                    this.player.move(-this.tileSize, 0, this.walls);
                    break;
                case 'ArrowRight':
                case 'd':
                case 'в':
                    this.player.move(this.tileSize, 0, this.walls);
                    break;
                case 'Shift':
                    this.placeBomb();
                    break;
            }
        });

        // Touch controls
        let touchStartX = 0;
        let touchStartY = 0;
        
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
        });

        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            const touchEndX = e.changedTouches[0].clientX;
            const touchEndY = e.changedTouches[0].clientY;
            
            const deltaX = touchEndX - touchStartX;
            const deltaY = touchEndY - touchStartY;
            
            // Detect swipe
            if (Math.abs(deltaX) > 30 || Math.abs(deltaY) > 30) {
                if (Math.abs(deltaX) > Math.abs(deltaY)) {
                    // Horizontal swipe
                    if (deltaX > 0) {
                        this.player.move(this.tileSize, 0, this.walls);
                    } else {
                        this.player.move(-this.tileSize, 0, this.walls);
                    }
                } else {
                    // Vertical swipe
                    if (deltaY > 0) {
                        this.player.move(0, this.tileSize, this.walls);
                    } else {
                        this.player.move(0, -this.tileSize, this.walls);
                    }
                }
            } else {
                // Tap for bomb
                this.placeBomb();
            }
        });
    }

    placeBomb() {
        // Do nothing when game over
        if (this.gameOver) return;
        
        const bomb = new Bomb(
            Math.floor(this.player.x / this.tileSize) * this.tileSize,
            Math.floor(this.player.y / this.tileSize) * this.tileSize,
            this.tileSize
        );
        this.bombs.push(bomb);
        this.bombCount++;

        setTimeout(() => {
            this.explodeBomb(bomb);
        }, 2000);
    }

    explodeBomb(bomb) {
        const bombIndex = this.bombs.indexOf(bomb);
        if (bombIndex > -1) {
            this.bombs.splice(bombIndex, 1);
            
            // Create explosions in four directions
            const directions = [[0,1], [0,-1], [1,0], [-1,0]];
            const affected = new Set();
            directions.forEach(([dx, dy]) => {
                let blocked = false;
                for (let i = 0; i <= 2 && !blocked; i++) {
                    const x = bomb.x + (dx * this.tileSize * i);
                    const y = bomb.y + (dy * this.tileSize * i);
                    
                    // Check for walls at explosion position
                    const wallIndex = this.walls.findIndex(wall => 
                        wall.x === x && wall.y === y
                    );
                    
                    if (wallIndex !== -1) {
                        const wall = this.walls[wallIndex];
                        if (!wall.isIndestructible) {
                            // Remove destructible wall
                            this.walls.splice(wallIndex, 1);
                            // add score for destroyed block (+10)
                            this.score = Math.max(0, this.score + 10);
                            const scoreEl = document.getElementById('score');
                            if (scoreEl) scoreEl.textContent = String(this.score);
                        }
                        blocked = true;
                    }
                    
                    this.explosions.push(new Explosion(x, y, this.tileSize));
                    affected.add(`${x},${y}`);
                }
            });

            // If player is on any affected tile, decrease life once
            const playerTileKey = `${Math.floor(this.player.x / this.tileSize) * this.tileSize},${Math.floor(this.player.y / this.tileSize) * this.tileSize}`;
            if (affected.has(playerTileKey)) {
                this.decrementLife();
            }

            // Remove any enemies on affected tiles (they can be взорваны)
            for (let i = this.enemies.length - 1; i >= 0; i--) {
                const e = this.enemies[i];
                const key = `${e.x},${e.y}`;
                if (affected.has(key)) {
                    // remove enemy
                    this.enemies.splice(i, 1);
                    // optional: add score for killing enemy
                    // this.score += 20;
                }
            }

            setTimeout(() => {
                this.explosions = [];
            }, 500);
        }
    }

    // Try to spawn one enemy at a random free tile
    spawnEnemy() {
		if (this.gameOver || this.paused) return;
		// respect current level limit
		if (this.enemies.length >= this.maxEnemies) return;

		const maxAttempts = 50;
		for (let a = 0; a < maxAttempts; a++) {
			const gx = Math.floor(Math.random() * (this.gridSize - 2)) + 1;
			const gy = Math.floor(Math.random() * (this.gridSize - 2)) + 1;
			// keep starting area clear
			if (gx <= 2 && gy <= 2) continue;
			const px = gx * this.tileSize;
			const py = gy * this.tileSize;
			// skip if wall occupies
			const occupied = this.walls.some(w => w.x === px && w.y === py);
			if (occupied) continue;
			// skip if player occupies
			if (this.player.x === px && this.player.y === py) continue;
			// skip if another enemy occupies
			const enemyThere = this.enemies.some(e => e.x === px && e.y === py);
			if (enemyThere) continue;
			// spawn
			this.enemies.push(new Enemy(px, py, this.tileSize));
			break;
		}
	}

	// Advance to next level: regenerate map, increase level and enemy cap, respawn initial enemies
	advanceLevel() {
		this.level += 1;
		// set max enemies equal to level (can tweak formula here)
		this.maxEnemies = this.level;
		// regenerate map and reset relevant state (keep score/time)
		this.walls = this.generateWalls();
		this.bombs = [];
		this.explosions = [];
		this.player.x = this.tileSize; // reset player to start
		this.player.y = this.tileSize;
		// reset enemies and spawn initial number equal to min(level, maxEnemies)
		this.enemies = [];
		const initial = Math.min(this.level, this.maxEnemies);
		for (let i = 0; i < initial; i++) {
			this.spawnEnemy();
		}
		this.lastEnemySpawn = Date.now();
		// Update level display if present
		const lvlEl = document.getElementById('level');
		if (lvlEl) lvlEl.textContent = String(this.level);
	}

    decrementLife() {
        if (this.gameOver) return;
        this.lives = Math.max(0, this.lives - 1);
        // Update DOM if present
        const livesEl = document.getElementById('lives');
        if (livesEl) livesEl.textContent = String(this.lives);
        if (this.lives <= 0) {
            this.handleGameOver();
        }
    }

    handleGameOver() {
        if (this.gameOver) return;
        // If currently paused, finalize pause time so timer stops correctly
        if (this.paused && this.pauseStart) {
            this.accumulatedPause += Date.now() - this.pauseStart;
            this.pauseStart = 0;
            this.paused = false;
            if (this.menuOverlay) this.menuOverlay.style.display = 'none';
        }
        // freeze final time for timer
        this.endTime = Date.now();
        this.gameOver = true;
        // Clear bombs/explosions to freeze state
        this.bombs = [];
        this.explosions = [];
    }

    toggleMenu(open) {
        if (open) {
            if (this.gameOver) return;
            this.paused = true;
            this.pauseStart = Date.now();
            if (this.menuOverlay) this.menuOverlay.style.display = 'flex';
        } else {
            if (!this.paused) return;
            this.paused = false;
            this.accumulatedPause += Date.now() - this.pauseStart;
            this.pauseStart = 0;
            if (this.menuOverlay) this.menuOverlay.style.display = 'none';
        }
    }

    restartGame() {
        // Reset state similar to constructor start
        this.gridSize = Math.floor(Math.random() * 11) + 15;
        const minDimension = Math.min(window.innerWidth, window.innerHeight);
        this.tileSize = Math.floor((minDimension * 0.9) / this.gridSize);
        this.canvas.width = this.gridSize * this.tileSize;
        this.canvas.height = this.gridSize * this.tileSize;
        this.player = new Player(this.tileSize, this.tileSize, this.tileSize);
        this.walls = this.generateWalls();
        this.bombs = [];
        this.explosions = [];
        this.bombCount = 0;
        this.startTime = Date.now();
        this.score = 0;
        this.scoreDecayCount = 0;
        this.lives = 3;
        this.gameOver = false;
        this.endTime = null;
        this.accumulatedPause = 0;
        this.pauseStart = 0;
        // reset level and enemies
        this.level = 1;
        this.maxEnemies = this.level;
        this.enemies = [];
        this.lastEnemySpawn = Date.now();
        // update level display
        const lvlEl = document.getElementById('level');
        if (lvlEl) lvlEl.textContent = String(this.level);
        const livesEl = document.getElementById('lives');
        if (livesEl) livesEl.textContent = String(this.lives);
        const scoreEl = document.getElementById('score');
        if (scoreEl) scoreEl.textContent = String(this.score);
        // Ensure menu closed and pause reset
        if (this.menuOverlay) this.menuOverlay.style.display = 'none';
        this.paused = false;
    }

    gameLoop() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Update DOM UI (bomb count and timer)
    const bombEl = document.getElementById('bombCount');
    const timerEl = document.getElementById('timer');
    // compute elapsed time:
    // - if game over: use fixed endTime so timer is frozen
    // - if paused now: subtract current paused duration (but do not commit it to accumulatedPause yet)
    let elapsedMs;
    if (this.gameOver) {
        const endMs = this.endTime || Date.now();
        elapsedMs = endMs - this.startTime - this.accumulatedPause;
    } else {
        elapsedMs = Date.now() - this.startTime - this.accumulatedPause;
        if (this.paused && this.pauseStart) {
            elapsedMs -= (Date.now() - this.pauseStart);
        }
    }
    const elapsed = Math.max(0, Math.floor(elapsedMs / 1000));

    if (bombEl) bombEl.textContent = String(this.bombCount);
    if (timerEl) timerEl.textContent = String(elapsed);

    // Update level display in DOM if exists
    const lvlEl = document.getElementById('level');
    if (lvlEl) lvlEl.textContent = String(this.level);

    // Score decay every 30 seconds (based on elapsed game time)
    const decayPeriods = Math.floor(elapsed / 10);
    if (decayPeriods > this.scoreDecayCount) {
        const newDecays = decayPeriods - this.scoreDecayCount;
        this.score = Math.max(0, this.score - 10 * newDecays);
        this.scoreDecayCount = decayPeriods;
    }
    const scoreEl = document.getElementById('score');
    if (scoreEl) scoreEl.textContent = String(this.score);

    // Update lives display in DOM if exists
    const livesEl = document.getElementById('lives');
    if (livesEl) {
        livesEl.textContent = String(this.lives);
    }

        // Enemy spawning: one enemy per 60s up to maxEnemies
        if (!this.gameOver && !this.paused && Date.now() - this.lastEnemySpawn >= this.enemySpawnInterval) {
            if (this.enemies.length < this.maxEnemies) {
                this.spawnEnemy();
            }
            this.lastEnemySpawn = Date.now();
        }
        
        // Update enemies: movement and collisions with player
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            e.update(this, this.walls); // pass Game for tileSize/grid, etc.
            // check collision with player (rectangle overlap)
            const collide = e.x < this.player.x + this.player.size &&
                            e.x + e.size > this.player.x &&
                            e.y < this.player.y + this.player.size &&
                            e.y + e.size > this.player.y;
            if (collide) {
                // damage player once and remove enemy
                this.decrementLife();
                this.enemies.splice(i, 1);
            }
        }

        // Level complete check: if no destructible walls and no enemies, advance level
        const anyDestructible = this.walls.some(w => !w.isIndestructible);
        if (!this.gameOver && !this.paused && !anyDestructible && this.enemies.length === 0) {
            this.advanceLevel();
        }

        // Draw walls
        this.walls.forEach(wall => wall.draw(this.ctx));

        // Draw bombs
        this.bombs.forEach(bomb => bomb.draw(this.ctx));

        // Draw explosions
        this.explosions.forEach(explosion => explosion.draw(this.ctx));

        // Draw enemies
        this.enemies.forEach(enemy => enemy.draw(this.ctx));
        
        // Draw player
        this.player.draw(this.ctx);

        // If no DOM lives element, draw lives on canvas
        if (!document.getElementById('lives')) {
            this.ctx.fillStyle = 'white';
            this.ctx.font = `${Math.max(12, Math.floor(this.tileSize * 0.6))}px sans-serif`;
            this.ctx.fillText(`Lives: ${this.lives}`, 10, 20);
        }

        // If no DOM score element, draw score on canvas
        if (!document.getElementById('score')) {
            this.ctx.fillStyle = 'white';
            this.ctx.font = `${Math.max(12, Math.floor(this.tileSize * 0.6))}px sans-serif`;
            this.ctx.fillText(`Score: ${this.score}`, 10, 40);
        }

        // Render Game Over overlay
        if (this.gameOver) {
            this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            this.ctx.fillStyle = 'white';
            this.ctx.textAlign = 'center';
            this.ctx.font = `${Math.max(16, Math.floor(this.tileSize * 0.8))}px sans-serif`;
            this.ctx.fillText('Game Over', this.canvas.width / 2, this.canvas.height / 2 - 10);
            this.ctx.font = `${Math.max(12, Math.floor(this.tileSize * 0.5))}px sans-serif`;
            this.ctx.fillText('Click or press Space to try again', this.canvas.width / 2, this.canvas.height / 2 + 20);
            this.ctx.textAlign = 'start';
        }

        // If paused, draw dim overlay on canvas (menu is also visible via DOM)
        if (this.paused && !this.gameOver) {
            this.ctx.fillStyle = 'rgba(0,0,0,0.35)';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }

        requestAnimationFrame(() => this.gameLoop());
    }
}

class Player {
    constructor(x, y, size) {
        this.x = x;
        this.y = y;
        this.size = size;
    }

    move(dx, dy, walls) {
        const newX = this.x + dx;
        const newY = this.y + dy;

        // Check collision with walls
        const collision = walls.some(wall => 
            newX < wall.x + wall.size &&
            newX + this.size > wall.x &&
            newY < wall.y + wall.size &&
            newY + this.size > wall.y
        );

        if (!collision) {
            this.x = newX;
            this.y = newY;
        }
    }

    draw(ctx) {
        // Exact pixel sprite renderer: use a 12x12 pixel map and scale to current tile size
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        const s = this.size;
        const px = this.x;
        const py = this.y;

        // 12x12 pixel map. Each cell is a color or null for transparent.
        // Palette: 'o' outline, 'l' light gray, 'd' dark gray, 'b' black, 'w' white
        const map = [
            [null,null,'o','o','o','o','o','o',null,null,null,null],
            [null,'o','l','l','l','l','l','l','o',null,null,null],
            ['o','l','l','d','d','d','d','l','l','o',null,null],
            ['o','l','d','b','b','b','b','b','d','l','o',null],
            ['o','l','d','b','w','w','w','b','d','l','o',null],
            ['o','l','d','b','w','w','w','b','d','l','o',null],
            ['o','l','d','b','b','b','b','b','d','l','o',null],
            ['o','l','l','d','d','d','d','l','l','o',null,null],
            [null,'o','l','l','l','l','l','l','o',null,null,null],
            [null,null,'o','o','o','o','o','o',null,null,null,null],
            [null,'o','l','l',null,null,null,'l','o',null,null,null],
            [null,null,'o',null,'w','w',null,'o',null,null,null,null]
        ];

        // color mapping
        const palette = {
            'o': '#222222',
            'l': '#c0c0c0',
            'd': '#7a7a7a',
            'b': '#0b0b0b',
            'w': '#ffffff'
        };

        const grid = 12;
        const pxSize = Math.max(1, Math.floor(s / grid));
        // center the sprite within the tile
        const offsetX = px + Math.floor((s - pxSize * grid) / 2);
        const offsetY = py + Math.floor((s - pxSize * grid) / 2);

        for (let row = 0; row < grid; row++) {
            for (let col = 0; col < grid; col++) {
                const key = map[row][col];
                if (!key) continue;
                ctx.fillStyle = palette[key] || key;
                ctx.fillRect(offsetX + col * pxSize, offsetY + row * pxSize, pxSize, pxSize);
            }
        }

        ctx.restore();
    }
}

class Wall {
    constructor(x, y, size, isIndestructible = false) {
        this.x = x;
        this.y = y;
        this.size = size;
        this.isIndestructible = isIndestructible;
    }

    draw(ctx) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (this.isIndestructible) {
            // Metal wall pixel-art
            ctx.fillStyle = '#b0b0b0';
            ctx.fillRect(this.x, this.y, this.size, this.size);
            ctx.strokeStyle = '#666';
            ctx.lineWidth = 2;
            ctx.strokeRect(this.x+2, this.y+2, this.size-4, this.size-4);
            // Rivets
            ctx.fillStyle = '#666';
            ctx.fillRect(this.x+4, this.y+4, 4, 4);
            ctx.fillRect(this.x+this.size-8, this.y+4, 4, 4);
            ctx.fillRect(this.x+4, this.y+this.size-8, 4, 4);
            ctx.fillRect(this.x+this.size-8, this.y+this.size-8, 4, 4);
        } else {
            // Brick wall pixel-art
            ctx.fillStyle = '#c44';
            ctx.fillRect(this.x, this.y, this.size, this.size);
            ctx.strokeStyle = '#a22';
            ctx.lineWidth = 2;
            // Brick pattern
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.moveTo(this.x, this.y + this.size/3*i);
                ctx.lineTo(this.x + this.size, this.y + this.size/3*i);
                ctx.stroke();
            }
            ctx.beginPath();
            ctx.moveTo(this.x + this.size/2, this.y);
            ctx.lineTo(this.x + this.size/2, this.y + this.size);
            ctx.stroke();
        }
        ctx.restore();
    }
}

class Bomb {
    constructor(x, y, size) {
        this.x = x;
        this.y = y;
        this.size = size;
    }

    draw(ctx) {
        // Pixel-style bomb: darker than background with lighter outline and small animated fuse
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        const s = this.size;
        const px = this.x;
        const py = this.y;

        // Body (dark so it stands out on dark background)
        ctx.fillStyle = '#0d0d0d';
        ctx.fillRect(px + s*0.18, py + s*0.18, s*0.64, s*0.64);

        // Light outline (thin) to separate from background
        ctx.fillStyle = '#bfbfbf';
        // top-left highlight pixels
        ctx.fillRect(px + s*0.14, py + s*0.14, s*0.72, s*0.06);
        ctx.fillRect(px + s*0.14, py + s*0.14, s*0.06, s*0.72);

        // Small fuse base (metal)
        ctx.fillStyle = '#666';
        ctx.fillRect(px + s*0.46, py + s*0.06, s*0.08, s*0.12);

        // Animated fuse flame (flicker)
        const colors = ['#ffe066', '#ffb347', '#ff4444'];
        const t = Math.floor(Date.now()/120) % 3;
        ctx.fillStyle = colors[t];
        ctx.fillRect(px + s*0.46, py + s*0.0, s*0.08, s*0.06);

        // Small shine on bomb
        ctx.fillStyle = '#fff';
        ctx.fillRect(px + s*0.62, py + s*0.34, s*0.08, s*0.08);

        ctx.restore();
    }
}

class Explosion {
    constructor(x, y, size) {
        this.x = x;
        this.y = y;
        this.size = size;
    }

    draw(ctx) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        // Pixel-art explosion: center + cross arms
        // Animate: flicker between yellow/orange/red
        const colors = ['#ffe066', '#ffb347', '#ff4444'];
        const t = Math.floor(Date.now()/80) % 3;
        ctx.fillStyle = colors[t];
        // Center
        ctx.fillRect(this.x + this.size*0.25, this.y + this.size*0.25, this.size*0.5, this.size*0.5);
        // Arms
        ctx.fillRect(this.x + this.size*0.42, this.y, this.size*0.16, this.size*0.25);
        ctx.fillRect(this.x + this.size*0.42, this.y + this.size*0.75, this.size*0.16, this.size*0.25);
        ctx.fillRect(this.x, this.y + this.size*0.42, this.size*0.25, this.size*0.16);
        ctx.fillRect(this.x + this.size*0.75, this.y + this.size*0.42, this.size*0.25, this.size*0.16);
        ctx.restore();
    }
}

// New Enemy class
class Enemy {
	constructor(x, y, size) {
		this.x = x;
		this.y = y;
		this.size = size;
		this.moveCooldown = 0;
		// make enemies a bit slower: larger base delay and wider random
		this.moveDelay = 800 + Math.floor(Math.random() * 800); // ms between moves
	}
	// game param is Game instance to access tileSize/grid etc.
	update(game, walls) {
		if (game.gameOver || game.paused) return;
		const now = Date.now();
		if (this.moveCooldown > 0) {
			this.moveCooldown -= Math.min(this.moveCooldown, 16); // approximate frame time
			return;
		}
		// pick random direction and attempt to move one tile
		const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
		// shuffle dirs
		for (let i = dirs.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[dirs[i], dirs[j]] = [dirs[j], dirs[i]];
		}
		for (const [dx, dy] of dirs) {
			const nx = this.x + dx * this.size;
			const ny = this.y + dy * this.size;
			// bounds check (keep inside grid)
			if (nx < this.size || ny < this.size) continue;
			if (nx > (game.gridSize - 2) * this.size || ny > (game.gridSize - 2) * this.size) continue;
			// wall collision
			const blocked = walls.some(w => w.x === nx && w.y === ny);
			// avoid player tile
			const onPlayer = (nx === game.player.x && ny === game.player.y);
			if (!blocked && !onPlayer) {
				this.x = nx;
				this.y = ny;
				// set cooldown and randomize next delay (kept slower)
				this.moveCooldown = this.moveDelay;
				this.moveDelay = 700 + Math.floor(Math.random() * 900);
				break;
			}
		}
	}
	draw(ctx) {
    // Pixel-style enemy inspired by the attached sprite
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const s = this.size;
    const px = this.x;
    // tiny bobbing to look alive
    const bob = Math.sin(Date.now() / 300 + px) * (s * 0.04);
    const py = this.y + bob;

    // Dark outline
    ctx.fillStyle = '#3a0736';
    ctx.fillRect(px + s*0.06, py + s*0.08, s*0.88, s*0.84);

    // Main magenta body
    ctx.fillStyle = '#e34fb2';
    ctx.fillRect(px + s*0.1, py + s*0.12, s*0.8, s*0.66);

    // Scalloped base (three pixel teeth)
    const toothW = Math.max(1, Math.floor(s * 0.18));
    const baseY = Math.floor(py + s*0.78);
    ctx.fillStyle = '#e34fb2';
    ctx.fillRect(px + s*0.12, baseY, toothW, Math.ceil(s*0.12));
    ctx.fillRect(px + s*0.12 + toothW + 2, baseY, toothW, Math.ceil(s*0.12));
    ctx.fillRect(px + s*0.12 + (toothW+2)*2, baseY, toothW, Math.ceil(s*0.12));

    // Belly shading
    ctx.fillStyle = '#b63a86';
    ctx.fillRect(px + s*0.16, py + s*0.34, s*0.68, s*0.28);

    // Eyes
    const eyeW = Math.max(1, Math.floor(s*0.12));
    const eyeH = Math.max(1, Math.floor(s*0.16));
    ctx.fillStyle = '#fff';
    ctx.fillRect(px + s*0.28, py + s*0.28, eyeW, eyeH);
    ctx.fillRect(px + s*0.6, py + s*0.28, eyeW, eyeH);
    ctx.fillStyle = '#111';
    ctx.fillRect(px + s*0.30, py + s*0.32, Math.max(1, Math.floor(eyeW*0.5)), Math.max(1, Math.floor(eyeH*0.5)));
    ctx.fillRect(px + s*0.62, py + s*0.32, Math.max(1, Math.floor(eyeW*0.5)), Math.max(1, Math.floor(eyeH*0.5)));

    // Small highlight
    ctx.fillStyle = '#ffd4f0';
    ctx.fillRect(px + s*0.18, py + s*0.14, Math.max(1, Math.floor(s*0.08)), Math.max(1, Math.floor(s*0.06)));

    ctx.restore();
    }
}

// Start the game when the window loads
window.onload = () => {
    new Game();
};