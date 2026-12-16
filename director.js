export class VideoDirector10Min {
  constructor(api) {
    this.api = api;
    this.active = false;
    this.elapsed = 0;
    this.totalDuration = 600;
    this.lastElementId = '';
    this.lastSphereCount = -1;
    this.lastSlicePct = -1;
    this.lastAnglesSig = '';
  }

  getPlaylist(mode) {
    const all = this.api.catalog;
    if (mode === 'all') return all;
    if (mode === 'period02') return all.filter(e => e.period <= 2);
    return all.filter(e => e.exact);
  }

  start() {
    this.active = true;
    this.elapsed = 0;
    this.lastElementId = '';
    this.lastSphereCount = -1;
    this.lastSlicePct = -1;
    this.lastAnglesSig = '';
    document.getElementById('directorBanner').classList.remove('hidden');
    document.getElementById('btnDirectorToggle').classList.add('active');
    this.api.showToast('Авто-режиссёр запущен (программа 10:00)');
    this.api.requestRender();
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    document.getElementById('directorBanner').classList.add('hidden');
    document.getElementById('btnDirectorToggle').classList.remove('active');
    this.api.setSlicePercent(100);
    this.api.setSphereCount(1);
    this.api.setCameraPreset('3d');
    this.api.requestRender();
  }

  fmt(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const r = (s % 60).toString().padStart(2, '0');
    return `${m}:${r}`;
  }

  update(dt) {
    if (!this.active) return false;
    this.elapsed += dt;
    if (this.elapsed >= this.totalDuration) {
      this.stop();
      this.api.showToast('10-минутная программа показа завершена!');
      return false;
    }

    const mode = document.getElementById('dir-program-select')?.value || 'core13';
    const maxSphere = Math.max(3, parseInt(document.getElementById('dir-max-sphere')?.value, 10) || 10);
    const list = this.getPlaylist(mode);
    const perElSec = this.totalDuration / list.length;

    const elIdx = Math.min(list.length - 1, Math.floor(this.elapsed / perElSec));
    const elLocalT = (this.elapsed - elIdx * perElSec) / perElSec;
    const el = list[elIdx];

    if (el.id !== this.lastElementId) {
      this.lastElementId = el.id;
      this.lastSphereCount = -1;
      this.lastSlicePct = -1;
      this.lastAnglesSig = '';
      this.api.selectElement(el.id);
    }

    let phaseName = '';
    let subText = '';

    if (elLocalT < 0.25) {
      phaseName = `1/4 • 2D-ортография: ${el.name} (${el.sym})`;
      subText = 'Задняя часть скрыта за передней — точное совпадение с 2D-схемой';
      this.api.setOrtho(true);
      if (this.lastSlicePct !== 100) {
        this.lastSlicePct = 100;
        this.api.setSlicePercent(100);
      }
      if (this.lastSphereCount !== 1) {
        this.lastSphereCount = 1;
        this.api.setSphereCount(1);
      }
      if (this.lastAnglesSig !== '0_0_0') {
        this.lastAnglesSig = '0_0_0';
        this.api.setManualAngles(0, 0, 0);
      }
      this.api.setCameraSmooth(0, 0, 350, 1.0);
    } else if (elLocalT < 0.55) {
      const p = (elLocalT - 0.25) / 0.30;
      const targetSphere = Math.max(1, Math.round(1 + p * (maxSphere - 1)));
      phaseName = `2/4 • Раскрутка по сфере: ${targetSphere} осей (${targetSphere * 2} вершин)`;
      subText = 'Равномерное распределение Сфиралей по вершинам сферы';
      this.api.setOrtho(false);
      if (this.lastSlicePct !== 100) {
        this.lastSlicePct = 100;
        this.api.setSlicePercent(100);
      }
      if (this.lastSphereCount !== targetSphere) {
        this.lastSphereCount = targetSphere;
        this.api.setSphereCount(targetSphere);
      }
      const ang = p * Math.PI * 1.4;
      this.api.setCameraSmooth(Math.sin(ang) * 310, 90 * Math.sin(p * Math.PI), Math.cos(ang) * 310, 1.0);
    } else if (elLocalT < 0.80) {
      const p = (elLocalT - 0.55) / 0.25;
      const slicePct = Math.round(100 * (1 - Math.min(1, p * 1.4)));
      phaseName = `3/4 • Продольный разрез (${slicePct}%)`;
      subText = 'Вложенные оболочки (1 / 2^n) и чередование переворотов 180° Y';
      if (this.lastSlicePct !== slicePct) {
        this.lastSlicePct = slicePct;
        this.api.setSlicePercent(slicePct);
      }
      this.api.setCameraSmooth(220, 110, 260, 1.0);
    } else {
      const p = (elLocalT - 0.80) / 0.20;
      phaseName = `4/4 • Ядро элемента ${el.name} (индекс ${el.num})`;
      subText = 'Центр симметрии (0,0,0) и внутренние валентные диполи';
      if (this.lastSlicePct !== 0) {
        this.lastSlicePct = 0;
        this.api.setSlicePercent(0);
      }
      const dist = 260 - p * 175;
      this.api.setCameraSmooth(dist * 0.65, dist * 0.35, dist * 0.72, 1.0);
    }

    document.getElementById('dirPhaseTitle').textContent = `🎬 [${elIdx + 1}/${list.length}] ${phaseName}`;
    document.getElementById('dirTimeBadge').textContent = `${this.fmt(this.elapsed)} / 10:00`;
    document.getElementById('dirProgressFill').style.width = `${((this.elapsed / this.totalDuration) * 100).toFixed(1)}%`;
    document.getElementById('dirSubText').textContent = subText;

    return true;
  }

  generateNotebookLMScript() {
    const mode = document.getElementById('dir-program-select')?.value || 'core13';
    const maxSphere = Math.max(3, parseInt(document.getElementById('dir-max-sphere')?.value, 10) || 10);
    const list = this.getPlaylist(mode);
    const perElSec = this.totalDuration / list.length;

    const cleanDesc = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

    let out = `СЦЕНАРИЙ ДЛЯ NOTEBOOKLM (ПРОДОЛЖИТЕЛЬНОСТЬ: 10 МИНУТ / 600 СЕКУНД)\n`;
    out += `Тема: Периодическая система электроатомов Русов (Ю. С. Рыбников) и трёхмерная C²-топология «Сфираль» (Лаборатория Сфиралиум).\n`;
    out += `Инструкция для дикторов NotebookLM: ведите спокойный, предметный научно-популярный разбор, строго следуя таймкодам визуального ряда. Для каждого элемента последовательно разбираются 4 кадра: 1) 2D-проекция в ортографии (без перспективы), 2) плавная раскрутка по вершинам сферы до ${maxSphere} осей, 3) продольный разрез наполовину вдоль оси Сфирали, 4) строение внутреннего ядра.\n`;
    out += `====================================================================\n\n`;

    list.forEach((el, idx) => {
      const t0 = idx * perElSec;
      const t1 = t0 + perElSec * 0.25;
      const t2 = t0 + perElSec * 0.55;
      const t3 = t0 + perElSec * 0.80;
      const t4 = (idx + 1) * perElSec;

      out += `[${this.fmt(t0)} – ${this.fmt(t4)}] ЭЛЕМЕНТ ${idx + 1}/${list.length}: РУС-${el.rus} ${el.name.toUpperCase()} (${el.sym}) | Индекс: ${el.num} | Род: ${el.period}\n`;
      out += `• [${this.fmt(t0)} – ${this.fmt(t1)}] Кадр 1 (2D-ортография без перспективы): На экране элемент ${el.name} в строгой ортографической проекции. Перспектива отключена, поэтому задняя полуволна Сфирали полностью скрыта за передней, а контур точно совпадает с плоской 2D-схемой Юрия Степановича Рыбникова.\n`;
      out += `• [${this.fmt(t1)} – ${this.fmt(t2)}] Кадр 2 (Раскрутка по сфере): Переходим в объём и равномерно распределяем Сфираль по вершинам сферы до ${maxSphere} полюсных осей (${maxSphere * 2} вершин). Так формируется равновесная сферическая оболочка электроатома.\n`;
      out += `• [${this.fmt(t2)} – ${this.fmt(t3)}] Кадр 3 (Разрез наполовину): Выполняем продольное сечение вдоль оси симметрии. Внутри видна структура «матрёшки» с масштабным шагом 1/2^n и чередованием разворотов на 180 градусов вокруг оси Y. ${cleanDesc(el.desc)}\n`;
      out += `• [${this.fmt(t3)} – ${this.fmt(t4)}] Кадр 4 (Ядро в центре 0,0,0): Камера приближается в геометрический центр. Здесь сосредоточены внутренние диполи и S-переход, определяющие проводимость и взаимодействие с соседними ячейками таблицы.\n\n`;
    });

    out += `====================================================================\n`;
    out += `[09:50 – 10:00] ЗАКЛЮЧЕНИЕ: Все 255 ячеек периодической системы выстраиваются из единой непрерывной C²-гладкой топологии Сфирали через двоичное деление оболочек и зеркальную антисимметрию витков.\n`;
    return out;
  }
}
