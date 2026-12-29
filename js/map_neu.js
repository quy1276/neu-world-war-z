window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  // Diagonal orientation matching Three.js rotation.y = angle:
  //   angle = -0.68 => NW -> SE (Giảng đường B/C/D2, Nhà Văn hóa A3, B2, Nhà 12)
  //   angle = +0.68 => SW -> NE (Nhà 7, 10, KTX 1-4, Nhà Ăn, Sân Tennis, Ngõ Tự Do)
  var ANG_NW_SE = -0.68;
  var ANG_SW_NE = 0.68;

  ns.MapNEU = {
    colliders: [],
    ramps: [],
    floorPads: [],
    ammoCrates: [],
    medStations: [],
    barrels: [],
    spawnPoints: [],
    minimapBuildings: [],
    minimapRoads: [],
    fireLights: [],
    _scene: null,
    _barrelGroup: null,
    _barrelTex: null,
    _barrelPositions: [],
    _tennisCourt: null,

    build: function (scene) {
      this._scene = scene;
      this.colliders = [];
      this.ramps = [];
      this.floorPads = [];
      this.ammoCrates = [];
      this.medStations = [];
      this.barrels = [];
      this.minimapBuildings = [];
      this.minimapRoads = [];
      this.fireLights = [];

      // 12 WWZ campus entry spawn points around Giải Phóng, Trần Đại Nghĩa, B/C/D2, Tennis & KTX
      this.spawnPoints = [
        { x: -112, z: -26, label: 'cong_207' },
        { x: -102, z: -18, label: 'duong_a2' },
        { x: -64, z: -8, label: 'nam_a2' },
        { x: -48, z: 32, label: 'duoi_d2' },
        { x: -12, z: 46, label: 'bai_do_xe' },
        { x: 24, z: 68, label: 'tdn_nam' },
        { x: 24, z: -68, label: 'tdn_bac' },
        { x: 52, z: -64, label: 'nha_g' },
        { x: 74, z: -64, label: 'nha_14' },
        { x: 102, z: -36, label: 'nha_10' },
        { x: 112, z: 12, label: 'ngo_tu_do_1' },
        { x: 72, z: 62, label: 'ngo_tu_do_2' }
      ];

      this._buildSkyAndLights(scene);
      this._buildGroundAndRoads(scene);
      this._buildNhaA2(scene);
      this._buildWestDiagonalComplex(scene);
      this._buildCenterNorthComplex(scene);
      this._buildNorthEastAndTennis(scene);
      this._buildEastKTXComplex(scene);
      this._buildMainGate207AndOverpass(scene);
      this._buildTreesAndLamps(scene);
      this._buildTacticalDefenses(scene);
      this._buildVehiclesAndFires(scene);
      this._buildStations(scene);
      this._buildBarrels(scene);

      return this;
    },

    _addOBBCollider: function (cx, cy, cz, sx, sy, sz, angle, opts) {
      opts = opts || {};
      var a = angle || 0;
      this.colliders.push({
        cx: cx,
        cz: cz,
        hx: sx * 0.5,
        hz: sz * 0.5,
        angle: a,
        cosA: Math.cos(a),
        sinA: Math.sin(a),
        minY: cy - sy * 0.5,
        maxY: cy + sy * 0.5,
        climbable: !!opts.climbable,
        blocksBullets: opts.blocksBullets !== false,
        solid: opts.solid !== false
      });
    },

    _addBuilding: function (scene, cfg) {
      // cfg: { cx, cz, w, d, h, angle, mat, roofColor, label, sub, signFace, signColor, miniColor, noMini }
      var a = cfg.angle || 0;
      var h = cfg.h || 12;
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, h, cfg.d), cfg.mat);
      mesh.position.set(cfg.cx, h * 0.5, cfg.cz);
      mesh.rotation.y = a;
      scene.add(mesh);

      if (cfg.collider !== false) {
        this._addOBBCollider(cfg.cx, h * 0.5, cfg.cz, cfg.w, h, cfg.d, a, cfg.colOpts);
      }

      // Roof cap / parapet trim
      var roof = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w + 0.5, 0.7, cfg.d + 0.5),
        new THREE.MeshLambertMaterial({ color: cfg.roofColor || 0x8d7b8c })
      );
      roof.position.set(cfg.cx, h + 0.3, cfg.cz);
      roof.rotation.y = a;
      scene.add(roof);

      // Vietnamese signboard on building facade
      if (cfg.label && cfg.sign !== false) {
        var sw = Math.min(cfg.w * 0.85, 16);
        var sh = 2.6;
        var tex = ns.Textures.createSignTexture(
          cfg.label,
          cfg.sub || 'ĐẠI HỌC KINH TẾ QUỐC DÂN',
          cfg.signBg || '#3a2240',
          '#ffffff',
          cfg.signAccent || '#f5cc53',
          768,
          170
        );
        var sign = new THREE.Mesh(
          new THREE.PlaneGeometry(sw, sh),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        // Local +Z or -Z face
        var faceDir = cfg.signFace === 'back' ? -1 : 1;
        var localZ = (cfg.d * 0.5 + 0.14) * faceDir;
        var sinA = Math.sin(a);
        var cosA = Math.cos(a);
        sign.position.set(
          cfg.cx + localZ * sinA,
          Math.max(4.5, h - 2.6),
          cfg.cz + localZ * cosA
        );
        sign.rotation.y = a + (faceDir < 0 ? Math.PI : 0);
        scene.add(sign);
      }

      if (!cfg.noMini) {
        this.minimapBuildings.push({
          cx: cfg.cx,
          cz: cfg.cz,
          w: cfg.w,
          h: cfg.d,
          angle: a,
          label: cfg.miniLabel !== undefined ? cfg.miniLabel : cfg.label,
          color: cfg.miniColor || '#d7a8cb'
        });
      }
      return mesh;
    },

    _addRoadStrip: function (scene, cx, cz, w, l, angle, y, colorHex, tex, miniColor) {
      var mat = tex
        ? new THREE.MeshLambertMaterial({ map: tex })
        : new THREE.MeshLambertMaterial({ color: colorHex || 0x2b303a });
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.rotation.z = angle || 0;
      plane.position.set(cx, y || 0.03, cz);
      scene.add(plane);

      this.minimapRoads.push({
        cx: cx,
        cz: cz,
        w: w,
        h: l,
        angle: angle || 0,
        color: miniColor || '#2f3642'
      });
    },

    _buildSkyAndLights: function (scene) {
      scene.background = new THREE.Color(0x161926);
      scene.fog = new THREE.FogExp2(0x1a1d2a, 0.0046);

      // Hanoi dusk twilight sky dome
      var skyCanvas = document.createElement('canvas');
      skyCanvas.width = 16;
      skyCanvas.height = 256;
      var sctx = skyCanvas.getContext('2d');
      var grad = sctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0.0, '#0a1024');
      grad.addColorStop(0.42, '#202d4f');
      grad.addColorStop(0.68, '#4e3952');
      grad.addColorStop(0.84, '#9b4f3a');
      grad.addColorStop(1.0, '#2a1d22');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 16, 256);
      var skyTex = new THREE.CanvasTexture(skyCanvas);
      var sky = new THREE.Mesh(
        new THREE.SphereGeometry(280, 20, 12),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
      );
      scene.add(sky);

      var hemi = new THREE.HemisphereLight(0x88a4d4, 0x3b2f2c, 0.95);
      scene.add(hemi);

      var dir = new THREE.DirectionalLight(0xffd7b8, 1.05);
      dir.position.set(60, 95, 50);
      scene.add(dir);

      var rim = new THREE.DirectionalLight(0x5584c4, 0.45);
      rim.position.set(-70, 42, -70);
      scene.add(rim);

      // Landmark floodlights
      var lights = [
        { x: -78, y: 16, z: -26, c: 0xd9ebff, i: 1.5, d: 68 }, // Nhà A2
        { x: -16, y: 14, z: -24, c: 0xffd6a6, i: 1.1, d: 52 }, // A3 / B2
        { x: 24, y: 15, z: -10, c: 0xdbeeff, i: 1.2, d: 58 },  // Trần Đại Nghĩa
        { x: 59, y: 14, z: -48, c: 0xbaffcc, i: 1.35, d: 44 }, // Sân Tennis
        { x: 86, y: 14, z: -2, c: 0xffc994, i: 1.15, d: 58 }   // Khu KTX
      ];
      for (var k = 0; k < lights.length; k++) {
        var lf = lights[k];
        var pl = new THREE.PointLight(lf.c, lf.i, lf.d);
        pl.position.set(lf.x, lf.y, lf.z);
        scene.add(pl);
      }
    },

    _buildGroundAndRoads: function (scene) {
      var T = ns.Textures;

      // Outer urban concrete base
      var baseMat = new THREE.MeshLambertMaterial({ map: T.createPlazaTile(32, 24) });
      var baseGround = new THREE.Mesh(new THREE.PlaneGeometry(340, 260), baseMat);
      baseGround.rotation.x = -Math.PI / 2;
      baseGround.position.set(0, 0, 6);
      scene.add(baseGround);

      // Soft NEU green campus turf underlay matching the diagram's green zone!
      var grassMat = new THREE.MeshLambertMaterial({ map: T.createGrass(18, 12) });
      var campusWestLawn = new THREE.Mesh(new THREE.PlaneGeometry(92, 54), grassMat);
      campusWestLawn.rotation.x = -Math.PI / 2;
      campusWestLawn.position.set(-72, 0.012, -46);
      scene.add(campusWestLawn);

      var campusMidLawn = new THREE.Mesh(new THREE.PlaneGeometry(96, 108), grassMat);
      campusMidLawn.rotation.x = -Math.PI / 2;
      campusMidLawn.position.set(-16, 0.012, -16);
      scene.add(campusMidLawn);

      var campusEastLawn = new THREE.Mesh(new THREE.PlaneGeometry(102, 134), grassMat);
      campusEastLawn.rotation.x = -Math.PI / 2;
      campusEastLawn.position.set(78, 0.012, -2);
      scene.add(campusEastLawn);

      // Major Streets matching the diagram
      var roadTexV = T.createAsphalt(1, 10);
      roadTexV.rotation = Math.PI / 2;
      var roadTexH = T.createAsphalt(14, 1);

      // 1. Đường Giải Phóng (Far West, X = -124)
      this._addRoadStrip(scene, -124, 6, 14, 178, 0, 0.04, 0x262b33, null, '#48596e');

      // 2. Đường Trần Đại Nghĩa (Central N-S spine, X = 24)
      this._addRoadStrip(scene, 24, 4, 10.5, 174, 0, 0.045, 0x2c323d, null, '#5a6675');
      // Dashed yellow centerline along Trần Đại Nghĩa
      var dashMat = new THREE.MeshBasicMaterial({ color: 0xe6b93c });
      for (var dz = -72; dz <= 78; dz += 10) {
        var dash = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 4.4), dashMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(24, 0.06, dz);
        scene.add(dash);
      }

      // 3. Đường Đại La / Vành Đai 2 (South edge, Z = 82)
      this._addRoadStrip(scene, -6, 82, 260, 12, 0.0, 0.04, 0x262b33, roadTexH, '#48596e');

      // 4. Ngõ Tự Do (South-East diagonal edge)
      this._addRoadStrip(scene, 96, 36, 106, 7.5, ANG_SW_NE, 0.042, 0x2f3540, null, '#586475');

      // 5. Internal NEU Campus White/Stone Walkways connecting A2 -> B/C/D2 -> A3 -> TDN -> KTX
      var walkColor = 0xbec5cf;
      var walkMini = '#e3e8ee';
      this._addRoadStrip(scene, -78, -22, 86, 8.5, 0, 0.032, walkColor, null, walkMini);            // A2 front promenade
      this._addRoadStrip(scene, -24, -18, 72, 6.2, ANG_NW_SE, 0.032, walkColor, null, walkMini);     // Corridor B / D2 / A3
      this._addRoadStrip(scene, 14, -42, 62, 6.0, 0.25, 0.032, walkColor, null, walkMini);           // Behind A3 / B2
      this._addRoadStrip(scene, 56, -34, 80, 5.5, ANG_SW_NE, 0.032, walkColor, null, walkMini);      // TDN -> Tennis -> Nhà 14
      this._addRoadStrip(scene, 74, -4, 96, 5.2, ANG_SW_NE, 0.032, walkColor, null, walkMini);       // Between Nhà 7 / 10 / 6 / 2
      this._addRoadStrip(scene, 84, 18, 92, 5.0, ANG_SW_NE, 0.032, walkColor, null, walkMini);       // Between KTX 4 / 2 / 1

      // Paved parking plaza (Bãi đỗ xe P) near Giảng đường C & Nhà 9
      var parkMat = new THREE.MeshLambertMaterial({ color: 0x5c6470 });
      var park = new THREE.Mesh(new THREE.PlaneGeometry(34, 24), parkMat);
      park.rotation.x = -Math.PI / 2;
      park.position.set(-4, 0.035, 24);
      scene.add(park);

      // Iconic circular NEU Emblem right in front of Sảnh Nhà A2!
      var emblem = new THREE.Mesh(
        new THREE.CircleGeometry(6.8, 36),
        new THREE.MeshBasicMaterial({ map: T.createEmblem(), transparent: true })
      );
      emblem.rotation.x = -Math.PI / 2;
      emblem.position.set(-78, 0.06, -18);
      scene.add(emblem);

      // World boundary invisible walls (entire campus X: -128..128, Z: -76..86)
      this._addOBBCollider(-129, 8, 5, 2, 16, 178, 0, { blocksBullets: false });
      this._addOBBCollider(129, 8, 5, 2, 16, 178, 0, { blocksBullets: false });
      this._addOBBCollider(0, 8, -77, 266, 16, 2, 0, { blocksBullets: false });
      this._addOBBCollider(0, 8, 87, 266, 16, 2, 0, { blocksBullets: false });
    },

    _buildLectureHall: function (scene, cfg) {
      // High-detail exterior 3D lecture hall inside one rotated group (1 clean OBB collider!)
      var a = cfg.angle || 0;
      var w = cfg.w, d = cfg.d, h = cfg.h;
      var floors = cfg.floors || 4;
      var group = new THREE.Group();
      group.position.set(cfg.cx, 0, cfg.cz);
      group.rotation.y = a;
      scene.add(group);

      // Stone base plinth
      var plinthMat = new THREE.MeshLambertMaterial({ color: cfg.plinthColor || 0x5c6066 });
      var plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.1, d + 0.6), plinthMat);
      plinth.position.y = 0.55;
      group.add(plinth);

      // Main facade body
      var body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cfg.mat);
      body.position.y = h * 0.5;
      group.add(body);

      // Protruding 3D horizontal floor balcony slabs / sunshades (ô văng)
      var slabMat = new THREE.MeshLambertMaterial({ color: cfg.slabColor || 0xf0e8d4 });
      var accentMat = new THREE.MeshLambertMaterial({ color: cfg.accentColor || 0x998070 });
      for (var f = 1; f < floors; f++) {
        var fy = (h / floors) * f;
        var slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.75, 0.36, d + 0.75), slabMat);
        slab.position.y = fy;
        group.add(slab);
      }

      // Vertical exterior pilasters / columns dividing bays
      var bayCount = Math.max(3, Math.round(w / 5.5));
      var pilMat = new THREE.MeshLambertMaterial({ color: cfg.pilasterColor || 0xeae0c8 });
      for (var b = 0; b <= bayCount; b++) {
        var px = -w * 0.5 + (w / bayCount) * b;
        var pilFront = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, 0.42), pilMat);
        pilFront.position.set(px, h * 0.5, d * 0.5 + 0.14);
        group.add(pilFront);
        var pilBack = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, 0.42), pilMat);
        pilBack.position.set(px, h * 0.5, -d * 0.5 - 0.14);
        group.add(pilBack);
      }

      // Entrance canopy + twin entry pillars + wide front steps
      var faceDir = cfg.signFace === 'back' ? -1 : 1;
      var ez = (d * 0.5) * faceDir;
      var canopy = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.45, 9.2), 0.5, 2.8), accentMat);
      canopy.position.set(0, 3.8, ez + 1.3 * faceDir);
      group.add(canopy);
      var colSpan = Math.min(w * 0.2, 3.8);
      var ep1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.8, 0.55), pilMat);
      ep1.position.set(-colSpan, 1.9, ez + 2.2 * faceDir);
      group.add(ep1);
      var ep2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.8, 0.55), pilMat);
      ep2.position.set(colSpan, 1.9, ez + 2.2 * faceDir);
      group.add(ep2);
      var steps = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.42, 8.6), 0.42, 2.2), plinthMat);
      steps.position.set(0, 0.21, ez + 1.1 * faceDir);
      group.add(steps);

      // Rooftop parapet + stairwell penthouse (tum thang mái)
      var parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.85, d + 0.9), accentMat);
      parapet.position.y = h + 0.42;
      group.add(parapet);
      var tum = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.28, 6.2), 2.3, Math.min(d * 0.5, 4.6)), pilMat);
      tum.position.set(w * 0.18, h + 1.5, 0);
      group.add(tum);
      var tumCap = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.31, 6.8), 0.32, Math.min(d * 0.54, 5.1)), accentMat);
      tumCap.position.set(w * 0.18, h + 2.75, 0);
      group.add(tumCap);

      // Vietnamese signboard on facade
      if (cfg.label) {
        var sw = Math.min(w * 0.78, 15.5);
        var tex = ns.Textures.createSignTexture(
          cfg.label,
          cfg.sub || 'ĐẠI HỌC KINH TẾ QUỐC DÂN',
          cfg.signBg || '#3a2240',
          '#ffffff',
          cfg.signAccent || '#f5cc53',
          768,
          170
        );
        var sign = new THREE.Mesh(
          new THREE.PlaneGeometry(sw, 2.5),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        sign.position.set(0, h - 1.9, (d * 0.5 + 0.45) * faceDir);
        if (faceDir < 0) sign.rotation.y = Math.PI;
        group.add(sign);
      }

      this._addOBBCollider(cfg.cx, h * 0.5, cfg.cz, w, h, d, a, cfg.colOpts);
      this.minimapBuildings.push({
        cx: cfg.cx, cz: cfg.cz, w: w, h: d, angle: a,
        label: cfg.miniLabel !== undefined ? cfg.miniLabel : cfg.label,
        color: cfg.miniColor || '#d7a8cb'
      });
    },

    _buildNhaA2: function (scene) {
      var T = ns.Textures;
      var a2Mat = new THREE.MeshPhongMaterial({
        map: T.createA2Facade(4, 2),
        shininess: 85,
        specular: 0x99ccff
      });
      var a2WestMat = new THREE.MeshPhongMaterial({
        map: T.createA2Facade(2.5, 2),
        shininess: 80,
        specular: 0x99ccff
      });
      var whiteMat = new THREE.MeshLambertMaterial({ color: 0xf4f7fc });
      var redMat = new THREE.MeshLambertMaterial({ color: 0xc92a2a });
      var blueMat = new THREE.MeshLambertMaterial({ color: 0x0f3161 });
      var goldMat = new THREE.MeshLambertMaterial({ color: 0xdfb148 });
      var skylightMat = new THREE.MeshPhongMaterial({
        color: 0x62b5eb, emissive: 0x19476b, shininess: 100, transparent: true, opacity: 0.88
      });

      // West block (modern French white-and-red 10-floor wing)
      this._addBuilding(scene, {
        cx: -97, cz: -48, w: 18, d: 24, h: 24, mat: a2WestMat, roofColor: 0xf0f4fa,
        label: 'NHÀ A2', sub: 'KHU TÂY', signBg: '#0c2b59', miniLabel: '', miniColor: '#e2a9d2'
      });
      // Main grand center-east tower (10 floors)
      this._addBuilding(scene, {
        cx: -72, cz: -52, w: 34, d: 26, h: 28, mat: a2Mat, roofColor: 0xf0f4fa,
        label: 'NHÀ A2 — THẾ KỶ', sub: 'ĐẠI HỌC KINH TẾ QUỐC DÂN', signBg: '#0c2b59',
        miniLabel: 'NHÀ A2', miniColor: '#e2a9d2'
      });

      // Signature protruding crimson-red balcony accent bands around A2 main tower
      for (var ry = 6.5; ry <= 24.5; ry += 4.5) {
        var band = new THREE.Mesh(new THREE.BoxGeometry(34.9, 0.48, 26.9), redMat);
        band.position.set(-72, ry, -52);
        scene.add(band);
      }
      for (var wry = 6; wry <= 21; wry += 5) {
        var wband = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.42, 24.8), redMat);
        wband.position.set(-97, wry, -48);
        scene.add(wband);
      }

      // Vertical white French-modern exterior fins along front facade of A2
      for (var fx = -85; fx <= -59; fx += 5.2) {
        var fin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 27.6, 0.9), whiteMat);
        fin.position.set(fx, 13.8, -38.8);
        scene.add(fin);
      }

      // Elevated glass skybridge connector linking West wing and East main tower
      var bridge = new THREE.Mesh(new THREE.BoxGeometry(10, 14, 15), whiteMat);
      bridge.position.set(-86, 13, -48);
      scene.add(bridge);
      var bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(10.2, 8.5, 11.5), skylightMat);
      bridgeGlass.position.set(-86, 13.5, -48);
      scene.add(bridgeGlass);
      this._addOBBCollider(-86, 10, -48, 10, 20, 18, 0);

      // 4 Iconic cylindrical corner rotundas with panoramic glass bands, red trim & white crowns!
      var glassBandMat = new THREE.MeshPhongMaterial({ color: 0x1d466e, shininess: 95, specular: 0x99d6ff });
      var rotCoords = [[-88, -64], [-56, -64], [-88, -38], [-56, -38]];
      for (var r = 0; r < rotCoords.length; r++) {
        var rc = rotCoords[r];
        var tower = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.45, 27.5, 16), whiteMat);
        tower.position.set(rc[0], 13.75, rc[1]);
        scene.add(tower);
        for (var gy = 5; gy <= 23; gy += 4.5) {
          var gRing = new THREE.Mesh(new THREE.CylinderGeometry(3.48, 3.48, 2.2, 16), glassBandMat);
          gRing.position.set(rc[0], gy, rc[1]);
          scene.add(gRing);
          var rRing = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.55, 0.36, 16), redMat);
          rRing.position.set(rc[0], gy - 1.25, rc[1]);
          scene.add(rRing);
        }
        var rotCrown = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.45, 1.1, 16), blueMat);
        rotCrown.position.set(rc[0], 28.0, rc[1]);
        scene.add(rotCrown);
        var rotCap = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 3.2, 1.2, 16), whiteMat);
        rotCap.position.set(rc[0], 29.1, rc[1]);
        scene.add(rotCap);
        this._addOBBCollider(rc[0], 13.5, rc[1], 5.8, 27, 5.8, 0);
      }

      // Giant central glass skylight vault (giếng trời mái kính) crowning A2!
      var skyFrame = new THREE.Mesh(new THREE.BoxGeometry(20.5, 1.6, 14.5), whiteMat);
      skyFrame.position.set(-72, 29.1, -52);
      scene.add(skyFrame);
      var skyDome = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 18.6, 12, 1, false, 0, Math.PI), skylightMat);
      skyDome.rotation.z = Math.PI / 2;
      skyDome.scale.set(0.45, 1, 1);
      skyDome.position.set(-72, 29.9, -52);
      scene.add(skyDome);

      // Grand rooftop neon NEU sign facing South-East toward plaza
      var roofSign = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 5.4),
        new THREE.MeshBasicMaterial({
          map: T.createSignTexture('ĐẠI HỌC KINH TẾ QUỐC DÂN', 'NHÀ A2 — TÒA NHÀ THẾ KỶ (207 GIẢI PHÓNG)', '#0c2b59', '#ffffff', '#f5cc53', 1200, 240)
        })
      );
      roofSign.position.set(-72, 32.0, -38.6);
      scene.add(roofSign);

      // Gold & blue crown strip
      var crown = new THREE.Mesh(new THREE.BoxGeometry(35, 1.0, 27), blueMat);
      crown.position.set(-72, 28.4, -52);
      scene.add(crown);
      var goldBand = new THREE.Mesh(new THREE.BoxGeometry(35.4, 0.45, 27.4), goldMat);
      goldBand.position.set(-72, 27.6, -52);
      scene.add(goldBand);

      // Monumental Entrance Portico canopy + paired white French columns over Sảnh A2
      var portico = new THREE.Mesh(new THREE.BoxGeometry(26, 1.1, 8.8), whiteMat);
      portico.position.set(-71, 8.4, -34.2);
      scene.add(portico);
      var pRed = new THREE.Mesh(new THREE.BoxGeometry(26.4, 0.4, 9.2), redMat);
      pRed.position.set(-71, 8.95, -34.2);
      scene.add(pRed);
      var pCols = [-82, -77, -65, -60];
      for (var pc = 0; pc < pCols.length; pc++) {
        var colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 6.8, 12), whiteMat);
        colMesh.position.set(pCols[pc], 5.0, -30.5);
        scene.add(colMesh);
      }

      // Glowing 2-story glass entrance lobby behind Sảnh A2
      var lobbyGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 6.4),
        new THREE.MeshBasicMaterial({ color: 0x3b6e9c })
      );
      lobbyGlass.position.set(-71, 4.8, -38.85);
      scene.add(lobbyGlass);

      // Elevated Sảnh A2 terrace (walkable player spawn deck: X -86..-56, Z -39..-29, Y = 1.6m)
      var terraceMat = new THREE.MeshLambertMaterial({ color: 0xd0d6de });
      var terrace = new THREE.Mesh(new THREE.BoxGeometry(30, 1.6, 10), terraceMat);
      terrace.position.set(-71, 0.8, -34);
      scene.add(terrace);
      this.floorPads.push({ minX: -86, maxX: -56, minZ: -39, maxZ: -29, y: 1.6 });

      // Front stairs ramp (facing South toward promenade, Z: -29 -> -24)
      this.ramps.push({ minX: -80, maxX: -62, minZ: -29, maxZ: -24, y0: 1.6, y1: 0, axis: 'z' });
      var stepMat = new THREE.MeshLambertMaterial({ color: 0xaab2bd });
      for (var s = 0; s < 6; s++) {
        var sh = 1.6 * ((s + 1) / 6);
        var sz = -24 - (s * (5 / 6)) - 0.42;
        var st = new THREE.Mesh(new THREE.BoxGeometry(18, sh, 0.9), stepMat);
        st.position.set(-71, sh / 2, sz);
        scene.add(st);
      }

      // East ramp onto Sảnh A2 (facing toward Nhà Văn hóa A3 / Giảng đường B)
      this.ramps.push({ minX: -56, maxX: -51, minZ: -38, maxZ: -30, y0: 1.6, y1: 0, axis: 'x' });
      var er = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.3, 8), stepMat);
      er.position.set(-53.5, 0.8, -34);
      er.rotation.z = -Math.atan2(1.6, 5);
      scene.add(er);

      // Low climbable terrace side ledges
      this._addOBBCollider(-83, 0.8, -29.2, 6, 1.6, 0.8, 0, { climbable: true });
      this._addOBBCollider(-59, 0.8, -29.2, 6, 1.6, 0.8, 0, { climbable: true });
    },

    _buildWestDiagonalComplex: function (scene) {
      var T = ns.Textures;
      // Modern Giảng đường D2 facade (clean off-white panels & wide aluminum windows)
      var d2Mat = new THREE.MeshPhongMaterial({
        map: T.createModernLectureFacade('#e6eaf0', '#4f647a', 4, 1.15),
        shininess: 35
      });
      // Traditional NEU B/C/D open-corridor cream-yellow concrete facades
      var corrCream = new THREE.MeshLambertMaterial({
        map: T.createCorridorLectureFacade('#e3cfa0', '#c9b382', 4, 1)
      });
      var corrWarm = new THREE.MeshLambertMaterial({
        map: T.createCorridorLectureFacade('#dac397', '#b89f72', 3.5, 1)
      });

      // NHÀ D2 (modern rectangular lecture hall with 3D sunshades & pilasters)
      this._buildLectureHall(scene, {
        cx: -48, cz: 4, w: 30, d: 10, h: 14.5, floors: 4, angle: ANG_NW_SE,
        mat: d2Mat, slabColor: 0xf4f6f9, accentColor: 0x3b536b, pilasterColor: 0xe6ebf2,
        plinthColor: 0x525c68, label: 'NHÀ D2', sub: 'GIẢNG ĐƯỜNG HIỆN ĐẠI',
        signBg: '#1c3554', miniLabel: 'D2', signFace: 'back', miniColor: '#deb2d2'
      });

      // GIẢNG ĐƯỜNG B (traditional open exterior corridors)
      this._buildLectureHall(scene, {
        cx: -34, cz: -12, w: 28, d: 10, h: 13.5, floors: 4, angle: ANG_NW_SE,
        mat: corrCream, slabColor: 0xf0e4c8, accentColor: 0x8f7752, pilasterColor: 0xe5d3a8,
        label: 'GIẢNG ĐƯỜNG B', miniLabel: 'GD B', signBg: '#4a341b', signFace: 'front', miniColor: '#deb2d2'
      });

      // GIẢNG ĐƯỜNG D (traditional open exterior corridors)
      this._buildLectureHall(scene, {
        cx: -30, cz: 12, w: 24, d: 9.5, h: 13.0, floors: 4, angle: ANG_NW_SE,
        mat: corrWarm, slabColor: 0xede0c2, accentColor: 0x876f4c, pilasterColor: 0xe0cda0,
        label: 'GIẢNG ĐƯỜNG D', miniLabel: 'GD D', signBg: '#4a341b', signFace: 'front', miniColor: '#deb2d2'
      });

      // GIẢNG ĐƯỜNG C (traditional open exterior corridors)
      this._buildLectureHall(scene, {
        cx: -14, cz: 10, w: 22, d: 10, h: 13.0, floors: 4, angle: ANG_SW_NE,
        mat: corrCream, slabColor: 0xf0e4c8, accentColor: 0x8f7752, pilasterColor: 0xe5d3a8,
        label: 'GIẢNG ĐƯỜNG C', miniLabel: 'GD C', signBg: '#4a341b', signFace: 'front', miniColor: '#deb2d2'
      });
    },

    _buildCenterNorthComplex: function (scene) {
      var T = ns.Textures;
      var modernLight = new THREE.MeshPhongMaterial({
        map: T.createModernLectureFacade('#dfe6ef', '#3d5875', 2.5, 1),
        shininess: 35
      });
      var pinkWall = new THREE.MeshLambertMaterial({ color: 0xe4dbe2 });
      var whiteMat = new THREE.MeshLambertMaterial({ color: 0xf4f6fa });
      var burgundyMat = new THREE.MeshLambertMaterial({ color: 0x732944 });
      var glassLobbyMat = new THREE.MeshPhongMaterial({
        color: 0x264c73, emissive: 0x102236, shininess: 85
      });

      // VIỆN DÂN SỐ & NEU-MART
      this._buildLectureHall(scene, {
        cx: -20, cz: -52, w: 18, d: 10, h: 11, floors: 3, angle: ANG_NW_SE,
        mat: modernLight, slabColor: 0xf0f4f8, accentColor: 0x45607d, pilasterColor: 0xe2e8f0,
        label: 'VIỆN DÂN SỐ', sub: 'NEU-MART', signBg: '#1c3b5e', miniLabel: 'VDS', miniColor: '#deb2d2'
      });

      // NHÀ VĂN HÓA — A3 (Grand colonnaded auditorium centerpiece!)
      var a3Group = new THREE.Group();
      a3Group.position.set(-4, 0, -38);
      a3Group.rotation.y = ANG_NW_SE;
      scene.add(a3Group);

      // Wide stepped base plinth
      var a3Base = new THREE.Mesh(new THREE.BoxGeometry(24, 1.3, 16.5), new THREE.MeshLambertMaterial({ color: 0x8f96a0 }));
      a3Base.position.y = 0.65;
      a3Group.add(a3Base);

      // Main grand hall body
      var a3Body = new THREE.Mesh(new THREE.BoxGeometry(22, 14.5, 14), pinkWall);
      a3Body.position.y = 7.25;
      a3Group.add(a3Body);

      // Recessed tall glass lobby facade on front (+Z)
      var a3Glass = new THREE.Mesh(new THREE.PlaneGeometry(18, 9.6), glassLobbyMat);
      a3Glass.position.set(0, 6.2, 7.06);
      a3Group.add(a3Glass);

      // 6 Monumental front facade columns supporting grand cornice
      for (var c = 0; c < 6; c++) {
        var cx = -9.2 + (18.4 / 5) * c;
        var col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.64, 12.6, 10), whiteMat);
        col.position.set(cx, 7.0, 7.65);
        a3Group.add(col);
      }

      // Grand projecting burgundy + white cornice & stepped auditorium roof volume
      var a3Cornice = new THREE.Mesh(new THREE.BoxGeometry(23.6, 1.8, 16.2), burgundyMat);
      a3Cornice.position.y = 14.4;
      a3Group.add(a3Cornice);
      var a3Trim = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.45, 16.6), whiteMat);
      a3Trim.position.y = 15.45;
      a3Group.add(a3Trim);
      var a3Upper = new THREE.Mesh(new THREE.BoxGeometry(17.5, 3.2, 10.5), pinkWall);
      a3Upper.position.set(0, 17.0, -0.5);
      a3Group.add(a3Upper);
      var a3UpperCap = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.6, 11.2), burgundyMat);
      a3UpperCap.position.set(0, 18.7, -0.5);
      a3Group.add(a3UpperCap);

      var a3Sign = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 2.7),
        new THREE.MeshBasicMaterial({
          map: T.createSignTexture('NHÀ VĂN HÓA — A3', 'HỘI TRƯỜNG LỚN NEU', '#4c1830', '#ffffff', '#f5cc53', 900, 180)
        })
      );
      a3Sign.position.set(0, 14.4, 8.22);
      a3Group.add(a3Sign);

      this._addOBBCollider(-4, 8, -38, 22, 16, 14, ANG_NW_SE);
      this.minimapBuildings.push({ cx: -4, cz: -38, w: 22, h: 14, angle: ANG_NW_SE, label: 'NHÀ A3', color: '#d996c9' });

      // NHÀ B2 (4-floor lecture hall)
      this._buildLectureHall(scene, {
        cx: 2, cz: -14, w: 15, d: 9.5, h: 12.5, floors: 4, angle: ANG_NW_SE,
        mat: modernLight, slabColor: 0xf2f5f9, accentColor: 0x3b5878, pilasterColor: 0xe6ecf4,
        label: 'NHÀ B2', miniLabel: 'B2', signBg: '#1d3a5c', miniColor: '#deb2d2'
      });

      // NHÀ 9 (small block near Trần Đại Nghĩa)
      this._buildLectureHall(scene, {
        cx: 12, cz: 20, w: 11, d: 7, h: 9.5, floors: 3, angle: ANG_NW_SE,
        mat: modernLight, slabColor: 0xf0e4e8, accentColor: 0x7a4a6e, pilasterColor: 0xe5d6e0,
        label: 'NHÀ 9', miniLabel: 'N9', signBg: '#4c2648', miniColor: '#deb2d2'
      });
    },

    _buildNorthEastAndTennis: function (scene) {
      var T = ns.Textures;
      var gCorrMat = new THREE.MeshLambertMaterial({
        map: T.createCorridorLectureFacade('#dcd3e2', '#b8abbf', 3, 1)
      });
      var n12Mat = new THREE.MeshPhongMaterial({
        map: T.createModernLectureFacade('#e2e8f2', '#26476b', 3.5, 1.2),
        shininess: 45
      });

      // NHÀ G — GIẢNG ĐƯỜNG
      this._buildLectureHall(scene, {
        cx: 42, cz: -56, w: 18, d: 9.5, h: 12.5, floors: 4, angle: 0,
        mat: gCorrMat, slabColor: 0xede6f2, accentColor: 0x625475, pilasterColor: 0xe2dae8,
        label: 'NHÀ G', sub: 'GIẢNG ĐƯỜNG', signBg: '#3e2d52', miniLabel: 'NHÀ G', miniColor: '#d7a8cb'
      });

      // NHÀ 12 — VIỆN QUẢN TRỊ KINH DOANH
      this._buildLectureHall(scene, {
        cx: 42, cz: -34, w: 20, d: 10.5, h: 15.5, floors: 5, angle: ANG_NW_SE,
        mat: n12Mat, slabColor: 0xf2f6fa, accentColor: 0x20426b, pilasterColor: 0xe4ebf4,
        label: 'NHÀ 12 — QTKD', sub: 'VIỆN QUẢN TRỊ KINH DOANH',
        signBg: '#163559', miniLabel: 'NHÀ 12', miniColor: '#b7c7e8'
      });

      // Iconic SÂN TENNIS (walkable green court with crisp white lines, net, open fence gates!)
      var tx = 60, tz = -48, ta = ANG_SW_NE;
      var tw = 14, tl = 22;
      var courtCanvas = document.createElement('canvas');
      courtCanvas.width = 256;
      courtCanvas.height = 384;
      var cctx = courtCanvas.getContext('2d');
      cctx.fillStyle = '#2e7d47';
      cctx.fillRect(0, 0, 256, 384);
      cctx.fillStyle = '#23699e';
      cctx.fillRect(28, 32, 200, 320);
      cctx.strokeStyle = '#ffffff';
      cctx.lineWidth = 6;
      cctx.strokeRect(28, 32, 200, 320);
      cctx.strokeRect(54, 32, 148, 320);
      cctx.beginPath();
      cctx.moveTo(28, 192); cctx.lineTo(228, 192);
      cctx.moveTo(54, 108); cctx.lineTo(202, 108);
      cctx.moveTo(54, 276); cctx.lineTo(202, 276);
      cctx.moveTo(128, 108); cctx.lineTo(128, 276);
      cctx.stroke();

      var courtMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(tw, tl),
        new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(courtCanvas) })
      );
      courtMesh.rotation.x = -Math.PI / 2;
      courtMesh.rotation.z = ta;
      courtMesh.position.set(tx, 0.05, tz);
      scene.add(courtMesh);

      // Low tennis net (climbable)
      var net = new THREE.Mesh(
        new THREE.BoxGeometry(tw - 2, 0.95, 0.14),
        new THREE.MeshBasicMaterial({ color: 0xe6edf5, transparent: true, opacity: 0.72 })
      );
      net.position.set(tx, 0.48, tz);
      net.rotation.y = ta;
      scene.add(net);

      this.minimapBuildings.push({
        cx: tx, cz: tz, w: tw, h: tl, angle: ta, label: 'TENNIS', color: '#45b36b'
      });
    },

    _buildEastKTXComplex: function (scene) {
      var T = ns.Textures;
      var ktxMat = new THREE.MeshLambertMaterial({ map: T.createAcademicFacade('#c9aba8', '#29303b', 3, 2) });
      var utilMat = new THREE.MeshLambertMaterial({ map: T.createAcademicFacade('#a5b8c7', '#1e2c3a', 3, 2) });

      // NHÀ 7B
      this._addBuilding(scene, {
        cx: 76, cz: -44, w: 9, d: 8, h: 10, angle: ANG_SW_NE, mat: ktxMat,
        roofColor: 0x7d6065, label: 'NHÀ 7B', miniLabel: '7B', miniColor: '#deb2d2'
      });
      // NHÀ 14
      this._addBuilding(scene, {
        cx: 86, cz: -58, w: 20, d: 9, h: 12, angle: 0, mat: utilMat,
        roofColor: 0x5c7285, label: 'NHÀ 14', miniLabel: 'N14', miniColor: '#d7a8cb'
      });
      // NHÀ 11 (north-east wing)
      this._addBuilding(scene, {
        cx: 112, cz: -52, w: 26, d: 10, h: 14, angle: 0, mat: utilMat,
        roofColor: 0x52697d, label: 'NHÀ 11', miniLabel: 'N11', miniColor: '#d7a8cb'
      });
      // NHÀ 7
      this._addBuilding(scene, {
        cx: 56, cz: -14, w: 24, d: 9, h: 13, angle: ANG_SW_NE, mat: ktxMat,
        roofColor: 0x805e6a, label: 'NHÀ 7', miniLabel: 'N7', miniColor: '#deb2d2'
      });
      // NHÀ 10
      this._addBuilding(scene, {
        cx: 84, cz: -26, w: 18, d: 11, h: 14, angle: ANG_SW_NE, mat: utilMat,
        roofColor: 0x58718a, label: 'NHÀ 10', miniLabel: 'N10', miniColor: '#deb2d2'
      });
      // NHÀ 6 / 6B
      this._addBuilding(scene, {
        cx: 56, cz: 10, w: 20, d: 10, h: 12, angle: ANG_SW_NE, mat: ktxMat,
        roofColor: 0x7d606d, label: 'NHÀ 6 / 6B', miniLabel: 'N6', miniColor: '#deb2d2'
      });
      // NHÀ 2 - KÝ TÚC XÁ
      this._addBuilding(scene, {
        cx: 92, cz: -2, w: 26, d: 9.5, h: 16, angle: ANG_SW_NE, mat: ktxMat,
        roofColor: 0x7d4c55, label: 'KTX NHÀ 2', miniLabel: 'KTX 2', miniColor: '#e0a2c7'
      });
      // NHÀ ĂN
      this._addBuilding(scene, {
        cx: 112, cz: -18, w: 16, d: 14, h: 10, angle: ANG_SW_NE, mat: utilMat,
        roofColor: 0x8a6d48, label: 'NHÀ ĂN', sub: 'KHU ẨM THỰC NEU',
        signBg: '#5e3c1b', miniLabel: 'NHÀ ĂN', miniColor: '#f0b892'
      });
      // NHÀ 4 - KÝ TÚC XÁ & NEU-MART
      this._addBuilding(scene, {
        cx: 66, cz: 26, w: 24, d: 9.5, h: 16, angle: ANG_SW_NE, mat: ktxMat,
        roofColor: 0x7a4b5a, label: 'KTX NHÀ 4', sub: 'NEU-MART', miniLabel: 'KTX 4', miniColor: '#e0a2c7'
      });
      // NHÀ 3 - KÝ TÚC XÁ
      this._addBuilding(scene, {
        cx: 74, cz: 46, w: 28, d: 9.5, h: 16, angle: ANG_SW_NE, mat: ktxMat,
        roofColor: 0x7a4b5a, label: 'KTX NHÀ 3', miniLabel: 'KTX 3', miniColor: '#e0a2c7'
      });
      // NHÀ 1 - KÝ TÚC XÁ & GÓC HỌC TẬP
      this._addBuilding(scene, {
        cx: 102, cz: 18, w: 26, d: 9.5, h: 16, angle: ANG_SW_NE, mat: ktxMat,
        roofColor: 0x7a4b5a, label: 'KTX NHÀ 1', sub: 'GÓC HỌC TẬP NEU', miniLabel: 'KTX 1', miniColor: '#e0a2c7'
      });
    },

    _buildMainGate207AndOverpass: function (scene) {
      var T = ns.Textures;
      var pillarMat = new THREE.MeshLambertMaterial({ color: 0xdce2ea });
      var blueMat = new THREE.MeshLambertMaterial({ color: 0x0e2f61 });
      var bridgeMat = new THREE.MeshLambertMaterial({ color: 0x67707d });

      // Cổng Chính 207 Giải Phóng facing East into A2 promenade (at X = -114, Z = -22)
      var p1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9.5, 2.6), pillarMat);
      p1.position.set(-114, 4.75, -30);
      scene.add(p1);
      this._addOBBCollider(-114, 4.75, -30, 2.6, 9.5, 2.6, 0);

      var p2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9.5, 2.6), pillarMat);
      p2.position.set(-114, 4.75, -14);
      scene.add(p2);
      this._addOBBCollider(-114, 4.75, -14, 2.6, 9.5, 2.6, 0);

      var arch = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 20), blueMat);
      arch.position.set(-114, 9.2, -22);
      scene.add(arch);

      var gateSignTex = T.createSignTexture(
        'ĐẠI HỌC KINH TẾ QUỐC DÂN',
        'CỔNG 207 GIẢI PHÓNG',
        '#0c2b59', '#ffffff', '#f2c94c', 1024, 220
      );
      var gs1 = new THREE.Mesh(new THREE.PlaneGeometry(19, 3.0), new THREE.MeshBasicMaterial({ map: gateSignTex }));
      gs1.rotation.y = Math.PI / 2;
      gs1.position.set(-112.85, 9.2, -22);
      scene.add(gs1);
      var gs2 = gs1.clone();
      gs2.rotation.y = -Math.PI / 2;
      gs2.position.x = -115.15;
      scene.add(gs2);

      // Iconic Cầu vượt Ngã tư Vọng visual backdrop along far West (Giải Phóng)
      var overpass = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, 95), bridgeMat);
      overpass.position.set(-128, 7.6, 40);
      scene.add(overpass);
      for (var oz = 0; oz <= 80; oz += 20) {
        var pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.6, 2.2), bridgeMat);
        pier.position.set(-128, 3.8, oz);
        scene.add(pier);
      }
    },

    _buildTreesAndLamps: function (scene) {
      var trunkMat = new THREE.MeshLambertMaterial({ color: 0x4b382a });
      var leafMat = new THREE.MeshLambertMaterial({ color: 0x2e5e2e });
      var leafMat2 = new THREE.MeshLambertMaterial({ color: 0x3b7333 });
      var poleMat = new THREE.MeshLambertMaterial({ color: 0x262d36 });
      var bulbMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 });

      var trees = [
        [-94, -14], [-62, -14], [-52, -28], [-12, -24], [8, -28],
        [10, 4], [14, 34], [-18, 32], [38, -14], [48, -42],
        [72, -18], [76, 12], [96, 36], [108, -36]
      ];
      for (var i = 0; i < trees.length; i++) {
        var tx = trees[i][0], tz = trees[i][1];
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 4.4, 7), trunkMat);
        trunk.position.set(tx, 2.2, tz);
        scene.add(trunk);
        var c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), (i % 2 === 0) ? leafMat : leafMat2);
        c1.position.set(tx, 5.4, tz);
        c1.scale.set(1.2, 0.85, 1.2);
        scene.add(c1);
        this._addOBBCollider(tx, 2.0, tz, 0.9, 4.0, 0.9, 0);
      }

      // Street lamps along Trần Đại Nghĩa & A2 promenade
      var lamps = [
        [-98, -26], [-80, -26], [-62, -26], [-42, -26],
        [18, -56], [30, -32], [18, -8], [30, 16], [18, 40], [30, 62]
      ];
      for (var j = 0; j < lamps.length; j++) {
        var lx = lamps[j][0], lz = lamps[j][1];
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 6.2, 6), poleMat);
        pole.position.set(lx, 3.1, lz);
        scene.add(pole);
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 7, 5), bulbMat);
        bulb.position.set(lx, 6.3, lz);
        scene.add(bulb);
      }
    },

    _buildTacticalDefenses: function (scene) {
      var T = ns.Textures;
      var sandMat = new THREE.MeshLambertMaterial({ map: T.createSandbag(3, 1) });
      var steelMat = new THREE.MeshLambertMaterial({ color: 0x3b424c });
      var woodMat = new THREE.MeshLambertMaterial({ color: 0x6b563c });

      // Sandbag barricades at key NEU choke points (climbable by WWZ swarms!)
      var bags = [
        { x: -102, z: -22, w: 1.4, d: 7.2, a: 0 },        // Inside Cổng 207 Giải Phóng
        { x: -66, z: -18, w: 7.5, d: 1.4, a: 0.35 },      // Front of A2
        { x: -18, z: -28, w: 7.0, d: 1.4, a: ANG_NW_SE }, // A3 corridor
        { x: 24, z: -24, w: 8.0, d: 1.4, a: 0 },          // Trần Đại Nghĩa North checkpoint
        { x: 24, z: 12, w: 8.0, d: 1.4, a: 0 },           // Trần Đại Nghĩa Mid checkpoint
        { x: 24, z: 46, w: 8.0, d: 1.4, a: 0 },           // Trần Đại Nghĩa South checkpoint
        { x: 52, z: -28, w: 7.0, d: 1.4, a: ANG_SW_NE },  // Path to Sân Tennis
        { x: 80, z: 12, w: 7.5, d: 1.4, a: ANG_SW_NE }    // KTX courtyard
      ];
      for (var i = 0; i < bags.length; i++) {
        var sb = bags[i];
        var m = new THREE.Mesh(new THREE.BoxGeometry(sb.w, 1.15, sb.d), sandMat);
        m.position.set(sb.x, 0.575, sb.z);
        m.rotation.y = sb.a;
        scene.add(m);
        this._addOBBCollider(sb.x, 0.575, sb.z, sb.w, 1.15, sb.d, sb.a, { climbable: true });
      }

      // Elevated Tactical Defense Platform at Bãi đỗ xe (P) (X: -8..0, Z: 22..32, Y = 2.42)
      var px = -4, pz = 27;
      var plat = new THREE.Mesh(new THREE.BoxGeometry(8, 0.35, 10), woodMat);
      plat.position.set(px, 2.25, pz);
      scene.add(plat);
      this.floorPads.push({ minX: px - 4, maxX: px + 4, minZ: pz - 5, maxZ: pz + 5, y: 2.42 });
      var legs = [[-3.6, -4.6], [3.6, -4.6], [-3.6, 4.6], [3.6, 4.6]];
      for (var l = 0; l < legs.length; l++) {
        var leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.4, 0.32), steelMat);
        leg.position.set(px + legs[l][0], 1.2, pz + legs[l][1]);
        scene.add(leg);
      }
      // Walkable ramp on North side of platform
      this.ramps.push({ minX: px - 3, maxX: px + 3, minZ: pz - 12, maxZ: pz - 5, y0: 0, y1: 2.42, axis: 'z' });
      var rLen = Math.sqrt(7 * 7 + 2.42 * 2.42);
      var rMesh = new THREE.Mesh(new THREE.BoxGeometry(6, 0.25, rLen), woodMat);
      rMesh.position.set(px, 1.21, pz - 8.5);
      rMesh.rotation.x = Math.atan2(2.42, 7);
      scene.add(rMesh);
      this.minimapBuildings.push({ cx: px, cz: pz, w: 8, h: 10, angle: 0, label: 'BỤC P', color: '#8a6b48' });
    },

    _buildVehiclesAndFires: function (scene) {
      var oliveMat = new THREE.MeshLambertMaterial({ color: 0x3b4834 });
      var carMat = new THREE.MeshLambertMaterial({ color: 0x2a2f38 });

      // Military truck blocking Trần Đại Nghĩa South-Mid
      var t = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.7, 7.6), oliveMat);
      t.position.set(20, 1.35, 32);
      t.rotation.y = 0.22;
      scene.add(t);
      this._addOBBCollider(20, 1.35, 32, 3.2, 2.7, 7.6, 0.22);

      // Burning car near Cổng 207 Giải Phóng
      var fires = [
        { x: -108, z: -12, a: -0.4, c: 0xff6b22, i: 2.4 },
        { x: 26, z: 54, a: 0.3, c: 0xff7426, i: 2.2 },
        { x: 88, z: -14, a: 0.65, c: 0xff6b22, i: 2.0 }
      ];
      for (var i = 0; i < fires.length; i++) {
        var f = fires[i];
        var car = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 2.0), carMat);
        car.position.set(f.x, 0.7, f.z);
        car.rotation.y = f.a;
        scene.add(car);
        this._addOBBCollider(f.x, 0.7, f.z, 4.2, 1.4, 2.0, f.a);

        var flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.95, 2.0, 6),
          new THREE.MeshBasicMaterial({ color: f.c })
        );
        flame.position.set(f.x, 2.0, f.z);
        scene.add(flame);

        var light = new THREE.PointLight(f.c, f.i, 24);
        light.position.set(f.x, 3.2, f.z);
        scene.add(light);
        this.fireLights.push({ light: light, baseIntensity: f.i, phase: i * 1.9, mesh: flame });
      }
    },

    _buildStations: function (scene) {
      var T = ns.Textures;
      var ammoMat = new THREE.MeshLambertMaterial({ map: T.createCrate('#2c4d31', '#6eff87', 'ĐẠN') });
      var medMat = new THREE.MeshLambertMaterial({ map: T.createCrate('#dfe6ed', '#e83e3e', 'Y TẾ') });

      // 5 Ammo Crates distributed across NEU
      var ammoCoords = [
        { x: -68, y: 1.6, z: -33, name: 'Sảnh A2' },
        { x: -24, y: 0, z: -20, name: 'Giảng đường B' },
        { x: 24, y: 0, z: -8, name: 'Trần Đại Nghĩa' },
        { x: 56, y: 0, z: -36, name: 'Sân Tennis' },
        { x: 82, y: 0, z: 12, name: 'Khu KTX' }
      ];
      for (var i = 0; i < ammoCoords.length; i++) {
        var ac = ammoCoords[i];
        var box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 1.25), ammoMat);
        box.position.set(ac.x, ac.y + 0.525, ac.z);
        scene.add(box);
        this._addOBBCollider(ac.x, ac.y + 0.525, ac.z, 1.9, 1.05, 1.25, 0, { climbable: true });

        var light = new THREE.PointLight(0x5dff7e, 1.1, 10);
        light.position.set(ac.x, ac.y + 2.0, ac.z);
        scene.add(light);

        var beacon = new THREE.Mesh(
          new THREE.RingGeometry(1.15, 1.38, 22),
          new THREE.MeshBasicMaterial({ color: 0x5dff7e, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
        );
        beacon.rotation.x = -Math.PI / 2;
        beacon.position.set(ac.x, ac.y + 0.08, ac.z);
        scene.add(beacon);

        this.ammoCrates.push({ x: ac.x, y: ac.y, z: ac.z, name: ac.name, cooldown: 0, beacon: beacon, light: light });
      }

      // 3 Medkit/Armor Stations
      var medCoords = [
        { x: -78, y: 1.6, z: -33, name: 'Sảnh A2' },
        { x: 24, y: 0, z: 6, name: 'Trần Đại Nghĩa' },
        { x: 96, y: 0, z: -18, name: 'Nhà Ăn' }
      ];
      for (var j = 0; j < medCoords.length; j++) {
        var mc = medCoords[j];
        var mbox = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.15, 1.1), medMat);
        mbox.position.set(mc.x, mc.y + 0.575, mc.z);
        scene.add(mbox);
        this._addOBBCollider(mc.x, mc.y + 0.575, mc.z, 1.6, 1.15, 1.1, 0, { climbable: true });

        var mlight = new THREE.PointLight(0x5ee0ff, 1.1, 10);
        mlight.position.set(mc.x, mc.y + 2.0, mc.z);
        scene.add(mlight);

        var mbeacon = new THREE.Mesh(
          new THREE.RingGeometry(1.1, 1.32, 22),
          new THREE.MeshBasicMaterial({ color: 0x5ee0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
        );
        mbeacon.rotation.x = -Math.PI / 2;
        mbeacon.position.set(mc.x, mc.y + 0.08, mc.z);
        scene.add(mbeacon);

        this.medStations.push({ x: mc.x, y: mc.y, z: mc.z, name: mc.name, beacon: mbeacon, light: mlight });
      }
    },

    _buildBarrels: function (scene) {
      this._barrelTex = ns.Textures.createBarrel();
      this._barrelGroup = new THREE.Group();
      scene.add(this._barrelGroup);

      this._barrelPositions = [
        // Cổng 207 & Nhà A2 promenade
        { x: -106, z: -24 }, { x: -94, z: -20 }, { x: -78, z: -18 }, { x: -58, z: -22 },
        // West academic corridor (D2, B, C, D)
        { x: -46, z: -12 }, { x: -38, z: 2 }, { x: -22, z: -14 }, { x: -18, z: 2 },
        // A3, B2, Parking (P)
        { x: -10, z: -26 }, { x: 8, z: -24 }, { x: -6, z: 18 }, { x: 6, z: 28 },
        // Trần Đại Nghĩa spine
        { x: 24, z: -48 }, { x: 22, z: -20 }, { x: 26, z: -4 }, { x: 22, z: 20 }, { x: 26, z: 42 },
        // Tennis & East KTX
        { x: 46, z: -44 }, { x: 68, z: -34 }, { x: 68, z: -6 }, { x: 80, z: -14 },
        { x: 76, z: 14 }, { x: 94, z: 10 }, { x: 102, z: -22 }
      ];

      this.respawnBarrels();
    },

    respawnBarrels: function () {
      while (this._barrelGroup.children.length > 0) {
        this._barrelGroup.remove(this._barrelGroup.children[0]);
      }
      this.barrels = [];
      var geom = new THREE.CylinderGeometry(0.46, 0.46, 1.38, 10);
      var mat = new THREE.MeshLambertMaterial({ map: this._barrelTex });
      for (var i = 0; i < this._barrelPositions.length; i++) {
        var pos = this._barrelPositions[i];
        var mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(pos.x, 0.69, pos.z);
        this._barrelGroup.add(mesh);
        this.barrels.push({
          id: i, x: pos.x, y: 0.69, z: pos.z,
          radius: 0.52, height: 1.38, hp: 30, exploded: false, mesh: mesh
        });
      }
    },

    update: function (dt, time) {
      for (var i = 0; i < this.fireLights.length; i++) {
        var f = this.fireLights[i];
        f.light.intensity = f.baseIntensity * (0.82 + 0.28 * Math.sin(time * 9.5 + f.phase) + 0.14 * Math.cos(time * 17.3));
        f.mesh.scale.y = 0.85 + 0.25 * Math.sin(time * 11.2 + f.phase);
      }

      for (var a = 0; a < this.ammoCrates.length; a++) {
        var c = this.ammoCrates[a];
        if (c.cooldown > 0) c.cooldown = Math.max(0, c.cooldown - dt);
        var ready = c.cooldown <= 0;
        c.beacon.material.color.setHex(ready ? 0x5dff7e : 0x555e58);
        c.light.intensity = ready ? 0.9 + 0.4 * Math.sin(time * 4) : 0.25;
        var sc = ready ? 1.0 + 0.08 * Math.sin(time * 3.5) : 0.85;
        c.beacon.scale.set(sc, sc, 1);
      }

      for (var m = 0; m < this.medStations.length; m++) {
        var ms = this.medStations[m];
        var msc = 1.0 + 0.08 * Math.sin(time * 3.5 + 1);
        ms.beacon.scale.set(msc, msc, 1);
      }
    },

    getFloorHeight: function (x, z, currentY) {
      var h = 0;
      var stepTol = 1.1;

      for (var i = 0; i < this.ramps.length; i++) {
        var r = this.ramps[i];
        if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
          var t = r.axis === 'z'
            ? (z - r.minZ) / (r.maxZ - r.minZ)
            : (x - r.minX) / (r.maxX - r.minX);
          t = Math.max(0, Math.min(1, t));
          var ry = r.y0 + (r.y1 - r.y0) * t;
          if (ry > h && (currentY === undefined || ry <= currentY + stepTol)) {
            h = ry;
          }
        }
      }

      for (var j = 0; j < this.floorPads.length; j++) {
        var fp = this.floorPads[j];
        if (x >= fp.minX && x <= fp.maxX && z >= fp.minZ && z <= fp.maxZ) {
          if (fp.y > h && (currentY === undefined || fp.y <= currentY + stepTol)) {
            h = fp.y;
          }
        }
      }
      return h;
    },

    getClimbBoostFloor: function (x, z, y, climbBoost) {
      if (climbBoost <= 0.65) return 0;
      // If zombies crowd around Sảnh A2 terrace edge, lift them onto Sảnh A2 (y=1.6)
      if (x >= -87 && x <= -55 && z >= -30.5 && z <= -27.5 && y < 1.6) {
        return 1.6;
      }
      return 0;
    },

    resolveCircleCollision: function (x, z, radius, y, isZombie) {
      var px = x;
      var pz = z;

      for (var i = 0; i < this.colliders.length; i++) {
        var b = this.colliders[i];
        if (!b.solid) continue;
        if (y >= b.maxY - 0.15) continue;
        if (y + 1.8 < b.minY) continue;
        if (isZombie && b.climbable && y > b.maxY - 0.85) continue;

        var dx = px - b.cx;
        var dz = pz - b.cz;
        // Inverse rotate into OBB local space (matches Three.js rotation.y = b.angle)
        var lx = dx * b.cosA - dz * b.sinA;
        var lz = dx * b.sinA + dz * b.cosA;

        var clx = Math.max(-b.hx, Math.min(lx, b.hx));
        var clz = Math.max(-b.hz, Math.min(lz, b.hz));
        var ox = lx - clx;
        var oz = lz - clz;
        var distSq = ox * ox + oz * oz;

        if (distSq < radius * radius) {
          var nlx = lx, nlz = lz;
          if (distSq > 0.00001) {
            var dist = Math.sqrt(distSq);
            var push = radius - dist;
            nlx += (ox / dist) * push;
            nlz += (oz / dist) * push;
          } else {
            var ex1 = lx + b.hx;
            var ex2 = b.hx - lx;
            var ez1 = lz + b.hz;
            var ez2 = b.hz - lz;
            var mm = Math.min(ex1, ex2, ez1, ez2);
            if (mm === ex1) nlx = -b.hx - radius;
            else if (mm === ex2) nlx = b.hx + radius;
            else if (mm === ez1) nlz = -b.hz - radius;
            else nlz = b.hz + radius;
          }
          // Rotate back to world space
          px = b.cx + nlx * b.cosA + nlz * b.sinA;
          pz = b.cz - nlx * b.sinA + nlz * b.cosA;
        }
      }

      px = Math.max(-126, Math.min(126, px));
      pz = Math.max(-74, Math.min(84, pz));
      return { x: px, z: pz };
    },

    raycastWorld: function (origin, dir, maxDist) {
      var closest = maxDist;
      var hitFloor = false;

      if (dir.y < -0.0001) {
        var tg = -origin.y / dir.y;
        if (tg > 0 && tg < closest) {
          closest = tg;
          hitFloor = true;
        }
      }

      var invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;

      for (var i = 0; i < this.colliders.length; i++) {
        var b = this.colliders[i];
        if (!b.blocksBullets) continue;

        // Transform ray origin & direction into OBB local space
        var oxw = origin.x - b.cx;
        var ozw = origin.z - b.cz;
        var ox = oxw * b.cosA - ozw * b.sinA;
        var oz = oxw * b.sinA + ozw * b.cosA;
        var dx = dir.x * b.cosA - dir.z * b.sinA;
        var dz = dir.x * b.sinA + dir.z * b.cosA;

        var invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
        var invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;

        var t1 = (-b.hx - ox) * invX;
        var t2 = (b.hx - ox) * invX;
        var t3 = (b.minY - origin.y) * invY;
        var t4 = (b.maxY - origin.y) * invY;
        var t5 = (-b.hz - oz) * invZ;
        var t6 = (b.hz - oz) * invZ;

        var tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
        var tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));

        if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin < closest) {
          closest = tmin;
          hitFloor = false;
        }
      }

      return { dist: closest, hit: closest < maxDist, hitFloor: hitFloor };
    },

    raycastBarrels: function (origin, dir, maxDist) {
      var best = null;
      var bestT = maxDist;
      for (var i = 0; i < this.barrels.length; i++) {
        var b = this.barrels[i];
        if (b.exploded) continue;
        var ox = origin.x - b.x;
        var oz = origin.z - b.z;
        var a = dir.x * dir.x + dir.z * dir.z;
        if (a < 1e-6) continue;
        var halfB = ox * dir.x + oz * dir.z;
        var c = ox * ox + oz * oz - b.radius * b.radius;
        var disc = halfB * halfB - a * c;
        if (disc < 0) continue;
        var t = (-halfB - Math.sqrt(disc)) / a;
        if (t > 0 && t < bestT) {
          var hy = origin.y + dir.y * t;
          if (hy >= 0 && hy <= b.height) {
            bestT = t;
            best = { barrel: b, dist: t, point: new THREE.Vector3(origin.x + dir.x * t, hy, origin.z + dir.z * t) };
          }
        }
      }
      return best;
    },

    getMinimapData: function () {
      return {
        bounds: { minX: -132, maxX: 132, minZ: -78, maxZ: 88 },
        buildings: this.minimapBuildings,
        roads: this.minimapRoads,
        ammoCrates: this.ammoCrates,
        medStations: this.medStations,
        barrels: this.barrels
      };
    }
  };
})(window.NEU_WWZ);
