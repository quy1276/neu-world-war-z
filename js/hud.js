window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  var el = {};
  var minimapCtx = null;
  var hitTimer = 0;
  var bannerTimer = 0;
  var slotNodes = [];
  var lastWeaponIdx = -1;

  ns.HUD = {
    init: function () {
      el.hud = document.getElementById('hud');
      el.startScreen = document.getElementById('start-screen');
      el.pauseScreen = document.getElementById('pause-screen');
      el.gameoverScreen = document.getElementById('gameover-screen');
      el.scopeOverlay = document.getElementById('scope-overlay');
      el.damageVignette = document.getElementById('damage-vignette');
      el.crosshair = document.getElementById('crosshair');
      el.hitmarker = document.getElementById('hitmarker');
      el.banner = document.getElementById('center-banner');
      el.interactPrompt = document.getElementById('interact-prompt');
      el.reloadWrap = document.getElementById('reload-wrap');
      el.reloadFill = document.getElementById('reload-bar-fill');
      el.waveTitle = document.getElementById('wave-title');
      el.waveBarFill = document.getElementById('wave-bar-fill');
      el.zombiesLeft = document.getElementById('zombies-left');
      el.killsCount = document.getElementById('kills-count');
      el.moneyCount = document.getElementById('money-count');
      el.killfeed = document.getElementById('killfeed');
      el.hpFill = document.getElementById('hp-fill');
      el.hpText = document.getElementById('hp-text');
      el.armorFill = document.getElementById('armor-fill');
      el.armorText = document.getElementById('armor-text');
      el.stamFill = document.getElementById('stam-fill');
      el.grenadeCount = document.getElementById('grenade-count');
      el.medkitCount = document.getElementById('medkit-count');
      el.meleeBox = document.getElementById('melee-box');
      el.weaponName = document.getElementById('weapon-name');
      el.weaponMode = document.getElementById('weapon-mode');
      el.ammoMag = document.getElementById('ammo-mag');
      el.ammoReserve = document.getElementById('ammo-reserve');
      el.weaponSlots = document.getElementById('weapon-slots');

      var mm = document.getElementById('minimap');
      minimapCtx = mm ? mm.getContext('2d') : null;

      // Build 8-slot weapon bar
      el.weaponSlots.innerHTML = '';
      slotNodes = [];
      for (var i = 0; i < ns.WEAPONS.length; i++) {
        var w = ns.WEAPONS[i];
        var d = document.createElement('div');
        d.className = 'w-slot';
        d.innerHTML = '<b>' + w.slot + '</b>' + w.shortName;
        el.weaponSlots.appendChild(d);
        slotNodes.push(d);
      }
      lastWeaponIdx = -1;
    },

    setScreen: function (mode) {
      el.startScreen.classList.toggle('hidden', mode !== 'start');
      el.pauseScreen.classList.toggle('hidden', mode !== 'pause');
      el.gameoverScreen.classList.toggle('hidden', mode !== 'gameover');
      el.hud.classList.toggle('hidden', mode !== 'playing');
      if (mode !== 'playing') {
        el.scopeOverlay.classList.add('hidden');
      }
    },

    triggerHitmarker: function (isHeadshot) {
      hitTimer = isHeadshot ? 0.22 : 0.14;
      el.hitmarker.classList.toggle('hs', !!isHeadshot);
      el.hitmarker.style.opacity = '1';
    },

    showBanner: function (text, duration) {
      el.banner.textContent = text;
      el.banner.classList.remove('hidden');
      bannerTimer = duration || 2.8;
    },

    pushKillfeed: function (text, isHeadshot) {
      var item = document.createElement('div');
      item.className = 'kf-item' + (isHeadshot ? ' hs' : '');
      item.textContent = text;
      el.killfeed.prepend(item);
      while (el.killfeed.children.length > 5) {
        el.killfeed.removeChild(el.killfeed.lastChild);
      }
      setTimeout(function () {
        if (item.parentNode) item.parentNode.removeChild(item);
      }, 3200);
    },

    setGameOverStats: function (stats) {
      document.getElementById('go-wave').textContent = stats.wave;
      document.getElementById('go-kills').textContent = stats.kills;
      document.getElementById('go-headshots').textContent = stats.headshots;
      var acc = stats.shotsFired > 0 ? Math.round((stats.shotsHit / stats.shotsFired) * 100) : 0;
      document.getElementById('go-acc').textContent = acc + '%';
      document.getElementById('go-score').textContent = stats.score;
    },

    update: function (dt, state) {
      if (hitTimer > 0) {
        hitTimer -= dt;
        el.hitmarker.style.opacity = Math.max(0, hitTimer / 0.18).toFixed(2);
      }
      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) {
          el.banner.classList.add('hidden');
        }
      }

      // Crosshair & Sniper scope
      var w = ns.Weapons.getActiveWeapon();
      var scoped = state.isAds && w.scoped;
      el.scopeOverlay.classList.toggle('hidden', !scoped);
      el.crosshair.classList.toggle('hidden', scoped);

      var gap = state.isAds ? 3 : 7 + (state.isMoving ? 5 : 0) + ns.Weapons.recoilOffset * 95;
      el.crosshair.style.setProperty('--gap', Math.min(26, gap).toFixed(1) + 'px');

      // Damage & low HP vignette
      var lowHpAlpha = state.hp < 35 ? (35 - state.hp) / 35 * 0.45 : 0;
      var vAlpha = Math.max(lowHpAlpha, state.damageFlash);
      if (vAlpha > 0.01) {
        el.damageVignette.style.boxShadow = 'inset 0 0 ' + Math.round(90 + vAlpha * 110) + 'px ' + Math.round(vAlpha * 38) + 'px rgba(210, 18, 18, ' + Math.min(0.85, vAlpha).toFixed(2) + ')';
      } else {
        el.damageVignette.style.boxShadow = 'none';
      }

      // Reload progress
      if (ns.Weapons.reloading) {
        el.reloadWrap.classList.remove('hidden');
        var pct = Math.max(0, Math.min(100, (1 - ns.Weapons.reloadTimer / ns.Weapons.reloadDuration) * 100));
        el.reloadFill.style.width = pct.toFixed(1) + '%';
      } else {
        el.reloadWrap.classList.add('hidden');
      }

      // Interact prompt
      if (state.interactText) {
        el.interactPrompt.textContent = state.interactText;
        el.interactPrompt.classList.remove('hidden');
      } else {
        el.interactPrompt.classList.add('hidden');
      }

      // Wave info
      el.waveTitle.textContent = 'ĐỢT ' + state.wave + ' — ' + state.waveTitle;
      var waveFrac = state.waveTotal > 0 ? Math.max(0, Math.min(1, state.waveRemaining / state.waveTotal)) : 0;
      el.waveBarFill.style.width = (waveFrac * 100).toFixed(1) + '%';
      el.zombiesLeft.textContent = state.waveRemaining;
      el.killsCount.textContent = state.kills;
      el.moneyCount.textContent = state.money;

      // Vitals
      el.hpFill.style.width = Math.max(0, state.hp / ns.CONFIG.MAX_HP * 100).toFixed(1) + '%';
      el.hpText.textContent = Math.max(0, Math.ceil(state.hp));
      el.armorFill.style.width = Math.max(0, state.armor / ns.CONFIG.MAX_ARMOR * 100).toFixed(1) + '%';
      el.armorText.textContent = Math.max(0, Math.ceil(state.armor));
      el.stamFill.style.width = Math.max(0, state.stamina / ns.CONFIG.MAX_STAMINA * 100).toFixed(1) + '%';
      el.grenadeCount.textContent = state.grenades;
      el.medkitCount.textContent = state.medkits;
      el.meleeBox.classList.toggle('cd', state.meleeCd > 0);

      // Weapon readout
      var st = ns.Weapons.getActiveAmmo();
      if (lastWeaponIdx !== ns.Weapons.activeIndex) {
        lastWeaponIdx = ns.Weapons.activeIndex;
        el.weaponName.textContent = w.name;
        el.weaponMode.textContent = w.mode;
        for (var i = 0; i < slotNodes.length; i++) {
          slotNodes[i].classList.toggle('active', i === lastWeaponIdx);
        }
      }
      el.ammoMag.textContent = st.mag;
      el.ammoMag.classList.toggle('low', st.mag <= Math.max(2, Math.floor(w.mag * 0.25)));
      el.ammoReserve.textContent = w.infiniteReserve ? '∞' : st.reserve;

      this._drawMinimap(state);
    },

    _drawMinimap: function (state) {
      if (!minimapCtx) return;
      var ctx = minimapCtx;
      var width = minimapCtx.canvas.width;
      var height = minimapCtx.canvas.height;
      var data = ns.MapNEU.getMinimapData();
      var b = data.bounds;
      var spanX = b.maxX - b.minX;
      var spanZ = b.maxZ - b.minZ;

      function mx(x) { return ((x - b.minX) / spanX) * width; }
      function mz(z) { return ((z - b.minZ) / spanZ) * height; }
      var sx = width / spanX;
      var sz = height / spanZ;

      // Diagram-inspired soft green NEU campus ground over urban backdrop
      ctx.fillStyle = '#1c2430';
      ctx.fillRect(0, 0, width, height);

      // Green campus zone blocks
      ctx.fillStyle = '#253b27';
      ctx.fillRect(mx(-118), mz(-72), 92 * sx, 56 * sz);   // Nhà A2
      ctx.fillRect(mx(-64), mz(-70), 96 * sx, 112 * sz);   // A3 / B / C / D2
      ctx.fillRect(mx(28), mz(-68), 102 * sx, 134 * sz);   // Tennis / KTX / Nhà Ăn

      // Rotated roads & internal walkways (canvas rotate = -Three.js rotation.y)
      if (data.roads) {
        for (var r = 0; r < data.roads.length; r++) {
          var rd = data.roads[r];
          ctx.save();
          ctx.translate(mx(rd.cx), mz(rd.cz));
          ctx.rotate(-rd.angle);
          ctx.fillStyle = rd.color || '#4a5568';
          ctx.fillRect(-(rd.w * sx) / 2, -(rd.h * sz) / 2, rd.w * sx, rd.h * sz);
          ctx.restore();
        }
      }

      // Rotated NEU Buildings matching the uploaded diagram!
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < data.buildings.length; i++) {
        var bd = data.buildings[i];
        var rw = bd.w * sx;
        var rh = bd.h * sz;
        ctx.save();
        ctx.translate(mx(bd.cx), mz(bd.cz));
        ctx.rotate(-(bd.angle || 0));
        ctx.fillStyle = bd.color || '#d7a8cb';
        ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
        ctx.strokeStyle = 'rgba(20, 26, 34, 0.55)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
        if (bd.label) {
          ctx.font = 'bold 6.5px "Segoe UI", Arial, sans-serif';
          ctx.fillStyle = '#18141c';
          ctx.fillText(bd.label, 0, 0);
        }
        ctx.restore();
      }

      // Street labels
      ctx.font = 'bold 6px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.fillText('T.Đ.NGHĨA', mx(24), mz(62));
      ctx.fillText('ĐẠI LA', mx(-20), mz(82));
      ctx.save();
      ctx.translate(mx(-124), mz(22));
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('GIẢI PHÓNG', 0, 0);
      ctx.restore();

      // Ammo crates (green squares)
      for (var a = 0; a < data.ammoCrates.length; a++) {
        var c = data.ammoCrates[a];
        ctx.fillStyle = c.cooldown > 0 ? '#4d6652' : '#5dff7e';
        ctx.fillRect(mx(c.x) - 2.5, mz(c.z) - 2.5, 5, 5);
      }

      // Med stations (cyan dots)
      for (var m = 0; m < data.medStations.length; m++) {
        var ms = data.medStations[m];
        ctx.fillStyle = '#5ee0ff';
        ctx.beginPath();
        ctx.arc(mx(ms.x), mz(ms.z), 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Explosive barrels (orange dots)
      ctx.fillStyle = '#ff9f2e';
      for (var br = 0; br < data.barrels.length; br++) {
        var bar = data.barrels[br];
        if (bar.exploded) continue;
        ctx.fillRect(mx(bar.x) - 1.2, mz(bar.z) - 1.2, 2.4, 2.4);
      }

      // Active zombies
      var pool = ns.Zombies.pool;
      for (var z = 0; z < pool.length; z++) {
        var zm = pool[z];
        if (!zm.alive) continue;
        if (zm.type === 'bull') {
          ctx.fillStyle = '#ffd24d';
          ctx.fillRect(mx(zm.x) - 2.5, mz(zm.z) - 2.5, 5, 5);
        } else if (zm.type === 'screamer') {
          ctx.fillStyle = '#d578ff';
          ctx.fillRect(mx(zm.x) - 2.3, mz(zm.z) - 2.3, 4.6, 4.6);
        } else if (zm.type === 'boomer') {
          ctx.fillStyle = '#6dff4f';
          ctx.fillRect(mx(zm.x) - 1.9, mz(zm.z) - 1.9, 3.8, 3.8);
        } else {
          ctx.fillStyle = '#ff3d36';
          ctx.fillRect(mx(zm.x) - 1.2, mz(zm.z) - 1.2, 2.4, 2.4);
        }
      }

      // Player view cone + marker
      var px = mx(state.px);
      var pz = mz(state.pz);
      var dirAngle = Math.atan2(-Math.cos(state.yaw), -Math.sin(state.yaw)); // canvas angle: 0=+X, +PI/2=+Z (South)
      ctx.fillStyle = 'rgba(110, 210, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(px, pz);
      ctx.arc(px, pz, 20, dirAngle - 0.55, dirAngle + 0.55);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#5ee0ff';
      ctx.beginPath();
      ctx.arc(px, pz, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  };
})(window.NEU_WWZ);
