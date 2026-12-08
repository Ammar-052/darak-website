/* =============================================================================
   DARAK — PHOTO PICKER
   =============================================================================
   The piece that lets somebody attach photographs to a form: drag them in,
   tap to choose from the phone's camera roll, see them as thumbnails, drop
   the ones they picked by mistake, and put the best one first.

   WHY IT RESIZES
   A photo straight off an Egyptian phone is 4-6 MB. Twelve of those is 60 MB,
   which no one is uploading over mobile data and no browser should be asked
   to hold in memory. Each one is drawn into a canvas at 1600px on the long
   edge and re-encoded as JPEG q0.82 — about 250 KB, and still larger than
   anything the site ever displays.

   WHY THERE IS NO UPLOAD BUTTON
   The site is static: GitHub Pages serves files, it does not receive them.
   So the photos stay in the visitor's own browser and leave by whichever of
   these the device supports, in this order:

     1. navigator.share() with the files attached — on a phone this opens the
        normal share sheet, the owner taps WhatsApp, and the photos arrive in
        Darak's chat next to the enquiry. This is how almost every owner will
        actually do it.
     2. Saving them, renamed and numbered, so they can be attached by hand.

   Both are honest about where the photos are: nothing is silently dropped,
   and the form never claims to have received a photo it has not.

   USAGE
     <div data-photo-picker data-max="20"></div>
     const pick = DARAK_PHOTOS.mount(el);
     pick.count();            // how many are attached
     pick.files();            // [{ name, blob, url, w, h, bytes }]
     pick.onchange(fn);
   ========================================================================== */
(function () {
  'use strict';

  var MAX_EDGE = 1600;      // long edge after resizing, in pixels
  var QUALITY = 0.82;       // JPEG quality — visually clean, a quarter the size
  var DEFAULT_MAX = 20;     // how many photos one form accepts

  var T = {
    drop:    { ar: 'اسحب الصور هنا', en: 'Drag photos here' },
    or:      { ar: 'أو', en: 'or' },
    choose:  { ar: 'اختر من جهازك', en: 'Choose from your device' },
    hint:    { ar: 'اختر حتى ‎%n‎ صورة. الأولى هي الصورة الرئيسية — اضغط على أي صورة لجعلها الأولى.',
               en: 'Up to %n photos. The first one is the main photo — tap any photo to move it first.' },
    kinds:   { ar: 'JPG أو PNG أو HEIC من كاميرا الموبايل.', en: 'JPG, PNG or HEIC straight from the phone.' },
    working: { ar: 'جاري تجهيز الصور…', en: 'Preparing photos…' },
    count:   { ar: 'عدد الصور: ‎%n‎ · ‎%s‎', en: '%n photos ready · %s' },
    one:     { ar: 'صورة واحدة · ‎%s‎', en: '1 photo ready · %s' },
    full:    { ar: 'وصلت للحد الأقصى ‎%n‎ صورة.', en: 'That is the maximum of %n photos.' },
    main:    { ar: 'الرئيسية', en: 'Main' },
    remove:  { ar: 'حذف هذه الصورة', en: 'Remove this photo' },
    first:   { ar: 'اجعلها الصورة الرئيسية', en: 'Make this the main photo' },
    toobig:  { ar: 'تم تجاهل ملف ليس صورة.', en: 'Skipped a file that is not an image.' }
  };

  function t(key, n, s) {
    var row = T[key];
    var v = row ? (row[(window.I18N && I18N.lang) || 'ar'] || row.ar) : key;
    return v.replace('%n', n).replace('%s', s);
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g,
      function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function kb(bytes) {
    return bytes >= 1048576
      ? (bytes / 1048576).toFixed(1) + ' MB'
      : Math.round(bytes / 1024) + ' KB';
  }

  /* One image file in, one resized JPEG blob out. Everything happens in the
     page: nothing is sent anywhere by this function. */
  function shrink(file, done) {
    if (!/^image\//.test(file.type)) return done(null);
    var fr = new FileReader();
    fr.onerror = function () { done(null); };
    fr.onload = function () {
      var img = new Image();
      img.onerror = function () { done(null); };
      img.onload = function () {
        var s = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * s));
        c.height = Math.max(1, Math.round(img.height * s));
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';           // JPEG has no transparency; avoid black
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (blob) {
          if (!blob) return done(null);
          done({ blob: blob, w: c.width, h: c.height, bytes: blob.size,
                 url: URL.createObjectURL(blob) });
        }, 'image/jpeg', QUALITY);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  /* Can this browser hand files to another app (WhatsApp, Mail, Drive)? */
  function canShare(files) {
    try {
      return !!(navigator.canShare && navigator.share && navigator.canShare({ files: files }));
    } catch (e) { return false; }
  }

  function mount(root) {
    if (!root || root.__darakPicker) return root && root.__darakPicker;

    var max = Number(root.getAttribute('data-max')) || DEFAULT_MAX;
    var items = [];           // [{ blob, url, w, h, bytes, name }]
    var pending = 0;
    var listeners = [];
    var prefix = root.getAttribute('data-name') || 'photo';

    root.classList.add('picker');
    root.innerHTML =
      '<div class="picker__drop" data-drop tabindex="0" role="button">' +
        '<span class="picker__icon" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
            'stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M3 8a2 2 0 0 1 2-2h2.2l1.2-2h7.2l1.2 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>' +
            '<circle cx="12" cy="12.5" r="3.4"/></svg>' +
        '</span>' +
        '<strong class="picker__title">' + esc(t('drop')) + '</strong>' +
        '<span class="picker__or">' + esc(t('or')) + '</span>' +
        '<span class="btn btn--ghost btn--sm picker__btn">' + esc(t('choose')) + '</span>' +
        '<span class="picker__kinds">' + esc(t('kinds')) + '</span>' +
      '</div>' +
      '<input class="sr-only" type="file" accept="image/*" multiple data-files '+
      /* sr-only is hidden to the eye but still reachable by Tab, so it
         needs a name of its own -- the visible button beside it is a
         different element and names nothing. */
      'aria-label="' + esc(t('choose')) + '">' +
      '<p class="picker__hint">' + esc(t('hint', max)) + '</p>' +
      '<div class="picker__grid" data-grid></div>' +
      '<p class="picker__status" data-status aria-live="polite"></p>';

    var drop = root.querySelector('[data-drop]');
    var input = root.querySelector('[data-files]');
    var grid = root.querySelector('[data-grid]');
    var status = root.querySelector('[data-status]');

    function totalBytes() {
      return items.reduce(function (n, it) { return n + it.bytes; }, 0);
    }

    function fire() { listeners.forEach(function (fn) { fn(api); }); }

    function renumber() {
      items.forEach(function (it, i) { it.name = prefix + '-' + (i + 1) + '.jpg'; });
    }

    function render() {
      renumber();
      grid.innerHTML = items.map(function (it, i) {
        return '<figure class="shot' + (i === 0 ? ' shot--main' : '') + '">' +
          '<img src="' + esc(it.url) + '" alt="">' +
          (i === 0 ? '<span class="shot__main">' + esc(t('main')) + '</span>' : '') +
          '<button type="button" class="shot__x" data-x="' + i + '" ' +
            'title="' + esc(t('remove')) + '" aria-label="' + esc(t('remove')) + '">&times;</button>' +
          (i === 0 ? '' :
            '<button type="button" class="shot__up" data-up="' + i + '" ' +
              'title="' + esc(t('first')) + '" aria-label="' + esc(t('first')) + '">&uarr;</button>') +
          '<figcaption>' + esc(it.w + '×' + it.h + ' · ' + kb(it.bytes)) + '</figcaption>' +
        '</figure>';
      }).join('');

      status.textContent = pending
        ? t('working')
        : (items.length === 0 ? ''
           : items.length === 1 ? t('one', 1, kb(totalBytes()))
           : t('count', items.length, kb(totalBytes())));
      root.setAttribute('data-count', items.length);
      fire();
    }

    function ingest(files) {
      var list = Array.prototype.slice.call(files || []);
      if (!list.length) return;
      var room = max - items.length;
      if (room <= 0) { status.textContent = t('full', max); return; }
      if (list.length > room) { list = list.slice(0, room); }
      pending += list.length;
      render();
      list.forEach(function (f) {
        shrink(f, function (out) {
          pending--;
          if (out) items.push(out);
          render();
        });
      });
    }

    drop.addEventListener('click', function () { input.click(); });
    drop.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    input.addEventListener('change', function (e) {
      ingest(e.target.files);
      e.target.value = '';        // so the same file can be picked again
    });
    ['dragenter', 'dragover'].forEach(function (k) {
      drop.addEventListener(k, function (e) { e.preventDefault(); drop.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (k) {
      drop.addEventListener(k, function (e) { e.preventDefault(); drop.classList.remove('is-over'); });
    });
    drop.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) ingest(e.dataTransfer.files);
    });
    grid.addEventListener('click', function (e) {
      var x = e.target.closest('[data-x]');
      var up = e.target.closest('[data-up]');
      if (x) {
        var i = Number(x.getAttribute('data-x'));
        URL.revokeObjectURL(items[i].url);
        items.splice(i, 1);
        render();
      } else if (up) {
        var j = Number(up.getAttribute('data-up'));
        items.unshift(items.splice(j, 1)[0]);
        render();
      }
    });

    // keep the wording in step when the visitor switches language
    document.addEventListener('darak:lang', function () {
      root.querySelector('.picker__title').textContent = t('drop');
      root.querySelector('.picker__or').textContent = t('or');
      root.querySelector('.picker__btn').textContent = t('choose');
      root.querySelector('.picker__kinds').textContent = t('kinds');
      root.querySelector('.picker__hint').textContent = t('hint', max);
      render();
    });

    var api = {
      el: root,
      count: function () { return items.length; },
      busy: function () { return pending > 0; },
      bytes: totalBytes,
      files: function () {
        renumber();
        return items.map(function (it) {
          return { name: it.name, blob: it.blob, url: it.url,
                   w: it.w, h: it.h, bytes: it.bytes };
        });
      },
      /* As File objects, which is what navigator.share and a form POST want. */
      asFiles: function () {
        return api.files().map(function (it) {
          return new File([it.blob], it.name, { type: 'image/jpeg' });
        });
      },
      setPrefix: function (v) { prefix = v || prefix; render(); },
      onchange: function (fn) { listeners.push(fn); return api; },
      clear: function () {
        items.forEach(function (it) { URL.revokeObjectURL(it.url); });
        items = []; render();
      }
    };
    root.__darakPicker = api;
    render();
    return api;
  }

  /* Hand the photos to another app. Returns a promise that resolves true if
     the share sheet opened, false if this device cannot do it. */
  function share(files, title, text) {
    if (!canShare(files)) return Promise.resolve(false);
    return navigator.share({ files: files, title: title || '', text: text || '' })
      .then(function () { return true; })
      .catch(function () { return false; });   // the user closing the sheet is not an error
  }

  /* Fallback: save them, numbered, so they can be attached by hand. */
  function save(files) {
    files.forEach(function (f, i) {
      setTimeout(function () {
        var a = document.createElement('a');
        a.href = f.url || URL.createObjectURL(f.blob || f);
        a.download = f.name;
        document.body.appendChild(a);
        a.click();
        a.parentNode.removeChild(a);
      }, i * 220);        // browsers throttle a burst of downloads
    });
  }

  function mountAll(scope) {
    return Array.prototype.map.call(
      (scope || document).querySelectorAll('[data-photo-picker]'), mount);
  }

  window.DARAK_PHOTOS = {
    mount: mount, mountAll: mountAll,
    share: share, save: save, canShare: canShare,
    MAX_EDGE: MAX_EDGE, QUALITY: QUALITY
  };
})();
