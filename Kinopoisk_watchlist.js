(function () {
  'use strict';

  var COMPONENT_ID = 'kinopoisk_watchlist';
  var PLUGIN_VERSION = '1.0.0';
  var PAGE_SIZE = 20;

  // Ключи настроек и авторизации
  var KEY_ACCESS_TOKEN = 'kp_wl_access_token';
  var KEY_REFRESH_TOKEN = 'kp_wl_refresh_token';
  var KEY_TOKEN_EXPIRES = 'kp_wl_token_expires';
  var KEY_EMAIL = 'kp_wl_email';
  var KEY_KP_USER_ID = 'kp_wl_kp_id';
  var KEY_DEVICE_ID = 'kp_wl_device_id';
  var KEY_PROXY_URL = 'kp_wl_proxy_url';
  var KEY_MAX_LIMIT = 'kp_wl_max_limit';
  var KEY_UNRELEASED = 'kp_wl_unreleased';
  var KEY_MEDIA_FILTER = 'kp_wl_media_filter';
  var KEY_SORT_MODE = 'kp_wl_sort_mode';
  var KEY_MAIN_ROW = 'kp_wl_show_on_main';
  var KEY_LAST_SYNC = 'kp_wl_last_sync_ts';
  var KEY_FALLBACK_LIST = 'kp_wl_items_fallback';

  // Ключи в IndexedDB (Lampa.Cache таблица 'other' — не забивает 5 МБ localStorage!)
  var IDB_LIST_KEY = 'kp_wl_resolved_list_v1';
  var IDB_TMDB_MAP_KEY = 'kp_wl_tmdb_map_v1';

  // OAuth Яндекс ID (Device Flow)
  var YANDEX_CLIENT_ID = 'b8b9c7a09b79452094e12f6990009934';
  var YANDEX_CLIENT_SECRET = '0e7001e272944c05ae5a0df16e3ea8bd';
  var ALLOHA_TOKEN = '04941a9a3ca3ac16e2b4327347bbc1';

  // Allowlisted GraphQL-запросы Кинопоиска (для прямого режима на Android TV APK без прокси)
  var GRAPHQL_URL = 'https://graphql.kinopoisk.ru/graphql/';
  var PROFILE_ID_QUERY = 'query UserCanCreateKid { userProfile { ... on UserProfile { ...UserId family { canCreateKid __typename } __typename } __typename } } fragment UserId on UserProfileInterface { id { ottId kpId puid __typename } __typename }';
  var PLANNED_QUERY = 'query UserReactionMoviesPage($isAuthorized: Boolean!, $socialAlias: String!, $includeTypes: [ReactionType!]!, $limit: Int!, $offset: Int!, $orderBy: MovieReactionsOrderBy, $supportedFilterTypes: [FilterType]!, $filters: FilterValuesInput, $singleSelectFiltersLimit: Int!, $singleSelectFiltersOffset: Int!) { userProfileBySocialAlias(socialAlias: {socialAlias: $socialAlias}) { ...SocialUserProfileId userData { movieReactions(limit: $limit, offset: $offset, orderBy: $orderBy, includeTypes: $includeTypes, supportedFilterTypes: $supportedFilterTypes, filters: $filters) { ...UserReactionMoviesAvailableFilters items { ...UserReaction __typename } total limit offset __typename } __typename } __typename } } fragment ToggleFilter on BooleanFilter { id enabled name { russian __typename } __typename } fragment SingleSelectFilters on SingleSelectFilter { id name { russian __typename } hint { russian __typename } values(offset: $singleSelectFiltersOffset, limit: $singleSelectFiltersLimit) { items { name { russian __typename } selectable value __typename } __typename } __typename } fragment KpRatingValue on RatingValue { value isActive count __typename } fragment MovieForPoster on Movie { id title { russian original __typename } poster { avatarsUrl __typename } genres { id name __typename } rating { kinopoisk { ...KpRatingValue __typename } __typename } userData @include(if: $isAuthorized) { watchStatuses { watched { value __typename } __typename } __typename } viewOption { buttonText isAvailableOnline: isWatchable(filter: {anyDevice: false, anyRegion: false}) purchasabilityStatus contentPackageToBuy { billingFeatureName __typename } subscriptionBadge { image { avatarsUrl __typename } __typename } type posterWithRightholderLogo __typename } ... on Film { productionYear __typename } ... on Video { productionYear __typename } ... on TvSeries { releaseYears { start end __typename } __typename } ... on TvShow { releaseYears { start end __typename } __typename } ... on MiniSeries { releaseYears { start end __typename } __typename } __typename } fragment SocialUserProfileId on UserProfileInterface { id { kpId ottId puid __typename } __typename } fragment UserReactionMoviesAvailableFilters on PagingList_UserMovieReactions { availableFilters { ... on BooleanFilter { ...ToggleFilter __typename } ... on SingleSelectFilter { ...SingleSelectFilters __typename } __typename } __typename } fragment UserReaction on UserMovieReactions { movie { ...MovieForPoster contentId __typename } reactions(includeTypes: $includeTypes) { __typename ... on Watched { watched __typename } ... on Vote { value __typename } ... on PlannedToWatch { plannedToWatch __typename } } __typename } ';

  var KP_ICON = '<svg width="239" height="239" viewBox="0 0 239 239" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M215 121.415l-99.297-6.644 90.943 36.334a106.416 106.416 0 0 0 8.354-29.69z"/><path fill="currentColor" d="M194.608 171.609C174.933 197.942 143.441 215 107.948 215 48.33 215 0 166.871 0 107.5 0 48.13 48.33 0 107.948 0c35.559 0 67.102 17.122 86.77 43.539l-90.181 48.07L162.57 32.25h-32.169L90.892 86.862V32.25H64.77v150.5h26.123v-54.524l39.509 54.524h32.169l-56.526-57.493 88.564 46.352z"/><path d="M206.646 63.895l-90.308 36.076L215 93.583a106.396 106.396 0 0 0-8.354-29.688z" fill="currentColor"/></svg>';

  var memoryList = [];
  var tmdbMap = {};
  var cacheLoaded = false;
  var syncInFlight = false;
  var syncCallbacks = [];
  var enrichRunning = false;
  var pollTimer = null;

  // =========================================================================
  // Утилиты и работа с кэшем (IndexedDB + in-memory фолбэк)
  // =========================================================================

  function generateUuid() {
    try {
      if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
      if (window.crypto && window.crypto.getRandomValues) {
        var bytes = window.crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        var hex = [];
        for (var i = 0; i < 16; i++) {
          var h = bytes[i].toString(16);
          hex.push(h.length === 1 ? '0' + h : h);
        }
        return (
          hex.slice(0, 4).join('') + '-' +
          hex.slice(4, 6).join('') + '-' +
          hex.slice(6, 8).join('') + '-' +
          hex.slice(8, 10).join('') + '-' +
          hex.slice(10, 16).join('')
        );
      }
    } catch (e) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function migrateLegacyTokenIfPresent() {
    if (!Lampa.Storage.get(KEY_ACCESS_TOKEN, '')) {
      var oldToken = Lampa.Storage.get('kinopoisk_access_token', '');
      if (oldToken) {
        Lampa.Storage.set(KEY_ACCESS_TOKEN, oldToken, true);
        Lampa.Storage.set(KEY_REFRESH_TOKEN, Lampa.Storage.get('kinopoisk_refresh_token', ''), true);
        Lampa.Storage.set(KEY_TOKEN_EXPIRES, Lampa.Storage.get('kinopoisk_token_expires', 0), true);
        Lampa.Storage.set(KEY_EMAIL, Lampa.Storage.get('kinopoisk_email', ''), true);
      }
    }
  }

  function loadPersistentCache(done) {
    if (cacheLoaded) {
      if (done) done();
      return;
    }

    if (Lampa.Cache && Lampa.Cache.getData) {
      var pending = 2;
      var finish = function () {
        pending--;
        if (pending === 0) {
          cacheLoaded = true;
          if (done) done();
        }
      };

      Lampa.Cache.getData('other', IDB_LIST_KEY, 60 * 24 * 90)
        .then(function (list) {
          if (Array.isArray(list) && list.length) memoryList = list;
          else memoryList = Lampa.Storage.get(KEY_FALLBACK_LIST, '[]') || [];
          finish();
        })
        .catch(function () {
          memoryList = Lampa.Storage.get(KEY_FALLBACK_LIST, '[]') || [];
          finish();
        });

      Lampa.Cache.getData('other', IDB_TMDB_MAP_KEY, 60 * 24 * 180)
        .then(function (map) {
          if (map && typeof map === 'object') tmdbMap = map;
          finish();
        })
        .catch(function () {
          finish();
        });
    } else {
      memoryList = Lampa.Storage.get(KEY_FALLBACK_LIST, '[]') || [];
      cacheLoaded = true;
      if (done) done();
    }
  }

  function saveListCache() {
    if (Lampa.Cache && Lampa.Cache.rewriteData) {
      Lampa.Cache.rewriteData('other', IDB_LIST_KEY, memoryList).catch(function () {});
    } else {
      try {
        Lampa.Storage.set(KEY_FALLBACK_LIST, memoryList.slice(0, 100), true);
      } catch (e) {}
    }
  }

  function saveTmdbMapCache() {
    if (Lampa.Cache && Lampa.Cache.rewriteData) {
      Lampa.Cache.rewriteData('other', IDB_TMDB_MAP_KEY, tmdbMap).catch(function () {});
    }
  }

  // =========================================================================
  // Авторизация Яндекс OAuth (Device Flow с автоопросом токена)
  // =========================================================================

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function getAccessToken() {
    return String(Lampa.Storage.get(KEY_ACCESS_TOKEN, '') || '').trim();
  }

  function fetchUserEmail(callback) {
    var token = getAccessToken();
    if (!token) {
      if (callback) callback('');
      return;
    }
    var net = new Lampa.Reguest();
    net.timeout(10000);
    net.silent(
      'https://login.yandex.ru/info?format=json',
      function (data) {
        var email = data && (data.default_email || data.login) ? (data.default_email || data.login) : '';
        if (email) {
          Lampa.Storage.set(KEY_EMAIL, email, true);
        }
        if (callback) callback(email);
      },
      function () {
        if (callback) callback('');
      },
      false,
      {
        type: 'GET',
        headers: {
          Authorization: 'OAuth ' + token
        }
      }
    );
  }

  function exchangeOrRefreshToken(codeOrRefresh, isRefresh, onSuccess, onError, silentPending) {
    var payload = isRefresh
      ? {
          grant_type: 'refresh_token',
          refresh_token: codeOrRefresh,
          client_id: YANDEX_CLIENT_ID,
          client_secret: YANDEX_CLIENT_SECRET
        }
      : {
          grant_type: 'device_code',
          code: codeOrRefresh,
          client_id: YANDEX_CLIENT_ID,
          client_secret: YANDEX_CLIENT_SECRET
        };

    var net = new Lampa.Reguest();
    net.timeout(12000);
    net.silent(
      'https://oauth.yandex.ru/token',
      function (data) {
        if (data && data.access_token) {
          stopPolling();
          Lampa.Storage.set(KEY_ACCESS_TOKEN, data.access_token, true);
          if (data.refresh_token) {
            Lampa.Storage.set(KEY_REFRESH_TOKEN, data.refresh_token, true);
          }
          var expiresSec = Number(data.expires_in) || 31536000;
          Lampa.Storage.set(KEY_TOKEN_EXPIRES, Date.now() + expiresSec * 1000, true);
          fetchUserEmail(function () {
            if (Lampa.Settings && Lampa.Settings.update && Lampa.Controller.enabled().name === 'settings_component') {
              Lampa.Settings.update();
            }
          });
          if (onSuccess) onSuccess(data.access_token);
        } else {
          if (!silentPending && onError) onError((data && data.error_description) || 'Не удалось получить токен');
        }
      },
      function (xhr) {
        var errJson = xhr && xhr.responseJSON ? xhr.responseJSON : null;
        var errCode = errJson && errJson.error ? errJson.error : '';
        if (silentPending && (errCode === 'authorization_pending' || errCode === 'slow_down')) {
          return;
        }
        if (onError) {
          onError((errJson && errJson.error_description) || 'Ожидание подтверждения кода на ya.ru/device');
        }
      },
      payload
    );
  }

  function ensureFreshToken(callback) {
    var token = getAccessToken();
    if (!token) {
      callback('');
      return;
    }
    var expires = Number(Lampa.Storage.get(KEY_TOKEN_EXPIRES, 0)) || 0;
    var refresh = String(Lampa.Storage.get(KEY_REFRESH_TOKEN, '') || '').trim();
    if (expires > 0 && expires < Date.now() + 60000 && refresh) {
      exchangeOrRefreshToken(
        refresh,
        true,
        function (newToken) {
          callback(newToken);
        },
        function () {
          callback(token);
        },
        true
      );
      return;
    }
    callback(token);
  }

  function startDeviceAuthFlow(onAuthorized) {
    stopPolling();
    var prevController = Lampa.Controller.enabled().name;
    var deviceId = String(Lampa.Storage.get(KEY_DEVICE_ID, '') || '');
    if (!deviceId) {
      deviceId = generateUuid();
      Lampa.Storage.set(KEY_DEVICE_ID, deviceId, true);
    }

    var net = new Lampa.Reguest();
    net.timeout(12000);
    net.silent(
      'https://oauth.yandex.ru/device/code',
      function (data) {
        if (!data || !data.user_code || !data.device_code) {
          Lampa.Noty.show('Не удалось получить код авторизации Яндекс ID');
          return;
        }

        var html = $(
          '<div class="about" style="text-align:center;">' +
            '<div>Откройте на телефоне или компьютере страницу</div>' +
            '<div style="font-size:1.3em;margin:0.5em 0;color:#fff;"><b>https://ya.ru/device</b></div>' +
            '<div>и введите код подтверждения:</div>' +
            '<div style="font-size:2.2em;letter-spacing:0.15em;margin:0.5em 0;color:#ffdb4d;"><b>' + data.user_code + '</b></div>' +
            '<div style="opacity:0.7;font-size:0.9em;margin-bottom:1em;">Вход определится автоматически через несколько секунд после ввода кода</div>' +
            '<div class="broadcast__device selector" style="text-align:center;">Проверить вход вручную</div>' +
          '</div>'
        );

        var finishSuccess = function () {
          stopPolling();
          Lampa.Modal.close();
          Lampa.Noty.show('Аккаунт Кинопоиска успешно подключён!');
          syncWatchlist(true, function () {
            if (onAuthorized) onAuthorized();
          });
        };

        Lampa.Modal.open({
          title: 'Вход в Кинопоиск (Яндекс ID)',
          html: html,
          align: 'center',
          onBack: function () {
            stopPolling();
            Lampa.Modal.close();
            Lampa.Controller.toggle(prevController);
          },
          onSelect: function () {
            exchangeOrRefreshToken(
              data.device_code,
              false,
              finishSuccess,
              function (msg) {
                Lampa.Noty.show(msg);
              },
              false
            );
          }
        });

        var intervalMs = Math.max(5, Number(data.interval) || 5) * 1000;
        pollTimer = setInterval(function () {
          exchangeOrRefreshToken(data.device_code, false, finishSuccess, null, true);
        }, intervalMs);
      },
      function (xhr) {
        var msg = xhr && xhr.responseJSON && xhr.responseJSON.error_description
          ? xhr.responseJSON.error_description
          : 'Ошибка соединения с oauth.yandex.ru';
        Lampa.Noty.show(msg);
      },
      {
        client_id: YANDEX_CLIENT_ID,
        device_id: deviceId,
        device_name: 'Lampa TV'
      }
    );
  }

  // =========================================================================
  // Получение списка «Буду смотреть» (через свой Apps Script прокси или напрямую на Android)
  // =========================================================================

  function getConfiguredProxyUrl() {
    var custom = String(Lampa.Storage.get(KEY_PROXY_URL, '') || '').trim();
    if (custom) return custom;

    // Удобный локальный фолбэк при отладке на localhost:3000
    var host = window.location && window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return window.location.origin + '/__kp_proxy';
    }
    return '';
  }

  function parseGraphqlMovieEntry(entry) {
    var m = entry && entry.movie;
    if (!m || !m.id) return null;

    var typename = String(m.__typename || '');
    var isSerial = typename === 'TvSeries' || typename === 'MiniSeries' || typename === 'TvShow';
    var ruTitle = m.title && m.title.russian ? String(m.title.russian).trim() : '';
    var origTitle = m.title && m.title.original ? String(m.title.original).trim() : '';
    var year = m.productionYear || (m.releaseYears && m.releaseYears.start) || '';
    var kpRating = m.rating && m.rating.kinopoisk && m.rating.kinopoisk.value
      ? Number(m.rating.kinopoisk.value).toFixed(1)
      : '';
    var avatar = m.poster && m.poster.avatarsUrl ? String(m.poster.avatarsUrl) : '';
    var posterUrl = '';
    if (avatar) {
      posterUrl = (avatar.indexOf('//') === 0 ? 'https:' + avatar : avatar).replace(/\/+$/, '') + '/300x450';
    }

    return {
      kp_id: String(m.id),
      russianTitle: ruTitle || origTitle || ('ID ' + m.id),
      originalTitle: origTitle || ruTitle || '',
      year: year ? String(year) : '',
      isSerial: isSerial,
      kpRating: kpRating,
      posterUrl: posterUrl
    };
  }

  // Прямая загрузка через нативный сетевой стек Android TV (если прокси не указан)
  function fetchDirectAndroidWatchlist(token, maxLimit, onSuccess, onError) {
    var net = new Lampa.Reguest();
    net.timeout(20000);

    var headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Accept-Language': 'ru-RU,ru;q=0.9',
      'X-Preferred-Language': 'ru',
      'service-id': '25',
      'X-Kp-Client-Platform': 'web',
      Authorization: 'OAuth ' + token
    };

    var runMethod = net.native ? net.native.bind(net) : net.silent.bind(net);

    function fetchAllPages(kpId, offset, acc) {
      var body = JSON.stringify({
        operationName: 'UserReactionMoviesPage',
        query: PLANNED_QUERY,
        variables: {
          isAuthorized: true,
          socialAlias: String(kpId),
          includeTypes: ['PLANNED_TO_WATCH'],
          supportedFilterTypes: ['BOOLEAN', 'SINGLE_SELECT'],
          limit: 20,
          offset: offset,
          orderBy: 'UPDATED_AT_DESC',
          filters: {
            booleanFilterValues: [],
            intRangeFilterValues: [],
            singleSelectFilterValues: [],
            multiSelectFilterValues: [],
            realRangeFilterValues: []
          },
          singleSelectFiltersLimit: 1,
          singleSelectFiltersOffset: 0
        }
      });

      runMethod(
        GRAPHQL_URL + '?operationName=UserReactionMoviesPage',
        function (resp) {
          var mr =
            resp &&
            resp.data &&
            resp.data.userProfileBySocialAlias &&
            resp.data.userProfileBySocialAlias.userData &&
            resp.data.userProfileBySocialAlias.userData.movieReactions;

          if (!mr) {
            onError('Кинопоиск не вернул список «Буду смотреть»');
            return;
          }

          var rawItems = mr.items || [];
          for (var i = 0; i < rawItems.length; i++) {
            var parsed = parseGraphqlMovieEntry(rawItems[i]);
            if (parsed) acc.push(parsed);
          }

          var total = Number(mr.total) || acc.length;
          var cap = maxLimit > 0 ? Math.min(total, maxLimit) : total;

          if (rawItems.length === 20 && acc.length < cap) {
            fetchAllPages(kpId, offset + 20, acc);
          } else {
            onSuccess({
              kpId: String(kpId),
              total: total,
              items: maxLimit > 0 ? acc.slice(0, maxLimit) : acc
            });
          }
        },
        function () {
          onError('Не удалось выполнить прямой запрос к Кинопоиску (укажите URL прокси Apps Script в настройках)');
        },
        body,
        { type: 'POST', dataType: 'json', headers: headers }
      );
    }

    var savedKpId = String(Lampa.Storage.get(KEY_KP_USER_ID, '') || '').trim();
    if (savedKpId) {
      fetchAllPages(savedKpId, 0, []);
      return;
    }

    var profileBody = JSON.stringify({
      operationName: 'UserCanCreateKid',
      query: PROFILE_ID_QUERY,
      variables: {}
    });

    runMethod(
      GRAPHQL_URL + '?operationName=UserCanCreateKid',
      function (resp) {
        var idObj = resp && resp.data && resp.data.userProfile && resp.data.userProfile.id;
        var kpId = idObj && idObj.kpId ? String(idObj.kpId) : '';
        if (!kpId) {
          onError('Не удалось определить ID профиля Кинопоиска');
          return;
        }
        Lampa.Storage.set(KEY_KP_USER_ID, kpId, true);
        fetchAllPages(kpId, 0, []);
      },
      function () {
        onError('В браузере требуется указать адрес вашего Google Apps Script прокси в Настройках → Кинопоиск');
      },
      profileBody,
      { type: 'POST', dataType: 'json', headers: headers }
    );
  }

  function fetchWatchlistFromSource(onSuccess, onError) {
    ensureFreshToken(function (token) {
      if (!token) {
        onError('Не выполнен вход в аккаунт Кинопоиска');
        return;
      }

      var maxLimit = parseInt(Lampa.Storage.get(KEY_MAX_LIMIT, '0'), 10) || 0;
      var proxyUrl = getConfiguredProxyUrl();

      if (!proxyUrl) {
        if (Lampa.Platform && Lampa.Platform.is && Lampa.Platform.is('android')) {
          fetchDirectAndroidWatchlist(token, maxLimit, onSuccess, onError);
        } else {
          onError('Укажите URL вашего Google Apps Script прокси в Настройках → Кинопоиск');
        }
        return;
      }

      var savedKpId = String(Lampa.Storage.get(KEY_KP_USER_ID, '') || '').trim();
      var sep = proxyUrl.indexOf('?') === -1 ? '?' : '&';
      var fullUrl =
        proxyUrl +
        sep +
        'oauth=' + encodeURIComponent(token) +
        '&limit=' + encodeURIComponent(String(maxLimit)) +
        (savedKpId ? '&kp_id=' + encodeURIComponent(savedKpId) : '') +
        '&_t=' + Date.now();

      var net = new Lampa.Reguest();
      net.timeout(45000);
      net.silent(
        fullUrl,
        function (data) {
          // Поддержка как нового формата нашего Apps Script ({ ok: true, items: [...] }),
          // так и классического сырого GraphQL-ответа ({ data: { userProfile: ... } })
          if (data && data.ok && Array.isArray(data.items)) {
            if (data.kpId) Lampa.Storage.set(KEY_KP_USER_ID, String(data.kpId), true);
            onSuccess({
              kpId: data.kpId || savedKpId,
              total: Number(data.total) || data.items.length,
              items: data.items
            });
            return;
          }

          if (data && data.data && data.data.userProfile && data.data.userProfile.userData && data.data.userProfile.userData.plannedToWatch) {
            var legacy = data.data.userProfile.userData.plannedToWatch.movies;
            var mapped = (legacy.items || [])
              .map(function (it) {
                if (!it || !it.movie) return null;
                return {
                  kp_id: String(it.movie.id),
                  russianTitle: (it.movie.title && (it.movie.title.localized || it.movie.title.russian || it.movie.title.original)) || '',
                  originalTitle: (it.movie.title && (it.movie.title.original || it.movie.title.localized)) || '',
                  year: '',
                  isSerial: false,
                  kpRating: '',
                  posterUrl: ''
                };
              })
              .filter(Boolean);
            onSuccess({
              kpId: savedKpId,
              total: Number(legacy.total) || mapped.length,
              items: mapped
            });
            return;
          }

          var errMsg = (data && data.error) || 'Прокси вернул некорректный ответ';
          onError(errMsg);
        },
        function () {
          onError('Не удалось подключиться к прокси Apps Script. Проверьте URL в настройках');
        }
      );
    });
  }

  // =========================================================================
  // Мгновенная сборка карточек + фоновое обогащение данными TMDB (по 4 потока)
  // =========================================================================

  function buildFallbackCard(raw) {
    var card = {
      id: Number(raw.kp_id),
      kinopoisk_id: String(raw.kp_id),
      kp_fallback: true,
      source: 'tmdb',
      poster: raw.posterUrl || './img/img_broken.svg',
      img: raw.posterUrl || './img/img_broken.svg',
      vote_average: raw.kpRating ? parseFloat(raw.kpRating) : 0,
      kp_rating: raw.kpRating || ''
    };

    if (raw.isSerial) {
      card.name = raw.russianTitle || raw.originalTitle;
      card.original_name = raw.originalTitle || raw.russianTitle;
      card.first_air_date = raw.year ? raw.year + '-01-01' : '';
    } else {
      card.title = raw.russianTitle || raw.originalTitle;
      card.original_title = raw.originalTitle || raw.russianTitle;
      card.release_date = raw.year ? raw.year + '-01-01' : '';
    }

    return card;
  }

  function mergeTmdbWithKpMeta(tmdbItem, raw) {
    var card = {};
    for (var k in tmdbItem) {
      if (Object.prototype.hasOwnProperty.call(tmdbItem, k)) {
        card[k] = tmdbItem[k];
      }
    }
    card.kinopoisk_id = String(raw.kp_id);
    card.source = 'tmdb';
    if (raw.kpRating && !card.kp_rating) {
      card.kp_rating = raw.kpRating;
    }
    if (!card.poster_path && raw.posterUrl) {
      card.poster = raw.posterUrl;
      card.img = raw.posterUrl;
    }
    return card;
  }

  function resolveSingleKpItemToTmdb(raw, callback) {
    var kpId = String(raw.kp_id);
    if (tmdbMap[kpId] && tmdbMap[kpId].id && !tmdbMap[kpId].kp_fallback) {
      callback(mergeTmdbWithKpMeta(tmdbMap[kpId], raw));
      return;
    }

    var net = new Lampa.Reguest();
    net.timeout(10000);

    function searchTmdbByTitle(isTv, queryTitle, year, done) {
      if (!queryTitle) {
        done(null);
        return;
      }
      var media = isTv ? 'tv' : 'movie';
      var yearParam = year ? (isTv ? '&first_air_date_year=' + year : '&year=' + year) : '';
      var q = 'search/' + media + '?query=' + encodeURIComponent(queryTitle) + yearParam + '&language=ru&api_key=' + Lampa.TMDB.key();
      net.silent(
        Lampa.TMDB.api(q),
        function (res) {
          var hit = res && Array.isArray(res.results) && res.results[0] ? res.results[0] : null;
          done(hit);
        },
        function () {
          done(null);
        }
      );
    }

    function fetchTmdbDirectById(media, tmdbId, done) {
      var q = media + '/' + tmdbId + '?language=ru&api_key=' + Lampa.TMDB.key();
      net.silent(
        Lampa.TMDB.api(q),
        function (res) {
          if (res && res.id) done(res);
          else done(null);
        },
        function () {
          done(null);
        }
      );
    }

    function findByImdbId(imdbId, done) {
      if (!imdbId) {
        done(null);
        return;
      }
      var q = 'find/' + encodeURIComponent(imdbId) + '?external_source=imdb_id&language=ru&api_key=' + Lampa.TMDB.key();
      net.silent(
        Lampa.TMDB.api(q),
        function (res) {
          var hit =
            (res && res.movie_results && res.movie_results[0]) ||
            (res && res.tv_results && res.tv_results[0]) ||
            null;
          done(hit);
        },
        function () {
          done(null);
        }
      );
    }

    net.silent(
      'https://api.alloha.tv/?token=' + ALLOHA_TOKEN + '&kp=' + encodeURIComponent(kpId),
      function (alloha) {
        var d = alloha && alloha.data ? alloha.data : null;
        var isTv = d ? Number(d.category) === 2 : Boolean(raw.isSerial);
        var media = isTv ? 'tv' : 'movie';
        var tmdbId = d && d.id_tmdb ? d.id_tmdb : null;
        var imdbId = d && d.id_imdb ? d.id_imdb : null;
        var searchTitle = (d && (d.original_name || d.name)) || raw.originalTitle || raw.russianTitle;
        var year = (d && d.year) || raw.year;

        var finalize = function (tmdbCard) {
          if (tmdbCard && tmdbCard.id) {
            var merged = mergeTmdbWithKpMeta(tmdbCard, raw);
            tmdbMap[kpId] = merged;
            callback(merged);
          } else {
            callback(buildFallbackCard(raw));
          }
        };

        if (tmdbId) {
          fetchTmdbDirectById(media, tmdbId, function (card) {
            if (card) finalize(card);
            else findByImdbId(imdbId, function (byImdb) {
              if (byImdb) finalize(byImdb);
              else searchTmdbByTitle(isTv, searchTitle, year, finalize);
            });
          });
        } else if (imdbId) {
          findByImdbId(imdbId, function (byImdb) {
            if (byImdb) finalize(byImdb);
            else searchTmdbByTitle(isTv, searchTitle, year, finalize);
          });
        } else {
          searchTmdbByTitle(isTv, searchTitle, year, function (hit) {
            if (hit) finalize(hit);
            else if (raw.russianTitle && raw.russianTitle !== searchTitle) {
              searchTmdbByTitle(isTv, raw.russianTitle, year, finalize);
            } else {
              finalize(null);
            }
          });
        }
      },
      function () {
        searchTmdbByTitle(raw.isSerial, raw.originalTitle || raw.russianTitle, raw.year, function (hit) {
          if (hit && hit.id) {
            var merged = mergeTmdbWithKpMeta(hit, raw);
            tmdbMap[kpId] = merged;
            callback(merged);
          } else {
            callback(buildFallbackCard(raw));
          }
        });
      }
    );
  }

  function startBackgroundEnrichment(rawItems, onAllEnriched) {
    if (enrichRunning) return;
    var queue = rawItems.filter(function (raw) {
      var cached = tmdbMap[String(raw.kp_id)];
      return !cached || cached.kp_fallback;
    });

    if (!queue.length) {
      if (onAllEnriched) onAllEnriched();
      return;
    }

    enrichRunning = true;
    var idx = 0;
    var active = 0;
    var concurrency = 4;
    var updatedCount = 0;

    function pump() {
      if (idx >= queue.length && active === 0) {
        enrichRunning = false;
        saveTmdbMapCache();
        saveListCache();
        handleUnreleasedBookmarks(memoryList);
        if (onAllEnriched) onAllEnriched();
        return;
      }

      while (active < concurrency && idx < queue.length) {
        (function (rawItem) {
          active++;
          resolveSingleKpItemToTmdb(rawItem, function (resolvedCard) {
            for (var i = 0; i < memoryList.length; i++) {
              if (String(memoryList[i].kinopoisk_id) === String(rawItem.kp_id)) {
                memoryList[i] = resolvedCard;
                break;
              }
            }
            updatedCount++;
            if (updatedCount % 20 === 0) {
              saveTmdbMapCache();
              saveListCache();
            }
            active--;
            pump();
          });
        })(queue[idx++]);
      }
    }

    pump();
  }

  function isCardUnreleased(card) {
    var dateStr = card.release_date || card.first_air_date || '';
    if (!dateStr) return false;
    var ts = Date.parse(dateStr);
    if (isNaN(ts)) return false;
    return ts > Date.now();
  }

  function handleUnreleasedBookmarks(cards) {
    var mode = Lampa.Storage.get(KEY_UNRELEASED, 'show');
    if (mode !== 'later' && mode !== 'both') return;
    if (!Lampa.Favorite || !Lampa.Favorite.add) return;

    cards.forEach(function (card) {
      if (!card.kp_fallback && isCardUnreleased(card)) {
        try {
          Lampa.Favorite.add('wath', card, 100);
        } catch (e) {}
      }
    });
  }

  function getFilteredAndSortedCards() {
    var modeUnreleased = Lampa.Storage.get(KEY_UNRELEASED, 'show');
    var mediaFilter = Lampa.Storage.get(KEY_MEDIA_FILTER, 'all');
    var sortMode = Lampa.Storage.get(KEY_SORT_MODE, 'kp_order');

    var list = memoryList.filter(function (card) {
      if (!card) return false;
      if ((modeUnreleased === 'hide' || modeUnreleased === 'later') && isCardUnreleased(card)) {
        return false;
      }
      var isTv = Boolean(card.name || card.original_name || card.first_air_date);
      if (mediaFilter === 'movie' && isTv) return false;
      if (mediaFilter === 'tv' && !isTv) return false;
      return true;
    });

    if (sortMode === 'rating_desc') {
      list = list.slice().sort(function (a, b) {
        var ra = parseFloat(a.kp_rating || a.vote_average || 0) || 0;
        var rb = parseFloat(b.kp_rating || b.vote_average || 0) || 0;
        return rb - ra;
      });
    } else if (sortMode === 'year_desc') {
      list = list.slice().sort(function (a, b) {
        var ya = parseInt(String(a.release_date || a.first_air_date || '0').slice(0, 4), 10) || 0;
        var yb = parseInt(String(b.release_date || b.first_air_date || '0').slice(0, 4), 10) || 0;
        return yb - ya;
      });
    }

    return list;
  }

  function syncWatchlist(showNotification, callback) {
    if (syncInFlight) {
      if (callback) syncCallbacks.push(callback);
      return;
    }

    syncInFlight = true;
    if (callback) syncCallbacks.push(callback);

    function finishAll(ok, errText) {
      syncInFlight = false;
      var cbs = syncCallbacks.slice();
      syncCallbacks = [];
      for (var i = 0; i < cbs.length; i++) {
        cbs[i](ok, errText);
      }
    }

    loadPersistentCache(function () {
      fetchWatchlistFromSource(
        function (payload) {
          var rawItems = payload.items || [];
          var nextList = rawItems.map(function (raw) {
            var cached = tmdbMap[String(raw.kp_id)];
            if (cached && cached.id && !cached.kp_fallback) {
              return mergeTmdbWithKpMeta(cached, raw);
            }
            return buildFallbackCard(raw);
          });

          memoryList = nextList;
          Lampa.Storage.set(KEY_LAST_SYNC, Date.now(), true);
          saveListCache();
          handleUnreleasedBookmarks(memoryList);

          if (showNotification) {
            Lampa.Noty.show('Кинопоиск: загружено ' + memoryList.length + ' из ' + (payload.total || memoryList.length));
          }

          finishAll(true, '');

          // Догружаем недостающие метаданные TMDB в фоне по 4 потока
          startBackgroundEnrichment(rawItems);
        },
        function (errMsg) {
          if (showNotification) {
            Lampa.Noty.show('Кинопоиск: ' + errMsg);
          }
          finishAll(false, errMsg);
        }
      );
    });
  }

  // =========================================================================
  // Нативный экран Lampa 3.x (Maker.make('Category') — сетка .mapping--grid.cols--6)
  // =========================================================================

  function getPageSlice(pageNum) {
    var all = getFilteredAndSortedCards();
    var totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    var p = Math.max(1, Math.min(Number(pageNum) || 1, totalPages));
    var offset = (p - 1) * PAGE_SIZE;

    return {
      secuses: true,
      page: p,
      total_pages: totalPages,
      total_results: all.length,
      results: all.slice(offset, offset + PAGE_SIZE)
    };
  }

  function openCardOrResolveOnFly(cardData) {
    if (!cardData) return;

    if (!cardData.kp_fallback) {
      Lampa.Router.call('full', cardData);
      return;
    }

    // Если пользователь кликнул по карточке, которую фоновая очередь ещё не обогатила через TMDB:
    var raw = {
      kp_id: cardData.kinopoisk_id || cardData.id,
      russianTitle: cardData.title || cardData.name || '',
      originalTitle: cardData.original_title || cardData.original_name || '',
      year: String(cardData.release_date || cardData.first_air_date || '').slice(0, 4),
      isSerial: Boolean(cardData.name || cardData.first_air_date),
      kpRating: cardData.kp_rating || '',
      posterUrl: cardData.poster || ''
    };

    Lampa.Loading.start(function () {});
    resolveSingleKpItemToTmdb(raw, function (resolved) {
      Lampa.Loading.stop();
      if (!resolved.kp_fallback) {
        saveTmdbMapCache();
        Lampa.Router.call('full', resolved);
      } else {
        // Редкий тайтл, которого нет в TMDB — открываем поиск Lampa по названию
        Lampa.Activity.push({
          url: '',
          title: 'Поиск: ' + raw.russianTitle,
          component: 'search',
          search: raw.russianTitle,
          page: 1
        });
      }
    });
  }

  function createModernWatchlistComponent(object) {
    // Нативный Lampa 3.x компонент Category (единая сетка карточек, 60-элементная виртуализация и контекстное меню)
    if (Lampa.Maker && Lampa.Maker.make) {
      var comp = Lampa.Maker.make('Category', object, function (module) {
        return module.toggle(module.MASK.base, 'Pagination');
      });

      comp.use({
        onCreate: function () {
          var _this = this;
          object.page = 1;

          loadPersistentCache(function () {
            if (!getAccessToken()) {
              _this.empty();
              startDeviceAuthFlow(function () {
                Lampa.Activity.replace();
              });
              return;
            }

            // Если кэш уже есть — рендерим мгновенно за 0 мс, а свежесть проверяем тихо в фоне
            if (memoryList.length > 0) {
              var firstPage = getPageSlice(1);
              if (firstPage.results.length) {
                setTimeout(function () {
                  _this.build(firstPage);
                }, 10);
              } else {
                _this.empty();
              }

              var lastSync = Number(Lampa.Storage.get(KEY_LAST_SYNC, 0)) || 0;
              if (Date.now() - lastSync > 1000 * 60 * 5) {
                var prevIds = memoryList.map(function (c) { return c.kinopoisk_id; }).join(',');
                syncWatchlist(false, function (ok) {
                  if (!ok) return;
                  var nextIds = memoryList.map(function (c) { return c.kinopoisk_id; }).join(',');
                  if (prevIds !== nextIds && Lampa.Activity.active() && Lampa.Activity.active().component === COMPONENT_ID) {
                    Lampa.Activity.replace();
                  }
                });
              }
              return;
            }

            // Первый запуск (кэш пуст) — ждём синхронизацию и сразу рисуем без перезапуска Lampa
            syncWatchlist(true, function () {
              var data = getPageSlice(1);
              if (data.results.length) _this.build(data);
              else _this.empty();
            });
          });
        },
        onNext: function (resolve, reject) {
          var data = getPageSlice(object.page);
          if (data.results.length) resolve.call(this, data);
          else reject.call(this);
        },
        onInstance: function (item, data) {
          item.use({
            onEnter: function () {
              openCardOrResolveOnFly(data);
            },
            onFocus: function () {
              Lampa.Background.change(Lampa.Utils.cardImgBackground(data));
            }
          });
        }
      });

      return comp;
    }

    // Резервный фолбэк для очень старых версий Lampa 2.x
    var legacy = new Lampa.InteractionCategory(object);
    legacy.create = function () {
      var _this = this;
      loadPersistentCache(function () {
        var slice = getPageSlice(1);
        if (slice.results.length) _this.build(slice);
        else _this.empty();
      });
    };
    legacy.nextPageReuest = function (obj, resolve, reject) {
      var slice = getPageSlice(obj.page);
      if (slice.results.length) resolve(slice);
      else reject();
    };
    return legacy;
  }

  // =========================================================================
  // Полка на Главной странице и Настройки
  // =========================================================================

  function registerMainContentRow() {
    if (!Lampa.ContentRows || !Lampa.ContentRows.add) return;

    Lampa.ContentRows.add({
      name: 'kp_watchlist_main_row',
      title: 'Кинопоиск: Буду смотреть',
      index: 1,
      screen: ['main'],
      call: function () {
        var enabled = Lampa.Storage.get(KEY_MAIN_ROW, false);
        if (!(enabled === true || enabled === 'true')) return;
        if (!getAccessToken()) return;

        return function (call) {
          loadPersistentCache(function () {
            var all = getFilteredAndSortedCards();
            if (!all.length) {
              call();
              return;
            }
            var sliced = all.slice(0, 20);
            call({
              title: 'Кинопоиск — Буду смотреть',
              results: sliced,
              total_pages: Math.ceil(all.length / 20),
              page: 1,
              params: {
                emit: {
                  onlyMore: function () {
                    Lampa.Activity.push({
                      url: '',
                      title: 'Кинопоиск',
                      component: COMPONENT_ID,
                      page: 1
                    });
                  }
                }
              }
            });
          });
        };
      }
    });
  }

  function addMenuButton() {
    if ($('.menu .menu__list .menu__item[data-action="' + COMPONENT_ID + '"]').length) return;

    var btn = $(
      '<li class="menu__item selector" data-action="' + COMPONENT_ID + '">' +
        '<div class="menu__ico">' + KP_ICON + '</div>' +
        '<div class="menu__text">Кинопоиск</div>' +
      '</li>'
    );

    btn.on('hover:enter', function () {
      Lampa.Activity.push({
        url: '',
        title: 'Кинопоиск — Буду смотреть',
        component: COMPONENT_ID,
        page: 1
      });
    });

    $('.menu .menu__list').eq(0).append(btn);
  }

  function registerSettings() {
    Lampa.SettingsApi.removeParams(COMPONENT_ID);

    Lampa.SettingsApi.addComponent({
      component: COMPONENT_ID,
      icon: KP_ICON,
      name: 'Кинопоиск (Watchlist)'
    });

    // 1. Аккаунт
    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: 'kp_wl_hdr_acc', type: 'title' },
      field: { name: 'Аккаунт Яндекс / Кинопоиск' }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: 'kp_wl_auth_btn', type: 'button' },
      field: {
        name: 'Аккаунт Кинопоиска',
        description: 'Авторизация по коду устройства на ya.ru/device'
      },
      onRender: function (item) {
        var email = Lampa.Storage.get(KEY_EMAIL, '');
        var hasToken = Boolean(getAccessToken());
        var label = hasToken
          ? ('Подключён: ' + (email || 'аккаунт активен') + ' (нажмите для выхода)')
          : 'Войти в аккаунт (код на ya.ru/device)';
        item.find('.settings-param__name').text(label);
      },
      onChange: function () {
        var prev = Lampa.Controller.enabled().name;
        if (getAccessToken()) {
          Lampa.Select.show({
            title: 'Выйти из аккаунта Кинопоиска?',
            items: [
              { title: 'Выйти и очистить токен на устройстве', confirm: true },
              { title: 'Отмена' }
            ],
            onSelect: function (a) {
              if (a.confirm) {
                Lampa.Storage.set(KEY_ACCESS_TOKEN, '', true);
                Lampa.Storage.set(KEY_REFRESH_TOKEN, '', true);
                Lampa.Storage.set(KEY_TOKEN_EXPIRES, 0, true);
                Lampa.Storage.set(KEY_EMAIL, '', true);
                Lampa.Storage.set(KEY_KP_USER_ID, '', true);
                memoryList = [];
                saveListCache();
                Lampa.Noty.show('Вы вышли из аккаунта Кинопоиска');
              }
              Lampa.Controller.toggle(prev);
              if (a.confirm && Lampa.Settings && Lampa.Settings.update) {
                Lampa.Settings.update();
              }
            },
            onBack: function () {
              Lampa.Controller.toggle(prev);
            }
          });
        } else {
          Lampa.Controller.toContent();
          startDeviceAuthFlow();
        }
      }
    });

    // 2. Прокси Apps Script
    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: 'kp_wl_hdr_proxy', type: 'title' },
      field: { name: 'Собственный CORS-прокси (Google Apps Script)' }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: {
        name: KEY_PROXY_URL,
        type: 'input',
        values: '',
        placeholder: 'https://script.google.com/macros/s/.../exec',
        'default': ''
      },
      field: {
        name: 'URL вашего Google Apps Script',
        description: 'Личный прокси для работы в браузере и на Smart TV без передачи токена чужим серверам'
      }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: 'kp_wl_sync_now', type: 'button' },
      field: {
        name: 'Синхронизировать список сейчас',
        description: 'Принудительно загрузить актуальный список «Буду смотреть» с Кинопоиска'
      },
      onChange: function () {
        if (!getAccessToken()) {
          Lampa.Noty.show('Сначала выполните вход в аккаунт Кинопоиска');
          return;
        }
        Lampa.Noty.show('Кинопоиск: запуск синхронизации...');
        syncWatchlist(true, function (ok) {
          if (ok && Lampa.Activity.active() && Lampa.Activity.active().component === COMPONENT_ID) {
            Lampa.Activity.replace();
          }
        });
      }
    });

    // 3. Параметры списка и отображения
    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: 'kp_wl_hdr_list', type: 'title' },
      field: { name: 'Параметры списка «Буду смотреть»' }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: {
        name: KEY_MAX_LIMIT,
        type: 'select',
        values: {
          '0': 'Все фильмы и сериалы (без лимита)',
          '50': 'Последние 50',
          '100': 'Последние 100',
          '200': 'Последние 200',
          '500': 'Последние 500'
        },
        'default': '0'
      },
      field: {
        name: 'Лимит загрузки из «Буду смотреть»',
        description: 'Сколько элементов выгружать из папки «Буду смотреть» на Кинопоиске'
      }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: {
        name: KEY_MEDIA_FILTER,
        type: 'select',
        values: {
          'all': 'Все (фильмы и сериалы)',
          'movie': 'Только фильмы',
          'tv': 'Только сериалы'
        },
        'default': 'all'
      },
      field: {
        name: 'Фильтр по типу контента'
      }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: {
        name: KEY_SORT_MODE,
        type: 'select',
        values: {
          'kp_order': 'По дате добавления на Кинопоиске (сначала новые)',
          'rating_desc': 'По рейтингу Кинопоиска / TMDB',
          'year_desc': 'По году выхода (сначала новые)'
        },
        'default': 'kp_order'
      },
      field: {
        name: 'Сортировка списка'
      }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: {
        name: KEY_UNRELEASED,
        type: 'select',
        values: {
          'show': 'Показывать в общем списке',
          'both': 'Показывать в списке и добавлять в «Позже»',
          'later': 'Переносить в «Позже» и скрывать из списка',
          'hide': 'Скрывать невышедшие релизы'
        },
        'default': 'show'
      },
      field: {
        name: 'Ещё не вышедшие релизы'
      }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: {
        name: KEY_MAIN_ROW,
        type: 'trigger',
        'default': false
      },
      field: {
        name: 'Показывать полку «Кинопоиск» на Главной',
        description: 'Выводить горизонтальную ленту «Буду смотреть» на главном экране Lampa'
      }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: 'kp_wl_clear_cache', type: 'button' },
      field: {
        name: 'Очистить локальный кэш карточек',
        description: 'Удалить сохранённые сопоставления TMDB и пересобрать список заново'
      },
      onChange: function () {
        memoryList = [];
        tmdbMap = {};
        Lampa.Storage.set(KEY_LAST_SYNC, 0, true);
        Lampa.Storage.set(KEY_FALLBACK_LIST, [], true);
        saveListCache();
        saveTmdbMapCache();
        Lampa.Noty.show('Кэш Кинопоиска очищен');
      }
    });
  }

  // =========================================================================
  // Запуск плагина
  // =========================================================================

  function initPlugin() {
    if (window.kinopoisk_watchlist_plugin) return;
    window.kinopoisk_watchlist_plugin = true;

    Lampa.Manifest.plugins = {
      type: 'video',
      version: PLUGIN_VERSION,
      name: 'Кинопоиск (Watchlist)',
      description: 'Полная синхронизация папки «Буду смотреть» Кинопоиска в современной сетке Lampa 3.x',
      component: COMPONENT_ID
    };

    migrateLegacyTokenIfPresent();
    loadPersistentCache();

    Lampa.Component.add(COMPONENT_ID, createModernWatchlistComponent);
    registerSettings();
    registerMainContentRow();

    if (window.appready) {
      addMenuButton();
    } else {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') addMenuButton();
      });
    }

    // Автообновление истёкшего токена при старте
    ensureFreshToken(function (token) {
      if (token && !Lampa.Storage.get(KEY_EMAIL, '')) {
        fetchUserEmail();
      }
    });
  }

  if (window.Lampa && Lampa.Component && Lampa.SettingsApi) {
    initPlugin();
  } else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') initPlugin();
    });
  }
})();
