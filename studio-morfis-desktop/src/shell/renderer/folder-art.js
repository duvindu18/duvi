/* Shared artwork for the desktop views: project work status, folder illustrations, file-type icons, and the status
   icons Windows shows on project folders in File Explorer. Pure functions that return SVG text. */
(function () {
  'use strict';

  /* Work status of a project. Terms follow common project-management usage. */
  var STATUS = {
    not_started: { label: 'Not started', color: '#8B8B97', tone: 'neutral', hint: 'Signed or planned, work has not begun' },
    in_progress: { label: 'In progress', color: '#5B9BF0', tone: 'info', hint: 'Work is under way' },
    on_hold: { label: 'On hold', color: '#E4A23C', tone: 'warn', hint: 'Paused, waiting on the client, approvals or funds' },
    completed: { label: 'Completed', color: '#3FB68B', tone: 'good', hint: 'Handed over and closed' },
    cancelled: { label: 'Cancelled', color: '#F06272', tone: 'bad', hint: 'Stopped and will not continue' }
  };
  var ORDER = ['in_progress', 'not_started', 'on_hold', 'completed', 'cancelled'];

  /* the status set on the project, or one worked out from it */
  function statusOf(p, today) {
    if (p && STATUS[p.workStatus]) return p.workStatus;
    if (!p) return 'not_started';
    if (p.status === 'closed') return 'completed';
    var start = p.stages && p.stages[0] && p.stages[0].start;
    var anyDone = (p.tasks || []).some(function (t) { return t.status !== 'todo'; });
    if (start && today && start > today && !anyDone) return 'not_started';
    return 'in_progress';
  }

  /* ----- status glyphs, drawn on a 24 px grid ----- */
  function glyph(st, c) {
    c = c || '#fff';
    if (st === 'completed') return '<path d="M7 12.4l3.2 3.2L17 8.8" fill="none" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
    if (st === 'on_hold') return '<path d="M9.5 8v8M14.5 8v8" stroke="' + c + '" stroke-width="2.6" stroke-linecap="round"/>';
    if (st === 'cancelled') return '<path d="M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round"/>';
    if (st === 'not_started') return '<path d="M8 12h8" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round"/>';
    return '<path d="M12 6.8V12l3.4 2.2" fill="none" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  function statusDot(st, size) {
    var s = STATUS[st] || STATUS.not_started;
    size = size || 14;
    return '<svg class="st-ic" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="' + s.color + '"/>' + glyph(st) + '</svg>';
  }
  function statusTag(st, extra) {
    var s = STATUS[st] || STATUS.not_started;
    return '<span class="st-tag st-' + s.tone + '" title="' + s.hint + '">' + statusDot(st, 12) + s.label + (extra || '') + '</span>';
  }

  /* ----- file types ----- */
  var KINDS = {
    pdf: ['PDF', '#E5484D'], dwg: ['DWG', '#3E8EDE'], dxf: ['DXF', '#3E8EDE'], rvt: ['RVT', '#2F7DD1'], ifc: ['IFC', '#2F7DD1'], pln: ['PLN', '#2F7DD1'],
    skp: ['SKP', '#E0663D'], '3dm': ['3DM', '#8D6AF0'], max: ['MAX', '#3AA394'], blend: ['BLND', '#E0883D'], psd: ['PSD', '#3192E8'], ai: ['AI', '#E8913A'],
    jpg: ['JPG', '#9C6AF0'], jpeg: ['JPG', '#9C6AF0'], png: ['PNG', '#9C6AF0'], heic: ['HEIC', '#9C6AF0'], webp: ['WEBP', '#9C6AF0'], tif: ['TIF', '#9C6AF0'],
    xls: ['XLS', '#2DA36A'], xlsx: ['XLS', '#2DA36A'], csv: ['CSV', '#2DA36A'], doc: ['DOC', '#3B7BE0'], docx: ['DOC', '#3B7BE0'], ppt: ['PPT', '#E06A3D'], pptx: ['PPT', '#E06A3D'],
    mp4: ['MP4', '#D9588A'], mov: ['MOV', '#D9588A'], zip: ['ZIP', '#8B8B97'], rar: ['RAR', '#8B8B97'], txt: ['TXT', '#8B8B97']
  };
  function kindOf(name) {
    var ext = (/\.([^.]+)$/.exec(String(name || '')) || [])[1];
    ext = ext ? ext.toLowerCase() : '';
    var k = KINDS[ext];
    return { ext: ext, label: k ? k[0] : (ext.slice(0, 4).toUpperCase() || 'FILE'), color: k ? k[1] : '#8B8B97' };
  }
  function fileIcon(name, size) {
    var k = kindOf(name);
    size = size || 30;
    return '<svg class="file-ic" width="' + size + '" height="' + size + '" viewBox="0 0 32 32" aria-hidden="true">' +
      '<path d="M8 3h11l7 7v17a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="var(--fi-bg,#24242A)" stroke="var(--fi-line,#34343C)"/>' +
      '<path d="M19 3v5a2 2 0 0 0 2 2h5" fill="none" stroke="var(--fi-line,#34343C)"/>' +
      '<rect x="3" y="16" width="' + Math.max(16, k.label.length * 5.4 + 6) + '" height="9" rx="2" fill="' + k.color + '"/>' +
      '<text x="' + (3 + Math.max(16, k.label.length * 5.4 + 6) / 2) + '" y="22.7" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="6.4" font-weight="700" fill="#fff">' + k.label + '</text></svg>';
  }

  /* ----- the folder artwork: one drawing for the app and for File Explorer, so both always match -----
     o: { status (project folders), num ('01'..'06' for the standard folders), full (has files), kind ('PDF', 'DWG'…) } */
  /* one grey, outlines throughout: a back layer, a sheet when the folder has files, and a front panel whose top edge
     steps up at the tab. Labels, file type and number are written in the same grey. */
  var PAL = { back: '#33353D', front: '#3C3E47', sheet: '#474A54', line: '#7B7F8C', soft: '#5C606C', ink: '#C9CCD5', ink2: '#9599A6' };
  /* the look in use: Graphite (the drawing below) or Mono (flat grey folders, see mono()) */
  function look() {
    var r = document.documentElement;
    if (!r.classList.contains('style-mono')) return 'graphite';
    if (r.classList.contains('style-seedform')) return r.getAttribute('data-theme') === 'light' ? 'seed-light' : r.classList.contains('dark-black') ? 'seed-black' : 'seed-dark';
    return r.getAttribute('data-theme') === 'light' ? 'mono-light' : 'mono-dark';
  }
  /* Mono: a flat folder, a lighter tab behind a darker front, and a label pressed into the front in a shade of the
     folder's own colour, set in heavy type along the bottom from the left edge to the right. The colour tells the
     status: yellow while in progress, moss green when completed, mid grey on hold, light grey
     for not started and cancelled, and for the numbered standard folders, which carry their number. */
  var MONO = {
    'mono-light': {
      in_progress: ['#F8D54E', '#F5C400', '#DDAE00'], completed: ['#9CAA73', '#7F8D56', '#717F4A'], on_hold: ['#C4C4C4', '#ABABAB', '#9B9B9B'],
      not_started: ['#E2E2E2', '#D3D3D3', '#BEBEBE'], cancelled: ['#E2E2E2', '#D3D3D3', '#BEBEBE'], plain: ['#DCDCDC', '#CBCBCB', '#B4B4B4']
    },
    /* Seedform, edition 2: the brand palette, square-cut, told apart by lightness as well as hue. Phthalo in
       progress, sand (the seed) when completed, the sand tint on hold, the line tone for upcoming and the numbered
       folders, laterite when cancelled */
    'seed-light': {
      sq: true,
      in_progress: ['#1F4A34', '#123524', '#2B5A43'], completed: ['#B39456', '#9C7A3C', '#80632E'], on_hold: ['#EEE5D3', '#E7DCC6', '#CBBB98'],
      not_started: ['#E4DFD5', '#D6D0C4', '#BDB5A5'], cancelled: ['#BE6A4F', '#A84E33', '#8C3E27'], plain: ['#E4DFD5', '#D6D0C4', '#B8AF9F']
    },
    'seed-dark': {
      sq: true,
      in_progress: ['#3A6A52', '#2B5A43', '#467A60'], completed: ['#E0C79C', '#D4B786', '#B89A68'], on_hold: ['#5D7262', '#4C6152', '#6C8170'],
      not_started: ['#2A5241', '#1F4232', '#34604C'], cancelled: ['#E89272', '#E07A55', '#C2603D'], plain: ['#2A5241', '#1F4232', '#376350']
    },
    /* the Charcoal dark theme: the same phthalo, sand and laterite, with neutral tones in place of the green ones */
    'seed-ink': {
      sq: true,
      in_progress: ['#3A6A52', '#2B5A43', '#467A60'], completed: ['#E0C79C', '#D4B786', '#B89A68'], on_hold: ['#66635D', '#545149', '#75726B'],
      not_started: ['#3A3A37', '#2E2E2C', '#47473F'], cancelled: ['#E89272', '#E07A55', '#C2603D'], plain: ['#3A3A37', '#2E2E2C', '#4A4A44']
    },
    'mono-dark': {
      in_progress: ['#F8D54E', '#F5C400', '#DDAE00'], completed: ['#8A9862', '#6F7D47', '#7E8C55'], on_hold: ['#6A6A6A', '#555555', '#626262'],
      not_started: ['#3A3A3A', '#2C2C2C', '#383838'], cancelled: ['#3A3A3A', '#2C2C2C', '#383838'], plain: ['#3A3A3A', '#2C2C2C', '#3B3B3B']
    }
  };
  var MONO_WORD = { in_progress: '.ongoing', completed: '.completed', on_hold: '.on hold', not_started: '.upcoming', cancelled: '.cancelled' };
  var MONO_FONT = "'Segoe UI Variable Display','Segoe UI',InterVar,Inter,Arial,sans-serif";
  /* one size and weight for every label: the size at which the longest word just spans the front, x 14 to x 118 */
  var measure = null, FS = 0;
  function monoSize() {
    if (FS) return FS;
    var widest = 0;
    Object.keys(MONO_WORD).forEach(function (k) {
      var t = MONO_WORD[k], w = t.length * 0.56;
      try { measure = measure || document.createElement('canvas').getContext('2d'); measure.font = '800 100px ' + MONO_FONT; w = measure.measureText(t).width / 100; } catch (e) { /* estimate */ }
      widest = Math.max(widest, w - 0.03 * (t.length - 1));
    });
    return (FS = 104 / widest);
  }
  function mono(o, pal) {
    var c = pal[o.status] || pal.plain, t = o.status ? MONO_WORD[o.status] || '' : (o.num ? '.' + o.num : ''), out = '';
    if (pal.sq) {
      /* square-cut, like stone and timber: corners of 2 */
      out += '<path d="M6 7a2 2 0 0 1 2-2h38l8 10h64a2 2 0 0 1 2 2v80a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="' + c[0] + '"/>';
      out += '<path d="M6 28a2 2 0 0 1 2-2h116a2 2 0 0 1 2 2v69a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="' + c[1] + '"/>';
    } else {
      out += '<path d="M6 14a9 9 0 0 1 9-9h28c3.2 0 6.1 1.6 7.8 4.2l3.6 5.6c1.7 2.6 4.6 4.2 7.8 4.2H117a9 9 0 0 1 9 9v66a9 9 0 0 1-9 9H15a9 9 0 0 1-9-9z" fill="' + c[0] + '"/>';
      out += '<path d="M6 34a8 8 0 0 1 8-8h104a8 8 0 0 1 8 8v56a9 9 0 0 1-9 9H15a9 9 0 0 1-9-9z" fill="' + c[1] + '"/>';
    }
    if (t) {
      out += '<text x="14" y="90" font-family="' + MONO_FONT.replace(/'/g, '&apos;') + '" font-weight="800" font-size="' + monoSize().toFixed(2) + '" letter-spacing="-.03em" fill="' + c[2] + '">' + t + '</text>';
    }
    return out;
  }
  /* the Black theme: a rounded grey tile with a white outline folder, like a file manager's pinned folders. The
     status is a small dot in the corner (red in progress, green completed, amber on hold, grey cancelled); the
     standard folders carry their number in dot-matrix type; a folder with files shows a sheet behind its tab */
  var TILE_DOT = { in_progress: '#E4312B', completed: '#4CC37A', on_hold: '#F2A541', cancelled: '#6F6F6F' };
  function tile(o) {
    var out = '<rect x="4" y="2" width="124" height="100" rx="22" fill="#1C1C1C"/>';
    if (o.full) out += '<path d="M51 40.5h30" stroke="#6F6F6F" stroke-width="2.2" stroke-linecap="round"/>';
    out += '<path d="M46 44a3.5 3.5 0 0 1 3.5-3.5h9.2c1.1 0 2.1.5 2.8 1.4l2.3 3.1c.7.9 1.7 1.4 2.8 1.4h15a3.5 3.5 0 0 1 3.5 3.5v16.6a3.5 3.5 0 0 1-3.5 3.5H49.5a3.5 3.5 0 0 1-3.5-3.5z" fill="none" stroke="#E8E8E8" stroke-width="2.4" stroke-linejoin="round"/>';
    if (o.status && TILE_DOT[o.status]) out += '<circle cx="110" cy="20" r="5" fill="' + TILE_DOT[o.status] + '"/>';
    if (o.num) out += '<text x="18" y="30" font-family="Doto,IBM Plex Mono,monospace" font-weight="800" font-size="16" fill="#9B9B9B">' + o.num + '</text>';
    return out;
  }
  function art(o, lk) {
    o = o || {};
    lk = lk || look();
    if (lk === 'seed-black') return tile(o);
    if (MONO[lk]) return mono(o, MONO[lk]);
    var sw = 0.8, out = '';
    /* back layer */
    out += '<rect x="13" y="9" width="106" height="80" rx="9" fill="' + PAL.back + '" stroke="' + PAL.soft + '" stroke-width="' + sw + '"/>';
    /* a sheet peeking out when there are files; its type written on it */
    if (o.full) {
      out += '<rect x="24" y="14" width="84" height="40" rx="5" fill="' + PAL.sheet + '" stroke="' + PAL.line + '" stroke-width="0.7"/>';
      out += o.kind ? '<text x="32" y="25.6" font-family="Segoe UI,Arial,sans-serif" font-size="8.6" font-weight="700" letter-spacing=".5" fill="' + PAL.ink + '">' + o.kind + '</text>'
        : '<rect x="32" y="20" width="26" height="3.2" rx="1.6" fill="' + PAL.ink2 + '"/>';
    }
    /* front panel: lower on the left, stepping up after the tab */
    out += '<path d="M8 38a8 8 0 0 1 8-8h40c4.6 0 7-1.6 9.6-4.6l2.4-2.8c2.6-3 5-4.6 9.6-4.6H116a8 8 0 0 1 8 8v60a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="' + PAL.front + '" stroke="' + PAL.line + '" stroke-width="' + sw + '" stroke-linejoin="round"/>';
    if (o.status) {
      var txt = (STATUS[o.status] || STATUS.not_started).label.toUpperCase(), fs = 10.2, w = Math.round(txt.length * fs * 0.68 + 16);
      out += '<rect x="' + (66 - w / 2) + '" y="57" width="' + w + '" height="19" rx="5" fill="none" stroke="' + PAL.soft + '" stroke-width="0.7"/>' +
        '<text x="66" y="69.9" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="' + fs + '" font-weight="700" letter-spacing=".6" fill="' + PAL.ink + '">' + txt + '</text>';
    } else if (o.num) {
      out += '<text x="20" y="86" font-family="Segoe UI,Arial,sans-serif" font-size="15" font-weight="700" fill="' + PAL.ink + '">' + o.num + '</text>';
    }
    return out;
  }
  /* the variant a folder is drawn as, from what is in it; the same key names its Explorer icon */
  function variant(o) {
    o = o || {};
    var kind = (o.kinds || [])[0] || '', full = (o.count || 0) > 0;
    return { status: o.status || '', num: o.num || '', full: full, kind: full ? kind : '',
      key: (o.status ? 'st-' + o.status : 'f-' + (o.num || 'x')) + '-' + (full ? (kind ? kind.toLowerCase() : 'files') : 'empty') };
  }
  /* the main file kinds in a list of files ({ name }), most common first */
  function kindsOf(files) {
    var n = {};
    (files || []).forEach(function (f) { var k = kindOf(f.name).label; if (k !== 'FILE') n[k] = (n[k] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 2);
  }
  /* in the app: o = { status | num, count, kinds } */
  function folder(o) { return '<svg class="fd-art" viewBox="0 0 132 104" aria-hidden="true">' + art(variant(o)) + '</svg>'; }

  /* for File Explorer: the same drawing, square, 256 px */
  function explorerIcon(o) {
    if (typeof o === 'string') o = { status: o, count: 1 };
    /* in File Explorer the folders follow Windows' own light or dark mode (see automations.js) */
    return '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><g transform="translate(0 27) scale(1.9394)">' + art(variant(o), look() === 'graphite' ? 'graphite' : /^seed/.test(look()) ? (window.__morfisExplorerDark ? 'seed-dark' : 'seed-light') : (window.__morfisExplorerDark ? 'mono-dark' : 'mono-light')) + '</g></svg>';
  }

  /* SVG text -> PNG data URL, drawn at size x size */
  function toPng(svg, size) {
    size = size || 256;
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas'); c.width = size; c.height = size;
        c.getContext('2d').drawImage(img, 0, 0, size, size);
        res(c.toDataURL('image/png'));
      };
      img.onerror = function () { rej(new Error('Could not draw the icon.')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  window.MorfisArt = { STATUS: STATUS, ORDER: ORDER, statusOf: statusOf, statusDot: statusDot, statusTag: statusTag, glyph: glyph,
    kindOf: kindOf, fileIcon: fileIcon, folder: folder, variant: variant, kindsOf: kindsOf, explorerIcon: explorerIcon, toPng: toPng, look: look };
  /* a new version redraws the Explorer icons; it follows the look, so switching it redraws them too */
  Object.defineProperty(window.MorfisArt, 'ICON_VERSION', { get: function () { return look() === 'graphite' ? 'v7' : (/^seed/.test(look()) ? 'v12s-' : 'v10m-') + (window.__morfisExplorerDark ? 'd' : 'l'); } });
})();
