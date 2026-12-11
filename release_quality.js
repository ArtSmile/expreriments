(function () {
  'use strict';

  var PLUGIN_ID = 'release_quality';
  var PLUGIN_VERSION = '1.0.0';
  var STYLE_ID = 'release-quality-filter-styles';
  var PAGE_SIZE = 20;
  var MAX_API_PAGES = 30;
  var CACHE_TTL_MS = 10 * 60 * 1000;

  var QUALITY_FILTERS = [
    { id: '4k', title: '4K', storageKey: 'rq_filter_4k' },
    { id: 'bdrip', title: 'BDRip', storageKey: 'rq_filter_bdrip' },
    { id: 'webdl', title: 'WEBDL', storageKey: 'rq_filter_webdl' },
    { id: 'ts', title: 'TS', storageKey: 'rq_filter_ts' }
  ];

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

  // Сессионный кэш сырых страниц Lampa.Api.relise для мгновенного переключения чекбоксов без повторных запросов
  var feedCache = {
    ts: 0,
    totalPages: 1,
    highestLoaded: 0,
    pages: {},
    inFlight: {}
  };

  function resetFeedCacheIfExpired() {
    var now = Date.now();
    if (!feedCache.ts || now - feedCache.ts > CACHE_TTL_MS) {
      feedCache.ts = now;
      feedCache.totalPages = 1;
      feedCache.highestLoaded = 0;
      feedCache.pages = {};
      feedCache.inFlight = {};
    }
  }

  function injectStyles() {
    injectChipStyles();
    if (document.getElementById(STYLE_ID)) return;

    var css = [
      // Раскладку флексом даёт общий .fchips, здесь только отступы панели
      '.rq-toolbar{padding:0.4em 1.5em 1.25em 1.5em;}',
      '.rq-status{width:100%;text-align:center;padding:4em 1.5em;opacity:0.78;}',
      '.rq-status__title{font-size:1.45em;margin-bottom:0.4em;}',
      '.rq-status__sub{font-size:1.05em;opacity:0.72;}'
    ].join('\n');

    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }

  function isFilterEnabled(storageKey) {
    var val = Lampa.Storage.get(storageKey, true);
    return !(val === false || val === 'false' || val === 0 || val === '0');
  }

  function getFilterState() {
    var state = { anyActive: false, allActive: true };
    for (var i = 0; i < QUALITY_FILTERS.length; i++) {
      var on = isFilterEnabled(QUALITY_FILTERS[i].storageKey);
      state[QUALITY_FILTERS[i].id] = on;
      if (on) state.anyActive = true;
      else state.allActive = false;
    }
    return state;
  }

  function classifyCardQuality(card) {
    var raw = String((card && (card.release_quality || card.quality)) || '')
      .trim()
      .toLowerCase()
      .replace(/[\s\-_.]/g, '');

    if (!raw) return '';

    if (
      raw === '4k' ||
      raw === '2160p' ||
      raw === '2160' ||
      raw === 'uhd' ||
      raw.indexOf('4k') !== -1 ||
      raw.indexOf('2160') !== -1 ||
      raw.indexOf('uhd') !== -1
    ) {
      return '4k';
    }

    if (
      raw.indexOf('bdrip') !== -1 ||
      raw === 'bd' ||
      raw.indexOf('bluray') !== -1 ||
      raw.indexOf('bdremux') !== -1 ||
      raw.indexOf('remux') !== -1 ||
      raw.indexOf('brrip') !== -1
    ) {
      return 'bdrip';
    }

    if (
      raw === 'ts' ||
      raw === 'tc' ||
      raw === 'hdts' ||
      raw === 'hdtc' ||
      raw === 'scr' ||
      raw === 'dvdscr' ||
      raw.indexOf('telesync') !== -1 ||
      raw.indexOf('telecine') !== -1 ||
      raw.indexOf('cam') !== -1
    ) {
      return 'ts';
    }

    if (
      raw.indexOf('web') !== -1 ||
      raw.indexOf('hdrip') !== -1 ||
      raw.indexOf('dvd') !== -1 ||
      raw.indexOf('hdtv') !== -1 ||
      raw === 'tvrip' ||
      raw === '1080p' ||
      raw === '720p' ||
      raw === 'fhd' ||
      raw === 'hd'
    ) {
      return 'webdl';
    }

    return '';
  }

  function isCardAllowed(card, state) {
    if (!state.anyActive) return false;
    if (state.allActive) return true;

    var bucket = classifyCardQuality(card);
    if (bucket === '4k') return state['4k'];
    if (bucket === 'bdrip') return state.bdrip;
    if (bucket === 'webdl') return state.webdl;
    if (bucket === 'ts') return state.ts;
    return false;
  }

  function fetchRawApiPage(pageNum, onDone, onErr) {
    resetFeedCacheIfExpired();

    if (Array.isArray(feedCache.pages[pageNum])) {
      onDone(feedCache.pages[pageNum]);
      return;
    }

    if (feedCache.inFlight[pageNum]) {
      feedCache.inFlight[pageNum].push({ ok: onDone, err: onErr });
      return;
    }

    feedCache.inFlight[pageNum] = [{ ok: onDone, err: onErr }];

    Lampa.Api.relise(
      { page: pageNum },
      function (data) {
        var results = (data && Array.isArray(data.results)) ? data.results : [];
        var total = Math.min(MAX_API_PAGES, Math.max(1, parseInt(data && data.total_pages, 10) || 1));

        feedCache.pages[pageNum] = results;
        if (total > feedCache.totalPages || pageNum === 1) {
          feedCache.totalPages = total;
        }
        if (pageNum > feedCache.highestLoaded) {
          feedCache.highestLoaded = pageNum;
        }

        var waiters = feedCache.inFlight[pageNum] || [];
        delete feedCache.inFlight[pageNum];
        for (var i = 0; i < waiters.length; i++) {
          if (waiters[i].ok) waiters[i].ok(results);
        }
      },
      function (err) {
        var waiters = feedCache.inFlight[pageNum] || [];
        delete feedCache.inFlight[pageNum];
        for (var i = 0; i < waiters.length; i++) {
          if (waiters[i].err) waiters[i].err(err);
        }
      }
    );
  }

  function collectMatchedFromCache(state) {
    var matched = [];
    var seenIds = {};
    var maxLoaded = feedCache.highestLoaded;

    for (var p = 1; p <= maxLoaded; p++) {
      var list = feedCache.pages[p];
      if (!Array.isArray(list)) continue;
      for (var i = 0; i < list.length; i++) {
        var card = list[i];
        if (!card) continue;
        var uid = card.id ? String(card.id) : (String(card.title || '') + ':' + p + ':' + i);
        if (seenIds[uid]) continue;
        seenIds[uid] = true;
        if (isCardAllowed(card, state)) {
          matched.push(card);
        }
      }
    }

    return matched;
  }

  // 0 — все страницы ленты уже в кэше
  function findNextUncachedApiPage() {
    if (feedCache.highestLoaded === 0) return 1;
    for (var p = 1; p <= feedCache.totalPages; p++) {
      if (!Array.isArray(feedCache.pages[p])) return p;
    }
    return 0;
  }

  function buildSlicePayload(matched, uiPage, state, allCached) {
    var start = (uiPage - 1) * PAGE_SIZE;
    var slice = matched.slice(start, start + PAGE_SIZE);
    var totalPages;

    // Сюда не попадаем с выключенными фильтрами: loadFilteredPage отвечает раньше
    if (state.allActive && feedCache.highestLoaded >= 1) {
      totalPages = Math.max(1, feedCache.totalPages);
    } else if (allCached) {
      totalPages = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
    } else {
      // Не все страницы ленты загружены, значит дальше ещё может быть что-то
      totalPages = Math.max(uiPage + 1, Math.ceil(matched.length / PAGE_SIZE));
    }

    return {
      results: slice,
      page: uiPage,
      total_pages: totalPages
    };
  }

  // Догружает страницы Lampa.Api.relise до набора нужного количества подходящих карточек.
  // Если данных в кэше уже хватает, onComplete вызывается синхронно.
  function loadFilteredPage(uiPage, onComplete, onError) {
    resetFeedCacheIfExpired();
    var state = getFilterState();

    if (!state.anyActive) {
      onComplete({ results: [], page: 1, total_pages: 1 });
      return;
    }

    var needed = uiPage * PAGE_SIZE;

    function step() {
      var matched = collectMatchedFromCache(state);
      var nextApiPage = findNextUncachedApiPage();
      var allCached = !nextApiPage;

      if ((feedCache.highestLoaded >= 1 && matched.length >= needed) || allCached) {
        onComplete(buildSlicePayload(matched, uiPage, state, allCached));
        return;
      }

      fetchRawApiPage(
        nextApiPage,
        function () {
          step();
        },
        function (err) {
          // Если часть страниц уже загружена, отдаём то, что успели собрать
          if (feedCache.highestLoaded >= 1) {
            var partial = collectMatchedFromCache(state);
            onComplete(buildSlicePayload(partial, uiPage, state, true));
          } else if (onError) {
            onError(err);
          }
        }
      );
    }

    step();
  }

  // Стили панели внедряет initPlugin до регистрации компонента
  function buildQualityFilterBar(onToggle) {
    var html = '<div class="rq-toolbar fchips">';
    for (var i = 0; i < QUALITY_FILTERS.length; i++) {
      html += chipToggleHtml('data-rq="' + QUALITY_FILTERS[i].id + '"', QUALITY_FILTERS[i].title);
    }
    html += '</div>';

    var bar = $(html);

    QUALITY_FILTERS.forEach(function (flt) {
      var chip = bar.find('[data-rq="' + flt.id + '"]');
      chip.toggleClass('fchip--active', isFilterEnabled(flt.storageKey));
      // Переключение меняет только свой чип, остальные не трогаем
      chip.on('hover:enter', function () {
        var nextVal = !isFilterEnabled(flt.storageKey);
        Lampa.Storage.set(flt.storageKey, nextVal, true);
        chip.toggleClass('fchip--active', nextVal);
        onToggle(this);
      });
    });

    return {
      el: bar
    };
  }

  function renderStatusMessage(targetJq, title, subtitle) {
    targetJq.empty().append(
      '<div class="rq-status">' +
        '<div class="rq-status__title">' + title + '</div>' +
        (subtitle ? '<div class="rq-status__sub">' + subtitle + '</div>' : '') +
      '</div>'
    );
  }

  // Пустая выдача: либо все фильтры выключены, либо под них ничего не нашлось
  function renderEmptyFilterMessage(targetJq) {
    if (!getFilterState().anyActive) {
      renderStatusMessage(
        targetJq,
        'Все фильтры качества выключены',
        'Включите хотя бы один чекбокс (4K / BDRip / WEBDL / TS) сверху'
      );
    } else {
      renderStatusMessage(
        targetJq,
        'Релизов выбранного качества пока нет',
        'Попробуйте отметить дополнительные форматы качества сверху'
      );
    }
  }

  function openFullCard(data) {
    if (!data) return;
    if (Lampa.Router && typeof Lampa.Router.call === 'function') {
      Lampa.Router.call('full', data);
    } else {
      Lampa.Activity.push({
        url: data.url,
        component: 'full',
        id: data.id,
        method: data.name ? 'tv' : 'movie',
        card: data,
        source: data.source || 'cub'
      });
    }
  }

  function createFilteredReleasesComponent(object) {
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

      function resetGridContainers() {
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

      function applySliceToGrid(data, keepChipEl) {
        if (!comp || comp.destroyed) return;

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
          renderEmptyFilterMessage(bodyJq);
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

      function handleFilterToggle(clickedChip) {
        if (!comp || comp.destroyed) return;
        var seq = ++requestSeq;

        resetGridContainers();

        // Если хватает кэша, loadFilteredPage ответит синхронно и лоадер не понадобится
        var answered = false;

        loadFilteredPage(
          1,
          function (data) {
            answered = true;
            if (seq !== requestSeq || comp.destroyed) return;
            resetGridContainers();
            applySliceToGrid(data, clickedChip);
          },
          function () {
            answered = true;
            if (seq !== requestSeq || comp.destroyed) return;
            renderStatusMessage($(comp.body), 'Не удалось загрузить релизы', 'Проверьте подключение к сети');
          }
        );

        if (answered) return;

        renderStatusMessage($(comp.body), 'Загрузка релизов...', '');
        lastFocusedChip = clickedChip;
        inFilterBar = true;
        if (Lampa.Controller.enabled().name === 'content') {
          focusFilterBar(lastFocusedChip);
        }
      }

      comp.use({
        onCreate: function () {
          var _this = this;
          var startPage = Math.max(1, parseInt(object.page, 10) || 1);
          object.page = startPage;
          var seq = ++requestSeq;

          filterBarObj = buildQualityFilterBar(handleFilterToggle);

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

          loadFilteredPage(
            startPage,
            function (data) {
              if (seq !== requestSeq || _this.destroyed) return;
              isReady = true;

              if (data && data.results && data.results.length > 0) {
                inFilterBar = false;
                _this.build(data);
              } else {
                renderEmptyFilterMessage($(_this.body));
                inFilterBar = true;
                _this.total_pages = 1;
                _this.activity.loader(false);
                _this.activity.toggle();
              }
            },
            function () {
              if (seq !== requestSeq || _this.destroyed) return;
              isReady = true;
              filterBarObj.el.addClass('hide');
              _this.empty();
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

          loadFilteredPage(
            nextPage,
            function (data) {
              if (seq !== requestSeq || _this.destroyed) {
                reject.call(_this);
                return;
              }
              if (data && data.results && data.results.length > 0) {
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
            onEnter: function () {
              openFullCard(data);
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

    // Фолбэк для старых версий Lampa (до Lampa 3.x Maker API)
    var legacy = new Lampa.InteractionCategory(object);
    legacy.create = function () {
      var _this = this;
      var barObj = buildQualityFilterBar(function () {
        Lampa.Activity.replace();
      });
      this.render().find('.category-full').before(barObj.el);

      loadFilteredPage(
        Math.max(1, parseInt(object.page, 10) || 1),
        function (data) {
          if (data && data.results && data.results.length) {
            _this.build(data);
          } else {
            renderStatusMessage(
              _this.render().find('.category-full'),
              getFilterState().anyActive ? 'Релизов выбранного качества пока нет' : 'Все фильтры качества выключены',
              'Измените отметки чекбоксов 4K / BDRip / WEBDL / TS сверху'
            );
            _this.activity.loader(false);
            _this.activity.toggle();
          }
        },
        this.empty.bind(this)
      );
    };
    legacy.nextPageReuest = function (obj, resolve, reject) {
      loadFilteredPage(obj.page, resolve.bind(this), reject.bind(this));
    };
    return legacy;
  }

  function initPlugin() {
    if (window.release_quality_plugin) return;
    window.release_quality_plugin = true;

    if (Lampa.Manifest) {
      Lampa.Manifest.plugins = {
        type: 'other',
        version: PLUGIN_VERSION,
        name: 'Release Quality',
        description: 'Фильтры качества чекбоксами (4K / BDRip / WEBDL / TS) в разделе «Цифровые релизы»',
        component: PLUGIN_ID
      };
    }

    injectStyles();
    Lampa.Component.add('relise', createFilteredReleasesComponent);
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
