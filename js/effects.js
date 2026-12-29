window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  var MAX_PARTICLES = 600;
  var MAX_TRACERS = 48;
  var MAX_RINGS = 16;

  ns.Effects = {
    _scene: null,
    _particles: [],
    _particleCursor: 0,
    _particleMesh: null,
    _dummy: null,
    _tmpColor: null,
    _tracers: [],
    _rings: [],
    _flashLight: null,
    _flashTimer: 0,

    init: function (scene) {
      this._scene = scene;
      this._dummy = new THREE.Object3D();
      this._tmpColor = new THREE.Color();
      this._particles = [];
      this._tracers = [];
      this._rings = [];

      // Pooled particles using InstancedMesh (1 draw call!)
      var pGeom = new THREE.BoxGeometry(0.16, 0.16, 0.16);
      var pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this._particleMesh = new THREE.InstancedMesh(pGeom, pMat, MAX_PARTICLES);
      this._particleMesh.frustumCulled = false;
      this._particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

      for (var i = 0; i < MAX_PARTICLES; i++) {
        this._particles.push({
          alive: false,
          x: 0, y: -100, z: 0,
          vx: 0, vy: 0, vz: 0,
          life: 0, maxLife: 1,
          scale: 1,
          gravity: 16
        });
        this._dummy.position.set(0, -100, 0);
        this._dummy.scale.set(0, 0, 0);
        this._dummy.updateMatrix();
        this._particleMesh.setMatrixAt(i, this._dummy.matrix);
        this._particleMesh.setColorAt(i, this._tmpColor.setHex(0xffffff));
      }
      this._particleMesh.instanceMatrix.needsUpdate = true;
      if (this._particleMesh.instanceColor) this._particleMesh.instanceColor.needsUpdate = true;
      scene.add(this._particleMesh);

      // Pooled tracer cylinders
      var trGeom = new THREE.CylinderGeometry(0.018, 0.018, 1, 5);
      trGeom.rotateX(Math.PI / 2);
      for (var t = 0; t < MAX_TRACERS; t++) {
        var trMat = new THREE.MeshBasicMaterial({
          color: 0xffd27d,
          transparent: true,
          opacity: 0
        });
        var mesh = new THREE.Mesh(trGeom, trMat);
        mesh.visible = false;
        mesh.frustumCulled = false;
        scene.add(mesh);
        this._tracers.push({ mesh: mesh, life: 0, maxLife: 0.07 });
      }

      // Pooled shockwave rings
      var ringGeom = new THREE.RingGeometry(0.7, 1.0, 28);
      for (var r = 0; r < MAX_RINGS; r++) {
        var rMat = new THREE.MeshBasicMaterial({
          color: 0xff9436,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0
        });
        var rMesh = new THREE.Mesh(ringGeom, rMat);
        rMesh.rotation.x = -Math.PI / 2;
        rMesh.visible = false;
        scene.add(rMesh);
        this._rings.push({ mesh: rMesh, life: 0, maxLife: 0.45, maxScale: 8 });
      }

      // Reusable explosion light
      this._flashLight = new THREE.PointLight(0xff8c2b, 0, 32);
      this._flashLight.position.set(0, -100, 0);
      scene.add(this._flashLight);
      this._flashTimer = 0;
    },

    spawnBurst: function (pos, colorHex, count, speed, scale, gravity) {
      var n = count || 10;
      var spd = speed || 6.0;
      var scl = scale || 1.0;
      var grav = gravity !== undefined ? gravity : 16.0;

      for (var i = 0; i < n; i++) {
        var idx = this._particleCursor;
        this._particleCursor = (this._particleCursor + 1) % MAX_PARTICLES;
        var p = this._particles[idx];
        p.alive = true;
        p.x = pos.x;
        p.y = pos.y;
        p.z = pos.z;

        var theta = Math.random() * Math.PI * 2;
        var phi = Math.random() * Math.PI * 0.65;
        var v = spd * (0.4 + Math.random() * 0.8);
        p.vx = Math.sin(phi) * Math.cos(theta) * v;
        p.vy = Math.cos(phi) * v + spd * 0.25;
        p.vz = Math.sin(phi) * Math.sin(theta) * v;
        p.life = 0.28 + Math.random() * 0.42;
        p.maxLife = p.life;
        p.scale = scl * (0.65 + Math.random() * 0.7);
        p.gravity = grav;

        this._tmpColor.setHex(colorHex);
        this._particleMesh.setColorAt(idx, this._tmpColor);
      }
      if (this._particleMesh.instanceColor) this._particleMesh.instanceColor.needsUpdate = true;
    },

    spawnBlood: function (pos, isHeadshot) {
      this.spawnBurst(pos, isHeadshot ? 0xd91414 : 0x8f0d15, isHeadshot ? 16 : 8, isHeadshot ? 7.5 : 5.0, isHeadshot ? 1.15 : 0.8, 18);
    },

    spawnSparks: function (pos) {
      this.spawnBurst(pos, 0xffd27a, 6, 6.5, 0.5, 14);
    },

    spawnTracer: function (start, end, colorHex) {
      var slot = null;
      for (var i = 0; i < this._tracers.length; i++) {
        if (this._tracers[i].life <= 0) {
          slot = this._tracers[i];
          break;
        }
      }
      if (!slot) slot = this._tracers[0];

      var dx = end.x - start.x;
      var dy = end.y - start.y;
      var dz = end.z - start.z;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 0.2) return;

      slot.mesh.position.set(
        (start.x + end.x) * 0.5,
        (start.y + end.y) * 0.5,
        (start.z + end.z) * 0.5
      );
      slot.mesh.lookAt(end);
      slot.mesh.scale.set(1, 1, Math.min(len, 120));
      slot.mesh.material.color.setHex(colorHex || 0xffd27d);
      slot.mesh.material.opacity = 0.85;
      slot.mesh.visible = true;
      slot.life = 0.065;
      slot.maxLife = 0.065;
    },

    spawnRing: function (pos, colorHex, maxRadius, duration) {
      var slot = null;
      for (var i = 0; i < this._rings.length; i++) {
        if (this._rings[i].life <= 0) {
          slot = this._rings[i];
          break;
        }
      }
      if (!slot) slot = this._rings[0];

      slot.mesh.position.set(pos.x, Math.max(0.12, pos.y), pos.z);
      slot.mesh.material.color.setHex(colorHex || 0xff8c2b);
      slot.mesh.material.opacity = 0.9;
      slot.mesh.scale.set(0.5, 0.5, 1);
      slot.mesh.visible = true;
      slot.life = duration || 0.45;
      slot.maxLife = slot.life;
      slot.maxScale = maxRadius || 8;
    },

    spawnExplosionFX: function (pos, radius, colorHex) {
      var c = colorHex || 0xff6e1f;
      this.spawnBurst(pos, 0xffd466, 20, 12.0, 2.0, 10);
      this.spawnBurst(pos, c, 24, 9.5, 2.4, 6);
      this.spawnBurst(pos, 0x2c2c2c, 18, 6.0, 3.0, -3.5);
      this.spawnRing(new THREE.Vector3(pos.x, pos.y + 0.15, pos.z), c, radius * 1.15, 0.48);

      this._flashLight.color.setHex(c);
      this._flashLight.position.set(pos.x, pos.y + 2.2, pos.z);
      this._flashLight.intensity = 6.5;
      this._flashTimer = 0.25;
    },

    update: function (dt) {
      var dirty = false;
      for (var i = 0; i < MAX_PARTICLES; i++) {
        var p = this._particles[i];
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.alive = false;
          this._dummy.position.set(0, -100, 0);
          this._dummy.scale.set(0, 0, 0);
        } else {
          p.vy -= p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          if (p.y < 0.08) {
            p.y = 0.08;
            p.vy *= -0.35;
            p.vx *= 0.6;
            p.vz *= 0.6;
          }
          var s = p.scale * (p.life / p.maxLife);
          this._dummy.position.set(p.x, p.y, p.z);
          this._dummy.rotation.set(p.life * 6, p.life * 4, 0);
          this._dummy.scale.set(s, s, s);
        }
        this._dummy.updateMatrix();
        this._particleMesh.setMatrixAt(i, this._dummy.matrix);
        dirty = true;
      }
      if (dirty) {
        this._particleMesh.instanceMatrix.needsUpdate = true;
      }

      for (var t = 0; t < this._tracers.length; t++) {
        var tr = this._tracers[t];
        if (tr.life <= 0) continue;
        tr.life -= dt;
        if (tr.life <= 0) {
          tr.mesh.visible = false;
        } else {
          tr.mesh.material.opacity = 0.85 * (tr.life / tr.maxLife);
        }
      }

      for (var r = 0; r < this._rings.length; r++) {
        var rg = this._rings[r];
        if (rg.life <= 0) continue;
        rg.life -= dt;
        if (rg.life <= 0) {
          rg.mesh.visible = false;
        } else {
          var prog = 1 - rg.life / rg.maxLife;
          var sc = 0.5 + prog * rg.maxScale;
          rg.mesh.scale.set(sc, sc, 1);
          rg.mesh.material.opacity = 0.9 * (1 - prog);
        }
      }

      if (this._flashTimer > 0) {
        this._flashTimer -= dt;
        this._flashLight.intensity = Math.max(0, 6.5 * (this._flashTimer / 0.25));
      }
    }
  };
})(window.NEU_WWZ);
