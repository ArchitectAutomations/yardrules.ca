/* Brampton driveway width calculator.
   Fills <div id="width-calculator"></div> on /brampton/driveway-width-rules/.
   Every limit below comes from City of Brampton By-law 32-2026 (site/SOURCES.md rows F4, F5, F6, F6b, F7, F8, F9, F10, F10c, F17),
   checked on 2026-12-14. No libraries, no network calls, no cookies, no storage.
   Bands use the by-law's own boundaries: "less than" upper limits, "equal to and greater than" lower limits.
   Feet are converted at exactly 0.3048 metres per foot. The page shows the same table in plain HTML for readers without JS.
   The Mature-area and zone questions default to "I don't know"; then both possibilities are shown, never the larger limit alone.
   Test cases: site/tests/calculator_cases.md. In Node: require('./calculator.js').assess({...}). */
(function () {
  'use strict';

  var FT_TO_M = 0.3048;
  var CHECKED_ON = '2026-12-14';
  var BYLAW_URL = 'https://www1.brampton.ca/EN/City-Hall/Bylaws/Archive/032-2026.pdf';
  var ZONING_URL = 'https://www.brampton.ca/EN/residents/Building-Permits/zoning/Pages/Driveways.aspx';
  var EXCLUDED_ZONES = 'RE1, RE2, REH, RHm1, RHm2, RH or A';

  /* F4: outside the Mature Neighbourhood Driveway Regulation Area. min is inclusive, max is exclusive. */
  var BANDS = [
    { min: 0, max: 8.23, lot: 'less than 8.23 metres', limit: '4.9 metres' },
    { min: 8.23, max: 9.14, lot: '8.23 metres or more, but less than 9.14 metres', limit: '5.5 metres' },
    { min: 9.14, max: 15.24, lot: '9.14 metres or more, but less than 15.24 metres', limit: '7.0 metres' },
    { min: 15.24, max: 18.3, lot: '15.24 metres or more, but less than 18.3 metres', limit: '7.32 metres, or the width of the garage, whichever is greater' },
    { min: 18.3, max: Infinity, lot: '18.3 metres or more', limit: '9.14 metres, or the width of the garage, whichever is greater' }
  ];
  var CUTOFFS = [8.23, 9.14, 15.24, 18.3];
  var MATURE_CUTOFF = 22;

  function parseNumber(text) {
    var s = String(text == null ? '' : text).trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s) && !/^\.\d+$/.test(s)) return NaN;
    return parseFloat(s);
  }

  /* Metres as typed; feet converted and rounded to the micrometre only to remove floating-point noise. */
  function toMetres(value, unit) {
    if (unit === 'ft') return Math.round(value * FT_TO_M * 1e6) / 1e6;
    return value;
  }

  function bandFor(m) {
    for (var i = 0; i < BANDS.length; i++) {
      if (m >= BANDS[i].min && m < BANDS[i].max) return BANDS[i];
    }
    return null;
  }

  function nearCutoff(m, cutoffs) {
    for (var i = 0; i < cutoffs.length; i++) {
      if (Math.abs(m - cutoffs[i]) < 0.1) return true;
    }
    return false;
  }

  function fmtMetres(m) {
    return String(Math.round(m * 10000) / 10000);
  }

  /* input: { width: string|number, unit: 'm'|'ft', lotType: 'detached'|'semi'|'townhouse'|'other',
              zone: 'no'|'yes'|'unsure', mature: 'no'|'yes'|'unsure' } */
  function assess(input) {
    var raw = typeof input.width === 'number' ? input.width : parseNumber(input.width);
    var out = { kind: '', metres: null, headline: '', lines: [], notes: [] };
    if (!(raw > 0)) {
      out.kind = 'error';
      out.headline = 'Please enter your lot width as a number, for example 9.5 or 31.';
      return out;
    }
    var m = toMetres(raw, input.unit);
    out.metres = m;

    if (input.lotType === 'other') {
      out.kind = 'not-covered';
      out.headline = 'These width limits cover only single detached, semi-detached and street townhouse lots.';
      out.lines.push('Ask the City’s Zoning team what applies to your lot.');
      return out;
    }
    if (input.zone === 'yes') {
      out.kind = 'not-covered';
      if (input.mature === 'no') {
        out.headline = 'Lots in ' + EXCLUDED_ZONES + ' zones are left out of these width limits.';
      } else {
        out.headline = 'Ask the City’s Zoning team. The limits outside the Mature Neighbourhood area do not apply to lots in ' + EXCLUDED_ZONES + ' zones, and we cannot tell from the by-law text how the Mature Neighbourhood rules apply to your lot.';
      }
      out.lines.push('Ask the City’s Zoning team what applies to your lot.');
      return out;
    }

    /* F6, F6b: both side lot lines on INTERIOR detached lots; corner lot with driveway off the side street differs. */
    var strip = input.lotType === 'detached'
      ? 'Keep a strip of permeable landscaping at least 0.6 metres wide along both side lot lines (this is the rule for an interior lot, which is any lot that is not a corner lot). On a corner lot where the driveway comes off the side street, the rule is different: ask the City’s Zoning team.'
      : 'Keep a strip of permeable landscaping at least 0.6 metres wide along one side lot line.';
    var common = [
      strip + ' Interlock is not permeable landscaping under the by-law: the strip must be a soft surface that can grow plants.',
      'A walkway beside or across the driveway can count toward the driveway width. See the walkway section on this page and confirm with the City.',
      'Corner, pie-shaped and irregular lots may have extra limits. Ask the City’s Zoning team.',
      'If the driveway leads to a garage or carport with an opening oriented generally perpendicular to the street, the driveway’s surface area may not exceed 50% of the front yard area.'
    ];
    var zoneLine = 'If your lot is in an ' + EXCLUDED_ZONES + ' zone, none of these limits apply and you should ask the City’s Zoning team. Ask Zoning if you are not sure of your zone.';
    var band = bandFor(m);
    out.band = band;

    /* F5: Mature Neighbourhood Driveway Regulation Area, single detached and semi-detached only. */
    function matureLimit() {
      if (input.lotType === 'townhouse') return null;
      if (m < MATURE_CUTOFF) {
        return 'maximum 6.0 metres, as long as the driveway does not exceed 50% of the area of the yard it is in';
      }
      return 'maximum 8.5 metres, or the width of the garage, whichever is greater, only within 6.0 metres of the garage opening (or the front of the house if there is no garage), and no wider than 6 metres between the street and a point 12 metres from the garage opening';
    }
    var townhouseMature = 'ask the City’s Zoning team, because the Mature Neighbourhood driveway rules in By-law 32-2026 are written for single detached and semi-detached houses';

    if (input.mature === 'yes') {
      var ml = matureLimit();
      if (!ml) {
        out.kind = 'ask';
        out.headline = 'The Mature Neighbourhood driveway rules in By-law 32-2026 are written for single detached and semi-detached houses.';
        out.lines.push('Ask the City’s Zoning team what applies to a street townhouse in this area.');
        if (input.zone === 'unsure') out.lines.push(zoneLine);
        out.notes = common.slice(0, 1);
        return out;
      }
      out.kind = 'mature';
      out.headline = 'Maximum driveway width: ' + ml.replace(/^maximum /, '') + '.';
      if (m < MATURE_CUTOFF) {
        out.lines.push('Your lot width (' + fmtMetres(m) + ' m) is less than 22 metres, inside the Mature Neighbourhood Driveway Regulation Area.');
        out.lines.push('Within 6 metres of the garage opening, the driveway may widen gradually to match the width of the garage.');
      } else {
        out.lines.push('Your lot width (' + fmtMetres(m) + ' m) is 22 metres or more, inside the Mature Neighbourhood Driveway Regulation Area.');
        out.lines.push('Between 6 and 12 metres from the garage opening, the driveway may widen gradually up to that same width.');
      }
      out.lines.push('Minimum driveway width: 3 metres.');
      if (input.zone === 'unsure') out.lines.push(zoneLine);
      out.notes = common.slice();
      out.notes.push('Other special cases apply, so confirm your plan with the City’s Zoning team.');
      if (Math.abs(m - MATURE_CUTOFF) < 0.1) {
        out.notes.push('Your lot width is close to the cut-off between two sets of limits. Use the exact width from your legal survey, and confirm with Zoning.');
      }
      return out;
    }

    var flank = 'If the driveway is on the flankage lot line (the longer lot line that meets a street on a corner lot), the limit outside the Mature Neighbourhood area is 7.0 metres, or the width of the garage, whichever is greater.';
    if (input.mature === 'no') {
      out.kind = 'band';
      out.headline = 'Maximum driveway width: ' + band.limit + '.';
      out.lines.push('Your lot width (' + fmtMetres(m) + ' m) is ' + band.lot + '.');
    } else {
      /* 'unsure' (the default): never show the outside-area limit alone. */
      out.kind = 'both';
      out.headline = 'Your limit depends on whether your lot is inside the Mature Neighbourhood Driveway Regulation Area. Check the map on the City’s Driveways page before you plan.';
      out.lines.push('Your lot width (' + fmtMetres(m) + ' m) is ' + band.lot + '.');
      out.lines.push('If your lot is outside that area: maximum ' + band.limit + '.');
      var ml2 = matureLimit();
      out.lines.push('If your lot is inside that area: ' + (ml2 ? ml2 : townhouseMature) + '.');
    }
    out.lines.push('Driveways these rules cover must be at least 3.0 metres wide. The limits include the part of the driveway within the road right-of-way.');
    if (input.zone === 'unsure') out.lines.push(zoneLine);
    out.notes = [flank].concat(common);
    if (nearCutoff(m, CUTOFFS) || (out.kind === 'both' && Math.abs(m - MATURE_CUTOFF) < 0.1)) {
      out.notes.push('Your lot width is close to the cut-off between two limits. Use the exact width from your legal survey, and confirm with Zoning.');
    }
    return out;
  }

  /* ---------- Browser UI ---------- */

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) node.setAttribute(k, attrs[k]);
      }
    }
    if (text != null) node.textContent = text;
    return node;
  }

  function link(href, text) {
    return el('a', { href: href }, text);
  }

  function radioGroup(name, legend, options) {
    var fs = el('fieldset');
    fs.appendChild(el('legend', null, legend));
    options.forEach(function (o, i) {
      var id = name + '-' + o[0];
      var lab = el('label', { 'class': 'opt', 'for': id });
      var input = el('input', { type: 'radio', name: name, id: id, value: o[0] });
      if (o[0] === 'unsure') input.checked = true;
      lab.appendChild(input);
      lab.appendChild(document.createTextNode(' ' + o[1]));
      fs.appendChild(lab);
    });
    return fs;
  }

  function checkedValue(form, name) {
    var r = form.querySelector('input[name="' + name + '"]:checked');
    return r ? r.value : '';
  }

  function render(result, box) {
    box.textContent = '';
    if (result.kind === 'error') {
      box.appendChild(el('p', { 'class': 'calc-error' }, result.headline));
      return;
    }
    box.appendChild(el('h3', null, 'Your result'));
    box.appendChild(el('p', { 'class': 'big' }, result.headline));
    result.lines.forEach(function (t) { box.appendChild(el('p', null, t)); });
    if (result.notes.length) {
      box.appendChild(el('p', null, 'Also check:'));
      var ul = el('ul');
      result.notes.forEach(function (t) { ul.appendChild(el('li', null, t)); });
      box.appendChild(ul);
    }
    var p = el('p');
    p.appendChild(document.createTextNode('Read the rule yourself: '));
    p.appendChild(link(BYLAW_URL, 'By-law 32-2026 (PDF)'));
    p.appendChild(document.createTextNode(' and the '));
    p.appendChild(link(ZONING_URL, 'City’s Driveways page'));
    p.appendChild(document.createTextNode(', which has the Mature Neighbourhood map.'));
    box.appendChild(p);
    var c = el('p', { 'class': 'checked' });
    c.appendChild(document.createTextNode('Source: '));
    c.appendChild(link(BYLAW_URL, 'City of Brampton, By-law 32-2026'));
    c.appendChild(document.createTextNode(', checked on ' + CHECKED_ON + '. Confirm with the City before you build.'));
    box.appendChild(c);
  }

  function mount() {
    var host = document.getElementById('width-calculator');
    if (!host) return;
    host.textContent = '';
    var wrap = el('section', { 'class': 'calc', 'aria-labelledby': 'calc-title' });
    wrap.appendChild(el('h2', { id: 'calc-title' }, 'Calculator: how wide can my driveway be?'));
    var form = el('form', { novalidate: 'novalidate' });

    var fsW = el('fieldset');
    fsW.appendChild(el('legend', null, 'Your lot width (from your legal survey)'));
    var widthLabel = el('label', { 'for': 'calc-width', 'class': 'opt' }, 'Lot width');
    var widthInput = el('input', { type: 'text', id: 'calc-width', inputmode: 'decimal', autocomplete: 'off' });
    var unitLabel = el('label', { 'for': 'calc-unit', 'class': 'opt' }, 'Unit');
    var unit = el('select', { id: 'calc-unit' });
    unit.appendChild(el('option', { value: 'm' }, 'metres'));
    unit.appendChild(el('option', { value: 'ft' }, 'feet'));
    fsW.appendChild(widthLabel);
    fsW.appendChild(widthInput);
    fsW.appendChild(unitLabel);
    fsW.appendChild(unit);
    form.appendChild(fsW);

    var fsT = el('fieldset');
    fsT.appendChild(el('label', { 'for': 'calc-type', 'class': 'block' }, 'What is on the lot?'));
    var type = el('select', { id: 'calc-type' });
    [['detached', 'Single detached house'], ['semi', 'Semi-detached house'], ['townhouse', 'Street townhouse'],
     ['other', 'Something else']].forEach(function (o) { type.appendChild(el('option', { value: o[0] }, o[1])); });
    fsT.appendChild(type);
    form.appendChild(fsT);

    form.appendChild(radioGroup('calc-mature', 'Is the lot inside the Mature Neighbourhood Driveway Regulation Area (the white area on the City’s map)?',
      [['no', 'No'], ['yes', 'Yes'], ['unsure', 'I don’t know']]));
    form.appendChild(radioGroup('calc-zone', 'Is the lot in an ' + EXCLUDED_ZONES + ' zone?',
      [['no', 'No'], ['yes', 'Yes'], ['unsure', 'I don’t know']]));

    form.appendChild(el('button', { type: 'submit' }, 'Show my limit'));
    var result = el('div', { 'class': 'calc-result', 'aria-live': 'polite' });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      render(assess({
        width: widthInput.value,
        unit: unit.value,
        lotType: type.value,
        mature: checkedValue(form, 'calc-mature'),
        zone: checkedValue(form, 'calc-zone')
      }), result);
    });

    wrap.appendChild(form);
    wrap.appendChild(result);
    host.appendChild(wrap);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { assess: assess, bandFor: bandFor, toMetres: toMetres, parseNumber: parseNumber, BANDS: BANDS };
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }
})();
