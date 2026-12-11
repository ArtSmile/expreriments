(function () {
  'use strict';

  if (window.lampa_noads_plugin) return;
  window.lampa_noads_plugin = true;

  var PLUGIN_ID = 'noads';
  var PLUGIN_VERSION = '1.0.0';
  var STYLE_ID = 'lampa-noads-style';

  var AD_FEED_RE = /\/api\/ad\/get\//i;
  var AD_SDK_RE = /\/vender\/vast\/|\/vast\.js(?:\?|$)|imasdk\.googleapis\.com\/js\/sdkloader\/ima3/i;
  var BLOCKED_CONTROLLERS = {
    ad_preroll: true,
    ad_video_block: true
  };

  var VAST_FIELDS = [
    'vast_url',
    'vast_msg',
    'vast_banner',
    'vast_region',
    'vast_platform',
    'vast_screen',
    'ad_url',
    'preroll',
    'ads'
  ];

  // =========================================================================
  // 1. Полное визуальное скрытие любых рекламных сплэш-скринов и лоадеров
  // =========================================================================

  function injectHideStyles() {
    if (document.getElementById(STYLE_ID)) return;

    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.ad-preroll,',
      '.ad-video-block,',
      '.ad-countdown {',
      '  display: none !important;',
      '  visibility: hidden !important;',
      '  opacity: 0 !important;',
      '  pointer-events: none !important;',
      '  width: 0 !important;',
      '  height: 0 !important;',
      '  z-index: -1 !important;',
      '}'
    ].join('\n');

    (document.head || document.documentElement || document.body).appendChild(style);
  }

  // =========================================================================
  // 2. Короткое замыкание фидов VastManager (/api/ad/get/preroll и /api/ad/get/banner)
  // =========================================================================

  function patchAdFeedRequests() {
    if (XMLHttpRequest.prototype.__noadsPatched) return;

    var origOpen = XMLHttpRequest.prototype.open;
    var origSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (method, url) {
      this.__noadsIntercept = typeof url === 'string' && AD_FEED_RE.test(url);
      return origOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function () {
      if (this.__noadsIntercept) {
        var xhr = this;
        setTimeout(function () {
          try {
            Object.defineProperty(xhr, 'readyState', { configurable: true, value: 4 });
            Object.defineProperty(xhr, 'status', { configurable: true, value: 200 });
            Object.defineProperty(xhr, 'responseText', { configurable: true, value: '{"ad":[]}' });
            Object.defineProperty(xhr, 'response', { configurable: true, value: '{"ad":[]}' });
          } catch (e) {}

          if (typeof xhr.onreadystatechange === 'function') {
            try { xhr.onreadystatechange(); } catch (e1) {}
          }
          if (typeof xhr.onload === 'function') {
            try { xhr.onload(); } catch (e2) {}
          }
          if (typeof xhr.dispatchEvent === 'function' && typeof Event === 'function') {
            try { xhr.dispatchEvent(new Event('load')); } catch (e3) {}
          }
        }, 0);
        return;
      }
      return origSend.apply(this, arguments);
    };

    XMLHttpRequest.prototype.__noadsPatched = true;
  }

  // =========================================================================
  // 3. Очистка VAST-полей и мгновенный 0ms обход Preroll.show при запуске видео/ТВ
  // =========================================================================

  function stripVastProps(item) {
    if (!item || typeof item !== 'object') return item;

    for (var i = 0; i < VAST_FIELDS.length; i++) {
      var key = VAST_FIELDS[i];
      if (key in item) {
        try { delete item[key]; } catch (e) { item[key] = ''; }
      }
    }

    if (Array.isArray(item.playlist)) {
      for (var j = 0; j < item.playlist.length; j++) {
        stripVastProps(item.playlist[j]);
      }
    }

    return item;
  }

  function stripPlaylistArray(list) {
    if (!Array.isArray(list)) return list;
    for (var i = 0; i < list.length; i++) {
      stripVastProps(list[i]);
    }
    return list;
  }

  var pendingCleanups = [];

  function flushPendingCleanups() {
    if (!pendingCleanups.length) return;
    var queue = pendingCleanups.splice(0, pendingCleanups.length);
    for (var i = 0; i < queue.length; i++) {
      try { queue[i](); } catch (e) {}
    }
  }

  function prepareInstantPrerollSkip(data) {
    if (!data || typeof data !== 'object') return;
    stripVastProps(data);

    if (!window.Lampa || !Lampa.PlayerPlaylist || typeof Lampa.PlayerPlaylist.get !== 'function') {
      return;
    }

    // В Lampa Preroll.show мгновенно (синхронно за 0 мс) пропускает заставку «Реклама» и лоадер VAST,
    // если IMA.getMediaType(data) видит активное продолжение элемента из текущего плейлиста (is_continue).
    // Временно добавляем элемент в массив плейлиста до сигнала 'start'/'external'/'destroy' плеера,
    // чтобы не создавать лишних элементов UI плейлиста у одиночных фильмов.
    var list = Lampa.PlayerPlaylist.get();
    var pushedTempItem = false;
    var replacedArray = false;

    if (!Array.isArray(list)) {
      if (typeof Lampa.PlayerPlaylist.set === 'function') {
        Lampa.PlayerPlaylist.set([data]);
        replacedArray = true;
      }
    } else if (list.indexOf(data) === -1) {
      list.push(data);
      pushedTempItem = true;
    }

    var hadContinue = Object.prototype.hasOwnProperty.call(data, 'continue_play');
    var prevContinue = data.continue_play;
    data.continue_play = true;

    pendingCleanups.push(function () {
      if (hadContinue) {
        data.continue_play = prevContinue;
      } else {
        try { delete data.continue_play; } catch (e) { data.continue_play = false; }
      }

      var curList = Lampa.PlayerPlaylist.get();
      if (pushedTempItem && Array.isArray(curList)) {
        var idx = curList.lastIndexOf(data);
        if (idx !== -1) curList.splice(idx, 1);
      } else if (replacedArray && Array.isArray(curList) && curList.length === 1 && curList[0] === data) {
        curList.length = 0;
      }
    });
  }

  function patchPlayerAndUtilities() {
    if (!window.Lampa) return;

    // Перехват Lampa.Player (play / iptv / playlist + события create/start/external/destroy)
    if (Lampa.Player && !Lampa.Player.__noadsPatched) {
      Lampa.Player.__noadsPatched = true;

      if (Lampa.Player.listener && typeof Lampa.Player.listener.follow === 'function') {
        Lampa.Player.listener.follow('create', function (e) {
          if (e && e.data) stripVastProps(e.data);
        });
        Lampa.Player.listener.follow('start', flushPendingCleanups);
        Lampa.Player.listener.follow('external', flushPendingCleanups);
        Lampa.Player.listener.follow('destroy', flushPendingCleanups);
      }

      if (typeof Lampa.Player.play === 'function') {
        var origPlay = Lampa.Player.play;
        Lampa.Player.play = function (data) {
          flushPendingCleanups();
          prepareInstantPrerollSkip(data);
          return origPlay.apply(this, arguments);
        };
      }

      if (typeof Lampa.Player.iptv === 'function') {
        var origIptv = Lampa.Player.iptv;
        Lampa.Player.iptv = function (data) {
          stripVastProps(data);
          return origIptv.apply(this, arguments);
        };
      }

      if (typeof Lampa.Player.playlist === 'function') {
        var origPlaylist = Lampa.Player.playlist;
        Lampa.Player.playlist = function (playlist) {
          stripPlaylistArray(playlist);
          return origPlaylist.apply(this, arguments);
        };
      }
    }

    // Очистка VAST-полей при прямой установке списка серий/каналов в PlayerPlaylist
    if (Lampa.PlayerPlaylist && !Lampa.PlayerPlaylist.__noadsPatched) {
      Lampa.PlayerPlaylist.__noadsPatched = true;
      if (typeof Lampa.PlayerPlaylist.set === 'function') {
        var origSet = Lampa.PlayerPlaylist.set;
        Lampa.PlayerPlaylist.set = function (playlist) {
          stripPlaylistArray(playlist);
          return origSet.apply(this, arguments);
        };
      }
    }

    // Блокируем загрузку рекламных SDK (vast.js / Google IMA3), чтобы сторонние VAST-обёртки
    // мгновенно переходили к воспроизведению контента без 15-секундного ожидания таймаута лоадера
    if (Lampa.Utils && !Lampa.Utils.__noadsPatched) {
      Lampa.Utils.__noadsPatched = true;

      ['putScript', 'putScriptAsync'].forEach(function (fnName) {
        if (typeof Lampa.Utils[fnName] !== 'function') return;
        var origFn = Lampa.Utils[fnName];

        Lampa.Utils[fnName] = function (items, complete, error, success, showLogs) {
          if (!Array.isArray(items)) {
            return origFn.apply(this, arguments);
          }

          var allowed = [];
          for (var i = 0; i < items.length; i++) {
            var u = String(items[i] || '');
            if (AD_SDK_RE.test(u)) {
              if (typeof error === 'function') {
                try { error(u); } catch (e) {}
              }
            } else {
              allowed.push(items[i]);
            }
          }

          if (!allowed.length) {
            if (typeof complete === 'function') {
              try { complete(); } catch (e2) {}
            }
            return;
          }

          return origFn.call(this, allowed, complete, error, success, showLogs);
        };
      });
    }

    // Запрещаем серой вспышке фона заставки «Реклама» (#454545) перекрашивать интерфейс
    if (Lampa.Background && typeof Lampa.Background.theme === 'function' && !Lampa.Background.__noadsPatched) {
      Lampa.Background.__noadsPatched = true;
      var origTheme = Lampa.Background.theme;
      Lampa.Background.theme = function (color) {
        if (String(color || '').toLowerCase() === '#454545') return;
        return origTheme.apply(this, arguments);
      };
    }

    // Не даём рекламным контроллерам перехватывать управление пультом/клавиатурой
    if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function' && !Lampa.Controller.__noadsPatched) {
      Lampa.Controller.__noadsPatched = true;
      var origToggle = Lampa.Controller.toggle;
      Lampa.Controller.toggle = function (name) {
        if (name && BLOCKED_CONTROLLERS[name]) return;
        return origToggle.apply(this, arguments);
      };
    }
  }

  // =========================================================================
  // 4. Страховочный DOM-наблюдатель на случай собственных VAST-блоков сторонних плагинов
  // =========================================================================

  function neutraliseAdNode(node) {
    if (!node || node.nodeType !== 1) return;

    var cls = typeof node.className === 'string' ? node.className : '';
    var isAdRoot =
      cls.indexOf('ad-preroll') !== -1 ||
      cls.indexOf('ad-video-block') !== -1 ||
      cls.indexOf('ad-countdown') !== -1;

    var adVideos = [];
    if (isAdRoot && node.tagName === 'VIDEO') {
      adVideos.push(node);
    } else if (node.querySelectorAll) {
      var found = node.querySelectorAll('.ad-video-block video, video.ad-video-block__video');
      for (var i = 0; i < found.length; i++) adVideos.push(found[i]);
    }

    // Принудительно завершаем ожидание стороннего рекламного видео-элемента событием ошибки,
    // чтобы внешний плагин сразу вызвал колбэк запуска основного потока
    for (var v = 0; v < adVideos.length; v++) {
      var vid = adVideos[v];
      if (vid.__noadsNeutralised) continue;
      vid.__noadsNeutralised = true;
      try {
        vid.pause();
        vid.removeAttribute('src');
        if (typeof Event === 'function') {
          vid.dispatchEvent(new Event('error'));
        }
      } catch (e) {}
    }

    if (cls.indexOf('ad-preroll') !== -1 || cls.indexOf('ad-countdown') !== -1) {
      if (node.parentNode) node.parentNode.removeChild(node);
    }
  }

  var domGuardStarted = false;

  function startDomGuard() {
    // initPlugin может выполниться дважды (сразу и по bootTimer), второй наблюдатель не нужен
    if (domGuardStarted || typeof MutationObserver === 'undefined') return;
    domGuardStarted = true;
    var root = document.body || document.documentElement;

    var existing = root.querySelectorAll('.ad-preroll, .ad-video-block, .ad-countdown');
    for (var i = 0; i < existing.length; i++) {
      neutraliseAdNode(existing[i]);
    }

    var observer = new MutationObserver(function (mutations) {
      for (var m = 0; m < mutations.length; m++) {
        var added = mutations[m].addedNodes;
        if (!added || !added.length) continue;
        for (var n = 0; n < added.length; n++) {
          var el = added[n];
          if (el && el.nodeType === 1) {
            neutraliseAdNode(el);
          }
        }
      }
    });

    observer.observe(root, { childList: true, subtree: true });
  }

  function initPlugin() {
    injectHideStyles();
    patchAdFeedRequests();
    patchPlayerAndUtilities();

    if (document.body) {
      startDomGuard();
    } else {
      document.addEventListener('DOMContentLoaded', startDomGuard);
    }

    if (window.Lampa && Lampa.Manifest) {
      Lampa.Manifest.plugins = {
        type: 'other',
        version: PLUGIN_VERSION,
        name: 'NoADS',
        description: 'Полностью отключает сплэш-скрин «Реклама» и рекламный лоадер перед запуском ТВ-каналов и видео',
        component: PLUGIN_ID
      };
    }
  }

  // Запускаем патчинг как можно раньше (до AdManager.init()), и повторно подтверждаем на app:ready
  initPlugin();

  if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'start' || e.type === 'ready') {
        patchPlayerAndUtilities();
      }
    });
  } else {
    var bootTimer = setInterval(function () {
      if (window.Lampa && Lampa.Player) {
        clearInterval(bootTimer);
        initPlugin();
      }
    }, 50);
    setTimeout(function () {
      clearInterval(bootTimer);
    }, 10000);
  }
})();
