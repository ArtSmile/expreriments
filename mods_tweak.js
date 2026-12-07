(function () {
  'use strict';

  var PLUGIN_ID = 'mods_tweak';
  var PLUGIN_VERSION = '1.1.1';

  // Настройки плагина
  var KEY_SYNC_WATCHED = 'mods_tweak_sync_watched';
  var KEY_INJECT_SOURCE = 'mods_tweak_default_source';
  var KEY_AUTOPLAY_EPISODE = 'mods_tweak_autoplay';
  var KEY_RENAME_CARD_BTN = 'mods_tweak_rename_watch_btn';
  var KEY_RENAME_TV_MENU = 'mods_tweak_rename_tv_menu';
  var KEY_KNOWN_VOICES = 'mods_tweak_voices_v1';

  // Словарь читаемых названий балансеров MODS's
  var BALANSER_TITLES = {
    filmix: 'Filmix',
    kinopub: 'KinoPub',
    veoveo: 'VeoVeo',
    videx: 'ViDEX',
    collaps: 'Collaps',
    hdr: "MODS's HDR",
    mango: 'ManGo',
    uaflix: 'UaFlix',
    eneida: 'Eneida',
    uakino: 'UAKino',
    fxpro: 'FXpro',
    flixsod: 'FlixSOD',
    alloha: 'Alloha',
    hdrezka: 'HDRezka',
    rezka: 'HDRezka',
    aniliberty: 'AniLiberty',
    dreamerscast: 'Dreamerscast',
    kodik: 'Kodik',
    kinotochka: 'KinoTochka',
    hdvb: 'HDVB',
    videodb: 'VideoDB',
    starlight: 'StarLight',
    videocdn: 'VideoCDN',
    videoapi: 'VideoAPI',
    bazon: 'Bazon',
    ashdi: 'Ashdi',
    zetflix: 'Zetflix'
  };

  // Иконка с явным белым fill="#ffffff" (корректно инвертируется в glass--style и в меню)
  var MODS_ICON = '<svg width="31" height="31" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><path fill="#ffffff" d="M17 14.5L21.2 10L4.9 1.2C4.8 1.1 4.6 1.1 4.3 1L17 14.5ZM23 21L28.9 17.8C29.6 17.4 30 16.8 30 16C30 15.2 29.6 14.5 28.9 14.2L23 11L18.3 16L23 21ZM2.4 1.9C2.1 2.2 2 2.6 2 3V29C2 29.4 2.1 29.8 2.4 30.2L15.6 16L2.4 1.9ZM17 17.5L4.3 31C4.5 31 4.7 30.9 4.9 30.8L21.2 22L17 17.5Z"/></svg>';

  // Защита от рекурсии при двусторонней синхронизации Timeline <-> online_view
  var internalSyncGuard = false;

  // Последняя выбранная серия на экране карточки сериала или списка сезонов
  var pendingEpisodeTarget = null;
  var pendingAutoplayTarget = null;

  // Кэш предыдущего снимка online_view для мгновенного определения снятых отметок в MODS's
  var lastOnlineViewSnapshot = null;

  // =========================================================================
  // Вспомогательные утилиты
  // =========================================================================

  function getBoolSetting(key, defaultVal) {
    var val = Lampa.Storage.get(key, defaultVal);
    if (val === true || val === 'true' || val === 1 || val === '1') return true;
    if (val === false || val === 'false' || val === 0 || val === '0') return false;
    return Boolean(defaultVal);
  }

  function isModsAvailable() {
    if (window.plugin_modss || window.loaded_modss || window.__modssBundleOnce) return true;
    if (Lampa.Component && typeof Lampa.Component.get === 'function') {
      try {
        if (Lampa.Component.get('modss_online')) return true;
      } catch (e) {}
    }
    return false;
  }

  function isTvCard(card) {
    if (!card) return false;
    return Boolean(card.original_name || card.name || card.first_air_date || card.number_of_seasons);
  }

  function getCardOriginalNames(card) {
    var names = [];
    if (!card) return names;
    if (card.original_name) names.push(String(card.original_name));
    if (card.original_title && names.indexOf(String(card.original_title)) === -1) {
      names.push(String(card.original_title));
    }
    if (card.name && names.indexOf(String(card.name)) === -1) {
      names.push(String(card.name));
    }
    if (card.title && names.indexOf(String(card.title)) === -1) {
      names.push(String(card.title));
    }
    return names;
  }

  function buildEpisodePrefix(season, episode) {
    var s = parseInt(season, 10);
    var e = parseInt(episode, 10);
    if (isNaN(s) || isNaN(e) || s <= 0 || e <= 0) return '';
    return [s, s > 10 ? ':' : '', e].join('');
  }

  function buildLampaTimelineHash(card, season, episode) {
    var prefix = buildEpisodePrefix(season, episode);
    var orig = card ? (card.original_name || card.original_title || card.name || card.title || '') : '';
    if (!prefix || !orig) return 0;
    return Lampa.Utils.hash(prefix + orig);
  }

  function buildModsBeholdHash(origTitle, season, episode, voiceName) {
    var prefix = buildEpisodePrefix(season, episode);
    if (!prefix || !origTitle) return '';
    var voice = typeof voiceName === 'string' ? voiceName : '';
    return String(Lampa.Utils.hash(prefix + origTitle + voice));
  }

  function getBalanserTitle(code) {
    if (!code) return 'Filmix';
    var clean = String(code).trim();
    if (BALANSER_TITLES[clean]) return BALANSER_TITLES[clean];
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  function getDefaultModsBalanser(card) {
    var lastMap = Lampa.Storage.get('online_last_balanser', {});
    if (card && card.id && lastMap && typeof lastMap === 'object' && lastMap[card.id]) {
      var saved = String(lastMap[card.id]).trim();
      if (saved && saved !== 'undefined') return saved;
    }
    var prio = Lampa.Storage.get('priority_balanser', 'filmix');
    if (prio && prio !== 'undefined') return String(prio).trim();
    return 'filmix';
  }

  // =========================================================================
  // Сбор известных озвучек и данных выбора MODS's для сериала
  // =========================================================================

  function rememberVoiceName(cardId, voiceName) {
    if (!voiceName || typeof voiceName !== 'string') return;
    var trimmed = voiceName;
    var store = Lampa.Storage.get(KEY_KNOWN_VOICES, {});
    if (!store || typeof store !== 'object') store = {};

    var globalList = Array.isArray(store._all) ? store._all : [];
    if (globalList.indexOf(trimmed) === -1) {
      globalList.push(trimmed);
      if (globalList.length > 60) globalList = globalList.slice(-60);
      store._all = globalList;
    }

    if (cardId) {
      var key = String(cardId);
      var cardVoices = Array.isArray(store[key]) ? store[key] : [];
      if (cardVoices.indexOf(trimmed) === -1) {
        cardVoices.push(trimmed);
        if (cardVoices.length > 20) cardVoices = cardVoices.slice(-20);
        store[key] = cardVoices;
      }
    }

    Lampa.Storage.set(KEY_KNOWN_VOICES, store, true);
  }

  function collectCandidateVoicesForCard(card) {
    var voices = [''];
    var addVoice = function (v) {
      if (typeof v === 'string' && voices.indexOf(v) === -1) {
        voices.push(v);
      }
    };

    var known = Lampa.Storage.get(KEY_KNOWN_VOICES, {});
    if (known && typeof known === 'object') {
      if (card && card.id && Array.isArray(known[String(card.id)])) {
        known[String(card.id)].forEach(addVoice);
      }
      if (Array.isArray(known._all)) {
        known._all.forEach(addVoice);
      }
    }

    // Проверяем online_watched_last
    if (card) {
      var watchedLast = Lampa.Storage.get('online_watched_last', {});
      if (watchedLast && typeof watchedLast === 'object') {
        var origNames = getCardOriginalNames(card);
        for (var n = 0; n < origNames.length; n++) {
          var fid = Lampa.Utils.hash(origNames[n]);
          if (watchedLast[fid] && watchedLast[fid].voice_name) {
            addVoice(watchedLast[fid].voice_name);
          }
        }
      }
    }

    // Сканируем все ключи online_choice_<balanser> в localStorage:
    // сначала приоритетно голоса этого сериала, затем остальные известные студии пользователя
    var otherVoices = [];
    try {
      var ls = window.localStorage;
      for (var i = 0; i < ls.length; i++) {
        var k = ls.key(i);
        if (!k || k.indexOf('online_choice_') !== 0) continue;
        var parsed = Lampa.Storage.get(k, null);
        if (!parsed || typeof parsed !== 'object') continue;

        if (card && card.id && parsed[card.id] && parsed[card.id].voice_name) {
          addVoice(parsed[card.id].voice_name);
        }

        for (var cid in parsed) {
          if (Object.prototype.hasOwnProperty.call(parsed, cid) && parsed[cid] && parsed[cid].voice_name) {
            var vn = parsed[cid].voice_name;
            if (typeof vn === 'string' && otherVoices.indexOf(vn) === -1) {
              otherVoices.push(vn);
            }
          }
        }
      }
    } catch (e) {}

    for (var j = 0; j < otherVoices.length; j++) {
      addVoice(otherVoices[j]);
    }

    return voices;
  }

  function buildOnlineViewSet() {
    var arr = Lampa.Storage.get('online_view', []);
    var map = {};
    if (Array.isArray(arr)) {
      for (var i = 0; i < arr.length; i++) {
        map[String(arr[i])] = true;
      }
    }
    return map;
  }

  // =========================================================================
  // Запись и очистка прогресса серии в Lampa.Timeline
  // =========================================================================

  function setLampaEpisodeWatched(card, season, episode, watched) {
    if (!card || !Lampa.Timeline || typeof Lampa.Timeline.update !== 'function') return false;
    var s = parseInt(season, 10);
    var e = parseInt(episode, 10);
    if (isNaN(s) || isNaN(e) || s <= 0 || e <= 0) return false;

    var hash = buildLampaTimelineHash(card, s, e);
    if (!hash) return false;

    var linkMeta = Lampa.Timeline.link ? Lampa.Timeline.link(card, s, e) : null;
    var current = Lampa.Timeline.view(hash, linkMeta);

    if (watched) {
      // Если серия уже имеет ненулевой прогресс в Lampa (например, 47% или 95%), не затираем реальный таймкод!
      if (current && Number(current.percent) > 0) {
        // Но если у старой записи не было привязки card/season/episode — аккуратно допишем её
        if (linkMeta && linkMeta.card && !current.card) {
          internalSyncGuard = true;
          try {
            Lampa.Timeline.update({
              hash: hash,
              percent: current.percent,
              time: current.time || 0,
              duration: current.duration || 0,
              card: linkMeta.card,
              season: s,
              episode: e
            });
          } finally {
            internalSyncGuard = false;
          }
        }
        return false;
      }

      var payload = {
        hash: hash,
        percent: 95,
        time: current && current.duration ? Math.round(current.duration * 0.95) : 0,
        duration: (current && current.duration) || 0
      };
      if (linkMeta && linkMeta.card) {
        payload.card = linkMeta.card;
        payload.season = s;
        payload.episode = e;
      }

      internalSyncGuard = true;
      try {
        Lampa.Timeline.update(payload);
      } finally {
        internalSyncGuard = false;
      }
      return true;
    } else {
      if (!current || !Number(current.percent)) return false;

      var clearPayload = {
        hash: hash,
        percent: 0,
        time: 0,
        duration: 0
      };
      if (linkMeta && linkMeta.card) {
        clearPayload.card = linkMeta.card;
        clearPayload.season = s;
        clearPayload.episode = e;
      }

      internalSyncGuard = true;
      try {
        Lampa.Timeline.update(clearPayload);
      } finally {
        internalSyncGuard = false;
      }
      return true;
    }
  }

  // =========================================================================
  // 1. Синхронизация MODS's -> Lampa (ретроспективная + в реальном времени)
  // =========================================================================

  function isEpisodeMarkedInMods(card, season, episode, viewedMap, voices, origNames) {
    for (var n = 0; n < origNames.length; n++) {
      var orig = origNames[n];
      for (var v = 0; v < voices.length; v++) {
        var h = buildModsBeholdHash(orig, season, episode, voices[v]);
        if (h && viewedMap[h]) return true;
      }
    }
    return false;
  }

  function syncModsHistoryToCardEpisodes(card, episodesList) {
    if (!getBoolSetting(KEY_SYNC_WATCHED, true)) return;
    if (!isTvCard(card)) return;

    var viewedMap = buildOnlineViewSet();
    var origNames = getCardOriginalNames(card);
    if (!origNames.length) return;

    var voices = collectCandidateVoicesForCard(card);

    if (Array.isArray(episodesList) && episodesList.length) {
      for (var i = 0; i < episodesList.length; i++) {
        var ep = episodesList[i];
        if (!ep) continue;
        var s = ep.season_number || ep.snumber || 1;
        var e = ep.episode_number || ep.number;
        if (!e) continue;

        if (isEpisodeMarkedInMods(card, s, e, viewedMap, voices, origNames)) {
          setLampaEpisodeWatched(card, s, e, true);
        }
      }
    }

    // Дополнительно проверим последнюю серию из online_watched_last (на случай редкой динамической озвучки)
    var watchedLast = Lampa.Storage.get('online_watched_last', {});
    if (watchedLast && typeof watchedLast === 'object') {
      for (var j = 0; j < origNames.length; j++) {
        var fid = Lampa.Utils.hash(origNames[j]);
        var rec = watchedLast[fid];
        if (rec && rec.season && rec.episode) {
          if (rec.voice_name) rememberVoiceName(card.id, rec.voice_name);
          var bh = buildModsBeholdHash(origNames[j], rec.season, rec.episode, rec.voice_name || '');
          if (bh && viewedMap[bh]) {
            setLampaEpisodeWatched(card, rec.season, rec.episode, true);
          }
        }
      }
    }
  }

  // Чтение точного состояния серий прямо из DOM открытого компонента modss_online
  function syncActiveModsScreenDom(removedHashesMap) {
    if (!getBoolSetting(KEY_SYNC_WATCHED, true)) return;
    var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
    if (!active || active.component !== 'modss_online' || !active.movie) return;

    var card = active.movie;
    if (!isTvCard(card)) return;

    var container = active.activity && active.activity.render ? active.activity.render() : $(document);
    var rows = container.find('.online_modss');
    if (!rows.length) return;

    rows.each(function () {
      var row = $(this);
      var badgeText = row.find('.online_modss__episode-number-season').text() || '';
      var match = badgeText.match(/S(\d+)\s*:\s*E(\d+)/i);
      if (!match) return;

      var s = parseInt(match[1], 10);
      var e = parseInt(match[2], 10);
      if (!s || !e) return;

      var hasViewedIcon = row.find('.online_modss__viewed').length > 0;
      if (hasViewedIcon) {
        setLampaEpisodeWatched(card, s, e, true);
      } else if (removedHashesMap) {
        // Если только что сняли отметку в MODS's, очищаем её и в Lampa.Timeline
        var origNames = getCardOriginalNames(card);
        var voices = collectCandidateVoicesForCard(card);
        for (var n = 0; n < origNames.length; n++) {
          for (var v = 0; v < voices.length; v++) {
            var h = buildModsBeholdHash(origNames[n], s, e, voices[v]);
            if (h && removedHashesMap[h]) {
              setLampaEpisodeWatched(card, s, e, false);
              return;
            }
          }
        }
      }
    });
  }

  // =========================================================================
  // 2. Обратная синхронизация Lampa -> MODS's (ручная отметка серии на карточке)
  // =========================================================================

  function syncLampaTimelineChangeToMods(hash, road) {
    if (internalSyncGuard) return;
    if (!getBoolSetting(KEY_SYNC_WATCHED, true)) return;
    if (!road || typeof road !== 'object') return;

    var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
    if (!active || (active.component !== 'full' && active.component !== 'episodes')) return;

    var card = active.card || active.movie;
    if (!isTvCard(card)) return;

    var season = parseInt(road.season, 10);
    var episode = parseInt(road.episode, 10);

    // Если в старой записи road нет season/episode, попробуем определить по открытым эпизодам на экране
    if ((isNaN(season) || isNaN(episode)) && active.activity && active.activity.component) {
      var comp = active.activity.component;
      if (Array.isArray(comp.items)) {
        for (var i = 0; i < comp.items.length; i++) {
          var sub = comp.items[i];
          if (sub && sub.data && sub.data.timeline && String(sub.data.timeline.hash) === String(hash)) {
            season = parseInt(sub.data.season_number, 10);
            episode = parseInt(sub.data.episode_number, 10);
            break;
          }
          if (sub && Array.isArray(sub.items)) {
            for (var j = 0; j < sub.items.length; j++) {
              var epItem = sub.items[j];
              if (epItem && epItem.data && epItem.data.timeline && String(epItem.data.timeline.hash) === String(hash)) {
                season = parseInt(epItem.data.season_number, 10);
                episode = parseInt(epItem.data.episode_number, 10);
                break;
              }
            }
          }
        }
      }
    }

    if (isNaN(season) || isNaN(episode) || season <= 0 || episode <= 0) return;

    var viewed = Lampa.Storage.cache('online_view', 5000, []);
    var origNames = getCardOriginalNames(card);
    if (!origNames.length) return;

    var bal = getDefaultModsBalanser(card);
    var choiceData = Lampa.Storage.cache('online_choice_' + bal, 3000, {});
    var cardChoice = (card.id && choiceData[card.id]) ? choiceData[card.id] : null;
    var activeVoice = (cardChoice && cardChoice.voice_name) ? String(cardChoice.voice_name) : '';

    var changed = false;

    if (Number(road.percent) > 0) {
      var primaryOrig = card.original_title || card.original_name || origNames[0];
      var targetHash = Number(buildModsBeholdHash(primaryOrig, season, episode, activeVoice));
      if (targetHash && viewed.indexOf(targetHash) === -1) {
        viewed.push(targetHash);
        changed = true;
      }
      if (cardChoice) {
        if (!cardChoice.episodes_view || typeof cardChoice.episodes_view !== 'object') {
          cardChoice.episodes_view = {};
        }
        cardChoice.episodes_view[season] = episode;
        choiceData[card.id] = cardChoice;
        internalSyncGuard = true;
        try {
          Lampa.Storage.set('online_choice_' + bal, choiceData);
        } finally {
          internalSyncGuard = false;
        }
      }
    } else {
      var voices = collectCandidateVoicesForCard(card);
      for (var n = 0; n < origNames.length; n++) {
        for (var v = 0; v < voices.length; v++) {
          var hNum = Number(buildModsBeholdHash(origNames[n], season, episode, voices[v]));
          var hStr = String(hNum);
          var idxNum = viewed.indexOf(hNum);
          if (idxNum !== -1) {
            viewed.splice(idxNum, 1);
            changed = true;
          }
          var idxStr = viewed.indexOf(hStr);
          if (idxStr !== -1) {
            viewed.splice(idxStr, 1);
            changed = true;
          }
        }
      }
    }

    if (changed) {
      internalSyncGuard = true;
      try {
        Lampa.Storage.set('online_view', viewed);
        lastOnlineViewSnapshot = buildOnlineViewSet();
      } finally {
        internalSyncGuard = false;
      }
    }
  }

  // =========================================================================
  // 3. Автоматический проброс источника по умолчанию MODS's в кнопку «Смотреть» серии
  // =========================================================================

  function bindEpisodeCaptureOnRawData(rawEpisodes, card) {
    if (!Array.isArray(rawEpisodes) || !card) return;

    rawEpisodes.forEach(function (epData) {
      if (!epData || (!epData.episode_number && !epData.season_number)) return;
      if (epData.params && typeof epData.params.onEnter === 'function' && !epData.params.__modsTweakWrapped) {
        var origOnEnter = epData.params.onEnter;
        var wrapped = function (item) {
          pendingEpisodeTarget = {
            cardId: card.id,
            season: parseInt(epData.season_number, 10) || 1,
            episode: parseInt(epData.episode_number, 10) || 1,
            ts: Date.now()
          };
          return origOnEnter.call(this, item);
        };
        wrapped.__modsTweakWrapped = true;
        epData.params.onEnter = wrapped;
      }
    });
  }

  function bindEpisodeCaptureOnItems(items, card) {
    if (!Array.isArray(items) || !card) return;

    items.forEach(function (epInstance) {
      if (!epInstance || !epInstance.data || epInstance.__modsTweakBound) return;
      var epData = epInstance.data;
      if (!epData.episode_number && !epData.season_number) return;

      epInstance.__modsTweakBound = true;
      bindEpisodeCaptureOnRawData([epData], card);

      if ((!epData.params || !epData.params.__modsTweakWrapped) && epInstance.html) {
        $(epInstance.html).on('hover:enter', function () {
          pendingEpisodeTarget = {
            cardId: card.id,
            season: parseInt(epData.season_number, 10) || 1,
            episode: parseInt(epData.episode_number, 10) || 1,
            ts: Date.now()
          };
        });
      }
    });
  }

  function launchModsForCardAndEpisode(card, context) {
    if (!card) return;

    var seasonNum = 0;
    var episodeNum = 0;

    if (
      pendingEpisodeTarget &&
      String(pendingEpisodeTarget.cardId) === String(card.id) &&
      Date.now() - pendingEpisodeTarget.ts < 30000
    ) {
      seasonNum = pendingEpisodeTarget.season || 0;
      episodeNum = pendingEpisodeTarget.episode || 0;
    }
    if (!seasonNum && context && Number.isInteger(context.season)) {
      seasonNum = context.season;
    }

    pendingEpisodeTarget = null;

    var bal = getDefaultModsBalanser(card);
    var balTitle = getBalanserTitle(bal);

    // Фиксируем выбранный/дефолтный балансер для этой карточки, чтобы MODS's сразу открыл его
    if (card.id) {
      var lastMap = Lampa.Storage.cache('online_last_balanser', 3000, {});
      lastMap[card.id] = bal;
      Lampa.Storage.set('online_last_balanser', lastMap);

      // Если известны сезон/серия — выставляем нужный сезон и скролл к выбранной серии в MODS's
      if (seasonNum > 0) {
        var choiceKey = 'online_choice_' + bal;
        var choiceStore = Lampa.Storage.cache(choiceKey, 3000, {});
        var save = choiceStore[card.id] || {};
        Lampa.Arrays.extend(save, {
          season: 0,
          voice: 0,
          voice_name: '',
          voice_id: 0,
          episodes_view: {},
          movie_view: ''
        });

        // В MODS's choice.season — это 0-based индекс сезона (Сезон 1 -> 0, Сезон 2 -> 1)
        save.season = Math.max(0, seasonNum - 1);

        if (episodeNum > 0) {
          if (!save.episodes_view || typeof save.episodes_view !== 'object') {
            save.episodes_view = {};
          }
          save.episodes_view[seasonNum] = episodeNum;

          if (getBoolSetting(KEY_AUTOPLAY_EPISODE, false)) {
            if (Lampa.Storage.field('online_continued')) {
              save.continued = true;
              pendingAutoplayTarget = null;
            } else {
              pendingAutoplayTarget = {
                cardId: card.id,
                season: seasonNum,
                episode: episodeNum,
                ts: Date.now()
              };
            }
          } else {
            pendingAutoplayTarget = null;
          }
        }

        choiceStore[card.id] = save;
        internalSyncGuard = true;
        try {
          Lampa.Storage.set(choiceKey, choiceStore);
        } finally {
          internalSyncGuard = false;
        }
      }
    }

    // Гарантируем заполнение полей title / original_title для сериалов, как того ожидает MODS's
    if (!card.title && card.name) card.title = card.name;
    if (!card.original_title && card.original_name) card.original_title = card.original_name;

    var pushActivity = function () {
      Lampa.Activity.push({
        url: '',
        title: "MODS's — " + balTitle,
        component: 'modss_online',
        search: card.title || card.name || '',
        search_one: card.title || card.name || '',
        search_two: card.original_title || card.original_name || '',
        movie: card,
        page: 1
      });
    };

    // Если у карточки из TMDB ещё не подгружен imdb_id, быстро подтянем его для точного поиска балансера
    if (!card.imdb_id && (card.source === 'tmdb' || !card.source) && Lampa.TMDB && Lampa.TMDB.external_imdb_id) {
      Lampa.Loading.start(function () {
        Lampa.Loading.stop();
        Lampa.Controller.toContent();
      });
      Lampa.TMDB.external_imdb_id(
        {
          type: isTvCard(card) ? 'tv' : 'movie',
          id: card.id
        },
        function (imdbId) {
          Lampa.Loading.stop();
          if (imdbId) card.imdb_id = imdbId;
          pushActivity();
        }
      );
    } else {
      pushActivity();
    }
  }

  function attachModsSourceToStart(startItem, card) {
    if (!startItem || typeof startItem.use !== 'function' || startItem.__modsTweakHooked) return;
    startItem.__modsTweakHooked = true;

    // Вставляем наш перехватчик в позицию 0, чтобы он отрабатывал строго ПЕРЕД Buttons.onWatch
    startItem.use(
      {
        onWatch: function (context) {
          if (!getBoolSetting(KEY_INJECT_SOURCE, true)) return;
          if (!isModsAvailable()) return;

          var html = startItem.html;
          if (!html || !html.find) return;

          var container = html.find('.buttons--container');
          if (!container.length) return;

          container.find('.mods-tweak-source').remove();

          var bal = getDefaultModsBalanser(card);
          var balTitle = getBalanserTitle(bal);

          var seasonNum = 0;
          var episodeNum = 0;
          if (
            pendingEpisodeTarget &&
            card &&
            String(pendingEpisodeTarget.cardId) === String(card.id) &&
            Date.now() - pendingEpisodeTarget.ts < 30000
          ) {
            seasonNum = pendingEpisodeTarget.season || 0;
            episodeNum = pendingEpisodeTarget.episode || 0;
          } else if (context && Number.isInteger(context.season)) {
            seasonNum = context.season;
          }

          var subtitle = seasonNum
            ? (
                'Сезон ' + seasonNum +
                (episodeNum ? ', серия ' + episodeNum : '') +
                ' • Источник MODS\'s по умолчанию'
              )
            : 'Источник MODS\'s по умолчанию';

          var btn = $(
            '<div class="full-start__button selector mods-tweak-source">' +
              MODS_ICON +
              '<span>MODS\'s (' + balTitle + ')</span>' +
            '</div>'
          );
          btn.attr('data-subtitle', subtitle);

          btn.on('hover:enter', function (e, watchCtx) {
            launchModsForCardAndEpisode(card, watchCtx || context || {});
          });

          container.prepend(btn);
        }
      },
      0
    );
  }

  // =========================================================================
  // 4. Переименование кнопки MODS's -> «Смотреть» и «TV-Modss» -> «Эфирное TV»
  // =========================================================================

  var TV_MODSS_REGEX = /^(tv[\s\-–—_]*modss(?:'s)?|modss(?:'s)?[\s\-–—_]*tv)$/i;

  function ensureRenameStyles() {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('mods-tweak-ui-style')) {
      var styleEl = document.createElement('style');
      styleEl.id = 'mods-tweak-ui-style';
      // CSS-фиксация исключает любое мигание «MODS's» <-> «Смотреть» при кликах, возврате назад и фоновых апдейтах MODS's
      styleEl.textContent = [
        'body.mods-tweak--rename-btn .full-start__button.view--modss_online > span{display:none !important}',
        'body.mods-tweak--rename-btn .full-start__button.view--modss_online::after{content:"Смотреть";display:block;margin-left:0.75em;margin-top:-0.2em;white-space:nowrap}'
      ].join('');
      (document.head || document.body || document.documentElement).appendChild(styleEl);
    }
    if (document.body) {
      if (getBoolSetting(KEY_RENAME_CARD_BTN, true)) {
        document.body.classList.add('mods-tweak--rename-btn');
      } else {
        document.body.classList.remove('mods-tweak--rename-btn');
      }
    }
  }

  function applyUiRenames() {
    ensureRenameStyles();

    var renameBtn = getBoolSetting(KEY_RENAME_CARD_BTN, true);
    var renameMenu = getBoolSetting(KEY_RENAME_TV_MENU, true);

    var btns = document.querySelectorAll('.full-start__button.view--modss_online');
    for (var i = 0; i < btns.length; i++) {
      var span = btns[i].querySelector('span');
      if (!span) continue;
      if (renameBtn) {
        if (span.textContent !== 'Смотреть') {
          if (!span.getAttribute('data-mods-orig')) {
            span.setAttribute('data-mods-orig', span.textContent || "MODS's");
          }
          span.textContent = 'Смотреть';
        }
      } else {
        var origBtnText = span.getAttribute('data-mods-orig');
        if (origBtnText && span.textContent === 'Смотреть') {
          span.textContent = origBtnText;
        }
      }
    }

    var menuNodes = document.querySelectorAll('.menu__item .menu__text, .menu-edit-list__title');
    for (var j = 0; j < menuNodes.length; j++) {
      var el = menuNodes[j];
      var txt = (el.textContent || '').trim();
      if (renameMenu) {
        if (txt && txt !== 'Эфирное TV' && TV_MODSS_REGEX.test(txt)) {
          if (!el.getAttribute('data-mods-orig')) {
            el.setAttribute('data-mods-orig', txt);
          }
          el.textContent = 'Эфирное TV';
        }
      } else {
        var origMenuText = el.getAttribute('data-mods-orig');
        if (origMenuText && txt === 'Эфирное TV') {
          el.textContent = origMenuText;
        }
      }
    }
  }

  function isRenameRelevantElement(el) {
    if (!el || el.nodeType !== 1) return false;
    var cl = el.classList;
    if (cl) {
      if (
        cl.contains('view--modss_online') ||
        cl.contains('menu__text') ||
        cl.contains('menu__item') ||
        cl.contains('menu-edit-list__title')
      ) {
        return true;
      }
    }
    if (
      el.tagName === 'SPAN' &&
      el.parentNode &&
      el.parentNode.nodeType === 1 &&
      el.parentNode.classList &&
      el.parentNode.classList.contains('view--modss_online')
    ) {
      return true;
    }
    return false;
  }

  function startUiRenameObserver() {
    applyUiRenames();
    if (typeof MutationObserver === 'undefined' || !document.body) return;

    // Выполняем applyUiRenames синхронно внутри микрозадачи MutationObserver (до отрисовки кадра браузером!)
    var observer = new MutationObserver(function (mutations) {
      var needSync = false;

      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.type === 'characterData') {
          var p = m.target && m.target.parentNode;
          if (isRenameRelevantElement(p)) {
            needSync = true;
            break;
          }
        } else if (m.type === 'childList') {
          // jQuery .text() / .html() заменяет дочерний Text-узел (nodeType === 3) на самом m.target (<span> или .menu__text)
          if (isRenameRelevantElement(m.target)) {
            needSync = true;
            break;
          }
          if (m.addedNodes && m.addedNodes.length) {
            for (var n = 0; n < m.addedNodes.length; n++) {
              var node = m.addedNodes[n];
              if (node.nodeType !== 1) continue;
              if (
                isRenameRelevantElement(node) ||
                (node.querySelector && node.querySelector('.view--modss_online, .menu__item .menu__text, .menu-edit-list__title'))
              ) {
                needSync = true;
                break;
              }
            }
            if (needSync) break;
          }
        }
      }

      if (needSync) {
        applyUiRenames();
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  // =========================================================================
  // 5. Подписки на события Lampa (Плеер, Карточка, Хранилище, Сезоны)
  // =========================================================================

  function bindGlobalListeners() {
    lastOnlineViewSnapshot = buildOnlineViewSet();
    startUiRenameObserver();

    // 1) События полной карточки фильма/сериала ('full')
    Lampa.Listener.follow('full', function (e) {
      if (!e) return;

      // До рендера карточек серий синхронизируем все просмотренные в MODS's серии в Lampa.Timeline
      if (e.type === 'complite' && e.data && e.data.movie) {
        var movie = e.data.movie;
        var eps =
          (e.data.episodes && (e.data.episodes.episodes_original || e.data.episodes.episodes)) || [];
        syncModsHistoryToCardEpisodes(movie, eps);
        setTimeout(applyUiRenames, 120);
      }

      // При сборке шапки карточки ('start') подключаем автопроброс балансера MODS's в onWatch
      if (e.type === 'build' && e.name === 'start' && e.item && e.data && e.data.movie) {
        attachModsSourceToStart(e.item, e.data.movie);
      }

      // При сборке ленты серий ('episodes') перехватываем точный номер сезона/серии (включая лениво подгружаемые карточки) и синхронизируем галочки
      if (e.type === 'build' && e.name === 'episodes' && e.data && e.data.movie) {
        if (Array.isArray(e.data.results)) {
          syncModsHistoryToCardEpisodes(e.data.movie, e.data.results);
          bindEpisodeCaptureOnRawData(e.data.results, e.data.movie);
        }
        if (e.item && Array.isArray(e.item.items)) {
          bindEpisodeCaptureOnItems(e.item.items, e.data.movie);
        }
      }
    });

    // 2) Отдельный экран всех сезонов и серий ('episodes') и экран 'modss_online'
    Lampa.Listener.follow('activity', function (e) {
      if (!e || !e.object) return;

      if (e.object.component === 'full' && (e.type === 'start' || e.type === 'archive' || e.type === 'back')) {
        applyUiRenames();
        setTimeout(applyUiRenames, 50);
      }

      if ((e.type === 'start' || e.type === 'archive') && e.object.component === 'episodes' && e.object.card) {
        var card = e.object.card;
        setTimeout(function () {
          var act = Lampa.Activity.active();
          if (!act || act.component !== 'episodes' || !act.activity || !act.activity.component) return;
          var comp = act.activity.component;
          if (Array.isArray(comp.items)) {
            var epDataList = [];
            for (var i = 0; i < comp.items.length; i++) {
              if (comp.items[i] && comp.items[i].data && comp.items[i].data.episode_number) {
                epDataList.push(comp.items[i].data);
              }
            }
            if (epDataList.length) {
              syncModsHistoryToCardEpisodes(card, epDataList);
              bindEpisodeCaptureOnRawData(epDataList, card);
            }
            bindEpisodeCaptureOnItems(comp.items, card);
          }
        }, 120);
      }

      // При открытии MODS's подхватываем свежие отметки из DOM и при необходимости выполняем автозапуск выбранной серии
      if (e.type === 'start' && e.object.component === 'modss_online') {
        setTimeout(function () {
          syncActiveModsScreenDom(null);
        }, 600);

        if (
          pendingAutoplayTarget &&
          e.object.movie &&
          String(pendingAutoplayTarget.cardId) === String(e.object.movie.id) &&
          Date.now() - pendingAutoplayTarget.ts < 20000
        ) {
          var target = pendingAutoplayTarget;
          pendingAutoplayTarget = null;
          var tries = 0;
          var wantedBadge = 'S' + target.season + ':E' + target.episode;
          var timer = setInterval(function () {
            tries++;
            var act = Lampa.Activity.active();
            if (!act || act.component !== 'modss_online' || tries > 40) {
              clearInterval(timer);
              return;
            }
            var root = act.activity && act.activity.render ? act.activity.render() : $();
            var foundRow = null;
            root.find('.online_modss').each(function () {
              var txt = ($(this).find('.online_modss__episode-number-season').text() || '').replace(/\s+/g, '');
              if (txt.toUpperCase() === wantedBadge.toUpperCase()) {
                foundRow = $(this);
                return false;
              }
            });
            if (foundRow && foundRow.length) {
              clearInterval(timer);
              setTimeout(function () {
                foundRow.trigger('hover:enter');
              }, 80);
            }
          }, 250);
        }
      }
    });

    // 3) События плеера: мгновенная фиксация просмотренной серии при запуске из MODS's (включая внешние плееры и автопереход плейлиста!)
    if (Lampa.Player && Lampa.Player.listener) {
      var handleModsPlayData = function (playData) {
        if (!getBoolSetting(KEY_SYNC_WATCHED, true)) return;
        if (!playData || !playData.ismodss) return;

        var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
        var card = (playData.card) || (active && (active.movie || active.card)) || null;
        if (!card || !isTvCard(card)) return;

        if (playData.voice_name) {
          rememberVoiceName(card.id, playData.voice_name);
        }

        if (playData.season && playData.episode) {
          setLampaEpisodeWatched(card, playData.season, playData.episode, true);
        }

        // Оборачиваем callback элемента, чтобы автопереключение на следующую серию в плейлисте тоже отмечало серию в Lampa.Timeline
        if (typeof playData.callback === 'function' && !playData.callback.__modsTweakWrapped) {
          var origCb = playData.callback;
          var wrappedCb = function () {
            var res = origCb.apply(this, arguments);
            if (playData.season && playData.episode) {
              setLampaEpisodeWatched(card, playData.season, playData.episode, true);
            }
            return res;
          };
          wrappedCb.__modsTweakWrapped = true;
          playData.callback = wrappedCb;
        }
      };

      Lampa.Player.listener.follow('create', function (e) {
        if (e && e.data) handleModsPlayData(e.data);
      });
      Lampa.Player.listener.follow('start', function (data) {
        handleModsPlayData(data);
      });
      Lampa.Player.listener.follow('external', function (data) {
        handleModsPlayData(data);
      });
    }

    // 4) Отслеживание изменений online_view в реальном времени (ручные отметки/снятие отметок внутри MODS's)
    if (Lampa.Storage && Lampa.Storage.listener) {
      Lampa.Storage.listener.follow('change', function (e) {
        if (internalSyncGuard || !e) return;

        if (e.name === 'online_view') {
          var nextMap = buildOnlineViewSet();
          var removed = null;

          if (lastOnlineViewSnapshot) {
            for (var oldHash in lastOnlineViewSnapshot) {
              if (Object.prototype.hasOwnProperty.call(lastOnlineViewSnapshot, oldHash) && !nextMap[oldHash]) {
                if (!removed) removed = {};
                removed[oldHash] = true;
              }
            }
          }
          lastOnlineViewSnapshot = nextMap;

          setTimeout(function () {
            syncActiveModsScreenDom(removed);
          }, 30);
        } else if (e.name && e.name.indexOf('online_choice_') === 0 && e.value && typeof e.value === 'object') {
          var active = Lampa.Activity && Lampa.Activity.active && Lampa.Activity.active();
          var card = active && (active.movie || active.card);
          if (card && card.id && e.value[card.id] && e.value[card.id].voice_name) {
            rememberVoiceName(card.id, e.value[card.id].voice_name);
          }
        }
      });
    }

    // 5) Отслеживание ручных отметок серий на самой странице сериала Lampa -> зеркалируем обратно в MODS's
    Lampa.Listener.follow('state:changed', function (e) {
      if (internalSyncGuard || !e) return;
      if (e.target === 'timeline' && e.reason === 'update' && e.data && e.data.road) {
        syncLampaTimelineChangeToMods(e.data.hash, e.data.road);
      }
    });
  }

  // =========================================================================
  // 5. Настройки плагина
  // =========================================================================

  function registerSettings() {
    if (!Lampa.SettingsApi) return;

    Lampa.SettingsApi.removeParams(PLUGIN_ID);

    Lampa.SettingsApi.addComponent({
      component: PLUGIN_ID,
      icon: MODS_ICON,
      name: "MODS's Tweak"
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: KEY_SYNC_WATCHED,
        type: 'trigger',
        'default': true
      },
      field: {
        name: 'Синхронизировать просмотренные серии',
        description: 'Двусторонняя синхронизация отметок серий между MODS\'s и главной страницей сериала в Lampa'
      }
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: KEY_INJECT_SOURCE,
        type: 'trigger',
        'default': true
      },
      field: {
        name: 'Источник по умолчанию MODS\'s в сериях',
        description: 'Автоматически подставлять балансер по умолчанию из MODS\'s при нажатии «Смотреть» на серии и переходить к нужному сезону/серии'
      }
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: KEY_AUTOPLAY_EPISODE,
        type: 'trigger',
        'default': false
      },
      field: {
        name: 'Автозапуск серии при переходе',
        description: 'Сразу запускать плеер после открытия балансера MODS\'s из списка серий'
      }
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: KEY_RENAME_CARD_BTN,
        type: 'trigger',
        'default': true
      },
      field: {
        name: 'Переименовать кнопку MODS\'s в «Смотреть»',
        description: 'Отображать лаконичное название «Смотреть» на кнопке MODS\'s внутри карточки фильма/сериала'
      },
      onChange: applyUiRenames
    });

    Lampa.SettingsApi.addParam({
      component: PLUGIN_ID,
      param: {
        name: KEY_RENAME_TV_MENU,
        type: 'trigger',
        'default': true
      },
      field: {
        name: 'Переименовать «TV-Modss» в «Эфирное TV»',
        description: 'Заменять название пункта телеканалов MODS\'s в левом боковом меню Lampa'
      },
      onChange: applyUiRenames
    });
  }

  // =========================================================================
  // Инициализация
  // =========================================================================

  function initPlugin() {
    if (window.mods_tweak_plugin) return;
    window.mods_tweak_plugin = true;

    Lampa.Manifest.plugins = {
      type: 'other',
      version: PLUGIN_VERSION,
      name: "MODS's Tweak",
      description: 'Синхронизация просмотренных серий MODS\'s с Lampa и автоподстановка источника по умолчанию в сериях',
      component: PLUGIN_ID
    };

    registerSettings();
    bindGlobalListeners();
  }

  if (window.Lampa && Lampa.Listener && Lampa.Storage) {
    if (window.appready) {
      initPlugin();
    } else {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') initPlugin();
      });
    }
  }
})();
