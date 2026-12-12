const { Engine, World, Bodies, Body, Composite } = Matter;

const CANVAS_WIDTH = window.innerHeight;
const CANVAS_HEIGHT = window.innerWidth;

let engine, world;
let carBody, wheelA, wheelB;
let coins = 0;
let fuel = 100;
let distance = 0;
let isGameOver = false;
let terrainBodies = [];
let coinBodies = [];
let fuelBodies = [];
let camera = { x: 0, y: 0 };
let gameInterval;

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

// --- Генерация рельефа ---
function terrainFunction(x) {
    return Math.sin(x * 0.003) * 120 + Math.sin(x * 0.01) * 40 + Math.cos(x * 0.02) * 15;
}

function initPhysics() {
    if (engine) {
        World.clear(world);
        Engine.clear(engine);
    }
    
    engine = Engine.create();
    world = engine.world;
    engine.gravity.y = 1.2;

    terrainBodies = [];
    coinBodies = [];
    fuelBodies = [];

    const segmentWidth = 15;
    const groundBaseY = CANVAS_HEIGHT - 100;

    for (let x = -300; x < 20000; x += segmentWidth) {
        const y = groundBaseY + terrainFunction(x);
        
        const ground = Bodies.rectangle(x + segmentWidth/2, y + 250, segmentWidth, 500, { 
            isStatic: true, friction: 0.9, label: 'ground'
        });
        terrainBodies.push(ground);
        World.add(world, ground);

        // Генерация монет (каждые 400 пикселей)
        if (x > 800 && x % 400 === 0) {
            const coin = Bodies.circle(x, y - 60, 15, { 
                isStatic: true, isSensor: true, label: 'coin'
            });
            coinBodies.push(coin);
            World.add(world, coin);
        }

        // Генерация канистр с бензином (каждые 1500 пикселей)
        if (x > 1200 && x % 1500 === 0) {
            const fuelCan = Bodies.rectangle(x, y - 40, 30, 40, { 
                isStatic: true, isSensor: true, label: 'fuel'
            });
            fuelBodies.push(fuelCan);
            World.add(world, fuelCan);
        }
    }
}

// --- Создание машины ---
function createCar() {
    const startX = 200;
    const startY = CANVAS_HEIGHT - 250;

    carBody = Bodies.rectangle(startX, startY, 100, 40, {
        density: 0.005, friction: 0.5, collisionFilter: { group: -1 }
    });

    const wheelRadius = 22;
    wheelA = Bodies.circle(startX - 35, startY + 25, wheelRadius, {
        density: 0.01, friction: 1.0, collisionFilter: { group: -1 }
    });
    wheelB = Bodies.circle(startX + 35, startY + 25, wheelRadius, {
        density: 0.01, friction: 1.0, collisionFilter: { group: -1 }
    });

    const axelA = Matter.Constraint.create({
        bodyA: carBody, pointA: { x: -35, y: 20 }, bodyB: wheelA, stiffness: 0.2, length: 5,
    });
    const axelB = Matter.Constraint.create({
        bodyA: carBody, pointA: { x: 35, y: 20 }, bodyB: wheelB, stiffness: 0.2, length: 5,
    });

    Composite.add(world, [carBody, wheelA, wheelB, axelA, axelB]);
}

// Управление
let gasPressed = false;
let brakePressed = false;
document.getElementById('btn-gas').addEventListener('pointerdown', () => gasPressed = true);
document.getElementById('btn-gas').addEventListener('pointerup', () => gasPressed = false);
document.getElementById('btn-gas').addEventListener('pointerleave', () => gasPressed = false);
document.getElementById('btn-brake').addEventListener('pointerdown', () => brakePressed = true);
document.getElementById('btn-brake').addEventListener('pointerup', () => brakePressed = false);
document.getElementById('btn-brake').addEventListener('pointerleave', () => brakePressed = false);

// --- Игровой цикл ---
function gameLoop() {
    if (!engine) return;
    Engine.update(engine, 1000 / 60);

    if (!isGameOver) {
        // ГАЗ (Едем ВПЕРЕД - отрицательное значение)
        if (gasPressed && fuel > 0) {
            Body.setAngularVelocity(wheelA, -0.5); // Минус = вперед!
            Body.setAngularVelocity(wheelB, -0.5);
            fuel -= 0.15; // Тратим бензин
            if (fuel <= 0) { fuel = 0; endGame(); }
        }
        
        // ТОРМОЗ (Едем НАЗАД - положительное значение)
        if (brakePressed) {
            Body.setAngularVelocity(wheelA, 0.4);
            Body.setAngularVelocity(wheelB, 0.4);
        }

        // Сбор монет и канистр
        const checkCollect = (bodies, type) => {
            for (let i = bodies.length - 1; i >= 0; i--) {
                const item = bodies[i];
                const dx = carBody.position.x - item.position.x;
                const dy = carBody.position.y - item.position.y;
                // Если машина близко
                if (Math.sqrt(dx*dx + dy*dy) < 80) {
                    World.remove(world, item);
                    bodies.splice(i, 1);
                    
                    if (type === 'coin') {
                        coins += 10;
                    } else if (type === 'fuel') {
                        fuel = Math.min(100, fuel + 50); // Восстанавливаем 50%
                    }
                }
            }
        };

        checkCollect(coinBodies, 'coin');
        checkCollect(fuelBodies, 'fuel');

        distance = Math.max(distance, Math.floor(carBody.position.x / 10));
        
        camera.x = carBody.position.x - CANVAS_WIDTH / 3;
        camera.y = carBody.position.y - CANVAS_HEIGHT / 1.5;

        if (Math.abs(carBody.angle) > Math.PI / 1.5) endGame();

        document.getElementById('game-coins').innerText = coins;
        document.getElementById('game-fuel').innerText = Math.floor(fuel);
        document.getElementById('game-dist').innerText = distance;
    }

    // ===== ОТРИСОВКА =====
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    let skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    skyGrad.addColorStop(0, '#4facfe');
    skyGrad.addColorStop(1, '#00f2fe');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let i = 0; i < 8; i++) {
        let cloudX = (i * 350 - camera.x * 0.2) % (CANVAS_WIDTH + 400);
        if (cloudX < -200) cloudX += CANVAS_WIDTH + 400;
        ctx.beginPath();
        ctx.arc(cloudX, 80 + (i%3)*40, 30, 0, Math.PI * 2);
        ctx.arc(cloudX + 35, 70 + (i%3)*40, 40, 0, Math.PI * 2);
        ctx.arc(cloudX + 75, 80 + (i%3)*40, 30, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    // Земля
    ctx.beginPath();
    ctx.moveTo(0, CANVAS_HEIGHT * 2);
    const startDrawX = Math.floor(camera.x) - 100;
    const endDrawX = startDrawX + CANVAS_WIDTH + 200;
    
    for (let x = startDrawX; x <= endDrawX; x += 10) {
        const y = CANVAS_HEIGHT - 100 + terrainFunction(x);
        if (x === startDrawX) ctx.lineTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.lineTo(endDrawX, CANVAS_HEIGHT * 2);
    ctx.closePath();
    ctx.fillStyle = '#4CAF50';
    ctx.fill();
    ctx.strokeStyle = '#2E7D32';
    ctx.lineWidth = 15;
    ctx.stroke();

    // Рисуем монеты
    coinBodies.forEach(coin => {
        ctx.beginPath();
        ctx.arc(coin.position.x, coin.position.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = '#FFD700';
        ctx.fill();
        ctx.strokeStyle = '#DAA520';
        ctx.lineWidth = 3;
        ctx.stroke();
    });

    // Рисуем канистры с бензином
    fuelBodies.forEach(can => {
        ctx.save();
        ctx.translate(can.position.x, can.position.y);
        
        // Тело канистры (красное)
        ctx.fillStyle = '#E74C3C';
        ctx.fillRect(-15, -20, 30, 40);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.strokeRect(-15, -20, 30, 40);
        
        // Ручка
        ctx.fillStyle = '#C0392B';
        ctx.fillRect(-8, -25, 16, 5);
        
        // Крышка
        ctx.fillStyle = '#F1C40F';
        ctx.fillRect(8, -15, 6, 6);

        // Текст "FUEL"
        ctx.fillStyle = 'white';
        ctx.font = 'bold 8px Arial';
        ctx.textAlign = 'center';
        ctx.fillText("FUEL", 0, 0);
        ctx.restore();
    });

    // Машина
    if (carBody) {
        ctx.save();
        ctx.translate(carBody.position.x, carBody.position.y);
        ctx.rotate(carBody.angle);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(-50, 15, 100, 10);
        ctx.fillStyle = '#E65100';
        ctx.strokeStyle = '#BF360C';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-50, -20, 100, 40, 10);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#222';
        ctx.beginPath();
        ctx.roundRect(-20, -45, 50, 25, 5);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#87CEEB';
        ctx.beginPath();
        ctx.roundRect(-15, -40, 40, 15, 3);
        ctx.fill();
        ctx.fillStyle = '#FFD700';
        ctx.beginPath();
        ctx.arc(45, -5, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        [wheelA, wheelB].forEach(wheel => {
            ctx.save();
            ctx.translate(wheel.position.x, wheel.position.y);
            ctx.rotate(wheel.angle);
            ctx.fillStyle = '#111';
            ctx.beginPath();
            ctx.arc(0, 0, 22, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#BDC3C7';
            ctx.beginPath();
            ctx.arc(0, 0, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#111';
            ctx.lineWidth = 3;
            for(let i=0; i<5; i++) {
                ctx.beginPath();
                ctx.moveTo(0,0);
                ctx.lineTo(Math.cos(i*Math.PI*2/5)*12, Math.sin(i*Math.PI*2/5)*12);
                ctx.stroke();
            }
            ctx.restore();
        });
    }
    ctx.restore();

    requestAnimationFrame(gameLoop);
}

// --- UI Логика ---
function startGame() {
    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('controls').classList.remove('hidden');
    
    coins = parseInt(localStorage.getItem('hcr_coins')) || 0;
    fuel = 100; distance = 0; isGameOver = false;
    
    initPhysics();
    createCar();
    
    if (!gameInterval) gameInterval = requestAnimationFrame(gameLoop);
}

function endGame() {
    isGameOver = true;
    document.getElementById('controls').classList.add('hidden');
    document.getElementById('game-over').classList.remove('hidden');
    document.getElementById('end-dist').innerText = distance;
    document.getElementById('end-coins').innerText = coins;
    
    localStorage.setItem('hcr_coins', coins);
    document.getElementById('menu-coins').innerText = coins;
}

document.getElementById('btn-play').onclick = startGame;
document.getElementById('btn-restart').onclick = () => {
    document.getElementById('game-over').classList.add('hidden');
    document.getElementById('main-menu').classList.remove('hidden');
    document.getElementById('menu-coins').innerText = localStorage.getItem('hcr_coins') || 0;
};

document.getElementById('menu-coins').innerText = localStorage.getItem('hcr_coins') || 0;