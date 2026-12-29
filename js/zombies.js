window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  var POOL = 280;
  var CELL_SIZE = 3.5;

  // Varied student / Hanoi civilian clothing palettes for realistic WWZ campus crowd
  var RUNNER_SHIRTS = [0x3b5998, 0x8a9aa8, 0x5c6e58, 0x7c4f4f, 0x3f4752, 0xb8b2a6, 0x2f5f6f, 0x6b5c4d];
  var RUNNER_SKINS = [0x6e7d63, 0x7d8a6e, 0x5f6b58, 0x848f74];

  ns.Zombies = {
    pool: [],
    activeCount: 0,
    _grid: null,
    _meshes: null,
    _dummy: null,
    _color: null,
    _scene: null,
    _onPlayerHit: null,
    _onZombieDeath: null,
    _onScreamerPulse: null,

    init: function (scene, callbacks) {
      this._scene = scene;
      this._onPlayerHit = callbacks.onPlayerHit;
      this._onZombieDeath = callbacks.onZombieDeath;
      this._onScreamerPulse = callbacks.onScreamerPulse;
      this._dummy = new THREE.Object3D();
      this._color = new THREE.Color();
      this._grid = new Map();
      this.pool = [];
      this.activeCount = 0;

      // 7 InstancedMeshes total = massive 280-zombie WWZ swarm in just 7 draw calls!
      var mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      var eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

      var headGeom = new THREE.BoxGeometry(0.38, 0.40, 0.38);
      var torsoGeom = new THREE.BoxGeometry(0.56, 0.68, 0.30);
      var armGeom = new THREE.BoxGeometry(0.18, 0.64, 0.18);
      armGeom.translate(0, -0.22, 0);
      var legGeom = new THREE.BoxGeometry(0.22, 0.72, 0.22);
      legGeom.translate(0, -0.34, 0);
      var eyeGeom = new THREE.BoxGeometry(0.28, 0.08, 0.08);

      this._meshes = {
        head: new THREE.InstancedMesh(headGeom, mat, POOL),
        torso: new THREE.InstancedMesh(torsoGeom, mat, POOL),
        armL: new THREE.InstancedMesh(armGeom, mat, POOL),
        armR: new THREE.InstancedMesh(armGeom, mat, POOL),
        legL: new THREE.InstancedMesh(legGeom, mat, POOL),
        legR: new THREE.InstancedMesh(legGeom, mat, POOL),
        eyes: new THREE.InstancedMesh(eyeGeom, eyeMat, POOL)
      };

      var keys = Object.keys(this._meshes);
      for (var k = 0; k < keys.length; k++) {
        var im = this._meshes[keys[k]];
        im.frustumCulled = false;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(im);
      }

      for (var i = 0; i < POOL; i++) {
        this.pool.push({
          idx: i,
          alive: false,
          dying: false,
          deathTimer: 0,
          type: 'runner',
          x: 0, y: -100, z: 0,
          vx: 0, vz: 0,
          yaw: 0,
          hp: 0, maxHp: 1,
          speed: 6,
          baseSpeed: 6,
          scale: 1,
          radius: 0.45,
          dmg: 10,
          score: 15,
          money: 12,
          attackRange: 1.9,
          attackCd: 0,
          attackCooldownBase: 1.0,
          phase: Math.random() * Math.PI * 2,
          staggerTimer: 0,
          hitFlash: 0,
          screamTimer: 7.0,
          chargeTimer: 0,
          climbBoost: 0,
          buffTimer: 0,
          shirtColor: 0x3b5998,
          skinColor: 0x6e7d63,
          eyeColor: 0xffd050
        });
        this._hideInstance(i);
      }
      this._flushAllMatrices();
      this._flushAllColors();
    },

    _hideInstance: function (i) {
      this._dummy.position.set(0, -120, 0);
      this._dummy.scale.set(0, 0, 0);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.updateMatrix();
      this._meshes.head.setMatrixAt(i, this._dummy.matrix);
      this._meshes.torso.setMatrixAt(i, this._dummy.matrix);
      this._meshes.armL.setMatrixAt(i, this._dummy.matrix);
      this._meshes.armR.setMatrixAt(i, this._dummy.matrix);
      this._meshes.legL.setMatrixAt(i, this._dummy.matrix);
      this._meshes.legR.setMatrixAt(i, this._dummy.matrix);
      this._meshes.eyes.setMatrixAt(i, this._dummy.matrix);
    },

    _flushAllMatrices: function () {
      var keys = Object.keys(this._meshes);
      for (var k = 0; k < keys.length; k++) {
        this._meshes[keys[k]].instanceMatrix.needsUpdate = true;
      }
    },

    _flushAllColors: function () {
      var keys = Object.keys(this._meshes);
      for (var k = 0; k < keys.length; k++) {
        if (this._meshes[keys[k]].instanceColor) {
          this._meshes[keys[k]].instanceColor.needsUpdate = true;
        }
      }
    },

    reset: function () {
      this.activeCount = 0;
      for (var i = 0; i < POOL; i++) {
        var z = this.pool[i];
        z.alive = false;
        z.dying = false;
        z.deathTimer = 0;
        this._hideInstance(i);
      }
      this._flushAllMatrices();
    },

    spawn: function (typeId, x, zPos, diffId) {
      var slot = null;
      for (var i = 0; i < POOL; i++) {
        if (!this.pool[i].alive && !this.pool[i].dying) {
          slot = this.pool[i];
          break;
        }
      }
      if (!slot) return null;

      var t = ns.ZOMBIE_TYPES[typeId] || ns.ZOMBIE_TYPES.runner;
      var diff = ns.CONFIG.DIFFICULTIES[diffId] || ns.CONFIG.DIFFICULTIES.normal;

      slot.alive = true;
      slot.dying = false;
      slot.deathTimer = 0;
      slot.type = t.id;
      slot.x = x;
      slot.z = zPos;
      slot.y = ns.MapNEU.getFloorHeight(x, zPos);
      slot.vx = 0;
      slot.vz = 0;
      slot.yaw = Math.PI;
      slot.maxHp = Math.round(t.hp * diff.hpMult);
      slot.hp = slot.maxHp;
      slot.baseSpeed = (t.speedMin + Math.random() * (t.speedMax - t.speedMin)) * diff.speedMult;
      slot.speed = slot.baseSpeed;
      slot.scale = t.scale * (0.94 + Math.random() * 0.12);
      slot.radius = t.radius;
      slot.dmg = Math.round(t.dmg * diff.dmgMult);
      slot.score = t.score;
      slot.money = t.money;
      slot.attackRange = t.attackRange;
      slot.attackCd = 0.25;
      slot.attackCooldownBase = t.attackCooldown;
      slot.phase = Math.random() * Math.PI * 2;
      slot.staggerTimer = 0;
      slot.hitFlash = 0;
      slot.screamTimer = 4.0 + Math.random() * 3.0;
      slot.chargeTimer = 0;
      slot.climbBoost = 0;
      slot.buffTimer = 0;

      if (t.id === 'runner') {
        slot.shirtColor = RUNNER_SHIRTS[Math.floor(Math.random() * RUNNER_SHIRTS.length)];
        slot.skinColor = RUNNER_SKINS[Math.floor(Math.random() * RUNNER_SKINS.length)];
      } else if (t.id === 'sprinter') {
        slot.shirtColor = 0xa82424;
        slot.skinColor = 0x99706b;
      } else if (t.id === 'bull') {
        slot.shirtColor = 0x1d232b;
        slot.skinColor = 0x454f59;
      } else if (t.id === 'boomer') {
        slot.shirtColor = 0x44bd32;
        slot.skinColor = 0x7bed66;
      } else if (t.id === 'screamer') {
        slot.shirtColor = 0x6f3e9e;
        slot.skinColor = 0xcdb6e3;
      }
      slot.eyeColor = t.eyeColor;

      this._applyColors(slot);
      this.activeCount++;
      return slot;
    },

    _applyColors: function (z) {
      var i = z.idx;
      var flash = z.hitFlash > 0;
      var c = this._color;
      var pantsHex = z.type === 'bull' ? 0x14171c : (z.type === 'boomer' ? 0x2c6e26 : 0x2c323b);

      c.setHex(flash ? 0xffffff : z.skinColor);
      this._meshes.head.setColorAt(i, c);
      this._meshes.armL.setColorAt(i, c);
      this._meshes.armR.setColorAt(i, c);

      c.setHex(flash ? 0xffffff : z.shirtColor);
      this._meshes.torso.setColorAt(i, c);

      c.setHex(flash ? 0xffffff : pantsHex);
      this._meshes.legL.setColorAt(i, c);
      this._meshes.legR.setColorAt(i, c);

      c.setHex(z.buffTimer > 0 ? 0xe68aff : z.eyeColor);
      this._meshes.eyes.setColorAt(i, c);
    },

    _rebuildGrid: function () {
      this._grid.clear();
      for (var i = 0; i < POOL; i++) {
        var z = this.pool[i];
        if (!z.alive) continue;
        var cx = Math.floor(z.x / CELL_SIZE);
        var cz = Math.floor(z.z / CELL_SIZE);
        var key = (cx + 200) * 1000 + (cz + 200);
        var bucket = this._grid.get(key);
        if (!bucket) {
          bucket = [];
          this._grid.set(key, bucket);
        }
        bucket.push(z);
      }
    },

    queryRadius: function (x, zPos, radius) {
      var out = [];
      var rSq = radius * radius;
      var minCx = Math.floor((x - radius) / CELL_SIZE);
      var maxCx = Math.floor((x + radius) / CELL_SIZE);
      var minCz = Math.floor((zPos - radius) / CELL_SIZE);
      var maxCz = Math.floor((zPos + radius) / CELL_SIZE);

      for (var cx = minCx; cx <= maxCx; cx++) {
        for (var cz = minCz; cz <= maxCz; cz++) {
          var key = (cx + 200) * 1000 + (cz + 200);
          var bucket = this._grid.get(key);
          if (!bucket) continue;
          for (var b = 0; b < bucket.length; b++) {
            var z = bucket[b];
            var dx = z.x - x;
            var dz = z.z - zPos;
            if (dx * dx + dz * dz <= rSq) {
              out.push(z);
            }
          }
        }
      }
      return out;
    },

    damageZombie: function (z, amount, isHeadshot, knockDirX, knockDirZ, knockStrength) {
      if (!z.alive) return false;
      z.hp -= amount;
      z.hitFlash = 0.08;
      this._applyColors(z);

      if (knockStrength && knockStrength > 0) {
        var resistance = z.type === 'bull' ? 0.25 : 1.0;
        z.vx += knockDirX * knockStrength * resistance;
        z.vz += knockDirZ * knockStrength * resistance;
        z.staggerTimer = Math.max(z.staggerTimer, z.type === 'bull' ? 0.06 : 0.14);
      }

      if (z.hp <= 0) {
        z.alive = false;
        z.dying = true;
        z.deathTimer = 2.6;
        this.activeCount = Math.max(0, this.activeCount - 1);
        if (this._onZombieDeath) {
          this._onZombieDeath(z, isHeadshot);
        }
        return true;
      }
      return false;
    },

    applyExplosion: function (pos, radius, maxDamage) {
      var list = this.queryRadius(pos.x, pos.z, radius);
      var kills = 0;
      for (var i = 0; i < list.length; i++) {
        var z = list[i];
        var dx = z.x - pos.x;
        var dz = z.z - pos.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        var falloff = Math.max(0.2, 1 - dist / radius);
        var nx = dist > 0.01 ? dx / dist : 0;
        var nz = dist > 0.01 ? dz / dist : 1;
        var killed = this.damageZombie(z, maxDamage * falloff, false, nx, nz, 18 * falloff);
        if (killed) kills++;
      }
      return kills;
    },

    raycastBullet: function (origin, dir, maxDist, maxPierce) {
      var hits = [];
      for (var i = 0; i < POOL; i++) {
        var z = this.pool[i];
        if (!z.alive) continue;

        var s = z.scale;
        // 1. Head sphere check (generous for crisp FPS headshot feel!)
        var hx = z.x;
        var hy = z.y + 1.56 * s;
        var hz = z.z;
        var hr = 0.29 * s;
        var ocx = origin.x - hx;
        var ocy = origin.y - hy;
        var ocz = origin.z - hz;
        var bHead = ocx * dir.x + ocy * dir.y + ocz * dir.z;
        var cHead = ocx * ocx + ocy * ocy + ocz * ocz - hr * hr;
        var discHead = bHead * bHead - cHead;

        if (discHead >= 0) {
          var th = -bHead - Math.sqrt(discHead);
          if (th > 0 && th < maxDist) {
            hits.push({
              zombie: z,
              dist: th,
              isHeadshot: true,
              point: new THREE.Vector3(origin.x + dir.x * th, origin.y + dir.y * th, origin.z + dir.z * th)
            });
            continue;
          }
        }

        // 2. Body cylinder check (y .. y + 1.42*s)
        var rx = origin.x - z.x;
        var rz = origin.z - z.z;
        var a = dir.x * dir.x + dir.z * dir.z;
        if (a < 1e-6) continue;
        var br = z.radius * 1.1;
        var halfB = rx * dir.x + rz * dir.z;
        var cBody = rx * rx + rz * rz - br * br;
        var disc = halfB * halfB - a * cBody;
        if (disc >= 0) {
          var tb = (-halfB - Math.sqrt(disc)) / a;
          if (tb > 0 && tb < maxDist) {
            var hitY = origin.y + dir.y * tb;
            if (hitY >= z.y && hitY <= z.y + 1.46 * s) {
              hits.push({
                zombie: z,
                dist: tb,
                isHeadshot: false,
                point: new THREE.Vector3(origin.x + dir.x * tb, hitY, origin.z + dir.z * tb)
              });
            }
          }
        }
      }

      hits.sort(function (a, b) { return a.dist - b.dist; });
      if (maxPierce && hits.length > maxPierce) {
        hits.length = maxPierce;
      }
      return hits;
    },

    update: function (dt, time, playerPos) {
      this._rebuildGrid();
      var colorsDirty = false;
      var dummy = this._dummy;

      for (var i = 0; i < POOL; i++) {
        var z = this.pool[i];
        if (!z.alive && !z.dying) continue;

        if (z.dying) {
          z.deathTimer -= dt;
          if (z.deathTimer <= 0) {
            z.dying = false;
            this._hideInstance(i);
            continue;
          }
          // Fall forward / sink into ground
          var fallProg = Math.min(1, (2.6 - z.deathTimer) * 4.5);
          var sink = z.deathTimer < 0.8 ? (0.8 - z.deathTimer) * 0.9 : 0;
          var sD = z.scale;
          dummy.position.set(z.x, z.y + 0.35 * sD * (1 - fallProg) - sink, z.z);
          dummy.rotation.set(-Math.PI * 0.48 * fallProg, z.yaw, 0);
          dummy.scale.set(sD, sD, sD);
          dummy.updateMatrix();
          this._meshes.torso.setMatrixAt(i, dummy.matrix);
          dummy.position.set(z.x + Math.sin(z.yaw) * 0.55 * sD * fallProg, z.y + 0.25 * sD - sink, z.z + Math.cos(z.yaw) * 0.55 * sD * fallProg);
          dummy.updateMatrix();
          this._meshes.head.setMatrixAt(i, dummy.matrix);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          this._meshes.armL.setMatrixAt(i, dummy.matrix);
          this._meshes.armR.setMatrixAt(i, dummy.matrix);
          this._meshes.legL.setMatrixAt(i, dummy.matrix);
          this._meshes.legR.setMatrixAt(i, dummy.matrix);
          this._meshes.eyes.setMatrixAt(i, dummy.matrix);
          continue;
        }

        if (z.hitFlash > 0) {
          z.hitFlash -= dt;
          if (z.hitFlash <= 0) {
            this._applyColors(z);
            colorsDirty = true;
          }
        }
        if (z.buffTimer > 0) {
          z.buffTimer -= dt;
          z.speed = z.baseSpeed * 1.28;
          if (z.buffTimer <= 0) {
            z.speed = z.baseSpeed;
            this._applyColors(z);
            colorsDirty = true;
          }
        }

        // Direction toward player
        var toPx = playerPos.x - z.x;
        var toPz = playerPos.z - z.z;
        var distToP = Math.sqrt(toPx * toPx + toPz * toPz);
        var dirX = distToP > 0.01 ? toPx / distToP : 0;
        var dirZ = distToP > 0.01 ? toPz / distToP : 1;

        // Screamer pulse ability (buffs nearby zombies & summons extra runners!)
        if (z.type === 'screamer') {
          z.screamTimer -= dt;
          if (z.screamTimer <= 0 && distToP < 65) {
            z.screamTimer = 10.5;
            var buffed = this.queryRadius(z.x, z.z, 18);
            for (var bf = 0; bf < buffed.length; bf++) {
              buffed[bf].buffTimer = 5.0;
              buffed[bf].speed = buffed[bf].baseSpeed * 1.28;
              this._applyColors(buffed[bf]);
            }
            colorsDirty = true;
            if (this._onScreamerPulse) {
              this._onScreamerPulse(z);
            }
          }
        }

        // Bull charge burst
        var moveSpeed = z.speed;
        if (z.type === 'bull' && distToP < 18 && distToP > 4.2) {
          moveSpeed = z.speed * 1.55;
        }

        // Crowd separation + WWZ density climbing!
        var sepX = 0, sepZ = 0;
        var crowdNeighbors = 0;
        var cx = Math.floor(z.x / CELL_SIZE);
        var cz = Math.floor(z.z / CELL_SIZE);
        for (var gx = -1; gx <= 1; gx++) {
          for (var gz = -1; gz <= 1; gz++) {
            var bucket = this._grid.get((cx + gx + 200) * 1000 + (cz + gz + 200));
            if (!bucket) continue;
            for (var bi = 0; bi < bucket.length; bi++) {
              var other = bucket[bi];
              if (other === z) continue;
              var ox = z.x - other.x;
              var oz = z.z - other.z;
              var odSq = ox * ox + oz * oz;
              var minSep = z.radius + other.radius + 0.08;
              if (odSq < minSep * minSep && odSq > 0.0001) {
                var od = Math.sqrt(odSq);
                var force = (minSep - od) / minSep;
                sepX += (ox / od) * force * 6.5;
                sepZ += (oz / od) * force * 6.5;
                crowdNeighbors++;
              }
            }
          }
        }

        // If player is elevated (Sảnh A2 / Defense Platform), steer toward ramps gently OR let dense crowd climb!
        var targetFloor = ns.MapNEU.getFloorHeight(z.x, z.z, z.y + 0.9);
        if (playerPos.y > z.y + 0.8 && crowdNeighbors >= 3 && distToP < 24) {
          z.climbBoost = Math.min(1.4, z.climbBoost + dt * 1.6);
        } else {
          z.climbBoost = Math.max(0, z.climbBoost - dt * 2.5);
        }

        if (z.staggerTimer > 0) {
          z.staggerTimer -= dt;
        } else {
          // Move toward player with crowd separation
          z.x += (dirX * moveSpeed + sepX) * dt;
          z.z += (dirZ * moveSpeed + sepZ) * dt;
        }

        // Apply knockback velocity & damp
        z.x += z.vx * dt;
        z.z += z.vz * dt;
        var damp = Math.exp(-8.5 * dt);
        z.vx *= damp;
        z.vz *= damp;

        // Resolve map collisions (zombies can climb low barricades!)
        var res = ns.MapNEU.resolveCircleCollision(z.x, z.z, z.radius, z.y + z.climbBoost, true);
        z.x = res.x;
        z.z = res.z;

        // Smooth vertical floor follow + crowd pile lift
        var desiredY = Math.max(targetFloor, ns.MapNEU.getFloorHeight(z.x, z.z, z.y + 1.0));
        var boostFloor = ns.MapNEU.getClimbBoostFloor(z.x, z.z, z.y, z.climbBoost);
        if (boostFloor > desiredY) desiredY = boostFloor;
        z.y += (desiredY - z.y) * Math.min(1, dt * 10);

        // Smooth facing
        z.yaw = Math.atan2(dirX, dirZ);

        // Melee attack player
        if (z.attackCd > 0) z.attackCd -= dt;
        var dyP = Math.abs(playerPos.y - z.y);
        if (distToP <= z.attackRange && dyP < 2.1 && z.attackCd <= 0) {
          z.attackCd = z.attackCooldownBase;
          if (this._onPlayerHit) {
            this._onPlayerHit(z);
          }
        }

        // Procedural sprint animation
        var animSpeed = (z.type === 'sprinter' ? 14 : 9.5) * (z.buffTimer > 0 ? 1.25 : 1.0);
        var tAnim = time * animSpeed + z.phase;
        var swing = Math.sin(tAnim) * 0.65;
        var lean = z.type === 'sprinter' ? 0.36 : 0.22;
        var bob = Math.abs(Math.cos(tAnim)) * 0.08 * z.scale;
        var s = z.scale;
        var sinY = Math.sin(z.yaw);
        var cosY = Math.cos(z.yaw);

        // Torso
        var torsoY = z.y + 1.02 * s + bob;
        dummy.position.set(z.x, torsoY, z.z);
        dummy.rotation.set(lean, z.yaw, Math.sin(tAnim * 0.5) * 0.06);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this._meshes.torso.setMatrixAt(i, dummy.matrix);

        // Head
        dummy.position.set(z.x + sinY * 0.14 * s, torsoY + 0.56 * s, z.z + cosY * 0.14 * s);
        dummy.rotation.set(lean * 0.5, z.yaw, Math.sin(tAnim * 0.7) * 0.08);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this._meshes.head.setMatrixAt(i, dummy.matrix);

        // Glowing eyes
        dummy.position.set(z.x + sinY * 0.32 * s, torsoY + 0.60 * s, z.z + cosY * 0.32 * s);
        dummy.rotation.set(0, z.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this._meshes.eyes.setMatrixAt(i, dummy.matrix);

        // Reaching/clawing arms
        var rxOff = cosY * 0.36 * s;
        var rzOff = -sinY * 0.36 * s;
        dummy.position.set(z.x + rxOff, torsoY + 0.26 * s, z.z + rzOff);
        dummy.rotation.set(-1.35 + swing * 0.35, z.yaw, 0.1);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this._meshes.armL.setMatrixAt(i, dummy.matrix);

        dummy.position.set(z.x - rxOff, torsoY + 0.26 * s, z.z - rzOff);
        dummy.rotation.set(-1.35 - swing * 0.35, z.yaw, -0.1);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this._meshes.armR.setMatrixAt(i, dummy.matrix);

        // Striding legs
        var lxOff = cosY * 0.16 * s;
        var lzOff = -sinY * 0.16 * s;
        dummy.position.set(z.x + lxOff, z.y + 0.70 * s + bob * 0.5, z.z + lzOff);
        dummy.rotation.set(swing, z.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this._meshes.legL.setMatrixAt(i, dummy.matrix);

        dummy.position.set(z.x - lxOff, z.y + 0.70 * s + bob * 0.5, z.z - lzOff);
        dummy.rotation.set(-swing, z.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this._meshes.legR.setMatrixAt(i, dummy.matrix);
      }

      this._flushAllMatrices();
      if (colorsDirty) {
        this._flushAllColors();
      }
    }
  };
})(window.NEU_WWZ);
