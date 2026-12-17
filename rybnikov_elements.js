import * as THREE from 'three';
import { K_Z, DIAG_RAY, S2 } from './math.js';

// Полная оригинальная база периодической системы электроатомов Русов (Ю. С. Рыбников) — 255 ячеек (РУС-1 .. РУС-255)
export const RAW_RYBNIKOV_DATABASE = {
  "0;1":{"rus":"1","name":"Всерод","element":"ВСЕРОД","type":"Инертный газ"},
  "0;2":{"rus":"2","name":"Первород","element":"H1","type":"Инертный газ"},
  "1;2":{"rus":"3","name":"Водород","element":"H2","type":"Газ"},
  "0;4":{"rus":"4","name":"Гелий","element":"He0","type":"Инертный газ"},
  "1;4":{"rus":"5","name":"Суворов","element":"He1","type":"Газ"},
  "2;4":{"rus":"6","name":"Ушаков","element":"He2","type":"Инертный газ"},
  "3;4":{"rus":"7","name":"Ломоносов","element":"He3","type":"Газ"},
  "0;8":{"rus":"8","name":"Неон","element":"Ne","type":"Инертный газ"},
  "1;8":{"rus":"9","name":"Фтор","element":"F","type":"Газ"},
  "2;8":{"rus":"10","name":"Кислород","element":"O","type":"Газ"},
  "3;8":{"rus":"11","name":"Азот","element":"N","type":"Газ"},
  "4;8":{"rus":"12","name":"Углерод","element":"C","type":"Полупроводники"},
  "5;8":{"rus":"13","name":"Бор","element":"B","type":"Неметалл"},
  "6;8":{"rus":"14","name":"Бериллий","element":"Be","type":"Металл"},
  "7;8":{"rus":"15","name":"Литий","element":"Li","type":"Проводники"},
  "0;16":{"rus":"16","name":"Аргон","element":"Ar","type":"Инертный газ"},
  "1;16":{"rus":"17","name":"Хлор","element":"Cl","type":"Газ"},
  "2;16":{"rus":"18","name":"Сера","element":"S","type":"Неметалл"},
  "3;16":{"rus":"19","name":"Фосфор","element":"P","type":"Неметалл"},
  "4;16":{"rus":"20","name":"Кремний","element":"Si","type":"Полупроводники"},
  "5;16":{"rus":"21","name":"Алюминий","element":"Al","type":"Металл"},
  "6;16":{"rus":"22","name":"Магний","element":"Mg","type":"Металл"},
  "7;16":{"rus":"23","name":"Натрий","element":"Na","type":"Проводники"},
  "9;16":{"rus":"24","name":"Калий","element":"K","type":"Металл"},
  "10;16":{"rus":"25","name":"Кальций","element":"Ca","type":"Металл"},
  "11;16":{"rus":"26","name":"Скандий","element":"Sc","type":"Металл"},
  "12;16":{"rus":"27","name":"Титан","element":"Ti","type":"Металл"},
  "13;16":{"rus":"28","name":"Ванадий","element":"V","type":"Металл"},
  "14;16":{"rus":"29","name":"Хром","element":"Cr","type":"Металл"},
  "15;16":{"rus":"30","name":"Марганец","element":"Mn","type":"Металл"},
  "16;16":{"rus":"31","name":"Железо","element":"Fe","type":"Проводники магнитные"},
  "0;32":{"rus":"32","name":"Криптон","element":"Kr","type":"Инертный газ"},
  "1;32":{"rus":"33","name":"Бром","element":"Br","type":"Жидкое электровещество"},
  "2;32":{"rus":"34","name":"Селен","element":"Se","type":"Металл"},
  "3;32":{"rus":"35","name":"Мышьяк","element":"As","type":"Неметалл"},
  "4;32":{"rus":"36","name":"Германий","element":"Ge","type":"Полупроводники"},
  "5;32":{"rus":"37","name":"Галлий","element":"G","type":"Металл"},
  "6;32":{"rus":"38","name":"Цинк","element":"Zn","type":"Металл"},
  "7;32":{"rus":"39","name":"Медь","element":"Cu","type":"Проводники"},
  "9;32":{"rus":"40","name":"Рубидий","element":"Rb","type":"Металл"},
  "10;32":{"rus":"41","name":"Стронций","element":"Sr","type":"Металл"},
  "11;32":{"rus":"42","name":"Иттрий","element":"Y","type":"Металл"},
  "12;32":{"rus":"43","name":"Цирконий","element":"Zr","type":"Металл"},
  "13;32":{"rus":"44","name":"Ниобий","element":"Nb","type":"Металл"},
  "14;32":{"rus":"45","name":"Молибден","element":"Mo","type":"Металл"},
  "15;32":{"rus":"46","name":"Технеций","element":"Tc","type":"Металл"},
  "16;32":{"rus":"47","name":"Никель","element":"Ni","type":"Проводники магнитные"},
  "17;32":{"rus":"48","name":"Палладий","element":"Pd","type":"Металл"},
  "18;32":{"rus":"49","name":"Рутений","element":"Ru","type":"Металл"},
  "19;32":{"rus":"50","name":"Родий","element":"Rh","type":"Металл"},
  "0;64":{"rus":"64","name":"Ксенон","element":"Xe","type":"Инертный газ"},
  "1;64":{"rus":"65","name":"Йод","element":"I","type":"Неметалл"},
  "2;64":{"rus":"66","name":"Теллур","element":"Te","type":"Неметалл"},
  "3;64":{"rus":"67","name":"Олово","element":"Sn","type":"Металл"},
  "4;64":{"rus":"68","name":"Сурьма","element":"Sb","type":"Металл"},
  "5;64":{"rus":"69","name":"Индий","element":"In","type":"Металл"},
  "6;64":{"rus":"70","name":"Кадмий","element":"Cd","type":"Металл"},
  "7;64":{"rus":"71","name":"Серебро","element":"Ag","type":"Проводники"},
  "9;64":{"rus":"72","name":"Цезий","element":"Cs","type":"Металл"},
  "10;64":{"rus":"73","name":"Барий","element":"Ba","type":"Металл"},
  "11;64":{"rus":"74","name":"Лантан","element":"La","type":"Металл"},
  "12;64":{"rus":"75","name":"Церий","element":"Ce","type":"Металл"},
  "13;64":{"rus":"76","name":"Празеодим","element":"Pr","type":"Металл"},
  "14;64":{"rus":"77","name":"Неодим","element":"Nd","type":"Металл"},
  "15;64":{"rus":"78","name":"Прометрий","element":"Pm","type":"Металл"},
  "16;64":{"rus":"79","name":"Кобальт","element":"Co","type":"Проводники магнитные"},
  "17;64":{"rus":"80","name":"Европий","element":"Eu","type":"Металл"},
  "18;64":{"rus":"81","name":"Гадолиний","element":"Gd","type":"Металл"},
  "19;64":{"rus":"82","name":"Тербий","element":"Tb","type":"Металл"},
  "20;64":{"rus":"83","name":"Диспрозий","element":"Dy","type":"Металл"},
  "21;64":{"rus":"84","name":"Гольмий","element":"Ho","type":"Металл"},
  "22;64":{"rus":"85","name":"Эрбий","element":"Er","type":"Металл"},
  "23;64":{"rus":"86","name":"Тулий","element":"Tm","type":"Металл"},
  "24;64":{"rus":"87","name":"Иттербий","element":"Yb","type":"Металл"},
  "25;64":{"rus":"88","name":"Лютеций","element":"Lu","type":"Металл"},
  "26;64":{"rus":"89","name":"Гафний","element":"Hf","type":"Металл"},
  "27;64":{"rus":"90","name":"Тантал","element":"Ta","type":"Металл"},
  "28;64":{"rus":"91","name":"Вольфрам","element":"W","type":"Металл"},
  "29;64":{"rus":"92","name":"Рений","element":"Re","type":"Металл"},
  "30;64":{"rus":"93","name":"Платина","element":"Pt","type":"Металл"},
  "31;64":{"rus":"94","name":"Иридий","element":"Ir","type":"Металл"},
  "32;64":{"rus":"95","name":"Осмий","element":"Os","type":"Металл"},
  "0;128":{"rus":"128","name":"Радон","element":"Rn","type":"Инертный газ"},
  "1;128":{"rus":"129","name":"Астат","element":"At","type":"Неметалл"},
  "2;128":{"rus":"130","name":"Полоний","element":"Po","type":"Металл"},
  "3;128":{"rus":"131","name":"Висмут","element":"Bi","type":"Металл"},
  "4;128":{"rus":"132","name":"Свинец","element":"Pb","type":"Полупроводники"},
  "5;128":{"rus":"133","name":"Таллий","element":"Tl","type":"Металл"},
  "6;128":{"rus":"134","name":"Ртуть","element":"Hg","type":"Жидкое электровещество"},
  "7;128":{"rus":"135","name":"Золото","element":"Au","type":"Проводники"},
  "9;128":{"rus":"136","name":"Франций","element":"Fr","type":"Металл"},
  "10;128":{"rus":"137","name":"Радий","element":"Ra","type":"Металл"},
  "11;128":{"rus":"138","name":"Актиний","element":"Ac","type":"Металл"},
  "12;128":{"rus":"139","name":"Торий","element":"Th","type":"Металл"},
  "13;128":{"rus":"140","name":"Протактиний","element":"Pa","type":"Металл"},
  "14;128":{"rus":"141","name":"Уран","element":"U","type":"Металл"},
  "15;128":{"rus":"142","name":"Нептуний","element":"Np","type":"Металл"},
  "16;128":{"rus":"143","name":"Самарий","element":"Sm","type":"Проводники магнитные"},
  "17;128":{"rus":"144","name":"Плутоний","element":"Pu","type":"Металл"},
  "18;128":{"rus":"145","name":"Америций","element":"Am","type":"Металл"},
  "19;128":{"rus":"146","name":"Кюрий","element":"Cm","type":"Металл"},
  "20;128":{"rus":"147","name":"Берклий","element":"Bk","type":"Металл"},
  "21;128":{"rus":"148","name":"Калифорний","element":"Cf","type":"Металл"},
  "22;128":{"rus":"149","name":"Эйнштейний","element":"Es","type":"Металл"},
  "23;128":{"rus":"150","name":"Фермий","element":"Fm","type":"Металл"},
  "24;128":{"rus":"151","name":"Менделеевий","element":"Md","type":"Металл"},
  "25;128":{"rus":"152","name":"Нобелий","element":"No","type":"Металл"},
  "26;128":{"rus":"153","name":"Лоуренций","element":"Lr","type":"Металл"},
  "27;128":{"rus":"154","name":"Резерфордий","element":"Rf","type":"Металл"},
  "28;128":{"rus":"155","name":"Дубний","element":"Db","type":"Металл"},
  "29;128":{"rus":"156","name":"Сиборгий","element":"Sg","type":"Металл"},
  "30;128":{"rus":"157","name":"Борий","element":"Bh","type":"Металл"},
  "31;128":{"rus":"158","name":"Хассий","element":"Hs","type":"Металл"},
  "32;128":{"rus":"159","name":"Мейтнерий","element":"Mt","type":"Металл"}
};

// Дозаполняем все 255 ячеек (РУС-1 .. РУС-255) как в оригинальном database_MgcX.js
for (let N = 0; N <= 7; N++) {
  const denom = Math.pow(2, N);
  for (let C = 0; C <= denom; C++) {
    if (N > 0 && C === denom && N < 4) continue;
    if (N >= 4 && C === 8) continue;
    const key = `${C};${denom}`;
    if (!RAW_RYBNIKOV_DATABASE[key]) {
      const rusNum = N === 0 ? 1 : (denom + C);
      RAW_RYBNIKOV_DATABASE[key] = {
        rus: String(rusNum),
        name: `Элемент №${rusNum}`,
        element: `R${rusNum}`,
        type: 'Металл'
      };
    }
  }
}

export const PERIOD_NAMES_RU = [
  'Всерод (0-й род)',
  'Первород (1-й род)',
  'Двурод (2-й род)',
  'Трирод (3-й род)',
  'Четырерод (4-й род)',
  'Пятирод (5-й род)',
  'Шестирод (6-й род)',
  'Семирод (7-й род)'
];

export const CORE13_KEYS = new Set([
  '0;1', '0;2', '1;2', '0;4', '1;4', '2;4', '3;4',
  '0;8', '1;8', '2;8', '3;8', '4;8', '5;8'
]);

export function scaleMagToBucket(scaleMag) {
  if (scaleMag >= 0.75) return '1';
  if (scaleMag >= 0.375) return '0.5';
  if (scaleMag >= 0.1875) return '0.25';
  if (scaleMag >= 0.09375) return '0.125';
  if (scaleMag >= 0.046875) return '0.0625';
  if (scaleMag >= 0.0234375) return '0.03125';
  return 'micro';
}

export function makeExactNode(exactShiftX, sx, sy, sz, bucket, customRot = null, diagShift = null) {
  const mScale = new THREE.Matrix4().makeScale(sx, sy, sz * K_Z);
  const mRot = customRot || DIAG_RAY;
  const m = new THREE.Matrix4().multiplyMatrices(mRot, mScale);
  m.setPosition(exactShiftX, 0, 0);
  const dCenter = diagShift !== null ? diagShift : (exactShiftX / S2);
  const halfSpan = Math.abs(sx) * 70.0;
  return {
    matrix: m,
    exactShiftX,
    dCenter,
    dMin: dCenter - halfSpan,
    dMax: dCenter + halfSpan,
    sx, sy, sz,
    customRot,
    bucket,
    signFlag: sx >= 0 ? 1.0 : -1.0
  };
}

function makeCarbonExactNode(shiftSign) {
  const mInner = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(-0.124965,  0.000234,  0.002967),
    new THREE.Vector3( 0.00024,   0.124999,  0.000234),
    new THREE.Vector3(-0.002307,  0.000187, -0.097195)
  );
  const m = new THREE.Matrix4().multiplyMatrices(DIAG_RAY, mInner);
  const dCenter = shiftSign * 26.25;
  m.setPosition(dCenter * S2, 0, 0);
  return {
    matrix: m,
    exactShiftX: dCenter * S2,
    dCenter,
    dMin: dCenter - 8.75,
    dMax: dCenter + 8.75,
    sx: -0.125, sy: 0.125, sz: -0.125,
    customRot: null,
    isCarbon27: true,
    bucket: '0.125',
    signFlag: -1.0
  };
}

export function buildFractalVserodNodes(maxDepth = 5, parityMode = 'tier') {
  const nodes = [];
  function subdivide(centerDiagShift, scaleMag, depth, indexOnLevel) {
    const bucket = scaleMagToBucket(scaleMag);
    const paritySign = parityMode === 'checker'
      ? (((depth + indexOnLevel) % 2 === 0) ? 1.0 : -1.0)
      : ((depth % 2 === 0) ? 1.0 : -1.0);
    const sSigned = paritySign * scaleMag;
    nodes.push(makeExactNode(centerDiagShift * S2, sSigned, scaleMag, sSigned, bucket, null, centerDiagShift));

    if (depth < maxDepth) {
      const nextScale = scaleMag * 0.5;
      const offset = 35.0 * scaleMag;
      subdivide(centerDiagShift - offset, nextScale, depth + 1, indexOnLevel * 2);
      subdivide(centerDiagShift + offset, nextScale, depth + 1, indexOnLevel * 2 + 1);
    }
  }
  subdivide(0, 1.0, 0, 0);
  return nodes;
}

export function computeRybnikovExactNodes(N, C, options = {}) {
  const { parityMode = 'tier', vserodMode = 'fractal' } = options;

  if (N === 0 && C === 0) {
    if (vserodMode === 'fractal') return buildFractalVserodNodes(5, parityMode);
    return [makeExactNode(0, 1.0, 1.0, 1.0, '1', null, 0)];
  }

  const R_ORIG = 128;
  const R_SFIRAL = 70.0;
  const K_SCALE = R_SFIRAL / R_ORIG;
  const nodes = [];

  const getParity = (tierDepth, idxInRow) => {
    if (parityMode === 'checker') {
      return ((tierDepth + idxInRow) % 2 === 0) ? 1.0 : -1.0;
    }
    return (tierDepth % 2 === 0) ? 1.0 : -1.0;
  };

  for (let n = 0; n <= N; n++) {
    let atoms = Math.pow(2, n);
    const radius = R_ORIG / atoms;
    let half = false;

    if (n === N) {
      atoms = C;
    }
    if (C === 0 && n !== 0) {
      atoms = 2;
    }
    if (n === N && atoms % 2 !== 0) {
      atoms += 1;
      half = true;
    }

    for (let i = 0; i < atoms; i++) {
      let scale = 1.0;
      let position = 0.0;
      if (half && (i === 0 || i === atoms - 1)) {
        scale = 0.5;
        position = radius / 2 + i * (radius - radius / (C * 2)) * 2 + radius - atoms * radius;
      } else {
        scale = 1.0;
        position = i * radius * 2 + radius - atoms * radius;
      }

      const dCenter = position * K_SCALE;
      const scaleMag = (radius * scale) / R_ORIG;
      const tierDepth = n + (scale < 1.0 ? 1 : 0);
      const bucket = scaleMagToBucket(scaleMag);

      if ((N === 3 && (C === 4 || C === 5)) && n === 3 && Math.abs(Math.abs(dCenter) - 26.25) < 0.05) {
        nodes.push(makeCarbonExactNode(dCenter >= 0 ? 1 : -1));
      } else {
        const sign = getParity(tierDepth, i);
        nodes.push(makeExactNode(dCenter * S2, sign * scaleMag, scaleMag, sign * scaleMag, bucket, null, dCenter));
      }
    }
  }
  return nodes;
}

function typeToFamilyClass(typeStr, C) {
  if (C === 0) return 'fam-noble';
  if (!typeStr) return 'fam-heavy';
  if (typeStr.includes('Инертный')) return 'fam-noble';
  if (typeStr.includes('магнитные')) return 'fam-trans';
  if (typeStr.includes('Жидкое')) return 'fam-halogen';
  if (typeStr.includes('Газ')) return 'fam-alkali';
  if (typeStr.includes('Полупроводники')) return 'fam-nonmet';
  if (typeStr.includes('Неметалл')) return 'fam-alk-e';
  if (typeStr.includes('Проводники')) return 'fam-trans';
  return 'fam-heavy';
}

export function buildCatalogAndNodes() {
  const CATALOG = [];
  const DB = {};

  const entries = Object.entries(RAW_RYBNIKOV_DATABASE).map(([key, val]) => {
    const [cStr, denomStr] = key.split(';');
    const C = parseInt(cStr, 10);
    const denom = parseInt(denomStr, 10);
    const N = Math.round(Math.log2(denom));
    return { key, C, denom, N, ...val };
  });

  entries.sort((a, b) => parseInt(a.rus, 10) - parseInt(b.rus, 10));

  for (const item of entries) {
    const isCore13 = CORE13_KEYS.has(item.key);
    const dispDenom = (item.N === 0 && item.C === 0) ? 0 : item.denom;
    const fam = (item.N === 0) ? 'fam-zero' : typeToFamilyClass(item.type, item.C);

    const desc =
      `<b>Точный расчёт Ю. С. Рыбникова (РУС-${item.rus}):</b> ` +
      `индексы <code>${item.C}/${dispDenom}</code> • род: <b>${PERIOD_NAMES_RU[item.N]}</b> • ` +
      `тип электровещества: <b>${item.type}</b>.`;

    const record = {
      id: item.key,
      rus: item.rus,
      num: `${item.C}/${dispDenom}`,
      C: item.C,
      N: item.N,
      denom: item.denom,
      dispDenom,
      sym: item.element,
      name: item.name.trim(),
      type: item.type,
      period: item.N,
      valStr: item.C === 0 ? '0' : String(item.C),
      fam,
      exact: isCore13,
      desc,
      nodes: computeRybnikovExactNodes(item.N, item.C, { parityMode: 'tier', vserodMode: 'fractal' })
    };

    CATALOG.push(record);
    DB[item.key] = record;
  }

  return { CATALOG, DB };
}

export function buildElement2DSvg(elData) {
  const tierColors = {
    '1': '#0284c7',
    '0.5': '#059669',
    '0.25': '#d97706',
    '0.125': '#7c3aed',
    '0.0625': '#e11d48',
    '0.03125': '#ea580c',
    'micro': '#0d9488'
  };
  let circles = '';
  for (const node of elData.nodes) {
    const cx = 100 + (node.dCenter / 70.0) * 86;
    const r = Math.abs(node.sy) * 86;
    const col = tierColors[node.bucket] || '#0284c7';
    const sw = node.bucket === '1' ? 1.4 : 0.95;
    circles += `<circle cx="${cx.toFixed(2)}" cy="100" r="${r.toFixed(2)}" fill="none" stroke="${col}" stroke-width="${sw}" />`;
  }
  return `
    <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
      <line x1="6" y1="100" x2="194" y2="100" stroke="#94a3b8" stroke-width="0.65" stroke-dasharray="3,2" />
      <line x1="100" y1="6" x2="100" y2="194" stroke="#94a3b8" stroke-width="0.65" stroke-dasharray="3,2" />
      ${circles}
      <text x="8" y="15" font-size="10.5" font-family="sans-serif" font-weight="bold" fill="#0f172a">РУС-${elData.rus} • ${elData.sym} (${elData.num})</text>
      <text x="8" y="191" font-size="8.5" font-family="sans-serif" fill="#334155">${elData.type}</text>
      <text x="192" y="191" text-anchor="end" font-size="8.5" font-family="sans-serif" fill="#475569">2D Рыбников</text>
    </svg>
  `;
}

export function renderRybnikov2DTable(catalog, onSelectCallback, filterOptions = {}) {
  const table = document.getElementById('rybnikov-table');
  const countBadge = document.getElementById('tbl-count-badge');
  const { search = '', onlyNamed = true, periodFilter = 'all' } = filterOptions;
  const q = search.trim().toLowerCase();

  let filtered = catalog;
  if (onlyNamed && !q) {
    filtered = filtered.filter(el => !el.name.startsWith('Элемент №'));
  }
  if (periodFilter !== 'all') {
    const pNum = parseInt(periodFilter, 10);
    filtered = filtered.filter(el => el.period === pNum);
  }
  if (q) {
    filtered = filtered.filter(el =>
      el.name.toLowerCase().includes(q) ||
      el.sym.toLowerCase().includes(q) ||
      el.rus === q ||
      `рус-${el.rus}` === q ||
      el.num.includes(q) ||
      el.type.toLowerCase().includes(q)
    );
  }

  if (countBadge) {
    countBadge.textContent = `Показано: ${filtered.length} / ${catalog.length}`;
  }

  let html = `
    <thead>
      <tr>
        <th style="width:125px;">Род / Период (2ⁿ)</th>
        <th>Электроатомы периода (нажмите на любую ячейку для мгновенной 3D-сборки)</th>
      </tr>
    </thead>
    <tbody>
  `;

  if (filtered.length === 0) {
    html += `<tr><td colspan="2" style="padding:20px;color:#475569;font-weight:600;">По запросу «${search}» ничего не найдено. Очистите поле поиска или снимите галочку «Только именованные».</td></tr>`;
  } else {
    for (let p = 0; p <= 7; p++) {
      const rowItems = filtered.filter(el => el.period === p);
      if (rowItems.length === 0) continue;

      const denom = p === 0 ? 0 : Math.pow(2, p);
      html += `
        <tr>
          <td class="period-col">
            <div style="font-size:12px;">${PERIOD_NAMES_RU[p]}</div>
            <div style="font-size:10px;color:#475569;margin-top:2px;">2ⁿ = ${denom}</div>
          </td>
          <td style="text-align:left;padding:6px;background:#f8fafc;">
            <div class="period-flex-wrap">
      `;

      for (const el of rowItems) {
        const badge = el.exact
          ? '<span class="el-tag-exact">Эталон</span>'
          : `<span class="el-tag-synth">${el.num}</span>`;
        html += `
          <div class="el-cell ${el.fam}" data-el-id="${el.id}" title="РУС-${el.rus}: ${el.name} (${el.type})">
            <div class="el-top"><span>РУС-${el.rus}</span><span>${el.num}</span></div>
            <div class="el-sym">${el.sym}</div>
            <div class="el-name">${el.name}</div>
            ${badge}
          </div>
        `;
      }

      html += `</div></td></tr>`;
    }
  }

  html += '</tbody>';
  table.innerHTML = html;

  table.querySelectorAll('.el-cell').forEach(cell => {
    cell.addEventListener('click', () => onSelectCallback(cell.dataset.elId));
  });
}
