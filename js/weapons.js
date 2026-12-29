window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  var TARGET_LENGTHS = {
    m1911: 0.32,
    mp5sd: 0.60,
    m4a1: 0.80,
    ak47: 0.82,
    m870: 0.88,
    m249: 0.76,
    m14: 0.96,
    mgl140: 0.36,
    frag: 0.22
  };

  function box(w, h, d, mat, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  }

  function cyl(rt, rb, len, mat, x, y, z, rotX) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, 10), mat);
    m.position.set(x, y, z);
    if (rotX) m.rotation.x = rotX;
    return m;
  }

  function base64ToArrayBuffer(b64) {
    var bin = window.atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }

  function makeTextureFromDataUri(uri, isSRGB) {
    if (!uri) return null;
    var img = new Image();
    var tex = new THREE.Texture(img);
    tex.anisotropy = 4;
    if (isSRGB && THREE.sRGBEncoding !== undefined) {
      // Keep linear fallback consistent with renderer encoding
    }
    img.onload = function () {
      tex.needsUpdate = true;
    };
    img.src = uri;
    return tex;
  }

  function collectWorldVertices(root) {
    root.updateMatrixWorld(true);
    var verts = [];
    var v = new THREE.Vector3();
    root.traverse(function (obj) {
      if (obj.isMesh && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
        var pos = obj.geometry.attributes.position;
        var step = Math.max(1, Math.floor(pos.count / 1200));
        for (var i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
          verts.push({ x: v.x, y: v.y, z: v.z });
        }
      }
    });
    return verts;
  }

  function normalizeFBXOrientation(rawRoot, targetLength, isGrenade) {
    var wrapper = new THREE.Group();
    wrapper.add(rawRoot);
    wrapper.updateMatrixWorld(true);

    var b0 = new THREE.Box3().setFromObject(wrapper);
    var sz = new THREE.Vector3();
    var ct = new THREE.Vector3();
    b0.getSize(sz);
    b0.getCenter(ct);
    rawRoot.position.sub(ct);
    wrapper.updateMatrixWorld(true);

    if (isGrenade) {
      // Keep grenade upright (longest axis = Y)
      var gMax = Math.max(sz.x, sz.y, sz.z) || 1;
      var gs = targetLength / gMax;
      wrapper.scale.set(gs, gs, gs);
      return wrapper;
    }

    // 1. Align axes so longest -> Z (barrel), thinnest -> X (width), middle -> Y (height)
    var axes = [
      { axis: 'x', size: sz.x },
      { axis: 'y', size: sz.y },
      { axis: 'z', size: sz.z }
    ];
    axes.sort(function (a, b) { return b.size - a.size; });
    var longAxis = axes[0].axis;
    var midAxis = axes[1].axis;

    var rotGroup = new THREE.Group();
    rotGroup.add(wrapper);

    if (longAxis === 'x') {
      wrapper.rotation.y = Math.PI / 2;
      if (midAxis === 'z') wrapper.rotation.z = Math.PI / 2;
    } else if (longAxis === 'y') {
      wrapper.rotation.x = Math.PI / 2;
      if (midAxis === 'x') wrapper.rotation.y = Math.PI / 2;
    } else {
      // longAxis is already Z
      if (midAxis === 'x') wrapper.rotation.z = Math.PI / 2;
    }
    rotGroup.updateMatrixWorld(true);

    // 2. Determine which end is barrel tip (-Z should be front)
    var verts = collectWorldVertices(rotGroup);
    if (verts.length > 0) {
      var minZ = Infinity, maxZ = -Infinity;
      for (var i = 0; i < verts.length; i++) {
        if (verts[i].z < minZ) minZ = verts[i].z;
        if (verts[i].z > maxZ) maxZ = verts[i].z;
      }
      var lenZ = maxZ - minZ || 1;
      var negMinY = Infinity, negMaxY = -Infinity;
      var posMinY = Infinity, posMaxY = -Infinity;
      var negCount = 0, posCount = 0;
      var negSumY = 0, posSumY = 0;

      for (var j = 0; j < verts.length; j++) {
        var vz = verts[j].z;
        var vy = verts[j].y;
        if (vz < minZ + lenZ * 0.25) {
          if (vy < negMinY) negMinY = vy;
          if (vy > negMaxY) negMaxY = vy;
          negSumY += vy;
          negCount++;
        } else if (vz > maxZ - lenZ * 0.25) {
          if (vy < posMinY) posMinY = vy;
          if (vy > posMaxY) posMaxY = vy;
          posSumY += vy;
          posCount++;
        }
      }

      var negSpanY = negCount > 0 ? (negMaxY - negMinY) : 0;
      var posSpanY = posCount > 0 ? (posMaxY - posMinY) : 0;
      // Barrel tip end typically has a smaller vertical profile than the stock/grip end
      if (posSpanY < negSpanY * 0.92) {
        rotGroup.rotation.y += Math.PI;
        rotGroup.updateMatrixWorld(true);
      }

      // 3. Ensure grip/stock hangs BELOW barrel line (not upside down)
      verts = collectWorldVertices(rotGroup);
      minZ = Infinity; maxZ = -Infinity;
      for (var k = 0; k < verts.length; k++) {
        if (verts[k].z < minZ) minZ = verts[k].z;
        if (verts[k].z > maxZ) maxZ = verts[k].z;
      }
      lenZ = maxZ - minZ || 1;
      var barrelSumY = 0, barrelN = 0, rearSumY = 0, rearN = 0;
      for (var m = 0; m < verts.length; m++) {
        if (verts[m].z < minZ + lenZ * 0.35) {
          barrelSumY += verts[m].y;
          barrelN++;
        } else if (verts[m].z > minZ + lenZ * 0.45) {
          rearSumY += verts[m].y;
          rearN++;
        }
      }
      if (barrelN > 0 && rearN > 0) {
        if ((rearSumY / rearN) > (barrelSumY / barrelN)) {
          rotGroup.rotation.z += Math.PI;
          rotGroup.updateMatrixWorld(true);
        }
      }
    }

    // 4. Uniform scale to targetLength & final centering
    var holder = new THREE.Group();
    holder.add(rotGroup);
    holder.updateMatrixWorld(true);
    var bFinal = new THREE.Box3().setFromObject(holder);
    var fSize = new THREE.Vector3();
    var fCenter = new THREE.Vector3();
    bFinal.getSize(fSize);
    bFinal.getCenter(fCenter);

    var curLen = Math.max(fSize.z, 0.0001);
    var scale = targetLength / curLen;
    rotGroup.position.sub(fCenter);
    rotGroup.scale.set(scale, scale, scale);
    rotGroup.position.multiplyScalar(scale);

    // Shift slightly forward along -Z so receiver & sights sit naturally in FPS view
    rotGroup.position.z -= targetLength * 0.18;

    holder.updateMatrixWorld(true);
    var bOut = new THREE.Box3().setFromObject(holder);
    holder.userData.muzzleZ = bOut.min.z - 0.04;
    holder.userData.muzzleY = Math.max(0.01, bOut.max.y * 0.38);
    return holder;
  }

  ns.Weapons = {
    viewGroup: null,
    models: [],
    ammoState: [],
    activeIndex: 2, // Start with M4A1 Carbine!
    fireTimer: 0,
    reloading: false,
    reloadTimer: 0,
    reloadDuration: 1,
    recoilOffset: 0,
    recoilPitch: 0,
    switchTimer: 0,
    muzzleFlash: null,
    muzzleLight: null,
    muzzleTimer: 0,
    projectiles: [],
    _scene: null,
    _camera: null,
    _envMap: null,
    _fbxLoader: null,
    _fragModel: null,
    _projGeom: null,
    _mglProjMat: null,
    _fragProjMat: null,

    init: function (scene, camera, envMap) {
      this._scene = scene;
      this._camera = camera;
      this._envMap = envMap || null;
      this.viewGroup = new THREE.Group();
      camera.add(this.viewGroup);

      if (THREE.FBXLoader && window.NEU_WWZ_MODELS) {
        this._fbxLoader = new THREE.FBXLoader();
      } else {
        this._fbxLoader = null;
      }

      this.models = [];
      this.projectiles = [];
      this._projGeom = new THREE.SphereGeometry(0.11, 8, 6);
      this._mglProjMat = new THREE.MeshBasicMaterial({ color: 0xffaa33 });
      this._fragProjMat = new THREE.MeshBasicMaterial({ color: 0x47ff72 });

      // Load real PBR FBX models for all 8 weapons (with automatic procedural fallback)
      for (var i = 0; i < ns.WEAPONS.length; i++) {
        var w = ns.WEAPONS[i];
        var model = this._loadFBXAsset(w.id, TARGET_LENGTHS[w.id] || 0.72, false);
        if (!model) {
          model = this._buildModel(w.id);
        }
        model.visible = false;
        this.viewGroup.add(model);
        this.models.push(model);
      }

      // Load real PBR FBX model for thrown [G] Frag Grenades
      this._fragModel = this._loadFBXAsset('frag', TARGET_LENGTHS.frag, true);

      // Muzzle flash sprite-like star + dynamic point light
      var flashMat = new THREE.MeshBasicMaterial({
        color: 0xffdc73,
        transparent: true,
        opacity: 0.92
      });
      this.muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), flashMat);
      this.muzzleFlash.visible = false;
      this.viewGroup.add(this.muzzleFlash);

      this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 12);
      this.muzzleLight.position.set(0.25, -0.1, -0.9);
      camera.add(this.muzzleLight);

      this.reset();
    },

    _loadFBXAsset: function (key, targetLength, isGrenade) {
      if (!this._fbxLoader || !window.NEU_WWZ_MODELS || !window.NEU_WWZ_MODELS[key]) {
        return null;
      }
      try {
        var data = window.NEU_WWZ_MODELS[key];
        var buf = base64ToArrayBuffer(data.fbx);
        var fbxObj = this._fbxLoader.parse(buf, '');

        var mat = new THREE.MeshStandardMaterial({
          map: makeTextureFromDataUri(data.map, true),
          roughnessMap: makeTextureFromDataUri(data.roughnessMap, false),
          metalnessMap: makeTextureFromDataUri(data.metalnessMap, false),
          normalMap: makeTextureFromDataUri(data.normalMap, false),
          normalScale: new THREE.Vector2(1, data.directXNormal ? -1 : 1),
          roughness: 0.85,
          metalness: 0.65,
          envMap: this._envMap,
          envMapIntensity: 1.25
        });

        fbxObj.traverse(function (child) {
          if (child.isMesh) {
            child.material = mat;
            child.castShadow = false;
            child.receiveShadow = false;
          }
        });

        return normalizeFBXOrientation(fbxObj, targetLength, isGrenade);
      } catch (err) {
        console.warn('FBX load fallback for ' + key + ':', err);
        return null;
      }
    },

    reset: function () {
      this.ammoState = [];
      for (var i = 0; i < ns.WEAPONS.length; i++) {
        var w = ns.WEAPONS[i];
        this.ammoState.push({
          mag: w.mag,
          reserve: w.reserve
        });
      }
      this.activeIndex = 2; // M4A1 Carbine ready on start
      this.reloading = false;
      this.reloadTimer = 0;
      this.fireTimer = 0;
      this.recoilOffset = 0;
      this.recoilPitch = 0;
      this._showActiveModel();
      this._clearProjectiles();
    },

    _clearProjectiles: function () {
      for (var i = 0; i < this.projectiles.length; i++) {
        this._scene.remove(this.projectiles[i].mesh);
      }
      this.projectiles = [];
    },

    refillAll: function () {
      for (var i = 0; i < ns.WEAPONS.length; i++) {
        var w = ns.WEAPONS[i];
        this.ammoState[i].mag = w.mag;
        this.ammoState[i].reserve = w.reserve;
      }
    },

    _buildModel: function (id) {
      var g = new THREE.Group();
      var gunDark = new THREE.MeshLambertMaterial({ color: 0x22262c });
      var gunMid = new THREE.MeshLambertMaterial({ color: 0x3b414a });
      var gunTan = new THREE.MeshLambertMaterial({ color: 0x8a7554 });
      var wood = new THREE.MeshLambertMaterial({ color: 0x6b3f20 });
      var accent = new THREE.MeshBasicMaterial({ color: 0x56d8ff });

      if (id === 'm1911') {
        g.add(box(0.058, 0.072, 0.28, gunMid, 0, 0, -0.08));
        g.add(box(0.05, 0.045, 0.26, gunDark, 0, -0.04, -0.07));
        g.add(box(0.048, 0.14, 0.068, wood, 0, -0.10, 0.02));
        g.add(cyl(0.012, 0.012, 0.06, gunDark, 0, 0.005, -0.24, Math.PI / 2));
        g.add(box(0.016, 0.018, 0.016, accent, 0, 0.042, -0.20));
        g.userData.muzzleZ = -0.29;
      } else if (id === 'mp5sd') {
        g.add(box(0.065, 0.085, 0.38, gunDark, 0, 0, -0.12));
        g.add(cyl(0.028, 0.028, 0.26, gunMid, 0, 0.005, -0.40, Math.PI / 2));
        g.add(box(0.042, 0.18, 0.055, gunDark, 0, -0.11, -0.16));
        g.add(box(0.048, 0.06, 0.18, gunMid, 0, 0.00, 0.14));
        g.add(box(0.04, 0.045, 0.08, gunMid, 0, 0.065, -0.06));
        g.userData.muzzleZ = -0.56;
      } else if (id === 'm4a1') {
        g.add(box(0.068, 0.092, 0.44, gunDark, 0, 0, -0.14));
        g.add(box(0.062, 0.072, 0.24, gunMid, 0, 0.004, -0.42));
        g.add(cyl(0.014, 0.014, 0.22, gunDark, 0, 0.004, -0.58, Math.PI / 2));
        g.add(box(0.048, 0.19, 0.07, gunMid, 0, -0.12, -0.18));
        g.add(box(0.052, 0.11, 0.22, gunTan, 0, -0.01, 0.16));
        g.add(box(0.05, 0.055, 0.10, gunMid, 0, 0.074, -0.09));
        g.add(box(0.018, 0.018, 0.01, new THREE.MeshBasicMaterial({ color: 0xff3b2f }), 0, 0.074, -0.09));
        g.userData.muzzleZ = -0.71;
      } else if (id === 'ak47') {
        g.add(box(0.072, 0.095, 0.46, gunDark, 0, 0, -0.14));
        g.add(box(0.066, 0.078, 0.26, wood, 0, -0.004, -0.40));
        g.add(box(0.056, 0.10, 0.26, wood, 0, -0.025, 0.18));
        g.add(cyl(0.015, 0.015, 0.24, gunDark, 0, 0.01, -0.60, Math.PI / 2));
        var akMag = box(0.048, 0.22, 0.075, gunMid, 0, -0.13, -0.20);
        akMag.rotation.x = 0.28;
        g.add(akMag);
        g.userData.muzzleZ = -0.73;
      } else if (id === 'm870') {
        g.add(box(0.078, 0.10, 0.42, gunMid, 0, 0, -0.12));
        g.add(cyl(0.022, 0.022, 0.48, gunDark, 0, 0.028, -0.42, Math.PI / 2));
        g.add(cyl(0.019, 0.019, 0.36, gunDark, 0, -0.018, -0.36, Math.PI / 2));
        g.add(box(0.066, 0.058, 0.18, wood, 0, -0.028, -0.34));
        g.add(box(0.062, 0.11, 0.28, wood, 0, -0.03, 0.18));
        g.userData.muzzleZ = -0.69;
      } else if (id === 'm249') {
        g.add(box(0.11, 0.125, 0.56, gunDark, 0, 0, -0.18));
        g.add(box(0.10, 0.11, 0.16, new THREE.MeshLambertMaterial({ color: 0x3b5c34 }), -0.02, -0.12, -0.18));
        g.add(cyl(0.020, 0.020, 0.38, gunMid, 0, 0.015, -0.58, Math.PI / 2));
        g.add(box(0.068, 0.10, 0.26, gunMid, 0, -0.01, 0.20));
        g.add(box(0.08, 0.04, 0.18, gunTan, 0, 0.078, -0.12));
        g.userData.muzzleZ = -0.78;
      } else if (id === 'm14') {
        g.add(box(0.068, 0.088, 0.58, gunTan, 0, 0, -0.18));
        g.add(cyl(0.015, 0.015, 0.42, gunDark, 0, 0.018, -0.60, Math.PI / 2));
        g.add(box(0.046, 0.15, 0.068, gunDark, 0, -0.10, -0.16));
        g.add(cyl(0.032, 0.028, 0.28, gunDark, 0, 0.082, -0.12, Math.PI / 2));
        g.add(box(0.056, 0.095, 0.24, gunDark, 0, -0.015, 0.18));
        g.userData.muzzleZ = -0.82;
      } else if (id === 'mgl140') {
        g.add(box(0.09, 0.10, 0.26, gunDark, 0, 0.02, -0.06));
        var drum = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.20, 12), gunMid);
        drum.rotation.x = Math.PI / 2;
        drum.position.set(0, -0.02, -0.22);
        g.add(drum);
        g.add(cyl(0.042, 0.042, 0.30, gunDark, 0, 0.025, -0.44, Math.PI / 2));
        g.add(box(0.06, 0.10, 0.24, gunTan, 0, -0.02, 0.14));
        g.userData.muzzleZ = -0.62;
      }
      g.userData.muzzleY = 0.015;
      return g;
    },

    _showActiveModel: function () {
      for (var i = 0; i < this.models.length; i++) {
        this.models[i].visible = (i === this.activeIndex);
      }
    },

    getActiveWeapon: function () {
      return ns.WEAPONS[this.activeIndex];
    },

    getActiveAmmo: function () {
      return this.ammoState[this.activeIndex];
    },

    selectWeapon: function (index) {
      if (index < 0 || index >= ns.WEAPONS.length) return;
      if (index === this.activeIndex) return;
      this.activeIndex = index;
      this.reloading = false;
      this.reloadTimer = 0;
      this.switchTimer = 0.24;
      this._showActiveModel();
      ns.Audio.playReload('start');
    },

    startReload: function () {
      if (this.reloading) return;
      var w = this.getActiveWeapon();
      var st = this.getActiveAmmo();
      if (st.mag >= w.mag) return;
      if (!w.infiniteReserve && st.reserve <= 0) return;
      this.reloading = true;
      this.reloadDuration = w.reloadTime;
      this.reloadTimer = w.reloadTime;
      ns.Audio.playReload('start');
    },

    tryFire: function (camera, isAds, isMoving, callbacks) {
      if (this.reloading || this.fireTimer > 0 || this.switchTimer > 0) return false;
      var w = this.getActiveWeapon();
      var st = this.getActiveAmmo();

      if (st.mag <= 0) {
        this.fireTimer = 0.25;
        ns.Audio.playEmptyClick();
        this.startReload();
        return false;
      }

      st.mag--;
      this.fireTimer = 60 / w.rpm;
      this.recoilOffset = Math.min(0.16, this.recoilOffset + w.recoil * 1.9);
      this.recoilPitch += w.recoil * (isAds ? 0.65 : 1.0);
      ns.Audio.playGunshot(w.id);

      // Muzzle flash positioned at the real FBX barrel tip
      var curModel = this.models[this.activeIndex];
      var mz = (curModel && curModel.userData.muzzleZ !== undefined) ? curModel.userData.muzzleZ : -0.6;
      var my = (curModel && curModel.userData.muzzleY !== undefined) ? curModel.userData.muzzleY : 0.015;
      this.muzzleFlash.position.set(0, my, mz);
      var fScale = (w.muzzleScale || 1.0) * (0.8 + Math.random() * 0.45);
      this.muzzleFlash.scale.set(fScale, fScale, fScale * 1.4);
      this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      this.muzzleFlash.visible = true;
      this.muzzleLight.intensity = 4.2 * (w.muzzleScale || 1.0);
      this.muzzleTimer = 0.045;

      // World origin & forward direction
      var origin = new THREE.Vector3();
      var forward = new THREE.Vector3();
      camera.getWorldPosition(origin);
      camera.getWorldDirection(forward);

      var muzzleWorld = origin.clone()
        .add(forward.clone().multiplyScalar(0.85))
        .add(new THREE.Vector3(0, -0.11, 0));

      if (w.projectile) {
        this._spawnProjectile(origin, forward, w.projSpeed, w.dmg, w.blastRadius, false);
        if (st.mag === 0 && (w.infiniteReserve || st.reserve > 0)) {
          this.startReload();
        }
        return true;
      }

      var baseSpread = isAds ? w.adsSpread : w.spread;
      if (isMoving && !isAds) baseSpread *= 1.35;

      var right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      var up = new THREE.Vector3().crossVectors(right, forward).normalize();

      var anyHit = false;
      var anyHeadshot = false;
      var killsThisShot = 0;

      for (var p = 0; p < w.pellets; p++) {
        var dir = forward.clone();
        var sx = (Math.random() - 0.5) * 2 * baseSpread;
        var sy = (Math.random() - 0.5) * 2 * baseSpread;
        dir.addScaledVector(right, sx).addScaledVector(up, sy).normalize();

        var worldHit = ns.MapNEU.raycastWorld(origin, dir, w.range);
        var maxDist = worldHit.dist;

        var barrelHit = ns.MapNEU.raycastBarrels(origin, dir, maxDist);
        if (barrelHit && barrelHit.dist < maxDist) {
          maxDist = barrelHit.dist;
        }

        var zHits = ns.Zombies.raycastBullet(origin, dir, maxDist, w.pierce);
        var tracerEnd = origin.clone().addScaledVector(dir, maxDist);

        if (zHits.length > 0) {
          for (var h = 0; h < zHits.length; h++) {
            var zh = zHits[h];
            anyHit = true;
            if (zh.isHeadshot) anyHeadshot = true;
            var dmg = w.dmg * (zh.isHeadshot ? w.headMult : 1.0);
            var killed = ns.Zombies.damageZombie(zh.zombie, dmg, zh.isHeadshot, dir.x, dir.z, w.knockback);
            if (killed) killsThisShot++;
            ns.Effects.spawnBlood(zh.point, zh.isHeadshot);
          }
          if (zHits.length >= w.pierce) {
            tracerEnd = zHits[zHits.length - 1].point;
          }
        } else if (barrelHit && barrelHit.dist <= maxDist) {
          barrelHit.barrel.hp -= w.dmg;
          ns.Effects.spawnSparks(barrelHit.point);
          anyHit = true;
          if (barrelHit.barrel.hp <= 0 && callbacks && callbacks.onBarrelExplode) {
            callbacks.onBarrelExplode(barrelHit.barrel);
          }
        } else if (worldHit.hit) {
          ns.Effects.spawnSparks(tracerEnd);
        }

        if (p < 4 || w.pellets === 1) {
          ns.Effects.spawnTracer(muzzleWorld, tracerEnd, w.tracerColor);
        }
      }

      if (anyHit) {
        ns.Audio.playHitmarker(anyHeadshot);
        if (callbacks && callbacks.onHit) callbacks.onHit(anyHeadshot, killsThisShot);
      }

      if (st.mag === 0 && (w.infiniteReserve || st.reserve > 0)) {
        this.startReload();
      }
      return true;
    },

    throwFragGrenade: function (camera) {
      var origin = new THREE.Vector3();
      var forward = new THREE.Vector3();
      camera.getWorldPosition(origin);
      camera.getWorldDirection(forward);
      forward.y += 0.22;
      forward.normalize();
      this._spawnProjectile(
        origin,
        forward,
        24,
        ns.CONFIG.GRENADE_DAMAGE,
        ns.CONFIG.GRENADE_BLAST_RADIUS,
        true
      );
      ns.Audio.playMelee();
    },

    _spawnProjectile: function (origin, dir, speed, damage, radius, isFrag) {
      var mesh;
      if (isFrag && this._fragModel) {
        mesh = this._fragModel.clone();
      } else {
        mesh = new THREE.Mesh(this._projGeom, isFrag ? this._fragProjMat : this._mglProjMat);
      }
      var start = origin.clone().addScaledVector(dir, 0.75);
      mesh.position.copy(start);
      this._scene.add(mesh);

      this.projectiles.push({
        mesh: mesh,
        vx: dir.x * speed,
        vy: dir.y * speed + (isFrag ? 3.5 : 1.8),
        vz: dir.z * speed,
        damage: damage,
        radius: radius,
        isFrag: isFrag,
        life: isFrag ? 1.85 : 3.2,
        bounces: 0
      });
    },

    update: function (dt, time, isAds, moveAmount, swayX, swayY, onExplode) {
      if (this.fireTimer > 0) this.fireTimer -= dt;
      if (this.switchTimer > 0) this.switchTimer -= dt;

      if (this.muzzleTimer > 0) {
        this.muzzleTimer -= dt;
        if (this.muzzleTimer <= 0) {
          this.muzzleFlash.visible = false;
          this.muzzleLight.intensity = 0;
        }
      }

      if (this.reloading) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          this.reloading = false;
          var w = this.getActiveWeapon();
          var st = this.getActiveAmmo();
          var needed = w.mag - st.mag;
          if (w.infiniteReserve) {
            st.mag = w.mag;
          } else {
            var take = Math.min(needed, st.reserve);
            st.mag += take;
            st.reserve -= take;
          }
          ns.Audio.playReload('end');
        }
      }

      this.recoilOffset *= Math.exp(-15 * dt);
      this.recoilPitch *= Math.exp(-12 * dt);

      var targetX = isAds ? 0.0 : 0.28;
      var targetY = isAds ? -0.155 : -0.24;
      var targetZ = isAds ? -0.34 : -0.45;
      var activeW = this.getActiveWeapon();
      if (isAds && activeW.scoped) {
        this.viewGroup.visible = false;
      } else {
        this.viewGroup.visible = true;
      }

      var bobX = Math.cos(time * 9) * 0.012 * moveAmount;
      var bobY = Math.abs(Math.sin(time * 9)) * 0.014 * moveAmount;
      var reloadDip = this.reloading ? Math.sin((1 - this.reloadTimer / this.reloadDuration) * Math.PI) * 0.22 : 0;
      var switchDip = this.switchTimer > 0 ? (this.switchTimer / 0.24) * 0.28 : 0;

      this.viewGroup.position.x += (targetX + bobX + swayX - this.viewGroup.position.x) * Math.min(1, dt * 16);
      this.viewGroup.position.y += (targetY - bobY + swayY - reloadDip - switchDip - this.viewGroup.position.y) * Math.min(1, dt * 16);
      this.viewGroup.position.z = targetZ + this.recoilOffset;
      this.viewGroup.rotation.x = this.recoilOffset * 1.4 - reloadDip * 2.1;
      this.viewGroup.rotation.z = this.reloading ? -0.45 * Math.sin((1 - this.reloadTimer / this.reloadDuration) * Math.PI) : 0;

      for (var i = this.projectiles.length - 1; i >= 0; i--) {
        var pr = this.projectiles[i];
        pr.life -= dt;
        pr.vy -= ns.CONFIG.GRAVITY * 0.85 * dt;

        var nx = pr.mesh.position.x + pr.vx * dt;
        var ny = pr.mesh.position.y + pr.vy * dt;
        var nz = pr.mesh.position.z + pr.vz * dt;
        var explode = pr.life <= 0;

        if (pr.isFrag) {
          pr.mesh.rotation.x += dt * 7.5;
          pr.mesh.rotation.z += dt * 5.2;
        }

        var floorY = ns.MapNEU.getFloorHeight(nx, nz, ny + 0.3) + 0.12;
        if (ny <= floorY) {
          ny = floorY;
          if (pr.isFrag) {
            pr.vy = Math.abs(pr.vy) * 0.38;
            pr.vx *= 0.65;
            pr.vz *= 0.65;
            pr.bounces++;
          } else {
            explode = true;
          }
        }

        if (!pr.isFrag && !explode) {
          var nearZ = ns.Zombies.queryRadius(nx, nz, 1.3);
          for (var k = 0; k < nearZ.length; k++) {
            if (Math.abs(nearZ[k].y + 0.9 - ny) < 1.3) {
              explode = true;
              break;
            }
          }
        }

        pr.mesh.position.set(nx, ny, nz);

        if (explode) {
          var pos = pr.mesh.position.clone();
          this._scene.remove(pr.mesh);
          this.projectiles.splice(i, 1);
          if (onExplode) {
            onExplode(pos, pr.radius, pr.damage, pr.isFrag ? 0xff7b29 : 0xff5a1f);
          }
        }
      }
    }
  };
})(window.NEU_WWZ);
