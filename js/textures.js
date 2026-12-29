window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function finishTexture(canvas, repeatX, repeatY) {
    var tex = new THREE.CanvasTexture(canvas);
    if (repeatX || repeatY) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX || 1, repeatY || 1);
    }
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  ns.Textures = {
    createSignTexture: function (title, subtitle, bgColor, textColor, accentColor, w, h) {
      var width = w || 1024;
      var height = h || 256;
      var c = makeCanvas(width, height);
      var ctx = c.getContext('2d');

      ctx.fillStyle = bgColor || '#0d2b57';
      ctx.fillRect(0, 0, width, height);

      // Subtle gradient sheen
      var grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, 'rgba(255,255,255,0.12)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Border frame
      var accent = accentColor || '#e5b84b';
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(6, Math.round(height * 0.04));
      ctx.strokeRect(10, 10, width - 20, height - 20);

      // Accent stripe
      ctx.fillStyle = accent;
      ctx.fillRect(10, height - 22, width - 20, 8);

      // Text
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = textColor || '#ffffff';

      if (subtitle) {
        var titleSize = Math.round(height * 0.31);
        ctx.font = 'bold ' + titleSize + 'px "Segoe UI", Arial, sans-serif';
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 8;
        ctx.fillText(title, width / 2, height * 0.39, width - 64);

        var subSize = Math.round(height * 0.17);
        ctx.font = 'bold ' + subSize + 'px "Segoe UI", Arial, sans-serif';
        ctx.fillStyle = accent;
        ctx.fillText(subtitle, width / 2, height * 0.72, width - 64);
      } else {
        var singleSize = Math.round(height * 0.38);
        ctx.font = 'bold ' + singleSize + 'px "Segoe UI", Arial, sans-serif';
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 8;
        ctx.fillText(title, width / 2, height * 0.5, width - 64);
      }

      return finishTexture(c, 0, 0);
    },

    createA2Facade: function (repeatX, repeatY) {
      var c = makeCanvas(512, 512);
      var ctx = c.getContext('2d');

      // White concrete base
      ctx.fillStyle = '#dde3ec';
      ctx.fillRect(0, 0, 512, 512);

      // Horizontal floor bands & blue glass curtain wall
      var rows = 4;
      var cols = 4;
      var cellH = 512 / rows;
      var cellW = 512 / cols;

      for (var r = 0; r < rows; r++) {
        var y = r * cellH;
        // Band shadow
        ctx.fillStyle = '#b9c4d4';
        ctx.fillRect(0, y, 512, 16);

        for (var col = 0; col < cols; col++) {
          var x = col * cellW;
          // Glass pane
          var g = ctx.createLinearGradient(x, y + 20, x + cellW, y + cellH - 12);
          var lit = ((r * 7 + col * 13) % 5 === 0);
          if (lit) {
            g.addColorStop(0, '#4d6f8a');
            g.addColorStop(0.5, '#7e97a8');
            g.addColorStop(1, '#31495e');
          } else {
            g.addColorStop(0, '#1e3954');
            g.addColorStop(0.5, '#2b4f70');
            g.addColorStop(1, '#122638');
          }
          ctx.fillStyle = g;
          ctx.fillRect(x + 10, y + 22, cellW - 20, cellH - 34);

          // Diagonal glass reflection
          ctx.fillStyle = 'rgba(180,220,255,0.08)';
          ctx.beginPath();
          ctx.moveTo(x + 10, y + 22);
          ctx.lineTo(x + cellW * 0.55, y + 22);
          ctx.lineTo(x + 10, y + cellH * 0.72);
          ctx.closePath();
          ctx.fill();

          // Warm interior window glow occasionally
          if ((r + col * 3) % 7 === 0) {
            ctx.fillStyle = 'rgba(255,198,110,0.22)';
            ctx.fillRect(x + 16, y + 30, cellW - 32, cellH - 50);
          }

          // Vertical mullion
          ctx.fillStyle = '#f1f5fa';
          ctx.fillRect(x, y, 10, cellH);
          ctx.fillRect(x + cellW - 6, y, 6, cellH);
        }

        // Ledge highlight
        ctx.fillStyle = '#eef2f7';
        ctx.fillRect(0, y + cellH - 12, 512, 12);
      }

      return finishTexture(c, repeatX || 3, repeatY || 2);
    },

    createAcademicFacade: function (wallColor, windowColor, repeatX, repeatY) {
      var c = makeCanvas(512, 512);
      var ctx = c.getContext('2d');

      ctx.fillStyle = wallColor || '#c8b68c';
      ctx.fillRect(0, 0, 512, 512);

      // Subtle plaster noise
      for (var i = 0; i < 650; i++) {
        var nx = Math.random() * 512;
        var ny = Math.random() * 512;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(nx, ny, 14, 6);
      }

      var rows = 4;
      var cols = 4;
      var cellH = 512 / rows;
      var cellW = 512 / cols;

      for (var r = 0; r < rows; r++) {
        var y = r * cellH;
        // Concrete band
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(0, y, 512, 14);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(0, y + cellH - 10, 512, 10);

        for (var col = 0; col < cols; col++) {
          var x = col * cellW;
          // Recessed window frame
          ctx.fillStyle = '#6d624d';
          ctx.fillRect(x + 18, y + 26, cellW - 36, cellH - 52);

          ctx.fillStyle = windowColor || '#263440';
          ctx.fillRect(x + 24, y + 32, cellW - 48, cellH - 64);

          if ((r * 3 + col * 5) % 6 === 0) {
            ctx.fillStyle = 'rgba(255,205,120,0.28)';
            ctx.fillRect(x + 28, y + 36, cellW - 56, cellH - 72);
          }

          // Window mullions
          ctx.fillStyle = '#d8d2c5';
          ctx.fillRect(x + cellW / 2 - 2, y + 32, 4, cellH - 64);
          ctx.fillRect(x + 24, y + cellH / 2 - 2, cellW - 48, 4);
        }
      }

      return finishTexture(c, repeatX || 3, repeatY || 1.5);
    },

    createPlazaTile: function (repeatX, repeatY) {
      var c = makeCanvas(512, 512);
      var ctx = c.getContext('2d');

      ctx.fillStyle = '#70757c';
      ctx.fillRect(0, 0, 512, 512);

      var tiles = 4;
      var s = 512 / tiles;
      for (var r = 0; r < tiles; r++) {
        for (var col = 0; col < tiles; col++) {
          var shade = 104 + ((r * 5 + col * 7) % 18) - 8;
          ctx.fillStyle = 'rgb(' + shade + ',' + (shade + 2) + ',' + (shade + 5) + ')';
          ctx.fillRect(col * s + 3, r * s + 3, s - 6, s - 6);

          // Inner stone detail
          ctx.strokeStyle = 'rgba(255,255,255,0.06)';
          ctx.lineWidth = 2;
          ctx.strokeRect(col * s + 8, r * s + 8, s - 16, s - 16);
        }
      }

      // Dirt/weathering speckles
      for (var i = 0; i < 1100; i++) {
        var x = Math.random() * 512;
        var y = Math.random() * 512;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, y, 4, 4);
      }

      return finishTexture(c, repeatX || 12, repeatY || 12);
    },

    createAsphalt: function (repeatX, repeatY) {
      var c = makeCanvas(512, 512);
      var ctx = c.getContext('2d');

      ctx.fillStyle = '#25272b';
      ctx.fillRect(0, 0, 512, 512);

      for (var i = 0; i < 2400; i++) {
        var x = Math.random() * 512;
        var y = Math.random() * 512;
        var v = 28 + Math.floor(Math.random() * 34);
        ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 2) + ')';
        ctx.fillRect(x, y, 3, 3);
      }

      // Yellow dashed lane line in center
      ctx.fillStyle = '#d4a62a';
      ctx.fillRect(0, 246, 180, 14);
      ctx.fillRect(260, 246, 180, 14);

      return finishTexture(c, repeatX || 6, repeatY || 1);
    },

    createGrass: function (repeatX, repeatY) {
      var c = makeCanvas(256, 256);
      var ctx = c.getContext('2d');

      ctx.fillStyle = '#2c4a26';
      ctx.fillRect(0, 0, 256, 256);

      for (var i = 0; i < 1200; i++) {
        var x = Math.random() * 256;
        var y = Math.random() * 256;
        ctx.fillStyle = Math.random() > 0.5 ? '#355c2e' : '#223b1e';
        ctx.fillRect(x, y, 4, 7);
      }

      return finishTexture(c, repeatX || 3, repeatY || 3);
    },

    createEmblem: function () {
      var c = makeCanvas(512, 512);
      var ctx = c.getContext('2d');

      ctx.clearRect(0, 0, 512, 512);

      // Outer ring
      ctx.fillStyle = '#0e2d5c';
      ctx.beginPath();
      ctx.arc(256, 256, 240, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#e5b84b';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(256, 256, 224, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(256, 256, 178, 0, Math.PI * 2);
      ctx.stroke();

      // Inner star motif
      ctx.fillStyle = '#c92e2e';
      ctx.beginPath();
      ctx.arc(256, 256, 152, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f5d26a';
      ctx.font = 'bold 124px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NEU', 256, 244);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 40px "Segoe UI", Arial, sans-serif';
      ctx.fillText('EST. 1956', 256, 336);

      return finishTexture(c, 0, 0);
    },

    createSandbag: function (repeatX, repeatY) {
      var c = makeCanvas(256, 256);
      var ctx = c.getContext('2d');

      ctx.fillStyle = '#7e7054';
      ctx.fillRect(0, 0, 256, 256);

      for (var r = 0; r < 4; r++) {
        var offset = (r % 2) * 32;
        for (var col = -1; col < 3; col++) {
          var x = col * 128 + offset;
          var y = r * 64;
          var grad = ctx.createLinearGradient(x, y, x, y + 64);
          grad.addColorStop(0, '#a39370');
          grad.addColorStop(0.5, '#8a7b5c');
          grad.addColorStop(1, '#5c503a');
          ctx.fillStyle = grad;
          ctx.fillRect(x + 4, y + 4, 120, 56);
          ctx.strokeStyle = '#3f3626';
          ctx.lineWidth = 4;
          ctx.strokeRect(x + 4, y + 4, 120, 56);
        }
      }

      return finishTexture(c, repeatX || 2, repeatY || 1);
    },

    createCrate: function (baseColor, stripeColor, label) {
      var c = makeCanvas(256, 256);
      var ctx = c.getContext('2d');

      ctx.fillStyle = baseColor || '#334d34';
      ctx.fillRect(0, 0, 256, 256);

      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 14;
      ctx.strokeRect(10, 10, 236, 236);

      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, 208, 208);

      ctx.fillStyle = stripeColor || '#66e07f';
      ctx.fillRect(28, 106, 200, 44);

      ctx.fillStyle = '#101b12';
      ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label || 'ĐẠN', 128, 129);

      return finishTexture(c, 0, 0);
    },

    createBarrel: function () {
      var c = makeCanvas(256, 256);
      var ctx = c.getContext('2d');

      ctx.fillStyle = '#b71f1f';
      ctx.fillRect(0, 0, 256, 256);

      // Metallic ribs
      ctx.fillStyle = '#7e1212';
      ctx.fillRect(0, 16, 256, 14);
      ctx.fillRect(0, 122, 256, 14);
      ctx.fillRect(0, 226, 256, 14);

      // Yellow hazard band
      ctx.fillStyle = '#f2be22';
      ctx.fillRect(0, 74, 256, 36);

      // Black diagonal stripes
      ctx.fillStyle = '#1a1a1a';
      for (var x = -32; x < 280; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 74);
        ctx.lineTo(x + 22, 74);
        ctx.lineTo(x + 4, 110);
        ctx.lineTo(x - 18, 110);
        ctx.closePath();
        ctx.fill();
      }

      return finishTexture(c, 0, 0);
    }
  };
})(window.NEU_WWZ);
