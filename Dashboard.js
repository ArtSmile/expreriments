(function () {
  'use strict';

  var COMPONENT_NAME = 'cub_dashboard';
  var STYLE_VALUES = {
    'auto': 'По умолчанию (как в источнике)',
    'vert': 'Вертикальные (постеры)',
    'collection': 'Горизонтальные (компактные)',
    'wide': 'Горизонтальные (большие с описанием)'
  };

  // 1. Все 7 фиксированных лент главной страницы CUB (в порядке следования сверху вниз)
  var MAIN_SECTIONS = [
    { key: 'now_playing', title: 'Сейчас смотрят', defaultShow: true },
    { key: 'latest', title: 'Последнее добавление (Новинки)', defaultShow: true },
    { key: 'top/fire/movie', title: 'Сейчас популярно (Огонь!)', defaultShow: true },
    { key: 'uhd', title: 'В высоком качестве (4K / UHD)', defaultShow: true },
    { key: 'top/hundred/movie', title: 'ТОП 100 — Фильмы', defaultShow: true },
    { key: 'top/hundred/tv', title: 'ТОП 100 — Сериалы', defaultShow: true },
    { key: 'added', title: 'Трейлеры — Новинки', defaultShow: true }
  ];

  // 2. Все 3 генератора динамических подборок нижней части главной CUB
  var EXTRA_SECTIONS = [
    { key: 'collections/list', title: 'Коллекции CUB', defaultShow: true },
    { key: 'persons', title: 'Подборки по актёрам', defaultShow: true },
    { key: 'genres', title: 'Подборки по жанрам', defaultShow: true }
  ];

  // 3. Системные виджеты Lampa и плагинов на главной CUB (управляются изолированно только на главной CUB)
  var SYSTEM_WIDGETS = [
    { key: 'sys_continue_watch', rowId: 'continue_watch', title: 'Продолжить просмотр', hasStyle: true, defaultShow: true },
    { key: 'sys_mods_tv_continue', rowId: 'mods_tv_continue', title: 'Продолжить просмотр Mods TV', hasStyle: false, defaultShow: true },
    { key: 'sys_recomend_watch', rowId: 'recomend_watch', title: 'Рекомендуем посмотреть', hasStyle: true, defaultShow: true },
    { key: 'sys_timetable_lately', rowId: 'timetable_lately', title: 'Ближайшие выходы эпизодов', hasStyle: false, defaultShow: true },
    { key: 'sys_timetable_recently', rowId: 'timetable_recently', title: 'Недавние выходы эпизодов', hasStyle: false, defaultShow: true }
  ];

  // 4. Все 8 персональных списков пользователя (Закладки и История)
  var PERSONAL_SECTIONS = [
    { key: 'book', title: 'Закладки (Избранное)', langKey: 'title_book', defaultShow: false },
    { key: 'history', title: 'История просмотров', langKey: 'title_history', defaultShow: false },
    { key: 'wath', title: 'Позже (Буду смотреть)', langKey: 'title_wath', defaultShow: false },
    { key: 'look', title: 'Смотрю', langKey: 'title_look', defaultShow: false },
    { key: 'like', title: 'Нравится', langKey: 'title_like', defaultShow: false },
    { key: 'scheduled', title: 'Запланировано', langKey: 'title_scheduled', defaultShow: false },
    { key: 'continued', title: 'Продолжение следует', langKey: 'title_continued', defaultShow: false },
    { key: 'viewed', title: 'Просмотрено', langKey: 'title_viewed', defaultShow: false }
  ];

  function CUBDashboard() {
    var _this = this;
    var _dirty = false;
    var _buildingCubMain = false;
    var _allParamDefaults = {};

    function registerDefault(name, defVal) {
      _allParamDefaults[name] = defVal;
    }

    function markDirty() {
      _dirty = true;
    }

    function getBool(name, defVal) {
      var val = Lampa.Storage.get(name, defVal);
      if (val === 'true' || val === true || val === 1 || val === '1') return true;
      if (val === 'false' || val === false || val === 0 || val === '0') return false;
      return Boolean(defVal);
    }

    function getStyle(key) {
      var raw = Lampa.Storage.get('cub_dash_style_' + key, 'auto');
      // Обратная совместимость со старым дефолтом 'std' (не ломаем родной wide у UHD и Трейлеров)
      if (!raw || raw === 'std') return 'auto';
      if (STYLE_VALUES[raw]) return raw;
      return 'auto';
    }

    function isCubMainActive() {
      if (!Lampa.Activity || !Lampa.Activity.active) return false;
      var act = Lampa.Activity.active();
      if (!act || act.component !== 'main') return false;
      var src = act.source || Lampa.Storage.field('source');
      return src === 'cub';
    }

    function refreshCubMainIfNeeded(force) {
      if ((force || _dirty) && isCubMainActive()) {
        _dirty = false;
        setTimeout(function () {
          if (isCubMainActive()) {
            Lampa.Activity.replace();
          }
        }, 50);
      }
    }

    function migrateLegacyStyles() {
      var allStyled = MAIN_SECTIONS.concat(EXTRA_SECTIONS).concat(PERSONAL_SECTIONS).concat(SYSTEM_WIDGETS);
      for (var i = 0; i < allStyled.length; i++) {
        var paramName = 'cub_dash_style_' + allStyled[i].key;
        if (Lampa.Storage.value(paramName) === 'std') {
          Lampa.Storage.set(paramName, 'auto', true);
        }
      }
    }

    // Безопасное неразрушающее клонирование ответа и карточек перед применением стиля или лимита
    function clonePayloadForRender(json, maxCards) {
      var copy = {};
      for (var k in json) {
        if (Object.prototype.hasOwnProperty.call(json, k)) {
          copy[k] = json[k];
        }
      }

      var srcParams = json.params || {};
      copy.params = {};
      for (var pk in srcParams) {
        if (Object.prototype.hasOwnProperty.call(srcParams, pk)) {
          copy.params[pk] = srcParams[pk];
        }
      }
      if (srcParams.style) {
        copy.params.style = { name: srcParams.style.name };
      }
      if (srcParams.items) {
        copy.params.items = {};
        for (var ik in srcParams.items) {
          if (Object.prototype.hasOwnProperty.call(srcParams.items, ik)) {
            copy.params.items[ik] = srcParams.items[ik];
          }
        }
      }

      if (Array.isArray(json.results)) {
        var list = maxCards > 0 && json.results.length > maxCards
          ? json.results.slice(0, maxCards)
          : json.results.slice();

        copy.results = list.map(function (card) {
          if (!card || typeof card !== 'object') return card;
          var cardCopy = {};
          for (var ck in card) {
            if (Object.prototype.hasOwnProperty.call(card, ck)) {
              cardCopy[ck] = card[ck];
            }
          }
          if (card.params) {
            cardCopy.params = {};
            for (var cpk in card.params) {
              if (Object.prototype.hasOwnProperty.call(card.params, cpk)) {
                cardCopy.params[cpk] = card.params[cpk];
              }
            }
            if (card.params.style) {
              cardCopy.params.style = { name: card.params.style.name };
            }
          }
          return cardCopy;
        });
      }

      return copy;
    }

    function applyCardStyle(json, style) {
      if (!json || !Array.isArray(json.results) || !json.results.length) return json;
      if (!style || style === 'auto') return json;

      // Не трогаем спец-карточки с кастомным конструктором (Episode в расписании, телеканалы и т.п.)
      var first = json.results[0];
      if (first && first.params && typeof first.params.createInstance === 'function') {
        return json;
      }

      if (!json.params) json.params = {};
      if (!json.params.style) json.params.style = {};
      if (!json.params.items) json.params.items = {};

      if (style === 'wide') {
        json.params.style.name = 'wide';
        json.params.items.view = 3;

        json.results.forEach(function (card) {
          if (!card || typeof card !== 'object') return;
          if (!card.params) card.params = {};
          card.params.style = { name: 'wide' };
          if (!card.backdrop_path && !card.cover && (card.poster || card.img)) {
            card.cover = card.poster || card.img;
          }
        });
      } else if (style === 'collection') {
        json.params.style.name = 'collection';
        json.params.items.view = 4;

        json.results.forEach(function (card) {
          if (!card || typeof card !== 'object') return;
          if (!card.params) card.params = {};
          card.params.style = { name: 'collection' };
        });
      } else if (style === 'vert') {
        json.params.style = { name: 'default' };
        json.params.items.view = 6;

        json.results.forEach(function (card) {
          if (!card || typeof card !== 'object') return;
          if (!card.params) card.params = {};
          card.params.style = { name: 'default' };
        });
      }

      return json;
    }

    var MODS_TV_ROW_REGEX = /(mods'?s?[\s\-_]*tv|tv[\s\-_]*modss|эфирное\s*tv)/i;

    function isModsTvPayload(json) {
      if (!json || typeof json !== 'object') return false;
      if (json.line_type === 'iptv') return true;
      var title = String(json.title || '');
      if (title && MODS_TV_ROW_REGEX.test(title)) return true;

      if (Array.isArray(json.results) && json.results.length) {
        var first = json.results[0];
        if (first && typeof first === 'object') {
          if (first.params && typeof first.params.createInstance === 'function') {
            try {
              var fnStr = Function.prototype.toString.call(first.params.createInstance);
              if (/Channel|iptv|modss/i.test(fnStr)) return true;
            } catch (e) {}
          }
          // Объекты телеканалов IPTV / Modss-TV (имеют stream/url телеканала и group/epg без TMDB movie полей)
          if ((first.group || first.epg || first.tvg_id || first.channel_id) && !first.original_title && !first.original_name) {
            return true;
          }
        }
      }
      return false;
    }

    // Определение типа генератора ДО сетевого запроса (экономия трафика и ускорение загрузки)
    function detectGeneratorKey(fn) {
      if (!fn) return null;
      if (fn._cub_section) return fn._cub_section;

      var src = '';
      try {
        src = Function.prototype.toString.call(fn);
      } catch (e) {
        return null;
      }

      // Полка «Продолжить просмотр Mods TV» (проверяем ДО общего title_continue!)
      if (
        /iptv_play_history|iptv_modss|channel_main_board|iptv_view_in_main|new\s+Channel\b/i.test(src) ||
        MODS_TV_ROW_REGEX.test(src)
      ) {
        return 'sys_mods_tv_continue';
      }

      // Системные виджеты ContentRows
      if (src.indexOf('title_upcoming_episodes') !== -1) return 'sys_timetable_lately';
      if (src.indexOf('title_recent_episodes') !== -1) return 'sys_timetable_recently';
      if (src.indexOf('title_continue') !== -1) return 'sys_continue_watch';
      if (src.indexOf('title_recomend_watch') !== -1) return 'sys_recomend_watch';

      // Фиксированные и динамические ленты CUB
      if (src.indexOf('uhd=true') !== -1) return 'uhd';
      if (src.indexOf('sort=now_playing') !== -1) return 'now_playing';
      if (src.indexOf('top/fire/movie') !== -1) return 'top/fire/movie';
      if (src.indexOf('top/hundred/movie') !== -1) return 'top/hundred/movie';
      if (src.indexOf('top/hundred/tv') !== -1) return 'top/hundred/tv';
      if (src.indexOf("trailers('added'") !== -1 || src.indexOf('trailers("added"') !== -1) return 'added';
      if (src.indexOf('genre=') !== -1) return 'genres';
      if (src.indexOf('collections/') !== -1) return 'collections/list';
      if (src.indexOf('only_credits') !== -1) return 'persons';
      if (src.indexOf('sort=latest') !== -1 && src.indexOf('uhd=true') === -1) return 'latest';

      return null;
    }

    // Дополнительное определение по готовому JSON (резервный контур)
    function detectResponseKey(json) {
      if (!json) return null;
      if (isModsTvPayload(json)) return 'sys_mods_tv_continue';

      var urlInfo = String(json.url || '');

      if (urlInfo.indexOf('uhd=true') !== -1) return 'uhd';
      if (urlInfo.indexOf('now_playing') !== -1) return 'now_playing';
      if (urlInfo.indexOf('top/fire/movie') !== -1) return 'top/fire/movie';
      if (urlInfo.indexOf('top/hundred/movie') !== -1) return 'top/hundred/movie';
      if (urlInfo.indexOf('top/hundred/tv') !== -1) return 'top/hundred/tv';
      if (urlInfo.indexOf('genre=') !== -1 || urlInfo.indexOf('with_genres') !== -1) return 'genres';
      if (urlInfo.indexOf('collections/') !== -1) return 'collections/list';
      if (urlInfo.indexOf('latest') !== -1) return 'latest';

      if (!urlInfo && json.icon_img && Array.isArray(json.results) && json.results.length) {
        return 'persons';
      }

      return null;
    }

    function isExtraKey(key) {
      return key === 'collections/list' || key === 'persons' || key === 'genres';
    }

    function isSectionShown(key) {
      if (!key) return true;
      return getBool('cub_dash_show_' + key, true);
    }

    function createPersonalRow(section) {
      var type = section.key;
      var fn = function (call) {
        var all = Lampa.Favorite && Lampa.Favorite.get ? Lampa.Favorite.get({ type: type }) : [];
        if (!Array.isArray(all) || !all.length) return call();

        var limit = parseInt(Lampa.Storage.get('cub_dash_inject_limit', '20'), 10) || 20;
        var sortMode = Lampa.Storage.get('cub_dash_inject_sort', 'default');

        var working = all.slice();
        if (sortMode === 'shuffle' && Lampa.Arrays && Lampa.Arrays.shuffle) {
          working = Lampa.Arrays.shuffle(working);
        }

        var totalPages = Math.ceil(working.length / limit);
        var sliced = working.slice(0, limit);
        var rowTitle = (section.langKey && Lampa.Lang ? Lampa.Lang.translate(section.langKey) : '') || section.title;
        if (rowTitle === section.langKey) rowTitle = section.title;

        var payload = {
          title: rowTitle,
          results: sliced,
          total_pages: totalPages,
          page: 1,
          params: {
            emit: {
              onlyMore: function () {
                if (type === 'history' && Lampa.Favorite && Lampa.Favorite.historyActivity) {
                  var histAct = Lampa.Favorite.historyActivity();
                  histAct.page = 1;
                  Lampa.Activity.push(histAct);
                } else {
                  Lampa.Activity.push({
                    url: '',
                    title: rowTitle,
                    component: 'favorite',
                    type: type,
                    page: 1
                  });
                }
              }
            }
          }
        };

        var cloned = clonePayloadForRender(payload, limit);
        var style = getStyle(type);
        applyCardStyle(cloned, style);

        call(cloned);
      };

      fn._cub_wrapped = true;
      fn._cub_personal = true;
      return fn;
    }

    function wrapCubMainGenerator(originalFunc, partsRef) {
      var preKey = detectGeneratorKey(originalFunc);

      var wrapper = function (call) {
        // 1. Отсекаем выключенные ленты ДО выполнения сетевого запроса
        if (preKey && !isSectionShown(preKey)) {
          return call();
        }

        // 2. Лимит количества динамических подборок в нижней части главной CUB
        var extraLimit = parseInt(Lampa.Storage.get('cub_dash_extra_limit', '0'), 10) || 0;
        if (extraLimit > 0 && preKey && isExtraKey(preKey)) {
          if ((partsRef._cub_extra_rendered || 0) >= extraLimit) {
            return call();
          }
        }

        originalFunc(function (json) {
          if (!json || !Array.isArray(json.results) || !json.results.length) {
            return call(json);
          }

          var sectionKey = preKey || detectResponseKey(json);
          if (sectionKey && !isSectionShown(sectionKey)) {
            return call();
          }

          if (extraLimit > 0 && sectionKey && isExtraKey(sectionKey)) {
            if ((partsRef._cub_extra_rendered || 0) >= extraLimit) {
              return call();
            }
            partsRef._cub_extra_rendered = (partsRef._cub_extra_rendered || 0) + 1;
          }

          var cardsLimit = parseInt(Lampa.Storage.get('cub_dash_cards_limit', '0'), 10) || 0;
          var style = sectionKey ? getStyle(sectionKey) : 'auto';

          // Клонируем только если нужно применить лимит карточек или кастомный стиль
          if ((cardsLimit > 0 && json.results.length > cardsLimit) || (style && style !== 'auto')) {
            var safeCopy = clonePayloadForRender(json, cardsLimit);
            applyCardStyle(safeCopy, style);
            return call(safeCopy);
          }

          call(json);
        });
      };

      wrapper._cub_wrapped = true;
      wrapper._cub_section = preKey;
      return wrapper;
    }

    // Помощники регистрации настроек (вызываются строго ОДИН раз при старте!)
    function addTitle(id, text) {
      Lampa.SettingsApi.addParam({
        component: COMPONENT_NAME,
        param: {
          name: 'cub_dash_hdr_' + id,
          type: 'title'
        },
        field: {
          name: text
        }
      });
    }

    function addSelect(name, values, defVal, title, descr) {
      registerDefault(name, defVal);
      Lampa.SettingsApi.addParam({
        component: COMPONENT_NAME,
        param: {
          name: name,
          type: 'select',
          values: values,
          'default': defVal
        },
        field: {
          name: title,
          description: descr
        },
        onChange: function () {
          markDirty();
        }
      });
    }

    function addSectionControls(item, hasStyleSelector, compactLabel) {
      var showName = 'cub_dash_show_' + item.key;
      var styleName = 'cub_dash_style_' + item.key;

      registerDefault(showName, item.defaultShow);

      if (!compactLabel && hasStyleSelector) {
        addTitle('sec_' + item.key, item.title);
      }

      Lampa.SettingsApi.addParam({
        component: COMPONENT_NAME,
        param: {
          name: showName,
          type: 'trigger',
          'default': item.defaultShow
        },
        field: {
          name: compactLabel || !hasStyleSelector ? item.title : 'Отображать ленту'
        },
        onRender: function (el) {
          if (hasStyleSelector) {
            el.attr('data-children', showName);
          }
        },
        onChange: function () {
          markDirty();
          if (hasStyleSelector && Lampa.Settings && Lampa.Settings.update) {
            Lampa.Settings.update();
          }
        }
      });

      if (hasStyleSelector) {
        registerDefault(styleName, 'auto');
        Lampa.SettingsApi.addParam({
          component: COMPONENT_NAME,
          param: {
            name: styleName,
            type: 'select',
            values: STYLE_VALUES,
            'default': 'auto'
          },
          field: {
            name: compactLabel ? ('Стиль карточек: ' + item.title) : 'Стиль карточек'
          },
          onRender: function (el) {
            el.attr('data-parent', showName);
            if (!getBool(showName, item.defaultShow)) {
              el.addClass('hide');
            }
          },
          onChange: function () {
            markDirty();
          }
        });
      }
    }

    function registerSettingsOnce() {
      Lampa.SettingsApi.removeParams(COMPONENT_NAME);

      Lampa.SettingsApi.addComponent({
        component: COMPONENT_NAME,
        after: 'content_rows',
        name: 'Главная - CUB',
        icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" fill="white"/></svg>'
      });

      // 1. Общие параметры
      addTitle('general', 'Общие параметры главной CUB');
      addSelect(
        'cub_dash_cards_limit',
        {
          '0': 'По умолчанию (все карточки)',
          '10': '10 карточек в ленте',
          '15': '15 карточек в ленте',
          '20': '20 карточек в ленте'
        },
        '0',
        'Количество карточек в лентах CUB',
        'Ограничивает длину горизонтальных рядов для ускорения работы на ТВ'
      );
      addSelect(
        'cub_dash_extra_limit',
        {
          '0': 'Без ограничений (все подборки)',
          '5': 'До 5 подборок',
          '10': 'До 10 подборок',
          '15': 'До 15 подборок',
          '25': 'До 25 подборок'
        },
        '0',
        'Лимит нижних подборок (жанры, коллекции, актёры)',
        'Ограничивает количество динамических рядов внизу главной страницы'
      );

      // 2. Персональные списки пользователя
      addTitle('personal', 'Персональные списки на главной');
      addSelect(
        'cub_dash_inject_pos',
        {
          'top': 'В самом верху главной',
          'after_widgets': 'После системных виджетов («Продолжить просмотр»)',
          'after_main': 'После основных лент CUB'
        },
        'top',
        'Расположение персональных списков'
      );
      addSelect(
        'cub_dash_inject_limit',
        {
          '10': '10 карточек',
          '20': '20 карточек',
          '30': '30 карточек',
          '50': '50 карточек'
        },
        '20',
        'Лимит карточек в персональном списке'
      );
      addSelect(
        'cub_dash_inject_sort',
        {
          'default': 'Сначала новые (по дате добавления)',
          'shuffle': 'Случайный порядок (перемешать)'
        },
        'default',
        'Порядок карточек в персональных списках'
      );

      for (var p = 0; p < PERSONAL_SECTIONS.length; p++) {
        addSectionControls(PERSONAL_SECTIONS[p], true, true);
      }

      // 3. Системные виджеты Lampa (только на главной CUB)
      addTitle('widgets', 'Системные виджеты Lampa (на главной CUB)');
      for (var w = 0; w < SYSTEM_WIDGETS.length; w++) {
        addSectionControls(SYSTEM_WIDGETS[w], SYSTEM_WIDGETS[w].hasStyle, true);
      }

      // 4. Основные ленты CUB
      for (var m = 0; m < MAIN_SECTIONS.length; m++) {
        addSectionControls(MAIN_SECTIONS[m], true, false);
      }

      // 5. Тематические и динамические подборки CUB
      addTitle('extra', 'Тематические и динамические подборки CUB');
      for (var e = 0; e < EXTRA_SECTIONS.length; e++) {
        addSectionControls(EXTRA_SECTIONS[e], true, true);
      }

      // 6. Управление
      addTitle('actions', 'Управление');
      Lampa.SettingsApi.addParam({
        component: COMPONENT_NAME,
        param: {
          name: 'cub_dash_apply_btn',
          type: 'button'
        },
        field: {
          name: 'Применить и обновить главную сейчас',
          description: 'Перерисовать главный экран CUB с новыми параметрами'
        },
        onChange: function () {
          _dirty = true;
          Lampa.Controller.toggle('content');
          refreshCubMainIfNeeded(true);
        }
      });

      Lampa.SettingsApi.addParam({
        component: COMPONENT_NAME,
        param: {
          name: 'cub_dash_reset_btn',
          type: 'button'
        },
        field: {
          name: 'Сбросить настройки «Главная - CUB»',
          description: 'Вернуть видимость, стили и лимиты всех разделов к значениям по умолчанию'
        },
        onChange: function () {
          var prevController = Lampa.Controller.enabled().name;
          Lampa.Select.show({
            title: 'Сбросить настройки «Главная - CUB»?',
            items: [
              { title: 'Да, сбросить по умолчанию', confirm: true },
              { title: 'Отмена' }
            ],
            onSelect: function (item) {
              if (item.confirm) {
                for (var key in _allParamDefaults) {
                  if (Object.prototype.hasOwnProperty.call(_allParamDefaults, key)) {
                    Lampa.Storage.set(key, _allParamDefaults[key], true);
                  }
                }
                _dirty = true;
                Lampa.Noty.show('Настройки «Главная - CUB» сброшены по умолчанию');
              }
              Lampa.Controller.toggle(prevController);
              if (item.confirm && Lampa.Settings && Lampa.Settings.update) {
                Lampa.Settings.update();
              }
            },
            onBack: function () {
              Lampa.Controller.toggle(prevController);
            }
          });
        }
      });
    }

    function patchCubMainPipeline() {
      // 1. Точечная обёртка вокруг Lampa.Api.sources.cub.main (не затрагивает TMDB и категории!)
      if (Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.cub && Lampa.Api.sources.cub.main) {
        var origCubMain = Lampa.Api.sources.cub.main;
        Lampa.Api.sources.cub.main = function () {
          _buildingCubMain = true;
          try {
            return origCubMain.apply(this, arguments);
          } finally {
            _buildingCubMain = false;
          }
        };
      }

      // 2. Вставка персональных списков и маркировка массива parts_data главной CUB
      if (Lampa.ContentRows && Lampa.ContentRows.call) {
        var origContentRowsCall = Lampa.ContentRows.call;
        Lampa.ContentRows.call = function (screen, params, calls) {
          var isCubMain = _buildingCubMain || (screen === 'main' && ((params && params.source === 'cub') || (!params || !params.source) && Lampa.Storage.field('source') === 'cub'));

          if (!isCubMain || screen !== 'main' || !Array.isArray(calls)) {
            return origContentRowsCall.apply(this, arguments);
          }

          calls._is_cub_main = true;
          calls._cub_extra_rendered = 0;

          var personalRows = [];
          for (var i = 0; i < PERSONAL_SECTIONS.length; i++) {
            var sec = PERSONAL_SECTIONS[i];
            if (getBool('cub_dash_show_' + sec.key, sec.defaultShow)) {
              personalRows.push(createPersonalRow(sec));
            }
          }

          var beforeLen = calls.length;
          var res = origContentRowsCall.apply(this, arguments);
          var addedWidgetsCount = Math.max(0, calls.length - beforeLen);

          if (personalRows.length) {
            var pos = Lampa.Storage.get('cub_dash_inject_pos', 'top');
            if (pos === 'after_main') {
              for (var a = 0; a < personalRows.length; a++) {
                calls.push(personalRows[a]);
              }
            } else if (pos === 'after_widgets') {
              var insertAt = Math.min(calls.length, 1 + addedWidgetsCount);
              for (var w = 0; w < personalRows.length; w++) {
                calls.splice(insertAt + w, 0, personalRows[w]);
              }
            } else {
              // 'top' — в самом верху главной страницы
              for (var t = personalRows.length - 1; t >= 0; t--) {
                calls.unshift(personalRows[t]);
              }
            }
          }

          return res;
        };
      }

      // 3. Отключение сетевых запросов подборок актёров на главной CUB, если раздел выключен
      if (Lampa.Api && Lampa.Api.partPersons) {
        var origPartPersons = Lampa.Api.partPersons;
        Lampa.Api.partPersons = function (parts) {
          if ((_buildingCubMain || (parts && parts._is_cub_main)) && !isSectionShown('persons')) {
            var noop = function (call) {
              call();
            };
            noop._cub_wrapped = true;
            return noop;
          }
          var gen = origPartPersons.apply(this, arguments);
          if (_buildingCubMain || (parts && parts._is_cub_main)) {
            var wrappedPersonsInit = function (call) {
              if (!isSectionShown('persons')) return call();
              return gen(call);
            };
            wrappedPersonsInit._cub_wrapped = true;
            return wrappedPersonsInit;
          }
          return gen;
        };
      }

      // 4. Обёртка генераторов и готовых объектов-рядов ТОЛЬКО для массива parts главной CUB
      if (Lampa.Api && Lampa.Api.partNext) {
        var origPartNext = Lampa.Api.partNext;
        Lampa.Api.partNext = function (parts, limit, onLoaded, onEmpty) {
          if (parts && parts._is_cub_main && Array.isArray(parts)) {
            for (var i = parts.length - 1; i >= 0; i--) {
              var entry = parts[i];
              if (typeof entry === 'function' && !entry._cub_wrapped) {
                parts[i] = wrapCubMainGenerator(entry, parts);
              } else if (entry && typeof entry === 'object' && !entry._cub_checked) {
                entry._cub_checked = true;
                var objKey = detectResponseKey(entry);
                if (objKey && !isSectionShown(objKey)) {
                  parts.splice(i, 1);
                }
              }
            }
          }
          return origPartNext.apply(this, arguments);
        };
      }

      // 5. Резервный DOM-контур на случай прямой вставки полки «Продолжить просмотр Mods TV» плагином мимо ContentRows
      function syncModsTvDomVisibility() {
        if (!isCubMainActive()) return;
        var showModsTv = isSectionShown('sys_mods_tv_continue');
        var act = Lampa.Activity.active();
        var root = act && act.activity && act.activity.render ? act.activity.render(true) : null;
        if (!root || !root.querySelectorAll) return;

        var lines = root.querySelectorAll('.items-line');
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i];
          var titleEl = line.querySelector('.items-line__title');
          var titleTxt = titleEl ? (titleEl.textContent || '').trim() : '';
          var hasChannelCard = Boolean(line.querySelector('.iptv-channel--main, .iptv-channel'));
          if (hasChannelCard || (titleTxt && MODS_TV_ROW_REGEX.test(titleTxt))) {
            if (!showModsTv) {
              line.style.display = 'none';
              line.classList.add('hide');
              line.setAttribute('data-cub-dash-hidden', '1');
            } else if (line.getAttribute('data-cub-dash-hidden') === '1') {
              line.style.display = '';
              line.classList.remove('hide');
              line.removeAttribute('data-cub-dash-hidden');
            }
          }
        }
      }

      if (typeof MutationObserver !== 'undefined' && document.body) {
        var domScheduled = false;
        var obs = new MutationObserver(function () {
          if (!isCubMainActive() || isSectionShown('sys_mods_tv_continue') || domScheduled) return;
          domScheduled = true;
          setTimeout(function () {
            domScheduled = false;
            syncModsTvDomVisibility();
          }, 20);
        });
        obs.observe(document.body, { childList: true, subtree: true });
      }
      Lampa.Listener.follow('activity', function (e) {
        if (e && e.type === 'start') {
          setTimeout(syncModsTvDomVisibility, 80);
        }
      });
    }

    this.init = function () {
      if (window.cub_dashboard_plugin) return;
      window.cub_dashboard_plugin = true;

      if (window.Lampa && Lampa.Manifest) {
        Lampa.Manifest.plugins = {
          type: 'other',
          version: '2.1.0',
          name: 'CUB Dashboard',
          description: 'Полная настройка разделов, виджетов, персональных списков и стилей карточек главной страницы CUB',
          component: COMPONENT_NAME
        };
      }

      migrateLegacyStyles();
      registerSettingsOnce();
      patchCubMainPipeline();

      if (Lampa.Settings && Lampa.Settings.listener) {
        Lampa.Settings.listener.follow('close', function () {
          refreshCubMainIfNeeded(false);
        });
      }
    };
  }

  function start() {
    if (!window.cub_dashboard_plugin && window.Lampa && Lampa.SettingsApi && Lampa.Api) {
      new CUBDashboard().init();
      return true;
    }
    return false;
  }

  if (!start() && window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();
