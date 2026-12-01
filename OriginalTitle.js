(function () {
  'use strict';

  var CACHE_KEY = 'original_title_en_v2';
  var CACHE_LIMIT = 500;
  var CACHE_TTL = 1000 * 60 * 60 * 24 * 30; // 30 дней

  function injectStyles() {
    if (document.getElementById('original-title-plugin-style')) return;

    var style = document.createElement('style');
    style.id = 'original-title-plugin-style';
    style.type = 'text/css';
    style.textContent = [
      '.full-start-new__rate-line { margin-bottom: 0.8em !important; }',
      '.full-start-new__details { margin-bottom: 0.8em !important; }',
      '.full-start-new__tagline { margin-bottom: 0.4em !important; }',
      '.original-title-en {',
      '  margin-top: -0.5em;',
      '  margin-bottom: 0.6em;',
      '  font-size: 1.1em;',
      '  color: #a5a5a5;',
      '  line-height: 1.2;',
      '  text-align: left;',
      '}'
    ].join('\n');

    document.head.appendChild(style);
  }

  function normalize(str) {
    return String(str || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function isSerial(card, eventObject) {
    if (eventObject && (eventObject.method === 'tv' || eventObject.method === 'movie')) {
      return eventObject.method === 'tv';
    }
    return Boolean(
      card.name ||
      card.original_name ||
      card.first_air_date ||
      card.number_of_seasons
    );
  }

  function getCachedTitle(key) {
    var cache = Lampa.Storage.cache(CACHE_KEY, CACHE_LIMIT, {});
    var entry = cache[key];
    if (!entry) return '';

    if (Date.now() - (entry.ts || 0) > CACHE_TTL) {
      delete cache[key];
      Lampa.Storage.set(CACHE_KEY, cache);
      return '';
    }

    return entry.title || '';
  }

  function setCachedTitle(key, title) {
    if (!title) return;
    var cache = Lampa.Storage.cache(CACHE_KEY, CACHE_LIMIT, {});
    cache[key] = {
      title: title,
      ts: Date.now()
    };
    Lampa.Storage.set(CACHE_KEY, cache);
  }

  function renderEnTitle(render, enTitle, mainTitle) {
    if (!render || !render.length || !enTitle) return;
    if (!$.contains(document.documentElement, render[0])) return;

    var cleanEn = String(enTitle).replace(/\s+/g, ' ').trim();
    if (!cleanEn) return;

    // Не дублируем строку, если основное название уже совпадает с английским
    if (normalize(cleanEn) === normalize(mainTitle)) return;

    render.find('.original-title-en, .original_title').remove();

    var titleNode = render.find('.full-start-new__title');
    if (!titleNode.length) {
      // Фолбэк для классического интерфейса карточки (если там ещё не показан тот же заголовок)
      var oldOrig = render.find('.full-start__title-original');
      if (oldOrig.length && normalize(oldOrig.text()) === normalize(cleanEn)) return;
      titleNode = render.find('.full-start__title');
    }

    if (!titleNode.length) return;

    var el = $('<div class="original-title-en"></div>').text(cleanEn);
    titleNode.after(el);
  }

  function fetchEnTitle(card, serial, network, callback) {
    var mediaType = serial ? 'tv' : 'movie';
    var query = mediaType + '/' + card.id + '?language=en-US&api_key=' + Lampa.TMDB.key();
    var primaryUrl = Lampa.TMDB.api(query);
    var fallbackUrl = 'https://api.themoviedb.org/3/' + query;

    network.clear();
    network.timeout(8000);

    network.silent(
      primaryUrl,
      function (json) {
        var title = json && (json.title || json.name) ? (json.title || json.name) : '';
        callback(title);
      },
      function () {
        if (primaryUrl === fallbackUrl) {
          callback('');
          return;
        }
        network.silent(
          fallbackUrl,
          function (json) {
            var title = json && (json.title || json.name) ? (json.title || json.name) : '';
            callback(title);
          },
          function () {
            callback('');
          }
        );
      }
    );
  }

  function startPlugin() {
    if (window.title_plugin) return;
    window.title_plugin = true;

    if (window.Lampa && Lampa.Manifest) {
      Lampa.Manifest.plugins = {
        type: 'other',
        version: '2.0.0',
        name: 'Original Title',
        description: 'Отображает английское название фильма или сериала на экране карточки',
        component: 'original_title'
      };
    }

    injectStyles();

    var network = new Lampa.Reguest();

    Lampa.Listener.follow('full', function (e) {
      if (e.type === 'destroy') {
        network.clear();
        return;
      }

      if (e.type !== 'complite') return;

      var card = e.data && e.data.movie;
      if (!card || !card.id) return;

      var render = e.object && e.object.activity ? e.object.activity.render() : e.body;
      if (!render || !render.length) return;

      render.find('.original-title-en, .original_title').remove();

      var mainTitle = card.title || card.name || '';
      var rawOriginal = card.original_title || card.original_name || '';

      // 1. Быстрый путь (0 мс, без сети): оригинал уже на английском
      if (card.original_language === 'en' && rawOriginal) {
        renderEnTitle(render, rawOriginal, mainTitle);
        return;
      }

      var serial = isSerial(card, e.object);
      var cacheKey = (serial ? 'tv_' : 'movie_') + card.id;

      // 2. Быстрый путь из локального кэша (0 мс)
      var cached = getCachedTitle(cacheKey);
      if (cached) {
        renderEnTitle(render, cached, mainTitle);
        return;
      }

      // 3. Запрос английской локализации через штатный TMDB API / Proxy Lampa
      fetchEnTitle(card, serial, network, function (enTitle) {
        var finalTitle = enTitle || rawOriginal;
        if (enTitle) {
          setCachedTitle(cacheKey, enTitle);
        }
        renderEnTitle(render, finalTitle, mainTitle);
      });
    });
  }

  if (window.appready) {
    startPlugin();
  } else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') startPlugin();
    });
  }
})();
