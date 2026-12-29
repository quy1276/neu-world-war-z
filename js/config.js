window.NEU_WWZ = window.NEU_WWZ || {};

(function (ns) {
  'use strict';

  ns.CONFIG = {
    MAP_HALF: 130,
    PLAYER_EYE_HEIGHT: 1.72,
    PLAYER_RADIUS: 0.48,
    PLAYER_WALK_SPEED: 7.4,
    PLAYER_SPRINT_SPEED: 11.4,
    PLAYER_ADS_SPEED: 4.5,
    PLAYER_JUMP_SPEED: 8.6,
    GRAVITY: 22.0,
    MAX_HP: 100,
    MAX_ARMOR: 100,
    MAX_STAMINA: 100,
    START_GRENADES: 3,
    MAX_GRENADES: 5,
    START_MEDKITS: 2,
    MAX_MEDKITS: 3,
    MEDKIT_HEAL: 65,
    MEDKIT_ARMOR: 30,
    MED_STATION_COST: 150,
    AMMO_CRATE_COOLDOWN: 10.0,
    GRENADE_BLAST_RADIUS: 8.2,
    GRENADE_DAMAGE: 300,
    BARREL_BLAST_RADIUS: 8.5,
    BARREL_DAMAGE: 320,
    BOOMER_BLAST_RADIUS: 6.0,
    BOOMER_DAMAGE_ZOMBIE: 185,
    BOOMER_DAMAGE_PLAYER: 18,
    MELEE_RANGE: 3.4,
    MELEE_DAMAGE: 48,
    MELEE_KNOCKBACK: 13.5,
    MELEE_COOLDOWN: 0.85,
    DEFAULT_FOV: 75,
    MAX_ACTIVE_ZOMBIES: 260,
    POOL_ZOMBIES: 280,
    DIFFICULTIES: {
      normal: {
        id: 'normal',
        label: 'Bình thường',
        hpMult: 1.0,
        speedMult: 1.0,
        dmgMult: 1.0,
        countMult: 1.0
      },
      hard: {
        id: 'hard',
        label: 'Khó',
        hpMult: 1.25,
        speedMult: 1.12,
        dmgMult: 1.35,
        countMult: 1.25
      },
      nightmare: {
        id: 'nightmare',
        label: 'Ác mộng WWZ',
        hpMult: 1.55,
        speedMult: 1.22,
        dmgMult: 1.7,
        countMult: 1.55
      }
    }
  };

  ns.WEAPONS = [
    {
      id: 'm1911',
      slot: 1,
      name: 'Makarov PM',
      shortName: 'Makarov',
      type: 'Súng ngắn',
      mode: 'BÁN TỰ ĐỘNG',
      dmg: 34,
      headMult: 2.4,
      rpm: 420,
      auto: false,
      mag: 12,
      reserve: 999,
      infiniteReserve: true,
      pellets: 1,
      pierce: 1,
      spread: 0.012,
      adsSpread: 0.004,
      recoil: 0.025,
      reloadTime: 1.25,
      range: 90,
      knockback: 2.4,
      adsFov: 62,
      scoped: false,
      tracerColor: 0xffd27d,
      muzzleScale: 0.7
    },
    {
      id: 'mp5sd',
      slot: 2,
      name: 'M3 Grease Gun',
      shortName: 'Grease',
      type: 'Tiểu liên',
      mode: 'TỰ ĐỘNG',
      dmg: 24,
      headMult: 2.0,
      rpm: 860,
      auto: true,
      mag: 35,
      reserve: 280,
      pellets: 1,
      pierce: 1,
      spread: 0.022,
      adsSpread: 0.009,
      recoil: 0.014,
      reloadTime: 1.6,
      range: 70,
      knockback: 1.8,
      adsFov: 58,
      scoped: false,
      tracerColor: 0xffe4a8,
      muzzleScale: 0.45
    },
    {
      id: 'm4a1',
      slot: 3,
      name: 'M4A1 Carbine',
      shortName: 'M4A1',
      type: 'Súng trường tấn công',
      mode: 'TỰ ĐỘNG',
      dmg: 36,
      headMult: 2.3,
      rpm: 680,
      auto: true,
      mag: 30,
      reserve: 240,
      pellets: 1,
      pierce: 1,
      spread: 0.016,
      adsSpread: 0.004,
      recoil: 0.020,
      reloadTime: 1.85,
      range: 110,
      knockback: 2.6,
      adsFov: 52,
      scoped: false,
      tracerColor: 0xffcf70,
      muzzleScale: 0.95
    },
    {
      id: 'ak47',
      slot: 4,
      name: 'AK-47',
      shortName: 'AK-47',
      type: 'Súng trường hạng nặng',
      mode: 'TỰ ĐỘNG',
      dmg: 48,
      headMult: 2.4,
      rpm: 560,
      auto: true,
      mag: 35,
      reserve: 210,
      pellets: 1,
      pierce: 2,
      spread: 0.021,
      adsSpread: 0.006,
      recoil: 0.032,
      reloadTime: 2.1,
      range: 110,
      knockback: 3.6,
      adsFov: 52,
      scoped: false,
      tracerColor: 0xffb347,
      muzzleScale: 1.15
    },
    {
      id: 'm870',
      slot: 5,
      name: 'Combat Shotgun',
      shortName: 'Shotgun',
      type: 'Shotgun chiến đấu',
      mode: 'NẠP ĐẠN BƠM',
      dmg: 26,
      headMult: 1.6,
      rpm: 82,
      auto: false,
      mag: 8,
      reserve: 64,
      pellets: 9,
      pierce: 1,
      spread: 0.072,
      adsSpread: 0.052,
      recoil: 0.085,
      reloadTime: 2.2,
      range: 38,
      knockback: 6.5,
      adsFov: 60,
      scoped: false,
      tracerColor: 0xffa040,
      muzzleScale: 1.45
    },
    {
      id: 'm249',
      slot: 6,
      name: 'Suomi KP/-31',
      shortName: 'Suomi',
      type: 'Tiểu liên băng trống',
      mode: 'TỰ ĐỘNG',
      dmg: 34,
      headMult: 2.0,
      rpm: 820,
      auto: true,
      mag: 71,
      reserve: 284,
      pellets: 1,
      pierce: 2,
      spread: 0.028,
      adsSpread: 0.012,
      recoil: 0.024,
      reloadTime: 3.2,
      range: 100,
      knockback: 3.0,
      adsFov: 56,
      scoped: false,
      tracerColor: 0xffd058,
      muzzleScale: 1.25
    },
    {
      id: 'm14',
      slot: 7,
      name: 'Sniper Rifle',
      shortName: 'Sniper',
      type: 'Súng bắn tỉa',
      mode: 'BÁN TỰ ĐỘNG',
      dmg: 110,
      headMult: 2.8,
      rpm: 220,
      auto: false,
      mag: 12,
      reserve: 72,
      pellets: 1,
      pierce: 3,
      spread: 0.018,
      adsSpread: 0.001,
      recoil: 0.055,
      reloadTime: 2.1,
      range: 150,
      knockback: 5.0,
      adsFov: 34,
      scoped: true,
      tracerColor: 0xfff0b0,
      muzzleScale: 1.3
    },
    {
      id: 'mgl140',
      slot: 8,
      name: 'Flare Launcher HE',
      shortName: 'Flare HE',
      type: 'Súng phóng lựu cháy',
      mode: 'PHÓNG LỰU',
      dmg: 240,
      headMult: 1.0,
      rpm: 110,
      auto: false,
      mag: 6,
      reserve: 18,
      pellets: 1,
      pierce: 1,
      projectile: true,
      projSpeed: 38,
      blastRadius: 7.5,
      spread: 0.015,
      adsSpread: 0.005,
      recoil: 0.07,
      reloadTime: 2.8,
      range: 100,
      knockback: 14.0,
      adsFov: 60,
      scoped: false,
      tracerColor: 0xff6b35,
      muzzleScale: 1.6
    }
  ];

  ns.ZOMBIE_TYPES = {
    runner: {
      id: 'runner',
      label: 'Zeke',
      hp: 75,
      speedMin: 5.4,
      speedMax: 7.4,
      dmg: 10,
      scale: 1.0,
      radius: 0.45,
      score: 15,
      money: 12,
      attackRange: 1.9,
      attackCooldown: 1.05,
      eyeColor: 0xffd050
    },
    sprinter: {
      id: 'sprinter',
      label: 'Tốc biến',
      hp: 55,
      speedMin: 8.6,
      speedMax: 10.2,
      dmg: 12,
      scale: 0.94,
      radius: 0.42,
      score: 25,
      money: 20,
      attackRange: 1.85,
      attackCooldown: 0.8,
      eyeColor: 0xff3b2f
    },
    bull: {
      id: 'bull',
      label: 'Trâu húc',
      hp: 520,
      speedMin: 4.8,
      speedMax: 6.2,
      chargeSpeed: 9.4,
      dmg: 26,
      scale: 1.65,
      radius: 0.78,
      score: 100,
      money: 80,
      attackRange: 2.55,
      attackCooldown: 1.3,
      eyeColor: 0xffae00
    },
    boomer: {
      id: 'boomer',
      label: 'Cảm tử',
      hp: 95,
      speedMin: 4.6,
      speedMax: 5.6,
      dmg: 14,
      scale: 1.15,
      radius: 0.56,
      score: 45,
      money: 35,
      attackRange: 2.0,
      attackCooldown: 1.2,
      eyeColor: 0x6dff4f
    },
    screamer: {
      id: 'screamer',
      label: 'Kẻ hét',
      hp: 160,
      speedMin: 4.2,
      speedMax: 4.8,
      dmg: 10,
      scale: 1.1,
      radius: 0.48,
      score: 80,
      money: 60,
      attackRange: 2.0,
      attackCooldown: 1.3,
      screamInterval: 10.0,
      eyeColor: 0xd17dff
    }
  };

  ns.getWaveConfig = function (waveNum, diffId) {
    var diff = ns.CONFIG.DIFFICULTIES[diffId] || ns.CONFIG.DIFFICULTIES.normal;
    var title;
    var baseTotal;
    var maxAlive;
    var weights;
    var guaranteed = {};
    var spawnRate;

    if (waveNum === 1) {
      title = 'CỔNG 207 GIẢI PHÓNG & NHÀ A2';
      baseTotal = 55;
      maxAlive = 55;
      spawnRate = 5.5;
      weights = { runner: 0.85, sprinter: 0.15, boomer: 0, bull: 0, screamer: 0 };
    } else if (waveNum === 2) {
      title = 'GIẢNG ĐƯỜNG B - C - D2';
      baseTotal = 95;
      maxAlive = 90;
      spawnRate = 8.0;
      weights = { runner: 0.68, sprinter: 0.22, boomer: 0.08, bull: 0.02, screamer: 0 };
      guaranteed = { bull: 2, boomer: 6 };
    } else if (waveNum === 3) {
      title = 'NHÀ VĂN HÓA A3 & TRẦN ĐẠI NGHĨA';
      baseTotal = 145;
      maxAlive = 135;
      spawnRate = 10.5;
      weights = { runner: 0.56, sprinter: 0.26, boomer: 0.10, bull: 0.05, screamer: 0.03 };
      guaranteed = { bull: 3, screamer: 2, boomer: 8 };
    } else if (waveNum === 4) {
      title = 'SÂN TENNIS & KHU KÝ TÚC XÁ';
      baseTotal = 200;
      maxAlive = 185;
      spawnRate = 13.5;
      weights = { runner: 0.50, sprinter: 0.28, boomer: 0.12, bull: 0.06, screamer: 0.04 };
      guaranteed = { bull: 5, screamer: 3, boomer: 12 };
    } else {
      title = 'ĐẠI DỊCH TOÀN TRƯỜNG NEU — ĐỢT ' + waveNum;
      baseTotal = 220 + (waveNum - 5) * 45;
      maxAlive = Math.min(ns.CONFIG.MAX_ACTIVE_ZOMBIES, 200 + (waveNum - 5) * 20);
      spawnRate = Math.min(20, 14 + (waveNum - 5) * 1.5);
      weights = { runner: 0.44, sprinter: 0.30, boomer: 0.13, bull: 0.08, screamer: 0.05 };
      guaranteed = { bull: 5 + (waveNum - 4), screamer: 3 + Math.floor((waveNum - 4) / 2), boomer: 14 };
    }

    return {
      wave: waveNum,
      title: title,
      total: Math.round(baseTotal * diff.countMult),
      maxAlive: Math.min(ns.CONFIG.MAX_ACTIVE_ZOMBIES, Math.round(maxAlive * Math.min(diff.countMult, 1.4))),
      spawnRate: spawnRate * Math.sqrt(diff.countMult),
      weights: weights,
      guaranteed: guaranteed
    };
  };
})(window.NEU_WWZ);
