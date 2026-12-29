window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  var renderer, scene, camera;
  var canvas;
  var mode = 'start'; // 'start' | 'playing' | 'pause' | 'gameover'
  var difficulty = 'normal';
  var sensitivity = 1.0;

  // Player state (spawns on Sảnh Nhà A2 facing East-South-East across the real NEU campus)
  var player = {
    x: -64,
    y: 1.6,
    z: -33,
    vy: 0,
    yaw: -2.15,
    pitch: -0.04,
    grounded: true,
    hp: 100,
    armor: 50,
    stamina: 100,
    grenades: 3,
    medkits: 2,
    meleeCd: 0,
    damageFlash: 0,
    shakeTime: 0,
    shakeAmp: 0
  };

  // Input state
  var keys = {};
  var mouseDownLeft = false;
  var mouseDownRight = false;
  var mouseJustPressed = false;
  var swayX = 0;
  var swayY = 0;
  var pointerLocked = false;

  // Wave & stats state
  var stats = {
    wave: 1,
    waveTitle: '',
    waveTotal: 55,
    waveToSpawn: 55,
    waveKilled: 0,
    maxAlive: 55,
    spawnRate: 5.5,
    spawnAccum: 0,
    waveRestTimer: 0,
    guaranteedQueue: [],
    waveWeights: null,
    kills: 0,
    headshots: 0,
    score: 0,
    money: 100,
    shotsFired: 0,
    shotsHit: 0
  };

  var lastTime = 0;
  var elapsed = 0;

  function createWeaponEnvMap() {
    function makeFace(topColor, midColor, botColor) {
      var c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      var ctx = c.getContext('2d');
      var grad = ctx.createLinearGradient(0, 0, 0, 64);
      grad.addColorStop(0.0, topColor);
      grad.addColorStop(0.5, midColor);
      grad.addColorStop(1.0, botColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      // Soft studio specular highlight strip
      ctx.fillStyle = 'rgba(255,244,220,0.32)';
      ctx.fillRect(8, 12, 48, 8);
      return c;
    }
    var tex = new THREE.CubeTexture([
      makeFace('#3e5578', '#8c6352', '#332824'),
      makeFace('#354b6e', '#7a5954', '#2c2526'),
      makeFace('#5e7fa8', '#a0b8d8', '#7892b5'),
      makeFace('#3a2e28', '#2a221f', '#1c1816'),
      makeFace('#445e84', '#a66b4c', '#2e2420'),
      makeFace('#394f70', '#88655e', '#2a2324')
    ]);
    tex.needsUpdate = true;
    return tex;
  }

  function init() {
    canvas = document.getElementById('game-canvas');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(ns.CONFIG.DEFAULT_FOV, window.innerWidth / window.innerHeight, 0.08, 360);
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    // Dedicated warm/cool lighting rig attached to camera so PBR FBX guns always look sharp & metallic
    var vmKeyLight = new THREE.PointLight(0xfff2dc, 1.45, 4.5);
    vmKeyLight.position.set(0.45, 0.55, 0.35);
    camera.add(vmKeyLight);
    var vmRimLight = new THREE.PointLight(0x9cc6ff, 0.9, 4.5);
    vmRimLight.position.set(-0.55, 0.2, -0.45);
    camera.add(vmRimLight);

    var weaponEnvMap = createWeaponEnvMap();

    ns.MapNEU.build(scene);
    ns.Effects.init(scene);
    ns.Weapons.init(scene, camera, weaponEnvMap);
    ns.HUD.init();

    ns.Zombies.init(scene, {
      onPlayerHit: handlePlayerHit,
      onZombieDeath: handleZombieDeath,
      onScreamerPulse: handleScreamerPulse
    });

    bindUI();
    bindInput();
    window.addEventListener('resize', onResize);

    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function bindUI() {
    var diffBtns = document.querySelectorAll('.diff-btn');
    for (var i = 0; i < diffBtns.length; i++) {
      diffBtns[i].addEventListener('click', function () {
        for (var j = 0; j < diffBtns.length; j++) diffBtns[j].classList.remove('active');
        this.classList.add('active');
        difficulty = this.getAttribute('data-diff');
      });
    }

    document.getElementById('start-btn').addEventListener('click', function () {
      ns.Audio.init();
      startNewGame();
    });

    document.getElementById('resume-btn').addEventListener('click', function () {
      resumeGame();
    });

    document.getElementById('restart-btn').addEventListener('click', function () {
      startNewGame();
    });

    document.getElementById('retry-btn').addEventListener('click', function () {
      startNewGame();
    });

    var sensSlider = document.getElementById('sens-slider');
    var sensVal = document.getElementById('sens-val');
    sensSlider.addEventListener('input', function () {
      sensitivity = parseFloat(this.value);
      sensVal.textContent = sensitivity.toFixed(1);
    });

    var volSlider = document.getElementById('vol-slider');
    var volVal = document.getElementById('vol-val');
    volSlider.addEventListener('input', function () {
      var v = parseFloat(this.value);
      ns.Audio.setVolume(v);
      volVal.textContent = Math.round(v * 100) + '%';
    });
  }

  function bindInput() {
    document.addEventListener('pointerlockchange', function () {
      pointerLocked = (document.pointerLockElement === canvas);
      if (!pointerLocked && mode === 'playing') {
        mode = 'pause';
        mouseDownLeft = false;
        mouseDownRight = false;
        ns.HUD.setScreen('pause');
      }
    });

    document.addEventListener('mousemove', function (e) {
      if (mode !== 'playing' || !pointerLocked) return;
      var w = ns.Weapons.getActiveWeapon();
      var adsMult = (mouseDownRight && w.scoped) ? 0.35 : (mouseDownRight ? 0.65 : 1.0);
      var s = 0.0022 * sensitivity * adsMult;
      player.yaw -= e.movementX * s;
      player.pitch -= e.movementY * s;
      player.pitch = Math.max(-1.38, Math.min(1.38, player.pitch));

      swayX = Math.max(-0.04, Math.min(0.04, swayX - e.movementX * 0.00025));
      swayY = Math.max(-0.03, Math.min(0.03, swayY + e.movementY * 0.00025));
    });

    document.addEventListener('mousedown', function (e) {
      if (mode !== 'playing') return;
      if (!pointerLocked) {
        canvas.requestPointerLock();
        return;
      }
      if (e.button === 0) {
        mouseDownLeft = true;
        mouseJustPressed = true;
      } else if (e.button === 2) {
        mouseDownRight = true;
      }
    });

    document.addEventListener('mouseup', function (e) {
      if (e.button === 0) mouseDownLeft = false;
      if (e.button === 2) mouseDownRight = false;
    });

    document.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    document.addEventListener('wheel', function (e) {
      if (mode !== 'playing') return;
      var dir = e.deltaY > 0 ? 1 : -1;
      var next = (ns.Weapons.activeIndex + dir + ns.WEAPONS.length) % ns.WEAPONS.length;
      ns.Weapons.selectWeapon(next);
    }, { passive: true });

    window.addEventListener('keydown', function (e) {
      keys[e.code] = true;
      if (mode !== 'playing') return;

      if (e.code === 'KeyR') ns.Weapons.startReload();
      else if (e.code === 'KeyG') tryThrowGrenade();
      else if (e.code === 'KeyF') tryMeleeShove();
      else if (e.code === 'KeyQ') tryUseMedkit();
      else if (e.code === 'KeyE') tryInteract();
      else if (e.code.indexOf('Digit') === 0) {
        var idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
        if (idx >= 0 && idx < ns.WEAPONS.length) {
          ns.Weapons.selectWeapon(idx);
        }
      }
    });

    window.addEventListener('keyup', function (e) {
      keys[e.code] = false;
    });
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function startNewGame() {
    player.x = -64;
    player.y = 1.6;
    player.z = -33;
    player.vy = 0;
    player.yaw = -2.15;
    player.pitch = -0.04;
    player.grounded = true;
    player.hp = ns.CONFIG.MAX_HP;
    player.armor = 50;
    player.stamina = ns.CONFIG.MAX_STAMINA;
    player.grenades = ns.CONFIG.START_GRENADES;
    player.medkits = ns.CONFIG.START_MEDKITS;
    player.meleeCd = 0;
    player.damageFlash = 0;
    player.shakeTime = 0;

    stats.wave = 1;
    stats.kills = 0;
    stats.headshots = 0;
    stats.score = 0;
    stats.money = 100;
    stats.shotsFired = 0;
    stats.shotsHit = 0;
    stats.waveRestTimer = 0;

    ns.Weapons.reset();
    ns.Zombies.reset();
    ns.MapNEU.respawnBarrels();
    for (var i = 0; i < ns.MapNEU.ammoCrates.length; i++) {
      ns.MapNEU.ammoCrates[i].cooldown = 0;
    }

    startWave(1);
    mode = 'playing';
    ns.HUD.setScreen('playing');
    if (canvas.requestPointerLock) {
      canvas.requestPointerLock();
    }
  }

  function resumeGame() {
    mode = 'playing';
    ns.HUD.setScreen('playing');
    if (canvas.requestPointerLock) {
      canvas.requestPointerLock();
    }
  }

  function startWave(waveNum) {
    var cfg = ns.getWaveConfig(waveNum, difficulty);
    stats.wave = waveNum;
    stats.waveTitle = cfg.title;
    stats.waveTotal = cfg.total;
    stats.waveToSpawn = cfg.total;
    stats.waveKilled = 0;
    stats.maxAlive = cfg.maxAlive;
    stats.spawnRate = cfg.spawnRate;
    stats.spawnAccum = 2.0; // instant opening surge
    stats.waveWeights = cfg.weights;
    stats.guaranteedQueue = [];

    var gKeys = Object.keys(cfg.guaranteed);
    for (var i = 0; i < gKeys.length; i++) {
      var gk = gKeys[i];
      for (var c = 0; c < cfg.guaranteed[gk]; c++) {
        stats.guaranteedQueue.push(gk);
      }
    }

    if (waveNum > 1 && waveNum % 2 === 1) {
      ns.MapNEU.respawnBarrels();
    }

    ns.Audio.playWaveSiren();
    ns.HUD.showBanner('ĐỢT ' + waveNum + ' — ' + cfg.title, 3.6);
  }

  function pickZombieType() {
    if (stats.guaranteedQueue.length > 0 && Math.random() < 0.14) {
      return stats.guaranteedQueue.shift();
    }
    var w = stats.waveWeights;
    var r = Math.random();
    var acc = 0;
    var types = ['screamer', 'bull', 'boomer', 'sprinter', 'runner'];
    for (var i = 0; i < types.length; i++) {
      acc += (w[types[i]] || 0);
      if (r <= acc) return types[i];
    }
    return 'runner';
  }

  function spawnOneZombie(forcedType) {
    var pts = ns.MapNEU.spawnPoints;
    // Proximity-weighted WWZ spawning: prefer campus entries 28m..95m from the player
    var candidates = [];
    for (var i = 0; i < pts.length; i++) {
      var d = Math.hypot(pts[i].x - player.x, pts[i].z - player.z);
      if (d >= 26 && d <= 96) {
        candidates.push(pts[i]);
      }
    }
    if (candidates.length === 0) {
      var sorted = pts.slice().sort(function (a, b) {
        var da = Math.abs(Math.hypot(a.x - player.x, a.z - player.z) - 42);
        var db = Math.abs(Math.hypot(b.x - player.x, b.z - player.z) - 42);
        return da - db;
      });
      candidates = sorted.slice(0, 4);
    }
    var sp = candidates[Math.floor(Math.random() * candidates.length)];
    var jitterX = (Math.random() - 0.5) * 9.0;
    var jitterZ = (Math.random() - 0.5) * 6.0;
    var typeId = forcedType || pickZombieType();
    ns.Zombies.spawn(typeId, sp.x + jitterX, sp.z + jitterZ, difficulty);
  }

  function triggerExplosion(pos, radius, damage, colorHex) {
    ns.Audio.playExplosion(radius / 7.5);
    ns.Effects.spawnExplosionFX(pos, radius, colorHex || 0xff6e1f);
    var kills = ns.Zombies.applyExplosion(pos, radius, damage);

    // Camera shake scaled by distance
    var distP = Math.hypot(player.x - pos.x, player.z - pos.z);
    if (distP < 36) {
      player.shakeTime = 0.35;
      player.shakeAmp = Math.max(player.shakeAmp, (1 - distP / 36) * 0.28);
    }

    // Chain-detonate nearby explosive barrels!
    for (var i = 0; i < ns.MapNEU.barrels.length; i++) {
      var b = ns.MapNEU.barrels[i];
      if (b.exploded) continue;
      if (Math.hypot(b.x - pos.x, b.z - pos.z) <= radius * 0.9) {
        detonateBarrel(b);
      }
    }

    if (kills >= 4) {
      ns.HUD.pushKillfeed('💥 NỔ LIÊN HOÀN x' + kills, false);
    }
  }

  function detonateBarrel(barrel) {
    if (barrel.exploded) return;
    barrel.exploded = true;
    barrel.mesh.visible = false;
    var pos = new THREE.Vector3(barrel.x, barrel.y, barrel.z);
    triggerExplosion(pos, ns.CONFIG.BARREL_BLAST_RADIUS, ns.CONFIG.BARREL_DAMAGE, 0xff5a1f);
  }

  function handleZombieDeath(z, isHeadshot) {
    stats.kills++;
    stats.waveKilled++;
    if (isHeadshot) stats.headshots++;
    stats.score += z.score + (isHeadshot ? 10 : 0);
    stats.money += z.money;

    if (z.type === 'boomer') {
      var pos = new THREE.Vector3(z.x, z.y + 1.0, z.z);
      ns.Audio.playExplosion(0.85);
      ns.Effects.spawnExplosionFX(pos, ns.CONFIG.BOOMER_BLAST_RADIUS, 0x6dff4f);
      ns.Zombies.applyExplosion(pos, ns.CONFIG.BOOMER_BLAST_RADIUS, ns.CONFIG.BOOMER_DAMAGE_ZOMBIE);
      var dp = Math.hypot(player.x - z.x, player.z - z.z);
      if (dp < 4.8) {
        applyDamageToPlayer(ns.CONFIG.BOOMER_DAMAGE_PLAYER);
      }
      ns.HUD.pushKillfeed('☠ CẢM TỬ PHÁT NỔ!', false);
    } else if (z.type === 'bull') {
      ns.HUD.pushKillfeed('★ HẠ TRÂU HÚC (+100)', isHeadshot);
    } else if (z.type === 'screamer') {
      ns.HUD.pushKillfeed('★ HẠ KẺ HÉT (+80)', isHeadshot);
    } else if (isHeadshot) {
      ns.HUD.pushKillfeed('HEADSHOT', true);
    }
  }

  function handleScreamerPulse(z) {
    ns.Audio.playScreamerShriek();
    ns.Effects.spawnRing(new THREE.Vector3(z.x, z.y + 1.1, z.z), 0xd578ff, 18, 0.85);
    ns.HUD.pushKillfeed('⚠ KẺ HÉT GỌI BẦY!', false);
    // Summon 6 extra runners nearby!
    for (var i = 0; i < 6; i++) {
      if (ns.Zombies.activeCount < ns.CONFIG.MAX_ACTIVE_ZOMBIES) {
        spawnOneZombie('runner');
        stats.waveTotal++;
      }
    }
  }

  function applyDamageToPlayer(rawDmg) {
    if (mode !== 'playing') return;
    var dmg = rawDmg;
    if (player.armor > 0) {
      var absorb = Math.min(player.armor, dmg * 0.65);
      player.armor -= absorb;
      dmg -= absorb;
    }
    player.hp -= dmg;
    player.damageFlash = Math.min(0.85, player.damageFlash + 0.45);
    player.shakeTime = Math.max(player.shakeTime, 0.18);
    player.shakeAmp = Math.max(player.shakeAmp, 0.12);
    ns.Audio.playPlayerHurt();

    if (player.hp <= 0) {
      player.hp = 0;
      mode = 'gameover';
      if (document.pointerLockElement) document.exitPointerLock();
      ns.HUD.setGameOverStats({
        wave: stats.wave,
        kills: stats.kills,
        headshots: stats.headshots,
        shotsFired: stats.shotsFired,
        shotsHit: stats.shotsHit,
        score: stats.score
      });
      ns.HUD.setScreen('gameover');
    }
  }

  function handlePlayerHit(z) {
    applyDamageToPlayer(z.dmg);
  }

  function tryThrowGrenade() {
    if (player.grenades <= 0) return;
    player.grenades--;
    ns.Weapons.throwFragGrenade(camera);
  }

  function tryMeleeShove() {
    if (player.meleeCd > 0) return;
    player.meleeCd = ns.CONFIG.MELEE_COOLDOWN;
    ns.Audio.playMelee();
    player.shakeTime = 0.1;
    player.shakeAmp = 0.05;

    var fx = -Math.sin(player.yaw);
    var fz = -Math.cos(player.yaw);
    var list = ns.Zombies.queryRadius(player.x, player.z, ns.CONFIG.MELEE_RANGE);
    var hitAny = false;
    for (var i = 0; i < list.length; i++) {
      var z = list[i];
      var dx = z.x - player.x;
      var dz = z.z - player.z;
      var len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      var dot = (dx / len) * fx + (dz / len) * fz;
      if (dot > 0.25) {
        ns.Zombies.damageZombie(z, ns.CONFIG.MELEE_DAMAGE, false, dx / len, dz / len, ns.CONFIG.MELEE_KNOCKBACK);
        hitAny = true;
      }
    }
    if (hitAny) {
      ns.HUD.triggerHitmarker(false);
    }
  }

  function tryUseMedkit() {
    if (player.medkits <= 0) return;
    if (player.hp >= ns.CONFIG.MAX_HP && player.armor >= ns.CONFIG.MAX_ARMOR) return;
    player.medkits--;
    player.hp = Math.min(ns.CONFIG.MAX_HP, player.hp + ns.CONFIG.MEDKIT_HEAL);
    player.armor = Math.min(ns.CONFIG.MAX_ARMOR, player.armor + ns.CONFIG.MEDKIT_ARMOR);
    ns.Audio.playPickup();
    ns.HUD.showBanner('+ HỒI MÁU & GIÁP!', 1.4);
  }

  function getNearestInteractable() {
    for (var i = 0; i < ns.MapNEU.ammoCrates.length; i++) {
      var c = ns.MapNEU.ammoCrates[i];
      if (Math.hypot(player.x - c.x, player.z - c.z) < 3.4 && Math.abs(player.y - c.y) < 1.8) {
        return { kind: 'ammo', obj: c };
      }
    }
    for (var j = 0; j < ns.MapNEU.medStations.length; j++) {
      var ms = ns.MapNEU.medStations[j];
      if (Math.hypot(player.x - ms.x, player.z - ms.z) < 3.4 && Math.abs(player.y - ms.y) < 1.8) {
        return { kind: 'med', obj: ms };
      }
    }
    return null;
  }

  function tryInteract() {
    var inter = getNearestInteractable();
    if (!inter) return;
    if (inter.kind === 'ammo') {
      if (inter.obj.cooldown > 0) return;
      ns.Weapons.refillAll();
      player.grenades = Math.min(ns.CONFIG.MAX_GRENADES, player.grenades + 2);
      inter.obj.cooldown = ns.CONFIG.AMMO_CRATE_COOLDOWN;
      ns.Audio.playPickup();
      ns.HUD.showBanner('ĐÃ NẠP ĐẦY 8 SÚNG & LỰU ĐẠN!', 1.6);
    } else if (inter.kind === 'med') {
      var freeBetweenWaves = stats.waveRestTimer > 0;
      if (!freeBetweenWaves && stats.money < ns.CONFIG.MED_STATION_COST) {
        ns.HUD.showBanner('KHÔNG ĐỦ TIỀN ($' + ns.CONFIG.MED_STATION_COST + ')', 1.2);
        return;
      }
      if (!freeBetweenWaves) stats.money -= ns.CONFIG.MED_STATION_COST;
      player.hp = ns.CONFIG.MAX_HP;
      player.armor = ns.CONFIG.MAX_ARMOR;
      player.medkits = Math.min(ns.CONFIG.MAX_MEDKITS, player.medkits + 1);
      ns.Audio.playPickup();
      ns.HUD.showBanner('ĐÃ HỒI ĐẦY MÁU, GIÁP & MEDKIT!', 1.6);
    }
  }

  function updatePlayer(dt) {
    if (player.meleeCd > 0) player.meleeCd -= dt;
    if (player.damageFlash > 0) player.damageFlash = Math.max(0, player.damageFlash - dt * 1.9);
    if (player.shakeTime > 0) {
      player.shakeTime -= dt;
      if (player.shakeTime <= 0) player.shakeAmp = 0;
    }

    var fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    var strafe = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    var isMoving = (fwd !== 0 || strafe !== 0);
    var isAds = mouseDownRight;
    var sprinting = keys.ShiftLeft && fwd > 0 && !isAds && player.stamina > 5;

    if (sprinting && isMoving) {
      player.stamina = Math.max(0, player.stamina - dt * 24);
    } else {
      player.stamina = Math.min(ns.CONFIG.MAX_STAMINA, player.stamina + dt * 18);
    }

    var speed = isAds
      ? ns.CONFIG.PLAYER_ADS_SPEED
      : (sprinting ? ns.CONFIG.PLAYER_SPRINT_SPEED : ns.CONFIG.PLAYER_WALK_SPEED);

    var sinY = Math.sin(player.yaw);
    var cosY = Math.cos(player.yaw);
    var mx = (-sinY * fwd + cosY * strafe);
    var mz = (-cosY * fwd - sinY * strafe);
    var mLen = Math.hypot(mx, mz);
    if (mLen > 0) {
      mx = (mx / mLen) * speed;
      mz = (mz / mLen) * speed;
    }

    player.x += mx * dt;
    player.z += mz * dt;

    var col = ns.MapNEU.resolveCircleCollision(player.x, player.z, ns.CONFIG.PLAYER_RADIUS, player.y, false);
    player.x = col.x;
    player.z = col.z;

    // Jump & gravity
    if (keys.Space && player.grounded) {
      player.vy = ns.CONFIG.PLAYER_JUMP_SPEED;
      player.grounded = false;
    }
    player.vy -= ns.CONFIG.GRAVITY * dt;
    player.y += player.vy * dt;

    var floorY = ns.MapNEU.getFloorHeight(player.x, player.z, player.y + 0.5);
    if (player.y <= floorY) {
      player.y = floorY;
      player.vy = 0;
      player.grounded = true;
    } else if (player.grounded && player.y - floorY < 0.7 && player.vy <= 0) {
      // Smoothly stick down stairs/ramps
      player.y = floorY;
    }

    // Smooth camera FOV for ADS / Sprint
    var w = ns.Weapons.getActiveWeapon();
    var targetFov = isAds ? w.adsFov : (sprinting ? ns.CONFIG.DEFAULT_FOV + 5 : ns.CONFIG.DEFAULT_FOV);
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
    camera.updateProjectionMatrix();

    // Camera position with headbob & screen shake
    var bob = (isMoving && player.grounded) ? Math.sin(elapsed * (sprinting ? 14 : 9)) * (sprinting ? 0.065 : 0.038) : 0;
    var sx = player.shakeTime > 0 ? (Math.random() - 0.5) * 2 * player.shakeAmp : 0;
    var sy = player.shakeTime > 0 ? (Math.random() - 0.5) * 2 * player.shakeAmp : 0;
    camera.position.set(player.x + sx, player.y + ns.CONFIG.PLAYER_EYE_HEIGHT + bob + sy, player.z);
    camera.rotation.y = player.yaw;
    camera.rotation.x = Math.max(-1.45, Math.min(1.45, player.pitch + ns.Weapons.recoilPitch));

    // Weapon firing
    var wantsFire = w.auto ? mouseDownLeft : mouseJustPressed;
    mouseJustPressed = false;
    if (wantsFire) {
      var fired = ns.Weapons.tryFire(camera, isAds, isMoving, {
        onHit: function (isHeadshot) {
          stats.shotsHit++;
          ns.HUD.triggerHitmarker(isHeadshot);
        },
        onBarrelExplode: detonateBarrel
      });
      if (fired) {
        stats.shotsFired++;
      }
    }

    swayX *= Math.exp(-10 * dt);
    swayY *= Math.exp(-10 * dt);
    ns.Weapons.update(dt, elapsed, isAds, isMoving && player.grounded ? (sprinting ? 1.4 : 0.8) : 0, swayX, swayY, triggerExplosion);

    return { isAds: isAds, isMoving: isMoving };
  }

  function updateWaveDirector(dt) {
    var remaining = stats.waveToSpawn + ns.Zombies.activeCount;
    if (remaining <= 0 && stats.waveRestTimer <= 0) {
      stats.waveRestTimer = 8.0;
      stats.money += 150 + stats.wave * 50;
      player.grenades = Math.min(ns.CONFIG.MAX_GRENADES, player.grenades + 1);
      ns.HUD.showBanner('HOÀN THÀNH ĐỢT ' + stats.wave + '! +$' + (150 + stats.wave * 50) + ' (Nghỉ 8s)', 4.0);
    }

    if (stats.waveRestTimer > 0) {
      stats.waveRestTimer -= dt;
      if (stats.waveRestTimer <= 0) {
        startWave(stats.wave + 1);
      }
      return;
    }

    if (stats.waveToSpawn > 0 && ns.Zombies.activeCount < stats.maxAlive) {
      stats.spawnAccum += stats.spawnRate * dt;
      while (stats.spawnAccum >= 1 && stats.waveToSpawn > 0 && ns.Zombies.activeCount < stats.maxAlive) {
        stats.spawnAccum -= 1;
        stats.waveToSpawn--;
        spawnOneZombie();
      }
    }

    // Ambient distant groan
    if (ns.Zombies.activeCount > 15 && Math.random() < dt * 0.22) {
      ns.Audio.playZombieGroan();
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    ns.MapNEU.update(dt, elapsed);

    if (mode === 'start') {
      // Showcase sweeping cinematic camera across Nhà A2 -> A3 -> Trần Đại Nghĩa -> Khu KTX
      var sweep = Math.sin(elapsed * 0.14);
      var camX = sweep * 78;
      var camZ = 42 + Math.cos(elapsed * 0.14) * 18;
      camera.fov = 62;
      camera.updateProjectionMatrix();
      camera.position.set(camX, 34 + Math.sin(elapsed * 0.25) * 4, camZ);
      camera.lookAt(sweep * 22, 6, -24);
      ns.Weapons.viewGroup.visible = false;
      renderer.render(scene, camera);
      return;
    }

    if (mode === 'playing') {
      var pState = updatePlayer(dt);
      updateWaveDirector(dt);
      ns.Zombies.update(dt, elapsed, player);
      ns.Effects.update(dt);

      var inter = getNearestInteractable();
      var interactText = '';
      if (inter) {
        if (inter.kind === 'ammo') {
          interactText = inter.obj.cooldown > 0
            ? 'Hòm đạn đang hồi (' + Math.ceil(inter.obj.cooldown) + 's)'
            : '[E] Nạp đầy 8 súng & +2 Lựu đạn (Miễn phí)';
        } else if (inter.kind === 'med') {
          interactText = stats.waveRestTimer > 0
            ? '[E] Hồi đầy Máu, Giáp & +1 Medkit (Miễn phí)'
            : '[E] Hồi đầy Máu, Giáp & +1 Medkit ($' + ns.CONFIG.MED_STATION_COST + ')';
        }
      }

      ns.HUD.update(dt, {
        px: player.x,
        pz: player.z,
        yaw: player.yaw,
        hp: player.hp,
        armor: player.armor,
        stamina: player.stamina,
        grenades: player.grenades,
        medkits: player.medkits,
        meleeCd: player.meleeCd,
        damageFlash: player.damageFlash,
        isAds: pState.isAds,
        isMoving: pState.isMoving,
        interactText: interactText,
        wave: stats.wave,
        waveTitle: stats.waveTitle,
        waveTotal: stats.waveTotal,
        waveRemaining: stats.waveToSpawn + ns.Zombies.activeCount,
        kills: stats.kills,
        money: stats.money
      });
    }

    renderer.render(scene, camera);
  }

  window.addEventListener('DOMContentLoaded', init);
})(window.NEU_WWZ);
