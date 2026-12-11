(function () {
  'use strict';

  var COMPONENT_ID = 'kinopoisk_watchlist';
  var STYLE_ID = 'kp-wl-filter-bar-style';
  var PLUGIN_VERSION = '1.2.1';
  var PAGE_SIZE = 20;
  var UNLIMITED_PROXY_CAP = 100000;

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
  var KEY_SORT_MODE = 'kp_wl_sort_mode';
  var KEY_MAIN_ROW = 'kp_wl_show_on_main';
  var KEY_LAST_SYNC = 'kp_wl_last_sync_ts';
  var KEY_FALLBACK_LIST = 'kp_wl_items_fallback';

  // Ключи состояния верхней панели фильтров
  var KEY_FLT_TYPE = 'kp_wl_media_filter';
  var KEY_FLT_HIGH_RATED = 'kp_wl_flt_high_rated';
  var KEY_FLT_FOREIGN = 'kp_wl_flt_foreign';
  var KEY_FLT_COUNTRY = 'kp_wl_flt_country';
  var KEY_FLT_GENRE = 'kp_wl_flt_genre';
  var KEY_FLT_YEAR = 'kp_wl_flt_year';

  // Ключи в IndexedDB (Lampa.Cache таблица 'other')
  var IDB_LIST_KEY = 'kp_wl_resolved_list_v1';
  var IDB_TMDB_MAP_KEY = 'kp_wl_tmdb_map_v1';

  // OAuth Яндекс ID (Device Flow)
  var YANDEX_CLIENT_ID = 'b8b9c7a09b79452094e12f6990009934';
  var YANDEX_CLIENT_SECRET = '0e7001e272944c05ae5a0df16e3ea8bd';
  var ALLOHA_TOKEN = '04941a9a3ca3ac16e2b4327347bbc1';

  var TYPE_OPTIONS = [
    { value: 'all', title: 'Все' },
    { value: 'movie', title: 'Фильмы' },
    { value: 'tv', title: 'Сериалы' }
  ];

  // Способы сортировки (как на сайте Кинопоиска в «Буду смотреть»)
  var SORT_OPTIONS = [
    { value: 'kp_order', title: 'По порядку' },
    { value: 'rating_desc', title: 'По рейтингу' },
    { value: 'release_desc', title: 'По дате выхода' },
    { value: 'title_asc', title: 'По названию' },
    { value: 'votes_desc', title: 'По количеству оценок' }
  ];

  // Все 31 официальный жанр фильтрации Кинопоиска
  var KP_GENRE_OPTIONS = [
    { value: 'all', title: 'Все жанры', stems: [], tmdbIds: [] },
    { value: 'anime', title: 'Аниме', stems: ['аниме'], tmdbIds: [] },
    { value: 'biography', title: 'Биографии', stems: ['биограф'], tmdbIds: [] },
    { value: 'action', title: 'Боевики', stems: ['боевик'], tmdbIds: [28, 10759] },
    { value: 'western', title: 'Вестерны', stems: ['вестерн'], tmdbIds: [37] },
    { value: 'war', title: 'Военные', stems: ['военн'], tmdbIds: [10752, 10768] },
    { value: 'mystery', title: 'Детективы', stems: ['детектив'], tmdbIds: [9648] },
    { value: 'children', title: 'Детские', stems: ['детск'], tmdbIds: [10762] },
    { value: 'documentary', title: 'Документальные', stems: ['документальн'], tmdbIds: [99] },
    { value: 'drama', title: 'Драмы', stems: ['драм'], tmdbIds: [18] },
    { value: 'game-show', title: 'Игры', stems: ['игра', 'игры'], tmdbIds: [] },
    { value: 'history', title: 'Исторические', stems: ['истори'], tmdbIds: [36] },
    { value: 'comedy', title: 'Комедии', stems: ['комеди'], tmdbIds: [35] },
    { value: 'concert', title: 'Концерты', stems: ['концерт'], tmdbIds: [] },
    { value: 'short', title: 'Короткометражки', stems: ['короткометраж'], tmdbIds: [] },
    { value: 'crime', title: 'Криминал', stems: ['криминал'], tmdbIds: [80] },
    { value: 'romance', title: 'Мелодрамы', stems: ['мелодрам'], tmdbIds: [10749] },
    { value: 'music', title: 'Музыкальные', stems: ['музыка'], tmdbIds: [10402] },
    { value: 'animation', title: 'Мультфильмы', stems: ['мультфильм'], tmdbIds: [16] },
    { value: 'musical', title: 'Мюзиклы', stems: ['мюзикл'], tmdbIds: [] },
    { value: 'news', title: 'Новости', stems: ['новост'], tmdbIds: [10763] },
    { value: 'adventure', title: 'Приключения', stems: ['приключен'], tmdbIds: [12, 10759] },
    { value: 'reality-tv', title: 'Реальное ТВ', stems: ['реальное тв'], tmdbIds: [10764] },
    { value: 'family', title: 'Семейные', stems: ['семейн'], tmdbIds: [10751] },
    { value: 'sport', title: 'Спортивные', stems: ['спорт'], tmdbIds: [] },
    { value: 'talk-show', title: 'Ток-шоу', stems: ['ток-шоу'], tmdbIds: [10767] },
    { value: 'thriller', title: 'Триллеры', stems: ['триллер', 'остросюжет'], tmdbIds: [53] },
    { value: 'horror', title: 'Ужасы', stems: ['ужас'], tmdbIds: [27] },
    { value: 'sci-fi', title: 'Фантастика', stems: ['фантастик', 'нф'], tmdbIds: [878, 10765] },
    { value: 'film-noir', title: 'Фильмы-нуар', stems: ['нуар'], tmdbIds: [] },
    { value: 'fantasy', title: 'Фэнтези', stems: ['фэнтези'], tmdbIds: [14, 10765] },
    { value: 'ceremony', title: 'Церемонии', stems: ['церемони'], tmdbIds: [] }
  ];

  // Все 245 официальных стран фильтрации Кинопоиска (в точном порядке сайта: топ-10 киностран + алфавитный список)
  var KP_COUNTRIES_RAW = 'Россия|СССР|США|Франция|Италия|Испания|Великобритания|Германия|Корея Южная|Япония|Австралия|Австрия|Азербайджан|Албания|Алжир|Американские Виргинские острова|Американское Самоа|Ангола|Андорра|Антарктида|Антигуа и Барбуда|Антильские Острова|Аргентина|Армения|Аруба|Афганистан|Багамы|Бангладеш|Барбадос|Бахрейн|Беларусь|Белиз|Бельгия|Бенин|Берег Слоновой кости|Бермуды|Бирма|Болгария|Боливия|Босния|Босния и Герцеговина|Ботсвана|Бразилия|Бруней-Даруссалам|Буркина-Фасо|Бурунди|Бутан|Вануату|Ватикан|Венгрия|Венесуэла|Виргинские Острова|Внешние малые острова США|Вьетнам|Вьетнам Северный|Габон|Гаити|Гайана|Гамбия|Гана|Гваделупа|Гватемала|Гвинея|Гвинея-Бисау|Германия (ГДР)|Германия (ФРГ)|Гибралтар|Гондурас|Гонконг|Гренада|Гренландия|Греция|Грузия|Гуам|Дания|Джибути|Доминика|Доминикана|Египет|Заир|Замбия|Западная Сахара|Зимбабве|Израиль|Индия|Индонезия|Иордания|Ирак|Иран|Ирландия|Исландия|Йемен|Кабо-Верде|Казахстан|Каймановы острова|Камбоджа|Камерун|Канада|Катар|Кения|Кипр|Кирибати|Китай|Колумбия|Коморы|Конго|Конго (ДРК)|Корея|Корея Северная|Косово|Коста-Рика|Кот-д’Ивуар|Куба|Кувейт|Кыргызстан|Лаос|Латвия|Лесото|Либерия|Ливан|Ливия|Литва|Лихтенштейн|Люксембург|Маврикий|Мавритания|Мадагаскар|Макао|Македония|Малави|Малайзия|Мали|Мальдивы|Мальта|Марокко|Мартиника|Маршалловы острова|Масаи|Мексика|Мелкие отдаленные острова США|Мозамбик|Молдова|Монако|Монголия|Монтсеррат|Мьянма|Намибия|Непал|Нигер|Нигерия|Нидерланды|Никарагуа|Новая Зеландия|Новая Каледония|Норвегия|ОАЭ|Оккупированная Палестинская территория|Оман|Остров Мэн|Остров Святой Елены|Острова Кука|острова Теркс и Кайкос|Пакистан|Палау|Палестина|Панама|Папуа - Новая Гвинея|Парагвай|Перу|Польша|Португалия|Пуэрто Рико|Реюньон|Российская империя|Руанда|Румыния|Сальвадор|Самоа|Сан-Марино|Сан-Томе и Принсипи|Саудовская Аравия|Северная Македония|Сейшельские острова|Сенегал|Сент-Винсент и Гренадины|Сент-Китс и Невис|Сент-Люсия|Сербия|Сербия и Черногория|Сиам|Сингапур|Сирия|Словакия|Словения|Соломоновы Острова|Сомали|Судан|Суринам|Сьерра-Леоне|Таджикистан|Таиланд|Тайвань|Танзания|Тимор-Лесте|Того|Тонга|Тринидад и Тобаго|Тувалу|Тунис|Туркменистан|Турция|Уганда|Узбекистан|Украина|Уоллис и Футуна|Уругвай|Фарерские острова|Федеративные Штаты Микронезии|Фиджи|Филиппины|Финляндия|Фолклендские острова|Французская Гвиана|Французская Полинезия|Хорватия|ЦАР|Чад|Черногория|Чехия|Чехословакия|Чили|Швейцария|Швеция|Шпицберген и Ян-Майен|Шри-Ланка|Эквадор|Экваториальная Гвинея|Эритрея|Эсватини|Эстония|Эфиопия|ЮАР|Югославия|Югославия (ФР)|Ямайка';

  var KP_COUNTRY_OPTIONS = [{ value: 'all', title: 'Все страны' }].concat(
    KP_COUNTRIES_RAW.split('|').map(function (c) {
      return { value: c, title: c };
    })
  );

  // Сопоставление ISO-кодов стран TMDB -> русские названия Кинопоиска (фолбэк до фонового обогащения карточек)
  var ISO_TO_KP_COUNTRY = {
    RU: 'россия', SU: 'ссср', US: 'сша', FR: 'франция', IT: 'италия', ES: 'испания',
    GB: 'великобритания', UK: 'великобритания', DE: 'германия', KR: 'корея южная',
    JP: 'япония', AU: 'австралия', AT: 'австрия', BE: 'бельгия', BR: 'бразилия',
    HU: 'венгрия', HK: 'гонконг', GR: 'греция', DK: 'дания', IL: 'израиль',
    IN: 'индия', IE: 'ирландия', IS: 'исландия', KZ: 'казахстан', CA: 'канада',
    CN: 'китай', CO: 'колумбия', MX: 'мексика', NL: 'нидерланды', NZ: 'новая зеландия',
    NO: 'норвегия', AE: 'оаэ', PL: 'польша', PT: 'португалия', RO: 'румыния',
    RS: 'сербия', SG: 'сингапур', TH: 'таиланд', TW: 'тайвань', TR: 'турция',
    UA: 'украина', BY: 'беларусь', PH: 'филиппины', FI: 'финляндия', CZ: 'чехия',
    CL: 'чили', CH: 'швейцария', SE: 'швеция', EE: 'эстония', ZA: 'юар', AR: 'аргентина'
  };

  // Все 25 официальных периодов и годов фильтрации Кинопоиска
  var KP_YEAR_OPTIONS = (function () {
    var list = [{ value: 'all', title: 'Все годы' }];
    var y, d;
    for (y = 2029; y >= 2021; y--) list.push({ value: String(y), title: String(y) });
    for (d = 2020; d >= 1870; d -= 10) {
      list.push({ value: d + '-' + (d + 9), title: d + '–' + (d + 9) });
    }
    return list;
  })();

  // Allowlisted GraphQL-запросы Кинопоиска (для прямого режима на Android TV APK без прокси)
  var GRAPHQL_URL = 'https://graphql.kinopoisk.ru/graphql/';
  var PROFILE_ID_QUERY = 'query UserCanCreateKid { userProfile { ... on UserProfile { ...UserId family { canCreateKid __typename } __typename } __typename } } fragment UserId on UserProfileInterface { id { ottId kpId puid __typename } __typename }';
  var PLANNED_QUERY = 'query UserReactionMoviesPage($isAuthorized: Boolean!, $socialAlias: String!, $includeTypes: [ReactionType!]!, $limit: Int!, $offset: Int!, $orderBy: MovieReactionsOrderBy, $supportedFilterTypes: [FilterType]!, $filters: FilterValuesInput, $singleSelectFiltersLimit: Int!, $singleSelectFiltersOffset: Int!) { userProfileBySocialAlias(socialAlias: {socialAlias: $socialAlias}) { ...SocialUserProfileId userData { movieReactions(limit: $limit, offset: $offset, orderBy: $orderBy, includeTypes: $includeTypes, supportedFilterTypes: $supportedFilterTypes, filters: $filters) { ...UserReactionMoviesAvailableFilters items { ...UserReaction __typename } total limit offset __typename } __typename } __typename } } fragment ToggleFilter on BooleanFilter { id enabled name { russian __typename } __typename } fragment SingleSelectFilters on SingleSelectFilter { id name { russian __typename } hint { russian __typename } values(offset: $singleSelectFiltersOffset, limit: $singleSelectFiltersLimit) { items { name { russian __typename } selectable value __typename } __typename } __typename } fragment KpRatingValue on RatingValue { value isActive count __typename } fragment MovieForPoster on Movie { id title { russian original __typename } poster { avatarsUrl __typename } genres { id name __typename } rating { kinopoisk { ...KpRatingValue __typename } __typename } userData @include(if: $isAuthorized) { watchStatuses { watched { value __typename } __typename } __typename } viewOption { buttonText isAvailableOnline: isWatchable(filter: {anyDevice: false, anyRegion: false}) purchasabilityStatus contentPackageToBuy { billingFeatureName __typename } subscriptionBadge { image { avatarsUrl __typename } __typename } type posterWithRightholderLogo __typename } ... on Film { productionYear __typename } ... on Video { productionYear __typename } ... on TvSeries { releaseYears { start end __typename } __typename } ... on TvShow { releaseYears { start end __typename } __typename } ... on MiniSeries { releaseYears { start end __typename } __typename } __typename } fragment SocialUserProfileId on UserProfileInterface { id { kpId ottId puid __typename } __typename } fragment UserReactionMoviesAvailableFilters on PagingList_UserMovieReactions { availableFilters { ... on BooleanFilter { ...ToggleFilter __typename } ... on SingleSelectFilter { ...SingleSelectFilters __typename } __typename } __typename } fragment UserReaction on UserMovieReactions { movie { ...MovieForPoster contentId __typename } reactions(includeTypes: $includeTypes) { __typename ... on Watched { watched __typename } ... on Vote { value __typename } ... on PlannedToWatch { plannedToWatch __typename } } __typename } ';

  var KP_ICON = '<svg width="239" height="239" viewBox="0 0 239 239" fill="none" xmlns="http://www.w3.org/2000/svg"><path fill="#ffffff" d="M215 121.415l-99.297-6.644 90.943 36.334a106.416 106.416 0 0 0 8.354-29.69z"/><path fill="#ffffff" d="M194.608 171.609C174.933 197.942 143.441 215 107.948 215 48.33 215 0 166.871 0 107.5 0 48.13 48.33 0 107.948 0c35.559 0 67.102 17.122 86.77 43.539l-90.181 48.07L162.57 32.25h-32.169L90.892 86.862V32.25H64.77v150.5h26.123v-54.524l39.509 54.524h32.169l-56.526-57.493 88.564 46.352z"/><path fill="#ffffff" d="M206.646 63.895l-90.308 36.076L215 93.583a106.396 106.396 0 0 0-8.354-29.688z"/></svg>';

  var memoryList = [];
  var tmdbMap = {};
  var cacheLoaded = false;
  var cacheWaiters = null;
  var syncInFlight = false;
  var syncCallbacks = [];
  var enrichRunning = false;
  // Последний результат фильтрации: onNext вызывается на каждую страницу, а полный проход
  // с сортировкой 3000+ карточек на ТВ заметен. Сбрасывается при любом изменении memoryList.
  var filteredCache = null;
  var pollTimer = null;

  // =========================================================================
  // Стили верхней панели фильтров и сортировки
  // =========================================================================

  // ---------------------------------------------------------------------------
  // Filter chips, shared word for word by CinemaScrapper, Kinopoisk watchlist, Kinopoisk releases
  // and Release quality, so every filter bar looks and behaves the same. The first plugin to load
  // injects the sheet; bump the version in the id whenever a rule changes.
  //
  //   chipSelectHtml(attrs, 'Период')  -> "Период: <value> ▾", fill .fchip__val
  //   chipToggleHtml(attrs, 'Только зарубежные') -> "☐ Только зарубежные"
  //   .fchip--active marks a non-default value or an enabled toggle.

  var CHIPS_STYLE_ID = 'lampa-filter-chips-v1';

  var CHIP_ARROW_SVG =
    '<svg viewBox="0 0 12 8" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1.6 1.5C1.15 1.5 0.9 2.02 1.2 2.36L5.6 7.16C5.81 7.39 6.19 7.39 6.4 7.16L10.8 2.36C11.1 2.02 10.85 1.5 10.4 1.5H1.6Z" fill="currentColor"/></svg>';

  var CHIP_CHECK_SVG =
    '<svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 8.5L6.5 12L13.5 4.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function injectChipStyles() {
    if (document.getElementById(CHIPS_STYLE_ID)) return;
    var FLEX_CENTER =
      'display:-webkit-inline-box;display:-webkit-inline-flex;display:inline-flex;' +
      '-webkit-box-align:center;-webkit-align-items:center;align-items:center;';
    var NO_SHRINK = '-webkit-flex-shrink:0;flex-shrink:0;';
    var css = [
      '.fchips{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;-webkit-box-align:center;-webkit-align-items:center;align-items:center;}',
      // Margins rather than flex gap: old TV engines do not support gap in flexbox.
      '.fchip{' + FLEX_CENTER + 'max-width:100%;-webkit-box-sizing:border-box;box-sizing:border-box;margin:0 0.65em 0.6em 0;padding:0.52em 1em;border-radius:2em;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.1);color:#fff;font-size:1.04em;line-height:1.2;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-transition:background-color .15s,color .15s,-webkit-transform .15s;transition:background-color .15s,color .15s,transform .15s;}',
      '.fchip--active{background:rgba(255,219,77,0.18);border-color:rgba(255,219,77,0.55);color:#ffdb4d;}',
      '.fchip--reset{background:rgba(255,90,90,0.18);border-color:rgba(255,90,90,0.4);color:#ff9a9a;}',
      // Declared after the states above with the same specificity, so focus wins without !important.
      '.fchip.focus{background:#fff;border-color:#fff;color:#111;-webkit-transform:scale(1.04);transform:scale(1.04);}',
      '.fchip__label{' + NO_SHRINK + 'margin-right:0.38em;white-space:nowrap;opacity:0.72;}',
      '.fchip--active .fchip__label,.fchip.focus .fchip__label{opacity:0.9;}',
      '.fchip__val{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.fchip__icon{' + NO_SHRINK + 'display:block;width:0.95em;height:0.95em;margin-right:0.45em;opacity:0.8;}',
      '.fchip__arrow{' + NO_SHRINK + 'display:block;width:0.72em;height:0.48em;margin-left:0.5em;opacity:0.72;}',
      '.fchip__arrow svg,.fchip__check svg{display:block;width:100%;height:100%;}',
      '.fchip__check{' + FLEX_CENTER + NO_SHRINK + '-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;width:1.1em;height:1.1em;margin-right:0.48em;padding:0.05em;-webkit-box-sizing:border-box;box-sizing:border-box;border-radius:0.28em;border:0.13em solid rgba(255,255,255,0.6);}',
      '.fchip__check svg{opacity:0;}',
      '.fchip--active .fchip__check{background:#ffdb4d;border-color:#ffdb4d;color:#111;}',
      '.fchip--active .fchip__check svg{opacity:1;}',
      '.fchip.focus .fchip__check{border-color:#111;}',
      '.fchip--active.focus .fchip__check{background:#111;color:#fff;}'
    ].join('\n');
    var style = document.createElement('style');
    style.id = CHIPS_STYLE_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }

  // `attrs` is the raw attribute string for the chip (e.g. 'data-flt="genre"'); `label` is plain text.
  function chipSelectHtml(attrs, label) {
    return (
      '<div class="fchip selector" ' + attrs + '>' +
        '<span class="fchip__label">' + label + ':</span>' +
        '<span class="fchip__val"></span>' +
        '<span class="fchip__arrow">' + CHIP_ARROW_SVG + '</span>' +
      '</div>'
    );
  }

  function chipToggleHtml(attrs, title) {
    return (
      '<div class="fchip selector" ' + attrs + '>' +
        '<span class="fchip__check">' + CHIP_CHECK_SVG + '</span>' +
        '<span class="fchip__val">' + title + '</span>' +
      '</div>'
    );
  }

  // Собственные стили плагина: отступы панели, счётчик и сообщение «ничего не найдено».
  // Внешний вид самих чипов задаёт общий блок выше (injectChipStyles).
  function injectFilterBarStyles() {
    if (document.getElementById(STYLE_ID)) return;

    var css = [
      '.kp-wl-toolbar{padding:0.4em 1.5em 0.65em 1.5em;}',
      // Нижний отступ как у .fchip, чтобы счётчик стоял на одной линии с чипами
      '.kp-wl-counter{margin:0 0 0.6em auto;font-size:0.98em;opacity:0.6;padding:0.3em 0.4em;white-space:nowrap;}',
      '.kp-wl-inline-empty{width:100%;text-align:center;padding:4em 1.5em;opacity:0.75;}',
      '.kp-wl-inline-empty__title{font-size:1.5em;margin-bottom:0.4em;}',
      '.kp-wl-inline-empty__sub{font-size:1.05em;opacity:0.7;}'
    ].join('\n');

    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }

  // =========================================================================
  // Утилиты и работа с кэшем (IndexedDB + фолбэк)
  // =========================================================================

  function getBoolStorage(key, defVal) {
    var val = Lampa.Storage.get(key, defVal);
    if (val === true || val === 'true' || val === 1 || val === '1') return true;
    if (val === false || val === 'false' || val === 0 || val === '0') return false;
    return Boolean(defVal);
  }

  function getNormalizedSortMode() {
    var raw = String(Lampa.Storage.get(KEY_SORT_MODE, 'kp_order') || 'kp_order');
    if (raw === 'year_desc') return 'release_desc';
    return findOption(SORT_OPTIONS, raw) ? raw : 'kp_order';
  }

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
        return hex.slice(0, 4).join('') + '-' + hex.slice(4, 6).join('') + '-' + hex.slice(6, 8).join('') + '-' + hex.slice(8, 10).join('') + '-' + hex.slice(10, 16).join('');
      }
    } catch (e) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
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
    if (Lampa.Storage.get(KEY_SORT_MODE, '') === 'year_desc') {
      Lampa.Storage.set(KEY_SORT_MODE, 'release_desc', true);
    }
  }

  function loadPersistentCache(done) {
    if (cacheLoaded) {
      if (done) done();
      return;
    }

    // Загрузка уже идёт (initPlugin и экран зовут почти одновременно) — ждём её, а не читаем IndexedDB повторно
    if (cacheWaiters) {
      if (done) cacheWaiters.push(done);
      return;
    }

    if (Lampa.Cache && Lampa.Cache.getData) {
      var pending = 2;
      cacheWaiters = done ? [done] : [];
      var finish = function () {
        if (--pending === 0) {
          cacheLoaded = true;
          filteredCache = null;
          var cbs = cacheWaiters;
          cacheWaiters = null;
          for (var i = 0; i < cbs.length; i++) cbs[i]();
        }
      };

      Lampa.Cache.getData('other', IDB_LIST_KEY, 60 * 24 * 90)
        .then(function (list) {
          memoryList = Array.isArray(list) && list.length ? list : (Lampa.Storage.get(KEY_FALLBACK_LIST, '[]') || []);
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
        .catch(finish);
    } else {
      memoryList = Lampa.Storage.get(KEY_FALLBACK_LIST, '[]') || [];
      cacheLoaded = true;
      filteredCache = null;
      if (done) done();
    }
  }

  function saveListCache() {
    if (Lampa.Cache && Lampa.Cache.rewriteData) {
      Lampa.Cache.rewriteData('other', IDB_LIST_KEY, memoryList).catch(function () {});
    } else {
      try {
        Lampa.Storage.set(KEY_FALLBACK_LIST, memoryList.slice(0, 300), true);
      } catch (e) {}
    }
  }

  function saveTmdbMapCache() {
    if (Lampa.Cache && Lampa.Cache.rewriteData) {
      Lampa.Cache.rewriteData('other', IDB_TMDB_MAP_KEY, tmdbMap).catch(function () {});
    }
  }

  // =========================================================================
  // Авторизация Яндекс OAuth (Device Flow)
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
        if (email) Lampa.Storage.set(KEY_EMAIL, email, true);
        if (callback) callback(email);
      },
      function () {
        if (callback) callback('');
      },
      false,
      { type: 'GET', headers: { Authorization: 'OAuth ' + token } }
    );
  }

  function exchangeOrRefreshToken(codeOrRefresh, isRefresh, onSuccess, onError, silentPending) {
    var payload = isRefresh
      ? { grant_type: 'refresh_token', refresh_token: codeOrRefresh, client_id: YANDEX_CLIENT_ID, client_secret: YANDEX_CLIENT_SECRET }
      : { grant_type: 'device_code', code: codeOrRefresh, client_id: YANDEX_CLIENT_ID, client_secret: YANDEX_CLIENT_SECRET };

    var net = new Lampa.Reguest();
    net.timeout(12000);
    net.silent(
      'https://oauth.yandex.ru/token',
      function (data) {
        if (data && data.access_token) {
          stopPolling();
          Lampa.Storage.set(KEY_ACCESS_TOKEN, data.access_token, true);
          if (data.refresh_token) Lampa.Storage.set(KEY_REFRESH_TOKEN, data.refresh_token, true);
          var expiresSec = Number(data.expires_in) || 31536000;
          Lampa.Storage.set(KEY_TOKEN_EXPIRES, Date.now() + expiresSec * 1000, true);
          fetchUserEmail(function () {
            if (Lampa.Settings && Lampa.Settings.update && Lampa.Controller.enabled().name === 'settings_component') {
              Lampa.Settings.update();
            }
          });
          if (onSuccess) onSuccess(data.access_token);
        } else if (!silentPending && onError) {
          onError((data && data.error_description) || 'Не удалось получить токен');
        }
      },
      function (xhr) {
        var errJson = xhr && xhr.responseJSON ? xhr.responseJSON : null;
        var errCode = errJson && errJson.error ? errJson.error : '';
        if (silentPending && (errCode === 'authorization_pending' || errCode === 'slow_down')) return;
        if (onError) onError((errJson && errJson.error_description) || 'Ожидание подтверждения кода на ya.ru/device');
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
      exchangeOrRefreshToken(refresh, true, callback, function () { callback(token); }, true);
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

        var authDone = false;
        var finishSuccess = function () {
          // Ответы опроса и ручной проверки могут прийти почти одновременно
          if (authDone) return;
          authDone = true;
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
            exchangeOrRefreshToken(data.device_code, false, finishSuccess, function (msg) { Lampa.Noty.show(msg); }, false);
          }
        });

        var intervalMs = Math.max(5, Number(data.interval) || 5) * 1000;
        // Код устройства живёт expires_in секунд; дальше опрос бесполезен (например, если модалку закрыли не через «Назад»)
        var codeExpiresAt = Date.now() + (Number(data.expires_in) || 600) * 1000;
        pollTimer = setInterval(function () {
          if (Date.now() > codeExpiresAt) {
            stopPolling();
            return;
          }
          exchangeOrRefreshToken(data.device_code, false, finishSuccess, null, true);
        }, intervalMs);
      },
      function (xhr) {
        var msg = xhr && xhr.responseJSON && xhr.responseJSON.error_description
          ? xhr.responseJSON.error_description
          : 'Ошибка соединения с oauth.yandex.ru';
        Lampa.Noty.show(msg);
      },
      { client_id: YANDEX_CLIENT_ID, device_id: deviceId, device_name: 'Lampa TV' }
    );
  }

  // =========================================================================
  // Получение списка «Буду смотреть» (без скрытого потолка в 1000 элементов)
  // =========================================================================

  function getConfiguredProxyUrl() {
    var custom = String(Lampa.Storage.get(KEY_PROXY_URL, '') || '').trim();
    if (custom) return custom;
    var host = window.location && window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') return window.location.origin + '/__kp_proxy';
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
    var kpObj = m.rating && m.rating.kinopoisk ? m.rating.kinopoisk : null;
    var kpRating = kpObj && kpObj.value ? Number(kpObj.value).toFixed(1) : '';
    var kpVotes = kpObj && kpObj.count ? Number(kpObj.count) : 0;
    var avatar = m.poster && m.poster.avatarsUrl ? String(m.poster.avatarsUrl) : '';
    var posterUrl = avatar ? (avatar.indexOf('//') === 0 ? 'https:' + avatar : avatar).replace(/\/+$/, '') + '/300x450' : '';

    var kpGenres = [];
    if (Array.isArray(m.genres)) {
      for (var g = 0; g < m.genres.length; g++) {
        if (m.genres[g] && m.genres[g].name) kpGenres.push(String(m.genres[g].name).toLowerCase());
      }
    }

    return {
      kp_id: String(m.id),
      russianTitle: ruTitle || origTitle || ('ID ' + m.id),
      originalTitle: origTitle || ruTitle || '',
      year: year ? String(year) : '',
      isSerial: isSerial,
      kpRating: kpRating,
      kpVotes: kpVotes,
      posterUrl: posterUrl,
      kpGenres: kpGenres.join(', ')
    };
  }

  function fetchDirectAndroidWatchlist(token, maxLimit, onSuccess, onError) {
    var net = new Lampa.Reguest();
    net.timeout(25000);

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
          var mr = resp && resp.data && resp.data.userProfileBySocialAlias &&
            resp.data.userProfileBySocialAlias.userData && resp.data.userProfileBySocialAlias.userData.movieReactions;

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
            onSuccess({ kpId: String(kpId), total: total, items: maxLimit > 0 ? acc.slice(0, maxLimit) : acc });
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
      JSON.stringify({ operationName: 'UserCanCreateKid', query: PROFILE_ID_QUERY, variables: {} }),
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

      // При выбранном «Без лимита» (0) передаём в прокси явный высокий потолок (100000),
      // чтобы уже развёрнутый у пользователя Google Apps Script не срабатывал по ветке Math.min(total, 1000)
      var effectiveProxyLimit = maxLimit > 0 ? maxLimit : UNLIMITED_PROXY_CAP;
      var savedKpId = String(Lampa.Storage.get(KEY_KP_USER_ID, '') || '').trim();
      var sep = proxyUrl.indexOf('?') === -1 ? '?' : '&';
      var fullUrl =
        proxyUrl + sep +
        'oauth=' + encodeURIComponent(token) +
        '&limit=' + encodeURIComponent(String(effectiveProxyLimit)) +
        (savedKpId ? '&kp_id=' + encodeURIComponent(savedKpId) : '') +
        '&_t=' + Date.now();

      var net = new Lampa.Reguest();
      net.timeout(120000);
      net.silent(
        fullUrl,
        function (data) {
          if (data && data.ok && Array.isArray(data.items)) {
            if (data.kpId) Lampa.Storage.set(KEY_KP_USER_ID, String(data.kpId), true);
            onSuccess({
              kpId: data.kpId || savedKpId,
              total: Number(data.total) || data.items.length,
              items: maxLimit > 0 ? data.items.slice(0, maxLimit) : data.items
            });
            return;
          }

          if (data && data.data && data.data.userProfile && data.data.userProfile.userData && data.data.userProfile.userData.plannedToWatch) {
            var legacy = data.data.userProfile.userData.plannedToWatch.movies;
            var mapped = (legacy.items || []).map(function (it) {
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
            }).filter(Boolean);
            onSuccess({ kpId: savedKpId, total: Number(legacy.total) || mapped.length, items: mapped });
            return;
          }

          onError((data && data.error) || 'Прокси вернул некорректный ответ');
        },
        function () {
          onError('Не удалось подключиться к прокси Apps Script. Проверьте URL в настройках');
        }
      );
    });
  }

  // =========================================================================
  // Сборка карточек + фоновое обогащение метаданными Alloha / TMDB
  // =========================================================================

  function buildFallbackCard(raw) {
    var votes = Number(raw.kpVotes || raw.ratingCount) || 0;
    var card = {
      id: Number(raw.kp_id),
      kinopoisk_id: String(raw.kp_id),
      kp_fallback: true,
      source: 'tmdb',
      poster: raw.posterUrl || './img/img_broken.svg',
      img: raw.posterUrl || './img/img_broken.svg',
      vote_average: raw.kpRating ? parseFloat(raw.kpRating) : 0,
      vote_count: votes,
      kp_rating: raw.kpRating || '',
      kp_votes: votes,
      kp_year: raw.year ? Number(raw.year) : 0,
      kp_is_serial: Boolean(raw.isSerial),
      kp_genres: raw.kpGenres || '',
      kp_country: raw.kpCountry || ''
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

  function mergeTmdbWithKpMeta(tmdbItem, raw, allohaMeta) {
    var card = {};
    for (var k in tmdbItem) {
      if (Object.prototype.hasOwnProperty.call(tmdbItem, k)) card[k] = tmdbItem[k];
    }

    card.kinopoisk_id = String(raw.kp_id);
    card.source = 'tmdb';

    if (raw.kpRating) card.kp_rating = raw.kpRating;
    else if (allohaMeta && allohaMeta.rating_kp && !card.kp_rating) card.kp_rating = Number(allohaMeta.rating_kp).toFixed(1);

    if (raw.kpVotes || raw.ratingCount) card.kp_votes = Number(raw.kpVotes || raw.ratingCount) || card.kp_votes || 0;
    if (allohaMeta && allohaMeta.rating_imdb && !card.imdb_rating) card.imdb_rating = Number(allohaMeta.rating_imdb).toFixed(1);

    if (raw.year) card.kp_year = Number(raw.year) || card.kp_year || 0;
    else if (allohaMeta && allohaMeta.year && !card.kp_year) card.kp_year = Number(allohaMeta.year) || 0;

    if (typeof raw.isSerial === 'boolean') card.kp_is_serial = raw.isSerial;

    if (allohaMeta) {
      if (allohaMeta.country) card.kp_country = String(allohaMeta.country);
      if (allohaMeta.genre) card.kp_genres = String(allohaMeta.genre).toLowerCase();
      card.kp_meta_v2 = true;
    } else {
      if (raw.kpGenres && !card.kp_genres) card.kp_genres = String(raw.kpGenres).toLowerCase();
      if (raw.kpCountry && !card.kp_country) card.kp_country = String(raw.kpCountry);
    }

    if (!card.poster_path && raw.posterUrl) {
      card.poster = raw.posterUrl;
      card.img = raw.posterUrl;
    }

    return card;
  }

  function resolveSingleKpItemToTmdb(raw, callback) {
    var kpId = String(raw.kp_id);
    if (tmdbMap[kpId] && tmdbMap[kpId].id && !tmdbMap[kpId].kp_fallback && tmdbMap[kpId].kp_meta_v2) {
      callback(mergeTmdbWithKpMeta(tmdbMap[kpId], raw, null));
      return;
    }

    var net = new Lampa.Reguest();
    net.timeout(10000);

    function searchTmdbByTitle(isTv, queryTitle, year, done) {
      if (!queryTitle) { done(null); return; }
      var media = isTv ? 'tv' : 'movie';
      var yearParam = year ? (isTv ? '&first_air_date_year=' + year : '&year=' + year) : '';
      var q = 'search/' + media + '?query=' + encodeURIComponent(queryTitle) + yearParam + '&language=ru&api_key=' + Lampa.TMDB.key();
      net.silent(
        Lampa.TMDB.api(q),
        function (res) { done(res && Array.isArray(res.results) && res.results[0] ? res.results[0] : null); },
        function () { done(null); }
      );
    }

    function fetchTmdbDirectById(media, tmdbId, done) {
      net.silent(
        Lampa.TMDB.api(media + '/' + tmdbId + '?language=ru&api_key=' + Lampa.TMDB.key()),
        function (res) { done(res && res.id ? res : null); },
        function () { done(null); }
      );
    }

    function findByImdbId(imdbId, done) {
      if (!imdbId) { done(null); return; }
      net.silent(
        Lampa.TMDB.api('find/' + encodeURIComponent(imdbId) + '?external_source=imdb_id&language=ru&api_key=' + Lampa.TMDB.key()),
        function (res) {
          done((res && res.movie_results && res.movie_results[0]) || (res && res.tv_results && res.tv_results[0]) || null);
        },
        function () { done(null); }
      );
    }

    net.silent(
      'https://api.alloha.tv/?token=' + ALLOHA_TOKEN + '&kp=' + encodeURIComponent(kpId),
      function (alloha) {
        var d = alloha && alloha.data ? alloha.data : null;

        if (tmdbMap[kpId] && tmdbMap[kpId].id && !tmdbMap[kpId].kp_fallback) {
          var upgraded = mergeTmdbWithKpMeta(tmdbMap[kpId], raw, d || {});
          tmdbMap[kpId] = upgraded;
          callback(upgraded);
          return;
        }

        var isTv = d ? Number(d.category) === 2 : Boolean(raw.isSerial);
        var media = isTv ? 'tv' : 'movie';
        var tmdbId = d && d.id_tmdb ? d.id_tmdb : null;
        var imdbId = d && d.id_imdb ? d.id_imdb : null;
        var searchTitle = (d && (d.original_name || d.name)) || raw.originalTitle || raw.russianTitle;
        var year = (d && d.year) || raw.year;

        var finalize = function (tmdbCard) {
          if (tmdbCard && tmdbCard.id) {
            var merged = mergeTmdbWithKpMeta(tmdbCard, raw, d || {});
            tmdbMap[kpId] = merged;
            callback(merged);
          } else {
            var fb = buildFallbackCard(raw);
            if (d) {
              if (d.country) fb.kp_country = String(d.country);
              if (d.genre) fb.kp_genres = String(d.genre).toLowerCase();
            }
            callback(fb);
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
            else if (raw.russianTitle && raw.russianTitle !== searchTitle) searchTmdbByTitle(isTv, raw.russianTitle, year, finalize);
            else finalize(null);
          });
        }
      },
      function () {
        if (tmdbMap[kpId] && tmdbMap[kpId].id && !tmdbMap[kpId].kp_fallback) {
          callback(mergeTmdbWithKpMeta(tmdbMap[kpId], raw, null));
          return;
        }
        searchTmdbByTitle(raw.isSerial, raw.originalTitle || raw.russianTitle, raw.year, function (hit) {
          if (hit && hit.id) {
            var merged = mergeTmdbWithKpMeta(hit, raw, null);
            tmdbMap[kpId] = merged;
            callback(merged);
          } else {
            callback(buildFallbackCard(raw));
          }
        });
      }
    );
  }

  function startBackgroundEnrichment(rawItems) {
    if (enrichRunning) return;
    var queue = rawItems.filter(function (raw) {
      var cached = tmdbMap[String(raw.kp_id)];
      return !cached || cached.kp_fallback || !cached.kp_meta_v2;
    });

    if (!queue.length) return;

    // Индекс позиций по kp_id для O(1) обновления без линейного перебора при 3000+ карточках
    var indexByKpId = {};
    for (var m = 0; m < memoryList.length; m++) {
      if (memoryList[m] && memoryList[m].kinopoisk_id) {
        indexByKpId[String(memoryList[m].kinopoisk_id)] = m;
      }
    }

    enrichRunning = true;
    var idx = 0;
    var active = 0;
    var concurrency = 6;
    var updatedCount = 0;

    function pump() {
      if (idx >= queue.length && active === 0) {
        enrichRunning = false;
        saveTmdbMapCache();
        saveListCache();
        handleUnreleasedBookmarks(memoryList);
        return;
      }

      while (active < concurrency && idx < queue.length) {
        (function (rawItem) {
          active++;
          resolveSingleKpItemToTmdb(rawItem, function (resolvedCard) {
            var pos = indexByKpId[String(rawItem.kp_id)];
            if (typeof pos === 'number' && memoryList[pos] && String(memoryList[pos].kinopoisk_id) === String(rawItem.kp_id)) {
              memoryList[pos] = resolvedCard;
            } else {
              for (var i = 0; i < memoryList.length; i++) {
                if (String(memoryList[i].kinopoisk_id) === String(rawItem.kp_id)) {
                  memoryList[i] = resolvedCard;
                  break;
                }
              }
            }
            filteredCache = null;
            updatedCount++;
            if (updatedCount % 50 === 0) {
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

  function backfillMetaForCachedListIfNeeded() {
    if (!memoryList.length || enrichRunning) return;
    var missing = [];
    for (var i = 0; i < memoryList.length; i++) {
      var c = memoryList[i];
      if (c && c.kinopoisk_id && !c.kp_meta_v2) {
        missing.push({
          kp_id: String(c.kinopoisk_id),
          russianTitle: c.title || c.name || '',
          originalTitle: c.original_title || c.original_name || '',
          year: String(c.kp_year || c.release_date || c.first_air_date || '').slice(0, 4),
          isSerial: Boolean(c.name || c.first_air_date),
          kpRating: c.kp_rating || '',
          kpVotes: c.kp_votes || 0,
          posterUrl: c.poster || ''
        });
      }
    }
    if (missing.length) startBackgroundEnrichment(missing);
  }

  // =========================================================================
  // Фильтрация (6 фильтров) и сортировка (5 режимов)
  // =========================================================================

  function isCardUnreleased(card) {
    var dateStr = card.release_date || card.first_air_date || '';
    if (!dateStr) return false;
    var ts = Date.parse(dateStr);
    return !isNaN(ts) && ts > Date.now();
  }

  function handleUnreleasedBookmarks(cards) {
    var mode = Lampa.Storage.get(KEY_UNRELEASED, 'show');
    if ((mode !== 'later' && mode !== 'both') || !Lampa.Favorite || !Lampa.Favorite.add) return;

    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      if (card && !card.kp_fallback && isCardUnreleased(card)) {
        try {
          // Уже лежит в «Позже» — повторный add лишь пересохраняет закладки (или шлёт запрос в CUB)
          if (Lampa.Favorite.check && Lampa.Favorite.check(card).wath) continue;
          Lampa.Favorite.add('wath', card, 100);
        } catch (e) {}
      }
    }
  }

  function isCardSerial(card) {
    if (typeof card.kp_is_serial === 'boolean') return card.kp_is_serial;
    return Boolean(card.name || card.original_name || card.first_air_date);
  }

  function getCardRating(card) {
    var kp = parseFloat(card.kp_rating);
    if (!isNaN(kp) && kp > 0) return kp;
    var tmdb = parseFloat(card.vote_average);
    return !isNaN(tmdb) && tmdb > 0 ? tmdb : 0;
  }

  function getCardVotes(card) {
    var kpV = Number(card.kp_votes);
    if (!isNaN(kpV) && kpV > 0) return kpV;
    var tmdbV = Number(card.vote_count);
    return !isNaN(tmdbV) && tmdbV > 0 ? tmdbV : 0;
  }

  function getCardYear(card) {
    if (card.kp_year && Number(card.kp_year) > 1800) return Number(card.kp_year);
    var y = parseInt(String(card.release_date || card.first_air_date || '').slice(0, 4), 10);
    return !isNaN(y) && y > 1800 ? y : 0;
  }

  function getCardReleaseTimestamp(card) {
    var dateStr = String(card.release_date || card.first_air_date || '');
    if (dateStr) {
      var ts = Date.parse(dateStr);
      if (!isNaN(ts)) return ts;
    }
    var y = getCardYear(card);
    return y ? Date.UTC(y, 0, 1) : 0;
  }

  function getCardSortTitle(card) {
    return String(card.title || card.name || card.original_title || card.original_name || '').trim().toLowerCase();
  }

  function getCardCountriesLower(card) {
    var out = [];
    if (card.kp_country) {
      var parts = String(card.kp_country).split(',');
      for (var i = 0; i < parts.length; i++) {
        var c = parts[i].trim().toLowerCase();
        if (c) out.push(c);
      }
      if (out.length) return out;
    }

    if (Array.isArray(card.origin_country)) {
      for (var j = 0; j < card.origin_country.length; j++) {
        var mapped = ISO_TO_KP_COUNTRY[String(card.origin_country[j]).toUpperCase()];
        if (mapped && out.indexOf(mapped) === -1) out.push(mapped);
      }
    }

    if (Array.isArray(card.production_countries)) {
      for (var k = 0; k < card.production_countries.length; k++) {
        var pc = card.production_countries[k];
        var iso = pc && pc.iso_3166_1 ? ISO_TO_KP_COUNTRY[String(pc.iso_3166_1).toUpperCase()] : '';
        if (iso && out.indexOf(iso) === -1) out.push(iso);
        else if (pc && pc.name) {
          var nm = String(pc.name).trim().toLowerCase();
          if (nm && out.indexOf(nm) === -1) out.push(nm);
        }
      }
    }

    if (!out.length && card.original_language === 'ru') out.push('россия');
    return out;
  }

  function isCardRussianOrUssr(card) {
    var countries = getCardCountriesLower(card);
    for (var i = 0; i < countries.length; i++) {
      if (countries[i] === 'россия' || countries[i] === 'ссср' || countries[i].indexOf('россия') !== -1 || countries[i].indexOf('russia') !== -1 || countries[i].indexOf('soviet') !== -1) {
        return true;
      }
    }
    return false;
  }

  function matchCardCountry(card, targetCountryLc) {
    if (!targetCountryLc) return true;
    var countries = getCardCountriesLower(card);
    for (var i = 0; i < countries.length; i++) {
      if (countries[i] === targetCountryLc) return true;
    }
    return false;
  }

  function findOption(options, val) {
    for (var i = 0; i < options.length; i++) {
      if (options[i].value === val) return options[i];
    }
    return null;
  }

  function matchCardGenre(card, rule) {
    if (!rule) return true;

    var textPool = String(card.kp_genres || '').toLowerCase();
    if (Array.isArray(card.genres)) {
      for (var i = 0; i < card.genres.length; i++) {
        if (card.genres[i] && card.genres[i].name) textPool += ' ' + String(card.genres[i].name).toLowerCase();
      }
    }

    if (textPool) {
      for (var s = 0; s < rule.stems.length; s++) {
        if (textPool.indexOf(rule.stems[s]) !== -1) return true;
      }
    }

    if (rule.value === 'anime') {
      var hasAnim = Array.isArray(card.genre_ids) && card.genre_ids.indexOf(16) !== -1;
      if (!hasAnim && Array.isArray(card.genres)) {
        for (var a = 0; a < card.genres.length; a++) {
          if (card.genres[a] && Number(card.genres[a].id) === 16) hasAnim = true;
        }
      }
      if (hasAnim) {
        if (card.original_language === 'ja') return true;
        if (matchCardCountry(card, 'япония')) return true;
      }
    }

    if (!card.kp_genres && rule.tmdbIds.length) {
      var tmdbIds = Array.isArray(card.genre_ids) ? card.genre_ids.slice() : [];
      if (Array.isArray(card.genres)) {
        for (var g = 0; g < card.genres.length; g++) {
          if (card.genres[g] && card.genres[g].id) tmdbIds.push(Number(card.genres[g].id));
        }
      }
      for (var r = 0; r < rule.tmdbIds.length; r++) {
        if (tmdbIds.indexOf(rule.tmdbIds[r]) !== -1) return true;
      }
    }

    return false;
  }

  function hasAnyActiveTopFilter() {
    var fType = Lampa.Storage.get(KEY_FLT_TYPE, 'all');
    var fCountry = Lampa.Storage.get(KEY_FLT_COUNTRY, 'all');
    var fGenre = Lampa.Storage.get(KEY_FLT_GENRE, 'all');
    var fYear = Lampa.Storage.get(KEY_FLT_YEAR, 'all');
    var sortMode = getNormalizedSortMode();

    return (
      (fType && fType !== 'all') ||
      getBoolStorage(KEY_FLT_HIGH_RATED, false) ||
      getBoolStorage(KEY_FLT_FOREIGN, false) ||
      (fCountry && fCountry !== 'all') ||
      (fGenre && fGenre !== 'all') ||
      (fYear && fYear !== 'all') ||
      sortMode !== 'kp_order'
    );
  }

  function resetAllTopFilters() {
    Lampa.Storage.set(KEY_FLT_TYPE, 'all', true);
    Lampa.Storage.set(KEY_FLT_HIGH_RATED, false, true);
    Lampa.Storage.set(KEY_FLT_FOREIGN, false, true);
    Lampa.Storage.set(KEY_FLT_COUNTRY, 'all', true);
    Lampa.Storage.set(KEY_FLT_GENRE, 'all', true);
    Lampa.Storage.set(KEY_FLT_YEAR, 'all', true);
    Lampa.Storage.set(KEY_SORT_MODE, 'kp_order', true);
  }

  // Ключ сортировки считаем один раз на карточку, а не в каждом сравнении (Date.parse, toLowerCase)
  function getRatingVotesKey(card) {
    return { r: getCardRating(card), v: getCardVotes(card) };
  }

  function sortByKey(list, keyFn, cmp) {
    var decorated = list.map(function (c) { return { c: c, k: keyFn(c) }; });
    decorated.sort(function (a, b) { return cmp(a.k, b.k); });
    return decorated.map(function (d) { return d.c; });
  }

  function getFilteredAndSortedCards() {
    var modeUnreleased = Lampa.Storage.get(KEY_UNRELEASED, 'show');
    var hideUnreleased = modeUnreleased === 'hide' || modeUnreleased === 'later';
    var mediaFilter = Lampa.Storage.get(KEY_FLT_TYPE, 'all');
    var highRatedOnly = getBoolStorage(KEY_FLT_HIGH_RATED, false);
    var foreignOnly = getBoolStorage(KEY_FLT_FOREIGN, false);
    var countryFilter = String(Lampa.Storage.get(KEY_FLT_COUNTRY, 'all') || 'all');
    var targetCountryLc = countryFilter !== 'all' ? countryFilter.trim().toLowerCase() : '';
    var genreFilter = String(Lampa.Storage.get(KEY_FLT_GENRE, 'all') || 'all');
    var genreRule = genreFilter !== 'all' ? findOption(KP_GENRE_OPTIONS, genreFilter) : null;
    var yearFilter = String(Lampa.Storage.get(KEY_FLT_YEAR, 'all') || 'all');
    var yearFrom = 0;
    var yearTo = 0;
    if (yearFilter && yearFilter !== 'all') {
      if (yearFilter.indexOf('-') !== -1) {
        var yp = yearFilter.split('-');
        yearFrom = parseInt(yp[0], 10) || 0;
        yearTo = parseInt(yp[1], 10) || 0;
      } else {
        yearFrom = parseInt(yearFilter, 10) || 0;
        yearTo = yearFrom;
      }
    }

    var sortMode = getNormalizedSortMode();

    var sig = [modeUnreleased, mediaFilter, highRatedOnly, foreignOnly, countryFilter, genreFilter, yearFilter, sortMode].join('|');
    // Срок жизни ограничен: признак «ещё не вышел» зависит от текущей даты
    if (filteredCache && filteredCache.sig === sig && Date.now() - filteredCache.ts < 60000) return filteredCache.list;

    var list = memoryList.filter(function (card) {
      if (!card) return false;
      if (hideUnreleased && isCardUnreleased(card)) return false;

      if (mediaFilter === 'movie' || mediaFilter === 'tv') {
        var isTv = isCardSerial(card);
        if ((mediaFilter === 'movie' && isTv) || (mediaFilter === 'tv' && !isTv)) return false;
      }

      if (highRatedOnly && getCardRating(card) < 7.0) return false;
      if (foreignOnly && isCardRussianOrUssr(card)) return false;
      if (targetCountryLc && !matchCardCountry(card, targetCountryLc)) return false;
      if (genreRule && !matchCardGenre(card, genreRule)) return false;

      if (yearFrom > 0) {
        var y = getCardYear(card);
        if (!y || y < yearFrom || y > yearTo) return false;
      }

      return true;
    });

    if (sortMode === 'rating_desc') {
      list = sortByKey(list, getRatingVotesKey, function (a, b) {
        var diff = b.r - a.r;
        return diff !== 0 ? diff : (b.v - a.v);
      });
    } else if (sortMode === 'release_desc') {
      list = sortByKey(list, getCardReleaseTimestamp, function (a, b) {
        return b - a;
      });
    } else if (sortMode === 'title_asc') {
      list = sortByKey(list, getCardSortTitle, function (ta, tb) {
        if (!ta && !tb) return 0;
        if (!ta) return 1;
        if (!tb) return -1;
        return ta.localeCompare(tb, 'ru');
      });
    } else if (sortMode === 'votes_desc') {
      list = sortByKey(list, getRatingVotesKey, function (a, b) {
        var diff = b.v - a.v;
        return diff !== 0 ? diff : (b.r - a.r);
      });
    }

    filteredCache = { sig: sig, ts: Date.now(), list: list };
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
      for (var i = 0; i < cbs.length; i++) cbs[i](ok, errText);
    }

    loadPersistentCache(function () {
      fetchWatchlistFromSource(
        function (payload) {
          var rawItems = payload.items || [];
          memoryList = rawItems.map(function (raw) {
            var cached = tmdbMap[String(raw.kp_id)];
            return cached && cached.id && !cached.kp_fallback
              ? mergeTmdbWithKpMeta(cached, raw, null)
              : buildFallbackCard(raw);
          });
          filteredCache = null;

          Lampa.Storage.set(KEY_LAST_SYNC, Date.now(), true);
          saveListCache();
          handleUnreleasedBookmarks(memoryList);

          if (showNotification) {
            Lampa.Noty.show('Кинопоиск: загружено ' + memoryList.length + ' из ' + (payload.total || memoryList.length));
          }

          finishAll(true, '');
          startBackgroundEnrichment(rawItems);
        },
        function (errMsg) {
          if (showNotification) Lampa.Noty.show('Кинопоиск: ' + errMsg);
          finishAll(false, errMsg);
        }
      );
    });
  }

  // =========================================================================
  // Нативный экран Lampa 3.x + Верхняя панель фильтров и сортировки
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

    var raw = {
      kp_id: cardData.kinopoisk_id || cardData.id,
      russianTitle: cardData.title || cardData.name || '',
      originalTitle: cardData.original_title || cardData.original_name || '',
      year: String(cardData.kp_year || cardData.release_date || cardData.first_air_date || '').slice(0, 4),
      isSerial: isCardSerial(cardData),
      kpRating: cardData.kp_rating || '',
      kpVotes: cardData.kp_votes || 0,
      posterUrl: cardData.poster || ''
    };

    Lampa.Loading.start(function () {});
    resolveSingleKpItemToTmdb(raw, function (resolved) {
      Lampa.Loading.stop();
      if (!resolved.kp_fallback) {
        saveTmdbMapCache();
        Lampa.Router.call('full', resolved);
      } else {
        Lampa.Activity.push({ url: '', title: 'Поиск: ' + raw.russianTitle, component: 'search', search: raw.russianTitle, page: 1 });
      }
    });
  }

  function findOptionTitle(options, val, fallback) {
    var opt = findOption(options, val);
    return opt ? opt.title : fallback;
  }

  function buildTopFilterBar(onFilterChanged) {
    var sortSvg = '<svg class="fchip__icon" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M5 3V13M5 3L2.5 5.5M5 3L7.5 5.5M11 13V3M11 13L8.5 10.5M11 13L13.5 10.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    var bar = $(
      '<div class="fchips kp-wl-toolbar">' +
        chipSelectHtml('data-flt="type"', 'Тип') +
        chipToggleHtml('data-flt="high_rated"', 'Высокий рейтинг') +
        chipToggleHtml('data-flt="foreign"', 'Только зарубежные') +
        chipSelectHtml('data-flt="country"', 'Страна') +
        chipSelectHtml('data-flt="genre"', 'Жанр') +
        chipSelectHtml('data-flt="year"', 'Годы') +
        '<div class="fchip selector" data-flt="sort">' + sortSvg + '<span class="fchip__val"></span><span class="fchip__arrow">' + CHIP_ARROW_SVG + '</span></div>' +
        '<div class="fchip fchip--reset selector hide" data-flt="reset"><span class="fchip__val">Сбросить</span></div>' +
        '<div class="kp-wl-counter"></div>' +
      '</div>'
    );

    var selectDescriptors = [
      { id: 'type', dialogTitle: 'Тип контента', key: KEY_FLT_TYPE, def: 'all', fallback: 'Все', options: TYPE_OPTIONS },
      { id: 'country', dialogTitle: 'Страна', key: KEY_FLT_COUNTRY, def: 'all', fallback: 'Все страны', options: KP_COUNTRY_OPTIONS },
      { id: 'genre', dialogTitle: 'Жанр', key: KEY_FLT_GENRE, def: 'all', fallback: 'Все жанры', options: KP_GENRE_OPTIONS },
      { id: 'year', dialogTitle: 'Годы выхода', key: KEY_FLT_YEAR, def: 'all', fallback: 'Все годы', options: KP_YEAR_OPTIONS },
      { id: 'sort', dialogTitle: 'Сортировка списка', key: KEY_SORT_MODE, def: 'kp_order', fallback: 'По порядку', options: SORT_OPTIONS, isSort: true }
    ];

    // Элементы ищем один раз, а не при каждом обновлении панели
    for (var n = 0; n < selectDescriptors.length; n++) {
      selectDescriptors[n].chip = bar.find('[data-flt="' + selectDescriptors[n].id + '"]');
      selectDescriptors[n].valEl = selectDescriptors[n].chip.find('.fchip__val');
    }
    var highRatedChip = bar.find('[data-flt="high_rated"]');
    var foreignChip = bar.find('[data-flt="foreign"]');
    var resetChip = bar.find('[data-flt="reset"]');
    var counterEl = bar.find('.kp-wl-counter');

    function syncVisualState(filteredCount, totalCount) {
      for (var i = 0; i < selectDescriptors.length; i++) {
        var d = selectDescriptors[i];
        var val = d.isSort ? getNormalizedSortMode() : String(Lampa.Storage.get(d.key, d.def) || d.def);
        d.valEl.text(findOptionTitle(d.options, val, d.fallback));
        d.chip.toggleClass('fchip--active', val !== d.def);
      }

      highRatedChip.toggleClass('fchip--active', getBoolStorage(KEY_FLT_HIGH_RATED, false));
      foreignChip.toggleClass('fchip--active', getBoolStorage(KEY_FLT_FOREIGN, false));
      resetChip.toggleClass('hide', !hasAnyActiveTopFilter());

      var counterText = '';
      if (typeof filteredCount === 'number' && typeof totalCount === 'number' && totalCount > 0) {
        counterText = filteredCount === totalCount
          ? ('Всего: ' + totalCount)
          : ('Найдено: ' + filteredCount + ' из ' + totalCount);
      }
      counterEl.text(counterText);
    }

    function openSelectDialog(desc, triggerEl) {
      if (onFilterChanged.markFilterFocus) onFilterChanged.markFilterFocus(triggerEl);
      var current = desc.isSort ? getNormalizedSortMode() : String(Lampa.Storage.get(desc.key, desc.def) || desc.def);
      var items = desc.options.map(function (opt) {
        return { title: opt.title, value: opt.value, selected: opt.value === current };
      });

      Lampa.Select.show({
        title: desc.dialogTitle,
        items: items,
        onSelect: function (chosen) {
          Lampa.Storage.set(desc.key, chosen.value, true);
          onFilterChanged(triggerEl);
          Lampa.Controller.toggle('content');
        },
        onBack: function () {
          Lampa.Controller.toggle('content');
        }
      });
    }

    selectDescriptors.forEach(function (desc) {
      desc.chip.on('hover:enter', function () {
        openSelectDialog(desc, this);
      });
    });

    highRatedChip.on('hover:enter', function () {
      Lampa.Storage.set(KEY_FLT_HIGH_RATED, !getBoolStorage(KEY_FLT_HIGH_RATED, false), true);
      onFilterChanged(this);
    });

    foreignChip.on('hover:enter', function () {
      Lampa.Storage.set(KEY_FLT_FOREIGN, !getBoolStorage(KEY_FLT_FOREIGN, false), true);
      onFilterChanged(this);
    });

    resetChip.on('hover:enter', function () {
      resetAllTopFilters();
      onFilterChanged(selectDescriptors[0].chip[0]);
    });

    return { el: bar, updateState: syncVisualState };
  }

  function createModernWatchlistComponent(object) {
    if (Lampa.Maker && Lampa.Maker.make) {
      var comp = Lampa.Maker.make('Category', object, function (module) {
        return module.toggle(module.MASK.base, 'Pagination');
      });

      var filterBarObj = null;
      var lastFocusedChip = null;
      var inFilterBar = false;
      var isReady = false;

      function focusFilterBar(preferredChip) {
        if (!filterBarObj || filterBarObj.el.hasClass('hide')) return;
        inFilterBar = true;
        comp.scroll.reset();
        if (preferredChip && !$(preferredChip).hasClass('hide')) lastFocusedChip = preferredChip;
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

      function renderEmptyFilteredMessage(targetJq) {
        targetJq.append(
          '<div class="kp-wl-inline-empty">' +
            '<div class="kp-wl-inline-empty__title">По выбранным фильтрам ничего не найдено</div>' +
            '<div class="kp-wl-inline-empty__sub">Измените параметры фильтрации сверху или нажмите «Сбросить»</div>' +
          '</div>'
        );
      }

      function rebuildGridInPlace(keepChipEl) {
        if (!comp || comp.destroyed) return;

        if (Array.isArray(comp.items) && comp.items.length) Lampa.Arrays.destroy(comp.items);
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

        var bodyJq = $(comp.body);
        bodyJq.empty();

        var firstPage = getPageSlice(1);
        if (filterBarObj) filterBarObj.updateState(firstPage.total_results, memoryList.length);

        if (firstPage.results.length > 0) {
          comp.total_pages = firstPage.total_pages || 1;
          comp.loaded.push(firstPage.results);
          comp.emit('pushLoaded');
          Lampa.Layer.visible(comp.scroll.render(true));
        } else {
          comp.total_pages = 1;
          renderEmptyFilteredMessage(bodyJq);
        }

        if (keepChipEl) {
          if ($(keepChipEl).hasClass('hide')) keepChipEl = filterBarObj.el.find('.selector').not('.hide')[0];
          lastFocusedChip = keepChipEl;
          inFilterBar = true;
          if (Lampa.Controller.enabled().name === 'content') focusFilterBar(lastFocusedChip);
        } else if (Lampa.Controller.enabled().name === 'content') {
          if (comp.items.length > 0 && !inFilterBar) focusCards();
          else focusFilterBar(lastFocusedChip);
        }
      }

      comp.use({
        onCreate: function () {
          var _this = this;
          object.page = 1;

          var onFilterAction = function (clickedChip) {
            rebuildGridInPlace(clickedChip);
          };
          onFilterAction.markFilterFocus = function (chipEl) {
            inFilterBar = true;
            if (chipEl) lastFocusedChip = chipEl;
          };

          filterBarObj = buildTopFilterBar(onFilterAction);

          var chips = filterBarObj.el.find('.selector');
          chips.on('hover:hover hover:touch', function () {
            lastFocusedChip = this;
            if (!inFilterBar && Lampa.Controller.enabled().name === 'content') {
              inFilterBar = true;
              Lampa.Controller.collectionSet(filterBarObj.el);
              if (window.Navigator && Navigator.focused) Navigator.focused(this);
            }
          });
          chips.on('hover:focus', function () {
            lastFocusedChip = this;
          });

          $(this.body).before(filterBarObj.el);

          loadPersistentCache(function () {
            if (!getAccessToken()) {
              isReady = true;
              filterBarObj.el.addClass('hide');
              _this.empty();
              startDeviceAuthFlow(function () { Lampa.Activity.replace(); });
              return;
            }

            backfillMetaForCachedListIfNeeded();

            if (memoryList.length > 0) {
              var firstPage = getPageSlice(1);
              filterBarObj.updateState(firstPage.total_results, memoryList.length);

              if (firstPage.results.length > 0) {
                setTimeout(function () {
                  if (_this.destroyed) return;
                  inFilterBar = false;
                  isReady = true;
                  _this.build(firstPage);
                }, 10);
              } else {
                renderEmptyFilteredMessage($(_this.body));
                setTimeout(function () {
                  if (_this.destroyed) return;
                  inFilterBar = true;
                  isReady = true;
                  _this.activity.loader(false);
                  _this.activity.toggle();
                }, 10);
              }

              var lastSync = Number(Lampa.Storage.get(KEY_LAST_SYNC, 0)) || 0;
              if (Date.now() - lastSync > 1000 * 60 * 5) {
                var prevLen = memoryList.length;
                var prevFirstId = memoryList[0] ? memoryList[0].kinopoisk_id : '';
                syncWatchlist(false, function (ok) {
                  if (!ok) return;
                  var nextFirstId = memoryList[0] ? memoryList[0].kinopoisk_id : '';
                  if ((prevLen !== memoryList.length || prevFirstId !== nextFirstId) && Lampa.Activity.active() && Lampa.Activity.active().component === COMPONENT_ID) {
                    rebuildGridInPlace(inFilterBar ? lastFocusedChip : null);
                  } else if (filterBarObj) {
                    filterBarObj.updateState(getFilteredAndSortedCards().length, memoryList.length);
                  }
                });
              }
              return;
            }

            syncWatchlist(true, function () {
              if (_this.destroyed) return;
              var data = getPageSlice(1);
              filterBarObj.updateState(data.total_results, memoryList.length);
              isReady = true;
              if (data.results.length) {
                inFilterBar = false;
                _this.build(data);
              } else if (memoryList.length > 0) {
                renderEmptyFilteredMessage($(_this.body));
                inFilterBar = true;
                _this.activity.loader(false);
                _this.activity.toggle();
              } else {
                filterBarObj.el.addClass('hide');
                _this.empty();
              }
            });
          });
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
          var cardEl = item.render(true);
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
        }
      });

      return comp;
    }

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
  // Полка на Главной странице, Меню и Настройки
  // =========================================================================

  function registerMainContentRow() {
    if (!Lampa.ContentRows || !Lampa.ContentRows.add) return;

    Lampa.ContentRows.add({
      name: 'kp_watchlist_main_row',
      title: 'Кинопоиск: Буду смотреть',
      index: 1,
      screen: ['main'],
      call: function () {
        if (!getBoolStorage(KEY_MAIN_ROW, false) || !getAccessToken()) return;

        return function (call) {
          loadPersistentCache(function () {
            var all = getFilteredAndSortedCards();
            if (!all.length) { call(); return; }
            call({
              title: 'Кинопоиск — Буду смотреть',
              results: all.slice(0, 20),
              total_pages: Math.ceil(all.length / 20),
              page: 1,
              params: {
                emit: {
                  onlyMore: function () {
                    Lampa.Activity.push({ url: '', title: 'Кинопоиск — Буду смотреть', component: COMPONENT_ID, page: 1 });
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
      var active = Lampa.Activity.active();
      if (active && active.component === COMPONENT_ID) {
        Lampa.Controller.toggle('content');
      } else {
        Lampa.Activity.push({ url: '', title: 'Кинопоиск — Буду смотреть', component: COMPONENT_ID, page: 1 });
      }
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

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: 'kp_wl_hdr_acc', type: 'title' },
      field: { name: 'Аккаунт Яндекс / Кинопоиск' }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: 'kp_wl_auth_btn', type: 'button' },
      field: { name: 'Аккаунт Кинопоиска', description: 'Авторизация по коду устройства на ya.ru/device' },
      onRender: function (item) {
        var email = Lampa.Storage.get(KEY_EMAIL, '');
        var label = getAccessToken()
          ? ('Подключён: ' + (email || 'аккаунт активен') + ' (нажмите для выхода)')
          : 'Войти в аккаунт (код на ya.ru/device)';
        item.find('.settings-param__name').text(label);
      },
      onChange: function () {
        var prev = Lampa.Controller.enabled().name;
        if (getAccessToken()) {
          Lampa.Select.show({
            title: 'Выйти из аккаунта Кинопоиска?',
            items: [{ title: 'Выйти и очистить токен на устройстве', confirm: true }, { title: 'Отмена' }],
            onSelect: function (a) {
              if (a.confirm) {
                Lampa.Storage.set(KEY_ACCESS_TOKEN, '', true);
                Lampa.Storage.set(KEY_REFRESH_TOKEN, '', true);
                Lampa.Storage.set(KEY_TOKEN_EXPIRES, 0, true);
                Lampa.Storage.set(KEY_EMAIL, '', true);
                Lampa.Storage.set(KEY_KP_USER_ID, '', true);
                memoryList = [];
                filteredCache = null;
                saveListCache();
                Lampa.Noty.show('Вы вышли из аккаунта Кинопоиска');
              }
              Lampa.Controller.toggle(prev);
              if (a.confirm && Lampa.Settings && Lampa.Settings.update) Lampa.Settings.update();
            },
            onBack: function () { Lampa.Controller.toggle(prev); }
          });
        } else {
          Lampa.Controller.toContent();
          startDeviceAuthFlow();
        }
      }
    });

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
          '500': 'Последние 500',
          '1000': 'Последние 1000',
          '2000': 'Последние 2000',
          '3000': 'Последние 3000',
          '5000': 'Последние 5000'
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
        name: KEY_SORT_MODE,
        type: 'select',
        values: {
          'kp_order': 'По порядку (сначала новые в списке)',
          'rating_desc': 'По рейтингу',
          'release_desc': 'По дате выхода',
          'title_asc': 'По названию',
          'votes_desc': 'По количеству оценок'
        },
        'default': 'kp_order'
      },
      field: { name: 'Сортировка списка' }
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
      field: { name: 'Ещё не вышедшие релизы' }
    });

    Lampa.SettingsApi.addParam({
      component: COMPONENT_ID,
      param: { name: KEY_MAIN_ROW, type: 'trigger', 'default': false },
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
        filteredCache = null;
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
      description: 'Полная синхронизация папки «Буду смотреть» Кинопоиска с фильтрами и сортировкой',
      component: COMPONENT_ID
    };

    injectChipStyles();
    injectFilterBarStyles();
    migrateLegacyTokenIfPresent();
    loadPersistentCache();

    Lampa.Component.add(COMPONENT_ID, createModernWatchlistComponent);
    registerSettings();
    registerMainContentRow();

    if (window.appready) addMenuButton();
    else {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') addMenuButton();
      });
    }

    ensureFreshToken(function (token) {
      if (token && !Lampa.Storage.get(KEY_EMAIL, '')) fetchUserEmail();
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
