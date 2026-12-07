(function () {
  'use strict';

  var PLUGIN_ID = 'kinopoisk_releases';
  var PLUGIN_VERSION = '1.1.0';
  var STYLE_ID = 'kp-digital-releases-styles';
  var PAGE_SIZE = 20;
  var MIN_YEAR = 1997;
  var MAX_PERSISTENT_CACHE_ENTRIES = 4000;
  var MAX_SOURCE_SCAN_PER_STEP = 4;

  var KP_DIGITAL_URL = 'https://www.kinopoisk.ru/comingsoon/digital/compan/';
  var KP_DIGITAL_AJAX_URL = 'https://www.kinopoisk.ru/handler_digital/get_page/';
  var ALLOHA_TOKEN = '04941a9a3ca3ac16e2b4327347bbc1';

  // Ключи состояния периода в Lampa.Storage
  var KEY_PERIOD = 'kp_rel_period'; // 'future' или год '1997'..'2027'
  var KEY_MONTH = 'kp_rel_month';   // '' ('Все месяцы') или '1'..'12'
  var KEY_PROXY_URL = 'kp_rel_proxy_url';

  // Кэш сопоставления kp_id -> TMDB карточка в IndexedDB (Lampa.Cache таблица 'other')
  var IDB_TMDB_CACHE_KEY = 'kp_rel_tmdb_map_v1';

  // Полная совместимость с чекбоксами плагина release_quality (если он установлен)
  var QUALITY_FILTERS = [
    { id: '4k', title: '4K', storageKey: 'rq_filter_4k' },
    { id: 'bdrip', title: 'BDRip', storageKey: 'rq_filter_bdrip' },
    { id: 'webdl', title: 'WEBDL', storageKey: 'rq_filter_webdl' },
    { id: 'ts', title: 'TS', storageKey: 'rq_filter_ts' }
  ];

  var MONTH_NAMES_NOMINATIVE = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];

  var CHECK_SVG =
    '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M3.2 8.3L6.5 11.6L12.8 4.6" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  var tmdbMap = {};
  var tmdbCacheLoaded = false;

  // Быстрый сессионный кэш карточек (включая фолбэк-карточки) + дедупликация параллельных запросов по kp_id
  var sessionResolvedMap = {};
  var inFlightCardResolvers = {};

  // Кэш сегодняшней ISO-даты (обновляется раз в минуту, без лишних аллокаций new Date() в циклах)
  var cachedTodayIso = '';
  var cachedTodayTs = 0;

  // Динамически синхронизируемые списки опций из #yearSelect и #monthSelect Кинопоиска
  var dynamicYearList = null;
  var dynamicFutureMonths = null;

  // Сессионный кэш загруженных страниц по ключу "period:month"
  var periodFeeds = {};

  // =========================================================================
  // Стили верхней панели фильтров на странице «Цифровые релизы»
  // =========================================================================

  function injectStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;

    var css = [
      '.kp-rel-toolbar{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;-webkit-box-align:center;-webkit-align-items:center;align-items:center;padding:0.4em 1.5em 1.25em 1.5em;}',
      '.kp-rel-chip{display:-webkit-inline-box;display:-webkit-inline-flex;display:inline-flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;margin-right:0.65em;margin-bottom:0.45em;padding:0.52em 1.02em;-webkit-border-radius:2em;border-radius:2em;background:rgba(255,255,255,0.1);color:#fff;font-size:1.04em;line-height:1.2;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-transition:background-color .15s ease,color .15s ease,-webkit-transform .15s ease;transition:background-color .15s ease,color .15s ease,transform .15s ease;border:1px solid rgba(255,255,255,0.1);}',
      '.kp-rel-chip--active{background:rgba(255,219,77,0.18);border-color:rgba(255,219,77,0.55);color:#ffdb4d;}',
      '.kp-rel-chip--check{color:rgba(255,255,255,0.74);font-weight:600;background:rgba(255,255,255,0.08);}',
      '.kp-rel-chip--check.kp-rel-chip--active{color:#ffdb4d;background:rgba(255,219,77,0.18);}',
      '.kp-rel-chip.focus{background:#fff !important;color:#111 !important;border-color:#fff !important;-webkit-transform:scale(1.04);transform:scale(1.04);}',
      '.kp-rel-chip__label{opacity:0.72;margin-right:0.38em;}',
      '.kp-rel-chip.focus .kp-rel-chip__label,.kp-rel-chip--active .kp-rel-chip__label{opacity:0.9;}',
      '.kp-rel-chip__val{font-weight:600;}',
      '.kp-rel-chip__arrow{font-size:0.75em;opacity:0.65;margin-left:0.42em;}',
      '.kp-rel-divider{width:1px;height:1.5em;background:rgba(255,255,255,0.16);margin:0 0.7em 0.45em 0.15em;}',
      '.kp-rel-check{display:-webkit-inline-box;display:-webkit-inline-flex;display:inline-flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;width:1.12em;height:1.12em;margin-right:0.5em;-webkit-border-radius:0.28em;border-radius:0.28em;border:0.13em solid rgba(255,255,255,0.55);-webkit-box-sizing:border-box;box-sizing:border-box;-webkit-flex-shrink:0;flex-shrink:0;}',
      '.kp-rel-chip--active .kp-rel-check{background:#ffdb4d;border-color:#ffdb4d;}',
      '.kp-rel-chip.focus .kp-rel-check{border-color:#111;}',
      '.kp-rel-chip--active.focus .kp-rel-check{background:#111;border-color:#111;}',
      '.kp-rel-check svg{width:0.76em;height:0.76em;opacity:0;}',
      '.kp-rel-chip--active .kp-rel-check svg{opacity:1;color:#111;}',
      '.kp-rel-chip--active.focus .kp-rel-check svg{color:#fff;}',
      '.kp-rel-status{width:100%;text-align:center;padding:4em 1.5em;opacity:0.78;}',
      '.kp-rel-status__title{font-size:1.45em;margin-bottom:0.4em;}',
      '.kp-rel-status__sub{font-size:1.05em;opacity:0.72;}'
    ].join('\n');

    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.type = 'text/css';
    style.textContent = css;
    (document.head || document.body || document.documentElement).appendChild(style);
  }

  // =========================================================================
  // Вспомогательные функции дат, периодов и кэша
  // =========================================================================

  function capitalizeFirst(str) {
    var s = String(str || '').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  }

  function getTodayIso() {
    var now = Date.now();
    if (cachedTodayIso && now - cachedTodayTs < 60000) {
      return cachedTodayIso;
    }
    var d = new Date(now);
    var y = d.getFullYear();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    cachedTodayIso = y + '-' + m + '-' + day;
    cachedTodayTs = now;
    return cachedTodayIso;
  }

  // Будущим считается релиз, дата цифровой премьеры которого строго позже сегодняшнего дня
  function isFutureReleaseDate(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
    return isoDate > getTodayIso();
  }

  function formatPremiereDateLikeWatchHistory(isoDate) {
    if (!isoDate) return '';
    if (window.Lampa && Lampa.Utils && typeof Lampa.Utils.parseTime === 'function') {
      var parsed = Lampa.Utils.parseTime(isoDate);
      if (parsed && parsed.full) return parsed.full;
    }
    return isoDate;
  }

  function getSelectedPeriod() {
    var raw = String(Lampa.Storage.get(KEY_PERIOD, 'future') || 'future').trim();
    if (raw === 'future' || /^\d{4}$/.test(raw)) return raw;
    return 'future';
  }

  function getSelectedMonth() {
    var period = getSelectedPeriod();
    if (period === 'future') return '';
    var raw = String(Lampa.Storage.get(KEY_MONTH, '') || '').trim();
    var num = parseInt(raw, 10);
    if (!isNaN(num) && num >= 1 && num <= 12) return String(num);
    return '';
  }

  function buildPeriodOptions() {
    var options = [{ value: 'future', title: 'Будущие релизы' }];
    var i;

    if (Array.isArray(dynamicYearList) && dynamicYearList.length) {
      for (i = 0; i < dynamicYearList.length; i++) {
        options.push({ value: dynamicYearList[i], title: dynamicYearList[i] });
      }
      return options;
    }

    var maxYear = new Date().getFullYear() + 1;
    for (var y = maxYear; y >= MIN_YEAR; y--) {
      options.push({ value: String(y), title: String(y) });
    }
    return options;
  }

  function buildDefaultUpcomingMonths() {
    var now = new Date();
    var curYear = now.getFullYear();
    var curMonth = now.getMonth() + 1; // 1..12
    var out = [];

    for (var offset = 0; offset < 8; offset++) {
      var totalM = curMonth - 1 + offset;
      var y = curYear + Math.floor(totalM / 12);
      var m = (totalM % 12) + 1;
      out.push({
        value: y + '-' + m,
        title: MONTH_NAMES_NOMINATIVE[m - 1].toLowerCase() + ', ' + y
      });
    }
    return out;
  }

  // Точная логика Фильтра 2 (Месяцы) в зависимости от Фильтра 1, как на kinopoisk.ru/comingsoon/digital/compan/
  function buildMonthOptionsForPeriod(period) {
    var options = [{ value: '', title: 'Все месяцы' }];
    var i;

    if (period === 'future') {
      var futureList = (Array.isArray(dynamicFutureMonths) && dynamicFutureMonths.length)
        ? dynamicFutureMonths
        : buildDefaultUpcomingMonths();

      for (i = 0; i < futureList.length; i++) {
        options.push({
          value: futureList[i].value,
          title: capitalizeFirst(futureList[i].title)
        });
      }
      return options;
    }

    for (var m = 1; m <= 12; m++) {
      options.push({
        value: String(m),
        title: MONTH_NAMES_NOMINATIVE[m - 1]
      });
    }
    return options;
  }

  function getPeriodLabel(period) {
    return period === 'future' ? 'Будущие релизы' : period;
  }

  function getMonthLabel(period, month) {
    if (!month || period === 'future') return 'Все месяцы';
    var idx = parseInt(month, 10) - 1;
    return MONTH_NAMES_NOMINATIVE[idx] || 'Все месяцы';
  }

  function loadTmdbPersistentCache(done) {
    if (tmdbCacheLoaded) {
      if (done) done();
      return;
    }

    if (Lampa.Cache && typeof Lampa.Cache.getData === 'function') {
      var pending = 2;
      var finish = function () {
        if (--pending === 0) {
          tmdbCacheLoaded = true;
          if (done) done();
        }
      };

      // Подхватываем общий кэш kp_wl_tmdb_map_v1 (если установлен Kinopoisk_watchlist), чтобы не делать лишних запросов
      Lampa.Cache.getData('other', 'kp_wl_tmdb_map_v1', 60 * 24 * 90)
        .then(function (sharedMap) {
          if (sharedMap && typeof sharedMap === 'object') {
            for (var k in sharedMap) {
              if (Object.prototype.hasOwnProperty.call(sharedMap, k) && !tmdbMap[k]) {
                tmdbMap[k] = sharedMap[k];
              }
            }
          }
          finish();
        })
        .catch(finish);

      Lampa.Cache.getData('other', IDB_TMDB_CACHE_KEY, 60 * 24 * 60)
        .then(function (ownMap) {
          if (ownMap && typeof ownMap === 'object') {
            for (var k in ownMap) {
              if (Object.prototype.hasOwnProperty.call(ownMap, k)) {
                tmdbMap[k] = ownMap[k];
              }
            }
          }
          finish();
        })
        .catch(finish);
    } else {
      tmdbCacheLoaded = true;
      if (done) done();
    }
  }

  var PERSISTENT_CARD_FIELDS = [
    'id', 'kinopoisk_id', 'imdb_id', 'source',
    'title', 'original_title', 'name', 'original_name',
    'release_date', 'first_air_date',
    'poster_path', 'backdrop_path', 'poster', 'img', 'background_image',
    'vote_average', 'vote_count', 'kp_rating', 'imdb_rating',
    'genre_ids', 'overview', 'original_language', 'origin_country',
    'release_quality', 'kp_is_serial', '_kp_rel_enriched'
  ];

  function slimCardForPersistentCache(card) {
    if (!card || typeof card !== 'object') return card;
    var slim = {};
    for (var i = 0; i < PERSISTENT_CARD_FIELDS.length; i++) {
      var key = PERSISTENT_CARD_FIELDS[i];
      if (card[key] !== undefined && card[key] !== '') {
        slim[key] = key === 'overview' && typeof card[key] === 'string'
          ? card[key].slice(0, 460)
          : card[key];
      }
    }
    return slim;
  }

  var saveCacheTimer = null;
  function scheduleSaveTmdbCache() {
    if (saveCacheTimer) return;
    saveCacheTimer = setTimeout(function () {
      saveCacheTimer = null;
      if (Lampa.Cache && typeof Lampa.Cache.rewriteData === 'function') {
        var keys = Object.keys(tmdbMap);
        if (keys.length > MAX_PERSISTENT_CACHE_ENTRIES) {
          var dropCount = keys.length - MAX_PERSISTENT_CACHE_ENTRIES;
          for (var i = 0; i < dropCount; i++) {
            delete tmdbMap[keys[i]];
          }
        }
        Lampa.Cache.rewriteData('other', IDB_TMDB_CACHE_KEY, tmdbMap).catch(function () {});
      }
    }, 2000);
  }

  // =========================================================================
  // Совместимость с фильтрами качества release_quality.js (4K / BDRip / WEBDL / TS)
  // =========================================================================

  function isReleaseQualityPluginActive() {
    return Boolean(window.release_quality_plugin);
  }

  function isQualityFlagEnabled(storageKey) {
    var val = Lampa.Storage.get(storageKey, true);
    if (val === false || val === 'false' || val === 0 || val === '0') return false;
    if (val === true || val === 'true' || val === 1 || val === '1') return true;
    return true;
  }

  function isPeriodStrictlyFuture(period) {
    if (!period || period === 'future') return true;
    var pNum = parseInt(period, 10);
    return !isNaN(pNum) && pNum > new Date().getFullYear();
  }

  function getQualityFilterState(periodOverride) {
    var activePeriod = typeof periodOverride === 'string' ? periodOverride : getSelectedPeriod();
    if (!isReleaseQualityPluginActive() || isPeriodStrictlyFuture(activePeriod)) {
      return { enabled: false, anyActive: true, allActive: true, '4k': true, bdrip: true, webdl: true, ts: true };
    }
    var st = {
      enabled: true,
      '4k': isQualityFlagEnabled('rq_filter_4k'),
      bdrip: isQualityFlagEnabled('rq_filter_bdrip'),
      webdl: isQualityFlagEnabled('rq_filter_webdl'),
      ts: isQualityFlagEnabled('rq_filter_ts')
    };
    st.anyActive = Boolean(st['4k'] || st.bdrip || st.webdl || st.ts);
    st.allActive = Boolean(st['4k'] && st.bdrip && st.webdl && st.ts);
    return st;
  }

  function classifyCardQuality(card) {
    var raw = String((card && (card.release_quality || card.quality)) || '')
      .trim()
      .toLowerCase()
      .replace(/[\s\-_.]/g, '');

    if (!raw) return '';
    if (raw === '4k' || raw === '2160p' || raw === '2160' || raw === 'uhd' || raw.indexOf('4k') !== -1 || raw.indexOf('2160') !== -1 || raw.indexOf('uhd') !== -1) {
      return '4k';
    }
    if (raw.indexOf('bdrip') !== -1 || raw === 'bd' || raw.indexOf('bluray') !== -1 || raw.indexOf('bdremux') !== -1 || raw.indexOf('remux') !== -1 || raw.indexOf('brrip') !== -1) {
      return 'bdrip';
    }
    if (raw === 'ts' || raw === 'tc' || raw === 'hdts' || raw === 'hdtc' || raw === 'scr' || raw === 'dvdscr' || raw.indexOf('telesync') !== -1 || raw.indexOf('telecine') !== -1 || raw.indexOf('cam') !== -1) {
      return 'ts';
    }
    if (raw.indexOf('web') !== -1 || raw.indexOf('hdrip') !== -1 || raw.indexOf('dvd') !== -1 || raw.indexOf('hdtv') !== -1 || raw === 'tvrip' || raw === '1080p' || raw === '720p' || raw === 'fhd' || raw === 'hd') {
      return 'webdl';
    }
    return '';
  }

  function passesQualityCheckboxes(card, qState) {
    if (!qState.enabled || qState.allActive) return true;
    if (!qState.anyActive) return false;

    // Для ещё не вышедших будущих премьер качество рипа не существует — не скрываем их при активных чекбоксах
    if (card && card.kp_digital_date && isFutureReleaseDate(card.kp_digital_date)) {
      return true;
    }

    var bucket = classifyCardQuality(card);
    if (bucket === '4k') return qState['4k'];
    if (bucket === 'bdrip') return qState.bdrip;
    if (bucket === 'webdl') return qState.webdl;
    if (bucket === 'ts') return qState.ts;
    return false;
  }

  // =========================================================================
  // Парсинг HTML-разметки kinopoisk.ru/comingsoon/digital/compan/
  // =========================================================================

  function decodeHtmlEntities(str) {
    if (!str) return '';
    return String(str)
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#0*39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&mdash;/gi, '—')
      .replace(/&ndash;/gi, '–')
      .replace(/&laquo;/gi, '«')
      .replace(/&raquo;/gi, '»')
      .replace(/&hellip;/gi, '…')
      .replace(/&eacute;/gi, 'é')
      .replace(/&egrave;/gi, 'è')
      .replace(/&ecirc;/gi, 'ê')
      .replace(/&aacute;/gi, 'á')
      .replace(/&agrave;/gi, 'à')
      .replace(/&oacute;/gi, 'ó')
      .replace(/&ouml;/gi, 'ö')
      .replace(/&uuml;/gi, 'ü')
      .replace(/&auml;/gi, 'ä')
      .replace(/&ccedil;/gi, 'ç')
      .replace(/&ntilde;/gi, 'ñ')
      .replace(/&#(\d+);/g, function (_, dec) {
        return String.fromCharCode(parseInt(dec, 10));
      })
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      });
  }

  function stripTags(html) {
    return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
  }

  function parseOriginalTitleAndYear(rawLine) {
    var s = decodeHtmlEntities(rawLine || '').replace(/\s+/g, ' ').trim();
    var prodYear = '';
    var ym = s.match(/\((\d{4})(?:\s*[-–—]\s*(?:\d{4}|\.\.\.))?\)\s*$/);
    if (ym) {
      prodYear = ym[1];
      s = s.slice(0, ym.index).trim();
    }
    var art = s.match(/^(.+),\s*(The|A|An|Le|La|Les|L'|El|Los|Las|Der|Die|Das|Il|Lo|Gli)$/i);
    if (art) {
      var prefix = art[2];
      s = (prefix.charAt(prefix.length - 1) === "'" ? prefix + art[1] : prefix + ' ' + art[1]).trim();
    }
    return {
      originalTitle: s,
      prodYear: prodYear
    };
  }

  function parseSelectsFromHtml(html, requestedPeriod) {
    if (!html) return;

    var yearSelMatch = html.match(/<select[^>]+id=["']yearSelect["'][^>]*>([\s\S]*?)<\/select>/i);
    if (yearSelMatch) {
      var years = [];
      var optRe = /<option[^>]+value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi;
      var m;
      while ((m = optRe.exec(yearSelMatch[1])) !== null) {
        var val = String(m[1] || '').trim();
        if (/^\d{4}$/.test(val) && years.indexOf(val) === -1) {
          years.push(val);
        }
      }
      if (years.length) {
        years.sort(function (a, b) {
          return parseInt(b, 10) - parseInt(a, 10);
        });
        dynamicYearList = years;
      }
    }

    if (requestedPeriod === 'future') {
      var monthSelMatch = html.match(/<select[^>]+id=["']monthSelect["'][^>]*>([\s\S]*?)<\/select>/i);
      if (monthSelMatch) {
        var fMonths = [];
        var mOptRe = /<option[^>]+value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi;
        var mm;
        while ((mm = mOptRe.exec(monthSelMatch[1])) !== null) {
          var mVal = String(mm[1] || '').trim();
          var mTitle = stripTags(mm[2]);
          if (mVal && /^\d{4}-\d{1,2}$/.test(mVal) && mTitle) {
            fMonths.push({ value: mVal, title: mTitle });
          }
        }
        if (fMonths.length) {
          dynamicFutureMonths = fMonths;
        }
      }
    }
  }

  function parsePremierItemsFromHtml(html) {
    if (!html || typeof html !== 'string') return [];

    // Вырезаем только контейнер списка релизов, чтобы не гонять регулярки по 130+ КБ шапки, скриптов и подвала Кинопоиска
    var scope = html;
    var listStart = scope.indexOf('premier_list');
    if (listStart !== -1) {
      scope = scope.slice(listStart);
    }

    var parts = scope.split(/<div\s+class=["']premier_item["']\s+/i);
    if (parts.length <= 1) return [];

    var out = [];
    for (var i = 1; i < parts.length; i++) {
      var block = parts[i];
      var idMatch = block.match(/^id=["'](\d+)["']/i);
      if (!idMatch) continue;
      var kpId = idMatch[1];

      var dateMatch = block.match(/itemprop=["']startDate["']\s+content=["'](\d{4}-\d{2}-\d{2})["']/i);
      var startDate = dateMatch ? dateMatch[1] : '';

      var nameBlockMatch = block.match(/<span\s+class=["']name["'][^>]*>([\s\S]*?)<\/span>/i);
      if (!nameBlockMatch) continue;
      var nameHtml = nameBlockMatch[1];
      var isSerial = /href=["']\/series\//i.test(nameHtml);
      var ruTitle = stripTags(nameHtml);
      if (!ruTitle) continue;

      var afterName = block.slice(nameBlockMatch.index + nameBlockMatch[0].length);
      var origSpanMatch = afterName.match(/^\s*<span>([\s\S]*?)<\/span>/i);
      var parsedOrig = parseOriginalTitleAndYear(origSpanMatch ? stripTags(origSpanMatch[1]) : '');

      var companyMatch = block.match(/<s\s+class=["']company["'][^>]*>([\s\S]*?)<\/s>/i);
      var company = companyMatch ? stripTags(companyMatch[1]) : '';

      var ratingSpanMatch = block.match(/id=["']rating_\d+["'][^>]*>([\s\S]*?)<\/span>/i);
      var kpRating = '';
      if (ratingSpanMatch) {
        var rNum = ratingSpanMatch[1].match(/<u>\s*([0-9]+(?:\.[0-9]+)?)/i);
        if (rNum && parseFloat(rNum[1]) > 0) {
          kpRating = parseFloat(rNum[1]).toFixed(1);
        }
      }

      var prodYear = parsedOrig.prodYear || (startDate ? startDate.slice(0, 4) : '');

      out.push({
        kp_id: String(kpId),
        russianTitle: ruTitle,
        originalTitle: parsedOrig.originalTitle || '',
        year: prodYear,
        digitalDate: startDate,
        isSerial: isSerial,
        company: company,
        kpRating: kpRating,
        posterUrl: 'https://st.kp.yandex.net/images/film_iphone/iphone360_' + kpId + '.jpg'
      });
    }

    return out;
  }

  // =========================================================================
  // Сборка карточек Lampa + параллельное обогащение (Alloha + TMDB)
  // =========================================================================

  function normalizeAllohaQuality(allohaMeta) {
    if (!allohaMeta) return '';
    if (allohaMeta.uhd === true || allohaMeta.uhd === 'true' || allohaMeta.uhd === 1) {
      return '4K';
    }
    var q = String(allohaMeta.quality || '').trim();
    if (!q) return '';
    var low = q.toLowerCase().replace(/[\s\-_.]/g, '');
    if (low.indexOf('4k') !== -1 || low.indexOf('2160') !== -1 || low.indexOf('uhd') !== -1) return '4K';
    if (low.indexOf('bdrip') !== -1 || low.indexOf('bluray') !== -1 || low.indexOf('remux') !== -1) return 'BDRip';
    if (low === 'ts' || low === 'tc' || low.indexOf('telesync') !== -1 || low.indexOf('telecine') !== -1 || low.indexOf('cam') !== -1) return 'TS';
    if (low.indexOf('web') !== -1 || low.indexOf('hdrip') !== -1 || low.indexOf('dvd') !== -1 || low.indexOf('hdtv') !== -1) return 'WEBDL';
    return q;
  }

  function buildFallbackCard(raw) {
    var isFuture = isFutureReleaseDate(raw.digitalDate);
    var card = {
      id: Number(raw.kp_id),
      kinopoisk_id: String(raw.kp_id),
      kp_fallback: true,
      source: 'tmdb',
      poster: raw.posterUrl || './img/img_broken.svg',
      img: raw.posterUrl || './img/img_broken.svg',
      background_image: raw.posterUrl || '',
      vote_average: raw.kpRating ? parseFloat(raw.kpRating) : 0,
      kp_rating: raw.kpRating || '',
      kp_year: raw.year ? Number(raw.year) : 0,
      kp_is_serial: Boolean(raw.isSerial),
      kp_digital_date: raw.digitalDate || '',
      kp_company: raw.company || ''
    };

    if (!isFuture && raw.releaseQuality) {
      card.release_quality = raw.releaseQuality;
    }

    var baseDate = raw.year ? (raw.year + '-01-01') : (raw.digitalDate || '');
    if (raw.isSerial) {
      card.name = raw.russianTitle || raw.originalTitle;
      card.original_name = raw.originalTitle || raw.russianTitle;
      card.first_air_date = baseDate;
    } else {
      card.title = raw.russianTitle || raw.originalTitle;
      card.original_title = raw.originalTitle || raw.russianTitle;
      card.release_date = baseDate;
    }

    return card;
  }

  // Быстрая сборка полноценной TMDB-совместимой карточки напрямую из ответа Alloha (за 1 запрос без второго похода в api.themoviedb.org)
  function buildCardDirectlyFromAlloha(allohaMeta, raw, existingCached) {
    var base = {};
    if (existingCached && typeof existingCached === 'object' && !existingCached.kp_fallback) {
      for (var k in existingCached) {
        if (Object.prototype.hasOwnProperty.call(existingCached, k)) {
          base[k] = existingCached[k];
        }
      }
    }

    var isTv = Number(allohaMeta.category) === 2 || Boolean(raw.isSerial && !allohaMeta.category);
    var ruTitle = raw.russianTitle || allohaMeta.name || allohaMeta.original_name || '';
    var origTitle = allohaMeta.original_name || raw.originalTitle || ruTitle;
    var prodYear = String(raw.year || allohaMeta.year || (raw.digitalDate ? raw.digitalDate.slice(0, 4) : '') || '');
    var fullDate = allohaMeta.premiere_ru || allohaMeta.premiere || (prodYear ? prodYear + '-01-01' : raw.digitalDate || '');
    var posterUrl = raw.posterUrl || allohaMeta.poster || base.poster || './img/img_broken.svg';
    var kpVote = raw.kpRating ? parseFloat(raw.kpRating) : (allohaMeta.rating_kp ? parseFloat(Number(allohaMeta.rating_kp).toFixed(1)) : 0);
    var imdbVote = allohaMeta.rating_imdb ? parseFloat(Number(allohaMeta.rating_imdb).toFixed(1)) : 0;

    base.id = Number(allohaMeta.id_tmdb);
    base.kinopoisk_id = String(raw.kp_id);
    if (allohaMeta.id_imdb) base.imdb_id = String(allohaMeta.id_imdb);
    base.source = 'tmdb';
    delete base.kp_fallback;

    if (isTv) {
      if (!base.name) base.name = ruTitle;
      if (!base.original_name) base.original_name = origTitle;
      if (!base.first_air_date) base.first_air_date = fullDate;
      delete base.title;
      delete base.original_title;
    } else {
      if (!base.title) base.title = ruTitle;
      if (!base.original_title) base.original_title = origTitle;
      if (!base.release_date) base.release_date = fullDate;
      delete base.name;
      delete base.original_name;
    }

    if (!base.poster_path) {
      base.poster = posterUrl;
      base.img = posterUrl;
    }
    if (!base.backdrop_path && !base.background_image) {
      base.background_image = allohaMeta.poster || posterUrl;
    }
    if (!base.overview && allohaMeta.description) {
      base.overview = String(allohaMeta.description).slice(0, 460);
    }
    if (!base.vote_average || base.vote_average <= 0) {
      base.vote_average = kpVote || imdbVote || 0;
    }

    return mergeTmdbCardWithReleaseMeta(base, raw, allohaMeta);
  }

  function mergeTmdbCardWithReleaseMeta(tmdbBase, raw, allohaMeta) {
    var card = {};
    for (var k in tmdbBase) {
      if (Object.prototype.hasOwnProperty.call(tmdbBase, k)) {
        card[k] = tmdbBase[k];
      }
    }

    var isFuture = isFutureReleaseDate(raw.digitalDate);

    card.kinopoisk_id = String(raw.kp_id);
    card.source = 'tmdb';
    card.kp_digital_date = raw.digitalDate || '';
    card.kp_company = raw.company || '';
    card.kp_is_serial = Boolean(raw.isSerial);

    if (raw.kpRating) {
      card.kp_rating = raw.kpRating;
    } else if (allohaMeta && allohaMeta.rating_kp && !card.kp_rating) {
      card.kp_rating = Number(allohaMeta.rating_kp).toFixed(1);
    }

    if (allohaMeta && allohaMeta.rating_imdb && !card.imdb_rating) {
      card.imdb_rating = Number(allohaMeta.rating_imdb).toFixed(1);
    }

    var detectedQuality = normalizeAllohaQuality(allohaMeta) || card.release_quality || '';
    if (isFuture) {
      delete card.release_quality;
      delete card.quality;
    } else if (detectedQuality) {
      card.release_quality = detectedQuality;
    }

    if (!card.poster_path && raw.posterUrl) {
      card.poster = card.poster || raw.posterUrl;
      card.img = card.img || raw.posterUrl;
    }

    return card;
  }

  function resolveSingleReleaseCard(raw, timeoutMs, callback, forceDeepTmdb) {
    var kpId = String(raw.kp_id);
    var isFuture = isFutureReleaseDate(raw.digitalDate);
    var cached = tmdbMap[kpId];

    // 1. Мгновенный возврат из постоянного кэша (для будущих релизов подходит и общий кэш kp_wl_tmdb_map_v1 без запроса к Alloha)
    if (!forceDeepTmdb && cached && cached.id && !cached.kp_fallback && (cached._kp_rel_enriched || isFuture)) {
      callback(mergeTmdbCardWithReleaseMeta(cached, raw, null));
      return;
    }

    // 2. Мгновенный возврат из сессионного кэша (включая ранее обработанные фолбэк-карточки)
    if (!forceDeepTmdb && sessionResolvedMap[kpId]) {
      var sessHit = sessionResolvedMap[kpId];
      if (sessHit.kp_fallback) {
        raw.releaseQuality = sessHit.release_quality || '';
        callback(buildFallbackCard(raw));
      } else {
        callback(mergeTmdbCardWithReleaseMeta(sessHit, raw, null));
      }
      return;
    }

    // 3. Дедупликация параллельных запросов к одному и тому же kp_id
    if (!forceDeepTmdb && inFlightCardResolvers[kpId]) {
      inFlightCardResolvers[kpId].push(callback);
      return;
    }

    var waiters = forceDeepTmdb ? [callback] : (inFlightCardResolvers[kpId] = [callback]);
    var finished = false;
    var effectiveTimeout = timeoutMs || 1800;

    function finishAll(cardResult) {
      if (finished) return;
      finished = true;
      clearTimeout(guardTimer);
      if (!forceDeepTmdb) {
        delete inFlightCardResolvers[kpId];
        sessionResolvedMap[kpId] = cardResult;
      }
      for (var w = 0; w < waiters.length; w++) {
        waiters[w](cardResult);
      }
    }

    var guardTimer = setTimeout(function () {
      if (finished) return;
      if (cached && cached.id && !cached.kp_fallback) {
        finishAll(mergeTmdbCardWithReleaseMeta(cached, raw, null));
      } else {
        finishAll(buildFallbackCard(raw));
      }
    }, effectiveTimeout);

    var net = new Lampa.Reguest();
    net.timeout(effectiveTimeout);

    function persistAndFinish(cardObj) {
      cardObj._kp_rel_enriched = true;
      tmdbMap[kpId] = slimCardForPersistentCache(cardObj);
      scheduleSaveTmdbCache();
      finishAll(cardObj);
    }

    function searchTmdbByTitle(isTv, queryTitle, year, cb) {
      if (!queryTitle || !Lampa.TMDB) {
        cb(null);
        return;
      }
      var media = isTv ? 'tv' : 'movie';
      var yearParam = year ? (isTv ? '&first_air_date_year=' + year : '&year=' + year) : '';
      var q = 'search/' + media + '?query=' + encodeURIComponent(queryTitle) + yearParam + '&language=ru&api_key=' + Lampa.TMDB.key();
      net.silent(
        Lampa.TMDB.api(q),
        function (res) {
          cb(res && Array.isArray(res.results) && res.results[0] ? res.results[0] : null);
        },
        function () {
          cb(null);
        }
      );
    }

    function findTmdbByImdb(imdbId, isTv, cb) {
      if (!imdbId || !Lampa.TMDB) {
        cb(null);
        return;
      }
      net.silent(
        Lampa.TMDB.api('find/' + encodeURIComponent(imdbId) + '?external_source=imdb_id&language=ru&api_key=' + Lampa.TMDB.key()),
        function (data) {
          var mv = data && data.movie_results && data.movie_results[0];
          var tv = data && data.tv_results && data.tv_results[0];
          cb(isTv ? (tv || mv || null) : (mv || tv || null));
        },
        function () {
          cb(null);
        }
      );
    }

    net.silent(
      'https://api.alloha.tv/?token=' + ALLOHA_TOKEN + '&kp=' + encodeURIComponent(kpId),
      function (resp) {
        var d = resp && resp.data ? resp.data : null;

        // Быстрый одношаговый путь: если в кэше уже есть карточка TMDB (например из Kinopoisk_watchlist), просто дополняем её качеством Alloha
        if (!forceDeepTmdb && cached && cached.id && !cached.kp_fallback) {
          persistAndFinish(mergeTmdbCardWithReleaseMeta(cached, raw, d));
          return;
        }

        // Одношаговый путь без второго HTTP-запроса к api.themoviedb.org: Alloha уже вернула точный id_tmdb + качество рипа + метаданные
        if (!forceDeepTmdb && d && d.id_tmdb) {
          persistAndFinish(buildCardDirectlyFromAlloha(d, raw, cached));
          return;
        }

        var isTv = d ? Number(d.category) === 2 : Boolean(raw.isSerial);
        var imdbId = d && d.id_imdb ? String(d.id_imdb) : '';
        var searchTitle = (d && (d.original_name || d.name)) || raw.originalTitle || raw.russianTitle;
        var year = (d && d.year) || raw.year;

        function finalizeWithTmdb(tmdbHit) {
          if (tmdbHit && tmdbHit.id) {
            persistAndFinish(mergeTmdbCardWithReleaseMeta(tmdbHit, raw, d));
          } else {
            raw.releaseQuality = normalizeAllohaQuality(d);
            finishAll(buildFallbackCard(raw));
          }
        }

        if (imdbId) {
          findTmdbByImdb(imdbId, isTv, function (byImdb) {
            if (byImdb) finalizeWithTmdb(byImdb);
            else searchTmdbByTitle(isTv, searchTitle, year, finalizeWithTmdb);
          });
        } else {
          searchTmdbByTitle(isTv, searchTitle, year, function (hit) {
            if (hit) finalizeWithTmdb(hit);
            else if (raw.russianTitle && raw.russianTitle !== searchTitle) {
              searchTmdbByTitle(isTv, raw.russianTitle, year, finalizeWithTmdb);
            } else {
              finalizeWithTmdb(null);
            }
          });
        }
      },
      function () {
        if (cached && cached.id && !cached.kp_fallback) {
          finishAll(mergeTmdbCardWithReleaseMeta(cached, raw, null));
          return;
        }
        searchTmdbByTitle(raw.isSerial, raw.originalTitle || raw.russianTitle, raw.year, function (hit) {
          if (hit && hit.id) {
            persistAndFinish(mergeTmdbCardWithReleaseMeta(hit, raw, null));
          } else {
            finishAll(buildFallbackCard(raw));
          }
        });
      }
    );
  }

  // Полностью нерекурсивный батч-трамплин (глубина стека O(1) даже если 100% карточек возвращаются из кэша синхронно)
  function enrichRawItemsBatch(rawItems, onComplete) {
    if (!Array.isArray(rawItems) || !rawItems.length) {
      onComplete([]);
      return;
    }

    var total = rawItems.length;
    var results = new Array(total);
    var idx = 0;
    var active = 0;
    var completed = 0;
    var concurrency = 12;
    var pumping = false;
    var doneCalled = false;

    function pump() {
      if (pumping || doneCalled) return;
      pumping = true;

      while (active < concurrency && idx < total) {
        var pos = idx++;
        var item = rawItems[pos];
        active++;

        (function (slot, rawItem) {
          resolveSingleReleaseCard(rawItem, 1800, function (card) {
            results[slot] = card;
            active--;
            completed++;

            if (completed >= total && !doneCalled) {
              doneCalled = true;
              pumping = false;
              onComplete(results);
              return;
            }

            if (!pumping) {
              pump();
            }
          });
        })(pos, item);
      }

      pumping = false;

      if (completed >= total && !doneCalled) {
        doneCalled = true;
        onComplete(results);
      }
    }

    pump();
  }

  // =========================================================================
  // Сетевой транспорт: Local Proxy -> Custom Proxy -> Direct Native -> TMDB Fallback
  // =========================================================================

  function isLocalhostServer() {
    if (typeof location === 'undefined') return false;
    var h = String(location.hostname || '').toLowerCase();
    return h === 'localhost' || h === '127.0.0.1';
  }

  function getFeedRecord(period, month) {
    var key = period + ':' + (month || '');
    var now = Date.now();
    if (!periodFeeds[key] || now - periodFeeds[key].ts > 10 * 60 * 1000) {
      periodFeeds[key] = {
        ts: now,
        mode: '', // 'local' | 'proxy' | 'direct' | 'tmdb_fallback'
        maxPages: 1,
        highestLoaded: 0,
        pages: {},
        inFlight: {},
        directSession: null
      };
    }
    return periodFeeds[key];
  }

  // Резервный источник цифровых релизов через TMDB Discover (только если в обычном веб-браузере без прокси заблокирован CORS к kinopoisk.ru)
  function fetchTmdbDigitalFallbackPage(period, month, pageNum, onDone, onErr) {
    if (!Lampa.TMDB) {
      if (onErr) onErr();
      return;
    }

    var today = getTodayIso();
    var gte = '';
    var lte = '';
    var sortBy = 'primary_release_date.desc';

    if (period === 'future') {
      var tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
      gte =
        tomorrow.getFullYear() + '-' +
        ('0' + (tomorrow.getMonth() + 1)).slice(-2) + '-' +
        ('0' + tomorrow.getDate()).slice(-2);
      sortBy = 'primary_release_date.asc';
    } else {
      var y = parseInt(period, 10);
      var m = month ? parseInt(month, 10) : 0;
      if (m >= 1 && m <= 12) {
        var lastDay = new Date(y, m, 0).getDate();
        gte = y + '-' + ('0' + m).slice(-2) + '-01';
        lte = y + '-' + ('0' + m).slice(-2) + '-' + ('0' + lastDay).slice(-2);
      } else {
        gte = y + '-01-01';
        lte = y + '-12-31';
      }
      sortBy = gte > today ? 'primary_release_date.asc' : 'primary_release_date.desc';
    }

    var query =
      'discover/movie?with_release_type=4&sort_by=' + sortBy +
      (gte ? '&primary_release_date.gte=' + gte : '') +
      (lte ? '&primary_release_date.lte=' + lte : '') +
      '&page=' + pageNum +
      '&language=ru&api_key=' + Lampa.TMDB.key();

    var net = new Lampa.Reguest();
    net.timeout(12000);
    net.silent(
      Lampa.TMDB.api(query),
      function (data) {
        var list = (data && Array.isArray(data.results)) ? data.results : [];
        var cards = list.map(function (c) {
          var copy = {};
          for (var k in c) {
            if (Object.prototype.hasOwnProperty.call(c, k)) copy[k] = c[k];
          }
          copy.source = 'tmdb';
          copy.kp_digital_date = c.release_date || '';
          return copy;
        });
        onDone({
          maxPages: Math.min(30, Math.max(1, parseInt(data && data.total_pages, 10) || 1)),
          cards: cards
        });
      },
      function (e) {
        if (onErr) onErr(e);
      }
    );
  }

  function parseDirectSessionFromHtml(html, period, month) {
    var xsrfMatch = html.match(/var\s+xsrftoken\s*=\s*['"]([^'"]+)['"]/);
    var xsrftoken = xsrfMatch ? xsrfMatch[1].replace(/\\u002D/gi, '-') : '';
    var maxPageMatch = html.match(/var\s+prem_max_page\s*=\s*(\d+)/);
    var maxPages = maxPageMatch ? Math.max(1, parseInt(maxPageMatch[1], 10) || 1) : 1;
    var curMonthMatch = html.match(/var\s+current_month\s*=\s*['"]([^'"]*)['"]/);
    var currentMonth = curMonthMatch ? curMonthMatch[1] : '';
    var filterBlock = (html.match(/var\s+filter\s*=\s*\{([\s\S]*?)\};/) || [])[1] || '';
    var fYear = ((filterBlock.match(/year\s*:\s*['"]([^'"]*)['"]/) || [])[1]) || (period === 'future' ? '0' : period);
    var fMonth = ((filterBlock.match(/month\s*:\s*['"]([^'"]*)['"]/) || [])[1]) || (month || '0');
    var fCompany = ((filterBlock.match(/company\s*:\s*['"]([^'"]*)['"]/) || [])[1]) || '0';

    return {
      xsrftoken: xsrftoken,
      maxPages: maxPages,
      filterYear: fYear,
      filterMonth: fMonth,
      filterCompany: fCompany,
      lastMonthByPage: { 1: currentMonth }
    };
  }

  function fetchRawKinopoiskPage(feed, period, month, pageNum, onDone, onErr) {
    var yearParam = period === 'future' ? '' : period;
    var monthParam = period === 'future' ? '' : (month || '');

    function handleParsedHtml(html, maxPages) {
      if (pageNum === 1) {
        parseSelectsFromHtml(html, period);
      }
      var rawItems = parsePremierItemsFromHtml(html);
      enrichRawItemsBatch(rawItems, function (cards) {
        onDone({
          maxPages: Math.max(1, maxPages || 1),
          cards: cards
        });
      });
    }

    // 1. Локальный стенд Lampa (http://localhost:3000/__kp_digital_proxy)
    if (isLocalhostServer() && feed.mode !== 'tmdb_fallback') {
      var localUrl =
        '/__kp_digital_proxy?year=' + encodeURIComponent(yearParam) +
        '&month=' + encodeURIComponent(monthParam) +
        '&page=' + pageNum +
        '&_t=' + Date.now();

      var localNet = new Lampa.Reguest();
      localNet.timeout(20000);
      localNet.silent(
        localUrl,
        function (resp) {
          if (resp && resp.ok && typeof resp.html === 'string') {
            feed.mode = 'local';
            handleParsedHtml(resp.html, resp.maxPages || 1);
          } else {
            fetchTmdbDigitalFallbackPage(period, month, pageNum, onDone, onErr);
          }
        },
        function () {
          fetchTmdbDigitalFallbackPage(period, month, pageNum, onDone, onErr);
        }
      );
      return;
    }

    // 2. Пользовательский прокси (если задан в Lampa.Storage kp_rel_proxy_url)
    var customProxy = String(Lampa.Storage.get(KEY_PROXY_URL, '') || '').trim();
    if (customProxy && feed.mode !== 'tmdb_fallback') {
      var sep = customProxy.indexOf('?') === -1 ? '?' : '&';
      var proxyReqUrl =
        customProxy + sep +
        'action=digital_releases' +
        '&year=' + encodeURIComponent(yearParam) +
        '&month=' + encodeURIComponent(monthParam) +
        '&page=' + pageNum;

      var proxyNet = new Lampa.Reguest();
      proxyNet.timeout(25000);
      proxyNet.silent(
        proxyReqUrl,
        function (resp) {
          if (resp && resp.ok && typeof resp.html === 'string') {
            feed.mode = 'proxy';
            handleParsedHtml(resp.html, resp.maxPages || 1);
          } else {
            fetchTmdbDigitalFallbackPage(period, month, pageNum, onDone, onErr);
          }
        },
        function () {
          fetchTmdbDigitalFallbackPage(period, month, pageNum, onDone, onErr);
        }
      );
      return;
    }

    // 3. Прямой нативный запрос (Android TV APK, Tizen WGT, WebOS IPK, Desktop Lampa)
    if (feed.mode === 'tmdb_fallback') {
      fetchTmdbDigitalFallbackPage(period, month, pageNum, onDone, onErr);
      return;
    }

    var net = new Lampa.Reguest();
    net.timeout(15000);
    var runNative = net.native ? net.native.bind(net) : net.silent.bind(net);

    var qsParts = [];
    if (yearParam) qsParts.push('year=' + encodeURIComponent(yearParam));
    if (monthParam) qsParts.push('month=' + encodeURIComponent(monthParam));
    var firstPageUrl = KP_DIGITAL_URL + (qsParts.length ? '?' + qsParts.join('&') : '');

    if (pageNum === 1) {
      runNative(
        firstPageUrl,
        function (html) {
          if (typeof html === 'string' && html.indexOf('premier_item') !== -1) {
            feed.mode = 'direct';
            feed.directSession = parseDirectSessionFromHtml(html, period, month);
            handleParsedHtml(html, feed.directSession.maxPages);
          } else if (typeof html === 'string' && html.indexOf('yearSelect') !== -1) {
            feed.mode = 'direct';
            feed.directSession = parseDirectSessionFromHtml(html, period, month);
            handleParsedHtml(html, 1);
          } else {
            feed.mode = 'tmdb_fallback';
            fetchTmdbDigitalFallbackPage(period, month, pageNum, onDone, onErr);
          }
        },
        function () {
          feed.mode = 'tmdb_fallback';
          fetchTmdbDigitalFallbackPage(period, month, pageNum, onDone, onErr);
        },
        false,
        { dataType: 'text' }
      );
      return;
    }

    var sess = feed.directSession;
    if (!sess || !sess.xsrftoken) {
      onDone({ maxPages: pageNum - 1, cards: [] });
      return;
    }

    var prevCursor = sess.lastMonthByPage[pageNum - 1] || sess.lastMonthByPage[1] || '';
    var ajaxUrl =
      KP_DIGITAL_AJAX_URL +
      '?page=' + pageNum +
      '&current_month=' + encodeURIComponent(prevCursor) +
      '&year=' + encodeURIComponent(sess.filterYear) +
      '&month=' + encodeURIComponent(sess.filterMonth) +
      '&company=' + encodeURIComponent(sess.filterCompany) +
      '&token=' + encodeURIComponent(sess.xsrftoken);

    runNative(
      ajaxUrl,
      function (json) {
        var parsed = json;
        if (typeof parsed === 'string') {
          try { parsed = JSON.parse(parsed); } catch (e) { parsed = null; }
        }
        if (parsed && typeof parsed.html === 'string') {
          sess.lastMonthByPage[pageNum] = parsed.last_month ? String(parsed.last_month) : prevCursor;
          handleParsedHtml(parsed.html, sess.maxPages);
        } else {
          onDone({ maxPages: pageNum - 1, cards: [] });
        }
      },
      function () {
        onDone({ maxPages: pageNum - 1, cards: [] });
      },
      false,
      {
        dataType: 'json',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          Referer: firstPageUrl
        }
      }
    );
  }

  function loadSourcePageCached(period, month, srcPage, onDone, onErr) {
    var feed = getFeedRecord(period, month);

    if (Array.isArray(feed.pages[srcPage])) {
      onDone(feed.pages[srcPage], feed);
      return;
    }

    if (feed.inFlight[srcPage]) {
      feed.inFlight[srcPage].push({ ok: onDone, err: onErr });
      return;
    }

    feed.inFlight[srcPage] = [{ ok: onDone, err: onErr }];

    fetchRawKinopoiskPage(
      feed,
      period,
      month,
      srcPage,
      function (payload) {
        feed.pages[srcPage] = payload.cards || [];
        feed.maxPages = Math.max(1, payload.maxPages || feed.maxPages || 1);
        if (srcPage > feed.highestLoaded) {
          feed.highestLoaded = srcPage;
        }
        var waiters = feed.inFlight[srcPage] || [];
        delete feed.inFlight[srcPage];
        for (var i = 0; i < waiters.length; i++) {
          if (waiters[i].ok) waiters[i].ok(feed.pages[srcPage], feed);
        }
      },
      function (err) {
        var waiters = feed.inFlight[srcPage] || [];
        delete feed.inFlight[srcPage];
        for (var i = 0; i < waiters.length; i++) {
          if (waiters[i].err) waiters[i].err(err);
        }
      }
    );
  }

  function collectFilteredCardsFromFeed(feed, qState) {
    var out = [];
    if (!qState.anyActive) return out;

    var seen = {};
    for (var p = 1; p <= feed.highestLoaded; p++) {
      var list = feed.pages[p];
      if (!Array.isArray(list)) continue;
      for (var i = 0; i < list.length; i++) {
        var card = list[i];
        if (!card) continue;
        var uid = String(card.kinopoisk_id || card.id || (p + ':' + i));
        if (seen[uid]) continue;
        seen[uid] = true;
        if (passesQualityCheckboxes(card, qState)) {
          out.push(card);
        }
      }
    }
    return out;
  }

  function isFeedFullyLoaded(feed) {
    if (feed.highestLoaded < 1) return false;
    for (var p = 1; p <= feed.maxPages; p++) {
      if (!Array.isArray(feed.pages[p])) return false;
    }
    return true;
  }

  function nextUnloadedSourcePage(feed) {
    if (feed.highestLoaded === 0) return 1;
    for (var p = 1; p <= feed.maxPages; p++) {
      if (!Array.isArray(feed.pages[p])) return p;
    }
    return 0;
  }

  function formatUiPagePayload(matched, uiPage, feed, qState, allLoaded) {
    var start = (uiPage - 1) * PAGE_SIZE;
    var slice = matched.slice(start, start + PAGE_SIZE);
    var totalPages;

    if (!qState.anyActive) {
      totalPages = 1;
    } else if (allLoaded) {
      totalPages = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
    } else {
      var hasMore = matched.length > start + PAGE_SIZE || nextUnloadedSourcePage(feed) > 0;
      totalPages = hasMore
        ? Math.max(uiPage + 1, Math.ceil(matched.length / PAGE_SIZE), feed.maxPages)
        : Math.max(1, uiPage);
    }

    return {
      results: slice,
      page: uiPage,
      total_pages: totalPages
    };
  }

  function tryGetCachedUiPage(period, month, uiPage) {
    var feed = getFeedRecord(period, month);
    var qState = getQualityFilterState();
    if (!qState.anyActive) {
      return { results: [], page: 1, total_pages: 1 };
    }
    if (feed.highestLoaded < 1) return null;

    var matched = collectFilteredCardsFromFeed(feed, qState);
    var allLoaded = isFeedFullyLoaded(feed);
    if (matched.length >= uiPage * PAGE_SIZE || allLoaded) {
      return formatUiPagePayload(matched, uiPage, feed, qState, allLoaded);
    }
    return null;
  }

  function loadReleasesUiPage(period, month, uiPage, onComplete, onError) {
    loadTmdbPersistentCache(function () {
      var feed = getFeedRecord(period, month);
      var qState = getQualityFilterState();

      if (!qState.anyActive) {
        onComplete({ results: [], page: 1, total_pages: 1 });
        return;
      }

      var needed = uiPage * PAGE_SIZE;
      var fetchedInThisCall = 0;
      var stepping = false;
      var finished = false;

      function step() {
        if (stepping || finished) return;
        stepping = true;

        while (!finished) {
          var matched = collectFilteredCardsFromFeed(feed, qState);
          var allLoaded = isFeedFullyLoaded(feed);

          if ((feed.highestLoaded >= 1 && matched.length >= needed) || allLoaded || fetchedInThisCall >= MAX_SOURCE_SCAN_PER_STEP) {
            finished = true;
            stepping = false;
            onComplete(formatUiPagePayload(matched, uiPage, feed, qState, allLoaded));
            return;
          }

          var nextSrcPage = nextUnloadedSourcePage(feed);
          if (!nextSrcPage) {
            finished = true;
            stepping = false;
            onComplete(formatUiPagePayload(matched, uiPage, feed, qState, true));
            return;
          }

          fetchedInThisCall++;
          var syncResolved = false;
          var asyncTriggered = false;

          loadSourcePageCached(
            period,
            month,
            nextSrcPage,
            function () {
              if (!asyncTriggered) {
                syncResolved = true;
              } else {
                step();
              }
            },
            function (err) {
              finished = true;
              stepping = false;
              if (feed.highestLoaded >= 1) {
                var partial = collectFilteredCardsFromFeed(feed, qState);
                onComplete(formatUiPagePayload(partial, uiPage, feed, qState, true));
              } else if (onError) {
                onError(err);
              }
            }
          );

          if (!syncResolved) {
            asyncTriggered = true;
            stepping = false;
            return;
          }
        }

        stepping = false;
      }

      step();
    });
  }

  // =========================================================================
  // Открытие карточки и верхняя панель фильтров
  // =========================================================================

  function openReleaseCard(cardData) {
    if (!cardData) return;
    if (!cardData.kp_fallback) {
      if (Lampa.Router && typeof Lampa.Router.call === 'function') {
        Lampa.Router.call('full', cardData);
      } else {
        Lampa.Activity.push({
          url: cardData.url,
          component: 'full',
          id: cardData.id,
          method: cardData.name ? 'tv' : 'movie',
          card: cardData,
          source: cardData.source || 'tmdb'
        });
      }
      return;
    }

    var raw = {
      kp_id: String(cardData.kinopoisk_id || cardData.id),
      russianTitle: cardData.title || cardData.name || '',
      originalTitle: cardData.original_title || cardData.original_name || '',
      year: String(cardData.kp_year || cardData.release_date || cardData.first_air_date || '').slice(0, 4),
      digitalDate: cardData.kp_digital_date || '',
      isSerial: Boolean(cardData.kp_is_serial || cardData.name),
      company: cardData.kp_company || '',
      kpRating: cardData.kp_rating || '',
      posterUrl: cardData.poster || ''
    };

    Lampa.Loading.start(function () {
      Lampa.Loading.stop();
    });

    resolveSingleReleaseCard(
      raw,
      6000,
      function (resolved) {
        Lampa.Loading.stop();
        if (resolved && !resolved.kp_fallback) {
          if (Lampa.Router && typeof Lampa.Router.call === 'function') {
            Lampa.Router.call('full', resolved);
          } else {
            Lampa.Activity.push({
              url: '',
              component: 'full',
              id: resolved.id,
              method: resolved.name ? 'tv' : 'movie',
              card: resolved,
              source: 'tmdb'
            });
          }
        } else {
          Lampa.Activity.push({
            url: '',
            title: 'Поиск: ' + raw.russianTitle,
            component: 'search',
            search: raw.russianTitle,
            page: 1
          });
        }
      },
      true
    );
  }

  function attachFutureDateBadgeIfNeeded(cardHtml, cardData) {
    if (!cardHtml || !cardData) return;
    var relDate = cardData.kp_digital_date ? String(cardData.kp_digital_date) : '';
    if (!relDate || !isFutureReleaseDate(relDate)) return;

    var jq = $(cardHtml);
    if (jq.find('.card__history').length) return;

    var formatted = formatPremiereDateLikeWatchHistory(relDate);
    if (!formatted) return;

    // Точный нативный блок даты со страницы «История просмотров» (.card__history > .card__history-date)
    var line = Lampa.Template.elem('div', {
      'class': 'card__history',
      children: [
        Lampa.Template.elem('div', {
          'class': 'card__history-date',
          text: formatted
        })
      ]
    });

    jq.find('.card__view').after(line);
  }

  function renderInlineStatus(targetJq, title, subtitle) {
    targetJq.empty().append(
      '<div class="kp-rel-status">' +
        '<div class="kp-rel-status__title">' + title + '</div>' +
        (subtitle ? '<div class="kp-rel-status__sub">' + subtitle + '</div>' : '') +
      '</div>'
    );
  }

  function buildTopFilterBar(callbacks) {
    injectStyles();

    var html =
      '<div class="kp-rel-toolbar">' +
        '<div class="kp-rel-chip selector" data-kprel="period">' +
          '<span class="kp-rel-chip__label">Период:</span>' +
          '<span class="kp-rel-chip__val"></span>' +
          '<span class="kp-rel-chip__arrow">▾</span>' +
        '</div>' +
        '<div class="kp-rel-chip selector" data-kprel="month">' +
          '<span class="kp-rel-chip__label">Месяц:</span>' +
          '<span class="kp-rel-chip__val"></span>' +
          '<span class="kp-rel-chip__arrow">▾</span>' +
        '</div>';

    html += '<div class="kp-rel-divider hide"></div>';
    for (var i = 0; i < QUALITY_FILTERS.length; i++) {
      var qf = QUALITY_FILTERS[i];
      html +=
        '<div class="kp-rel-chip kp-rel-chip--check selector hide" data-rq="' + qf.id + '">' +
          '<span class="kp-rel-check">' + CHECK_SVG + '</span>' +
          '<span>' + qf.title + '</span>' +
        '</div>';
    }

    html += '</div>';

    var bar = $(html);

    function syncVisualState() {
      var period = getSelectedPeriod();
      var month = getSelectedMonth();

      var periodChip = bar.find('[data-kprel="period"]');
      periodChip.find('.kp-rel-chip__val').text(getPeriodLabel(period));
      periodChip.toggleClass('kp-rel-chip--active', period !== 'future');

      var monthChip = bar.find('[data-kprel="month"]');
      monthChip.find('.kp-rel-chip__val').text(getMonthLabel(period, month));
      monthChip.toggleClass('kp-rel-chip--active', Boolean(month));

      var showQualityChips = isReleaseQualityPluginActive() && !isPeriodStrictlyFuture(period);
      bar.find('.kp-rel-divider, [data-rq]').toggleClass('hide', !showQualityChips);
      if (showQualityChips) {
        for (var j = 0; j < QUALITY_FILTERS.length; j++) {
          var flt = QUALITY_FILTERS[j];
          bar.find('[data-rq="' + flt.id + '"]').toggleClass(
            'kp-rel-chip--active',
            isQualityFlagEnabled(flt.storageKey)
          );
        }
      }
    }

    // Фильтр 1: Годы + «Будущие релизы»
    bar.find('[data-kprel="period"]').on('hover:enter', function () {
      var triggerEl = this;
      if (callbacks.onBeforeDialog) callbacks.onBeforeDialog(triggerEl);

      var currentPeriod = getSelectedPeriod();
      var items = buildPeriodOptions().map(function (opt) {
        return {
          title: opt.title,
          value: opt.value,
          selected: opt.value === currentPeriod
        };
      });

      Lampa.Select.show({
        title: 'Период релизов',
        items: items,
        onSelect: function (chosen) {
          var nextPeriod = chosen.value;
          Lampa.Storage.set(KEY_PERIOD, nextPeriod, true);
          // Как и на сайте Кинопоиска: при переходе в «Будущие релизы» месяц сбрасывается на «Все месяцы»,
          // а при переключении между конкретными годами выбранный месяц (1..12) сохраняется
          if (nextPeriod === 'future') {
            Lampa.Storage.set(KEY_MONTH, '', true);
          }
          syncVisualState();
          Lampa.Controller.toggle('content');
          callbacks.onPeriodChanged(triggerEl);
        },
        onBack: function () {
          Lampa.Controller.toggle('content');
        }
      });
    });

    // Фильтр 2: Месяцы (зависит от Фильтра 1 один в один как на kinopoisk.ru/comingsoon/digital/compan/)
    bar.find('[data-kprel="month"]').on('hover:enter', function () {
      var triggerEl = this;
      if (callbacks.onBeforeDialog) callbacks.onBeforeDialog(triggerEl);

      var currentPeriod = getSelectedPeriod();
      var currentMonth = getSelectedMonth();
      var monthOpts = buildMonthOptionsForPeriod(currentPeriod);

      var items = monthOpts.map(function (opt) {
        return {
          title: opt.title,
          value: opt.value,
          selected: opt.value === currentMonth
        };
      });

      Lampa.Select.show({
        title: 'Месяц',
        items: items,
        onSelect: function (chosen) {
          var val = String(chosen.value || '');

          if (currentPeriod === 'future') {
            if (!val) {
              Lampa.Storage.set(KEY_MONTH, '', true);
            } else if (val.indexOf('-') !== -1) {
              // Точная логика Кинопоиска: выбор «январь, 2027» (2027-1) из «Будущих релизов»
              // автоматически переключает Фильтр 1 на год 2027 и Фильтр 2 на месяц Январь (1)
              var parts = val.split('-');
              Lampa.Storage.set(KEY_PERIOD, parts[0], true);
              Lampa.Storage.set(KEY_MONTH, String(parseInt(parts[1], 10)), true);
            }
          } else {
            Lampa.Storage.set(KEY_MONTH, val, true);
          }

          syncVisualState();
          Lampa.Controller.toggle('content');
          callbacks.onPeriodChanged(triggerEl);
        },
        onBack: function () {
          Lampa.Controller.toggle('content');
        }
      });
    });

    QUALITY_FILTERS.forEach(function (flt) {
      bar.find('[data-rq="' + flt.id + '"]').on('hover:enter', function () {
        var nextVal = !isQualityFlagEnabled(flt.storageKey);
        Lampa.Storage.set(flt.storageKey, nextVal, true);
        syncVisualState();
        callbacks.onQualityChanged(this);
      });
    });

    syncVisualState();

    return {
      el: bar,
      updateState: syncVisualState
    };
  }

  // =========================================================================
  // Компонент раздела «Цифровые релизы» (relise)
  // =========================================================================

  function createKinopoiskReleasesComponent(object) {
    if (Lampa.Maker && typeof Lampa.Maker.make === 'function') {
      var comp = Lampa.Maker.make('Category', object, function (module) {
        return module.toggle(module.MASK.base, 'Pagination');
      });

      var filterBarObj = null;
      var lastFocusedChip = null;
      var inFilterBar = false;
      var isReady = false;
      var requestSeq = 0;

      function focusFilterBar(preferredChip) {
        if (!filterBarObj || filterBarObj.el.hasClass('hide')) return;
        inFilterBar = true;
        comp.scroll.reset();
        if (preferredChip && !$(preferredChip).hasClass('hide')) {
          lastFocusedChip = preferredChip;
        }
        if (!lastFocusedChip || $(lastFocusedChip).hasClass('hide')) {
          lastFocusedChip = filterBarObj.el.find('.selector').not('.hide')[0] || false;
        }
        Lampa.Controller.collectionSet(filterBarObj.el);
        Lampa.Controller.collectionFocus(lastFocusedChip, filterBarObj.el);
      }

      function focusCards() {
        if (!comp.items || !comp.items.length) return;
        inFilterBar = false;
        if (!comp.last || !$.contains(comp.body, comp.last)) {
          comp.last = comp.items[0].render(true);
        }
        Lampa.Controller.collectionSet(comp.body);
        Lampa.Controller.collectionFocus(comp.last, comp.body);
      }

      function clearGridItems() {
        if (Array.isArray(comp.items) && comp.items.length) {
          Lampa.Arrays.destroy(comp.items);
        }
        comp.items = [];
        comp.pages = {};
        comp.loaded = [];
        comp.ids = {};
        comp.active = 0;
        comp.added = 0;
        comp.last = null;
        comp.next_wait = false;
        comp.builded_time = Date.now() - 1500;
        object.page = 1;
        $(comp.body).empty();
      }

      function renderEmptyStateForCurrentFilters(bodyJq) {
        var qState = getQualityFilterState();
        if (qState.enabled && !qState.anyActive) {
          renderInlineStatus(
            bodyJq,
            'Все фильтры качества выключены',
            'Включите хотя бы один чекбокс (4K / BDRip / WEBDL / TS) сверху'
          );
        } else {
          renderInlineStatus(
            bodyJq,
            'Релизов за выбранный период не найдено',
            'Попробуйте выбрать другой месяц или год в фильтрах сверху'
          );
        }
      }

      function applyPayloadToGrid(data, keepChipEl) {
        if (!comp || comp.destroyed) return;
        if (filterBarObj) filterBarObj.updateState();

        var bodyJq = $(comp.body);
        bodyJq.empty();

        if (data && Array.isArray(data.results) && data.results.length > 0) {
          comp.total_pages = data.total_pages || 1;
          comp.loaded.push(data.results);
          comp.emit('pushLoaded');
          comp.emit('scroll');
          Lampa.Layer.visible(comp.scroll.render(true));
        } else {
          comp.total_pages = 1;
          comp.emit('scroll');
          renderEmptyStateForCurrentFilters(bodyJq);
        }

        if (keepChipEl) {
          lastFocusedChip = keepChipEl;
          inFilterBar = true;
          if (Lampa.Controller.enabled().name === 'content') {
            focusFilterBar(lastFocusedChip);
          }
        } else if (Lampa.Controller.enabled().name === 'content') {
          if (comp.items.length > 0 && !inFilterBar) {
            focusCards();
          } else {
            focusFilterBar(lastFocusedChip);
          }
        }
      }

      function reloadGridForCurrentFilters(clickedChip) {
        if (!comp || comp.destroyed) return;
        var seq = ++requestSeq;
        var period = getSelectedPeriod();
        var month = getSelectedMonth();

        clearGridItems();

        var cached = tryGetCachedUiPage(period, month, 1);
        if (cached) {
          applyPayloadToGrid(cached, clickedChip);
          return;
        }

        renderInlineStatus($(comp.body), 'Загрузка цифровых релизов...', '');
        lastFocusedChip = clickedChip;
        inFilterBar = true;
        if (Lampa.Controller.enabled().name === 'content') {
          focusFilterBar(lastFocusedChip);
        }

        loadReleasesUiPage(
          period,
          month,
          1,
          function (data) {
            if (seq !== requestSeq || comp.destroyed) return;
            clearGridItems();
            applyPayloadToGrid(data, clickedChip);
          },
          function () {
            if (seq !== requestSeq || comp.destroyed) return;
            renderInlineStatus(
              $(comp.body),
              'Не удалось загрузить релизы Кинопоиска',
              'Проверьте подключение к сети'
            );
          }
        );
      }

      comp.use({
        onCreate: function () {
          var _this = this;
          var startPage = Math.max(1, parseInt(object.page, 10) || 1);
          object.page = startPage;
          var seq = ++requestSeq;

          filterBarObj = buildTopFilterBar({
            onBeforeDialog: function (chipEl) {
              inFilterBar = true;
              if (chipEl) lastFocusedChip = chipEl;
            },
            onPeriodChanged: function (chipEl) {
              reloadGridForCurrentFilters(chipEl);
            },
            onQualityChanged: function (chipEl) {
              reloadGridForCurrentFilters(chipEl);
            }
          });

          filterBarObj.el.find('.selector').on('hover:hover hover:touch', function () {
            lastFocusedChip = this;
            if (!inFilterBar && Lampa.Controller.enabled().name === 'content') {
              inFilterBar = true;
              Lampa.Controller.collectionSet(filterBarObj.el);
              if (window.Navigator && Navigator.focused) Navigator.focused(this);
            }
          });

          filterBarObj.el.find('.selector').on('hover:focus', function () {
            lastFocusedChip = this;
          });

          $(this.body).before(filterBarObj.el);

          var period = getSelectedPeriod();
          var month = getSelectedMonth();

          loadReleasesUiPage(
            period,
            month,
            startPage,
            function (data) {
              if (seq !== requestSeq || _this.destroyed) return;
              isReady = true;
              if (filterBarObj) filterBarObj.updateState();

              if (data && Array.isArray(data.results) && data.results.length > 0) {
                inFilterBar = false;
                _this.build(data);
              } else {
                renderEmptyStateForCurrentFilters($(_this.body));
                inFilterBar = true;
                _this.total_pages = 1;
                _this.activity.loader(false);
                _this.activity.toggle();
              }
            },
            function () {
              if (seq !== requestSeq || _this.destroyed) return;
              isReady = true;
              renderInlineStatus(
                $(_this.body),
                'Не удалось загрузить релизы Кинопоиска',
                'Проверьте подключение к сети или выберите другой период сверху'
              );
              inFilterBar = true;
              _this.total_pages = 1;
              _this.activity.loader(false);
              _this.activity.toggle();
            }
          );
        },

        onController: function (controller) {
          controller.toggle = function () {
            if (!isReady) {
              Lampa.Controller.clear();
              return;
            }

            comp.scroll.restorePosition();

            if (comp.items && comp.items.length > 0 && !inFilterBar) {
              focusCards();
            } else if (filterBarObj && !filterBarObj.el.hasClass('hide')) {
              focusFilterBar(lastFocusedChip);
            } else {
              Lampa.Controller.collectionSet(comp.scroll.render(true));
              Lampa.Controller.collectionFocus(false, comp.scroll.render(true));
            }

            comp.emit('toggle');
          };

          controller.up = function () {
            if (inFilterBar) {
              if (window.Navigator && Navigator.canmove('up')) Navigator.move('up');
              else Lampa.Controller.toggle('head');
              return;
            }

            if (window.Navigator && Navigator.canmove('up')) Navigator.move('up');
            else if (filterBarObj && !filterBarObj.el.hasClass('hide')) focusFilterBar(lastFocusedChip);
            else Lampa.Controller.toggle('head');
          };

          controller.down = function () {
            if (inFilterBar) {
              if (window.Navigator && Navigator.canmove('down')) Navigator.move('down');
              else if (comp.items && comp.items.length > 0) focusCards();
              return;
            }

            if (window.Navigator && Navigator.canmove('down')) Navigator.move('down');
          };
        },

        onNext: function (resolve, reject) {
          var _this = this;
          var nextPage = Math.max(1, parseInt(object.page, 10) || 1);
          var seq = requestSeq;

          loadReleasesUiPage(
            getSelectedPeriod(),
            getSelectedMonth(),
            nextPage,
            function (data) {
              if (seq !== requestSeq || _this.destroyed) {
                reject.call(_this);
                return;
              }
              if (data && Array.isArray(data.results) && data.results.length > 0) {
                _this.total_pages = data.total_pages || _this.total_pages;
                resolve.call(_this, data);
              } else {
                reject.call(_this);
              }
            },
            function () {
              reject.call(_this);
            }
          );
        },

        onInstance: function (item, data) {
          item.use({
            onCreate: function () {
              var cardEl = this.html;
              // Для будущих релизов выводим дату премьеры точно как в «Истории просмотров» (.card__history),
              // а для прошлых релизов дату релиза не отображаем
              attachFutureDateBadgeIfNeeded(cardEl, data);

              if (cardEl) {
                $(cardEl).on('hover:hover hover:touch hover:enter', function () {
                  comp.last = cardEl;
                  if (inFilterBar && Lampa.Controller.enabled().name === 'content') {
                    inFilterBar = false;
                    Lampa.Controller.collectionSet(comp.body);
                    if (window.Navigator && Navigator.focused) Navigator.focused(cardEl);
                  }
                });
              }
            },
            onEnter: function () {
              openReleaseCard(data);
            },
            onFocus: function () {
              Lampa.Background.change(Lampa.Utils.cardImgBackground(data));
            }
          });
        }
      });

      return comp;
    }

    // Фолбэк для старых сборок Lampa (InteractionCategory)
    var legacy = new Lampa.InteractionCategory(object);
    var origBuild = legacy.build;
    legacy.create = function () {
      var _this = this;
      var barObj = buildTopFilterBar({
        onPeriodChanged: function () { Lampa.Activity.replace(); },
        onQualityChanged: function () { Lampa.Activity.replace(); }
      });
      this.render().find('.category-full').before(barObj.el);

      loadReleasesUiPage(
        getSelectedPeriod(),
        getSelectedMonth(),
        Math.max(1, parseInt(object.page, 10) || 1),
        function (data) {
          if (data && data.results && data.results.length) {
            origBuild.call(_this, data);
          } else {
            renderInlineStatus(
              _this.render().find('.category-full'),
              'Релизов за выбранный период не найдено',
              'Измените период или месяц в фильтрах сверху'
            );
            _this.activity.loader(false);
            _this.activity.toggle();
          }
        },
        this.empty.bind(this)
      );
    };
    legacy.nextPageReuest = function (obj, resolve, reject) {
      loadReleasesUiPage(getSelectedPeriod(), getSelectedMonth(), obj.page, resolve.bind(this), reject.bind(this));
    };
    return legacy;
  }

  function registerReliseComponentWithHarmony() {
    var origAdd = Lampa.Component.add;
    origAdd.call(Lampa.Component, 'relise', createKinopoiskReleasesComponent);

    // Если release_quality.js загружается позже асинхронно, сохраняем наш объединённый компонент
    // (он автоматически подхватит window.release_quality_plugin и отобразит чекбоксы 4K / BDRip / WEBDL / TS в общей панели)
    if (!origAdd.__kpReleasesGuarded) {
      var wrappedAdd = function (name, compFn) {
        if (name === 'relise' && compFn !== createKinopoiskReleasesComponent) {
          return origAdd.call(Lampa.Component, 'relise', createKinopoiskReleasesComponent);
        }
        return origAdd.apply(Lampa.Component, arguments);
      };
      wrappedAdd.__kpReleasesGuarded = true;
      Lampa.Component.add = wrappedAdd;
    }
  }

  function initPlugin() {
    if (window.kinopoisk_releases_plugin) return;
    window.kinopoisk_releases_plugin = true;

    if (Lampa.Manifest) {
      Lampa.Manifest.plugins = {
        type: 'other',
        version: PLUGIN_VERSION,
        name: 'Kinopoisk Digital Releases',
        description: 'График цифровых релизов Кинопоиска с фильтрацией по годам, месяцам и будущим премьерам в разделе «Цифровые релизы»',
        component: PLUGIN_ID
      };
    }

    injectStyles();
    loadTmdbPersistentCache();
    registerReliseComponentWithHarmony();
  }

  if (window.Lampa && Lampa.Component && Lampa.Storage) {
    if (window.appready) {
      initPlugin();
    } else if (Lampa.Listener) {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') initPlugin();
      });
    } else {
      initPlugin();
    }
  }
})();
