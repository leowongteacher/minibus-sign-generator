import { CONFIG } from './config.js';
import { buildSignPolygons } from './renderSvg.js';
import { buildKeychainModel } from './meshBuilder.js';
import { exportSingleStlBlob, exportSplitStlZipBlob, export3mfBlob } from './exporters3d.js';
import { triggerBlobDownload } from './download.js';

const MIN_SCALE = 0.75;
const MAX_SCALE = 4.0;

/**
 * 3D 鎖匙扣控制器：負責 3D 參數狀態、Three.js 即時預覽與 STL / 3MF 下載。
 */
export function initKeychain3d(getContext, callbacks = {}) {
  const sectionEl = document.getElementById('keychain-3d-section');
  if (!sectionEl) {
    return {
      notifySignChanged: () => {},
      setActive: () => {},
    };
  }

  const els = {
    dimsPill: document.getElementById('k3d-dims-pill'),
    viewport: document.getElementById('keychain3d-viewport'),
    fallback: document.getElementById('k3d-webgl-fallback'),
    viewBtns: sectionEl.querySelectorAll('.k3d-view-btn'),
    btnAutoRotate: document.getElementById('btn-k3d-autorotate'),
    legendWhite: document.getElementById('k3d-legend-white'),
    legendBlue: document.getElementById('k3d-legend-blue'),
    legendRed: document.getElementById('k3d-legend-red'),
    hudSpecs: document.getElementById('k3d-hud-specs'),
    holeBtns: sectionEl.querySelectorAll('[data-k3d-hole]'),
    holeMeta: document.getElementById('k3d-hole-meta'),
    scaleChips: sectionEl.querySelectorAll('[data-k3d-scale-preset]'),
    scaleRange: document.getElementById('k3d-scale-range'),
    scaleNumber: document.getElementById('k3d-scale-number'),
    scaleDims: document.getElementById('k3d-scale-dims'),
    smallTip: document.getElementById('k3d-small-tip'),
    enSpacingRange: document.getElementById('k3d-en-spacing-range'),
    enSpacingVal: document.getElementById('k3d-en-spacing-val'),
    strokeRange: document.getElementById('k3d-stroke-range'),
    strokeVal: document.getElementById('k3d-stroke-val'),
    styleBtns: sectionEl.querySelectorAll('[data-k3d-style]'),
    thicknessBtns: sectionEl.querySelectorAll('[data-k3d-thickness]'),
    heightMeta: document.getElementById('k3d-height-meta'),
    colorModeBtns: sectionEl.querySelectorAll('[data-k3d-colormode]'),
    btn3mf: document.getElementById('btn-k3d-3mf'),
    btnSplitStl: document.getElementById('btn-k3d-split-stl'),
    btnSingleStl: document.getElementById('btn-k3d-single-stl'),
    singleStlDesc: document.getElementById('k3d-single-stl-desc'),
    errorBox: document.getElementById('keychain3d-error'),
  };

  const options = {
    holeMode: 'lug',
    scale: 1.0,
    style: 'emboss',
    thickness: 2,
    colorMode: '3color',
    reliefHeight: 1.0,
    inlayDepth: 0.6,
  };

  let currentModel = null;
  let rebuildTimer = null;
  let isExporting = false;
  let isActive = false;
  let needsRebuild = true;
  let hasActivatedOnce = false;
  let viewerInitPromise = null;
  let autoRotateEnabled = false;

  // Three.js 執行期物件
  const viewer = {
    ready: false,
    THREE: null,
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    modelGroup: null,
    resizeObserver: null,
    rafId: 0,
    currentDist: 90,
    lastW: 0,
    lastH: 0,
  };

  function showError(message) {
    if (!els.errorBox) return;
    if (!message) {
      els.errorBox.textContent = '';
      els.errorBox.hidden = true;
    } else {
      els.errorBox.textContent = message;
      els.errorBox.hidden = false;
    }
  }

  function setButtonsEnabled(enabled) {
    const canAct = enabled && !isExporting;
    if (els.btn3mf) els.btn3mf.disabled = !canAct;
    if (els.btnSplitStl) els.btnSplitStl.disabled = !canAct;
    if (els.btnSingleStl) els.btnSingleStl.disabled = !canAct;
  }

  function setSliderProgress(inputEl, val, min, max) {
    if (!inputEl) return;
    inputEl.value = String(val);
    const pct = ((val - min) / (max - min)) * 100;
    inputEl.style.setProperty('--slider-progress', `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`);
  }

  function setAutoRotate(enabled) {
    autoRotateEnabled = Boolean(enabled);
    if (els.btnAutoRotate) {
      els.btnAutoRotate.setAttribute('aria-pressed', String(autoRotateEnabled));
    }
    if (viewer.controls) {
      viewer.controls.autoRotate = autoRotateEnabled;
    }
  }

  function updateLegendAndHud(totalZ) {
    const parts = currentModel?.parts || [];
    const partIds = new Set(parts.map((p) => p.id));

    if (els.legendWhite) {
      els.legendWhite.classList.toggle('is-muted', parts.length > 0 && !partIds.has('base'));
    }

    if (options.colorMode === '2color') {
      if (els.legendBlue) {
        els.legendBlue.classList.toggle('is-muted', !partIds.has('text'));
      }
      if (els.legendRed) {
        els.legendRed.classList.add('is-muted');
      }
    } else {
      if (els.legendBlue) {
        els.legendBlue.classList.toggle('is-muted', parts.length > 0 && !partIds.has('blue'));
      }
      if (els.legendRed) {
        els.legendRed.classList.toggle('is-muted', parts.length > 0 && !partIds.has('red'));
      }
    }

    if (els.hudSpecs) {
      if (currentModel?.stats) {
        const s = currentModel.stats;
        const holeText = s.holeDiameter > 0 ? `孔 Ø${s.holeDiameter.toFixed(1)}` : '無孔';
        const triText = s.triangleCount.toLocaleString('en-US');
        els.hudSpecs.textContent = `${s.totalWidth.toFixed(1)} × ${s.totalHeight.toFixed(1)} × ${totalZ.toFixed(1)} mm · ${holeText} · ${triText} 面`;
      } else {
        const w = (CONFIG.plate.width * options.scale).toFixed(1);
        const h = (CONFIG.plate.height * options.scale).toFixed(1);
        els.hudSpecs.textContent = `${w} × ${h} × ${totalZ.toFixed(1)} mm`;
      }
    }
  }

  function syncOptionUi() {
    els.holeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.k3dHole === options.holeMode));
    });
    els.styleBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.k3dStyle === options.style));
    });
    els.thicknessBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.k3dThickness) === options.thickness));
    });
    els.colorModeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.k3dColormode === options.colorMode));
    });
    els.scaleChips.forEach((chip) => {
      const preset = parseFloat(chip.dataset.k3dScalePreset);
      chip.setAttribute('aria-pressed', String(Math.abs(preset - options.scale) < 0.01));
    });

    setSliderProgress(els.scaleRange, options.scale, MIN_SCALE, MAX_SCALE);
    if (els.scaleNumber) els.scaleNumber.value = options.scale.toFixed(2);
    if (els.smallTip) els.smallTip.hidden = options.scale > 0.85;

    const ctx = getContext();
    const enSpacingVal =
      typeof ctx?.signState?.englishSpacingScale === 'number'
        ? ctx.signState.englishSpacingScale
        : CONFIG.englishSpacing.defaultScale;
    setSliderProgress(
      els.enSpacingRange,
      enSpacingVal,
      CONFIG.englishSpacing.minScale,
      CONFIG.englishSpacing.maxScale
    );
    if (els.enSpacingVal) els.enSpacingVal.textContent = `${enSpacingVal.toFixed(1)}×`;

    const strokeVal =
      typeof ctx?.signState?.strokeScale === 'number'
        ? ctx.signState.strokeScale
        : CONFIG.stroke.defaultScale;
    setSliderProgress(els.strokeRange, strokeVal, CONFIG.stroke.minScale, CONFIG.stroke.maxScale);
    if (els.strokeVal) els.strokeVal.textContent = `${strokeVal.toFixed(1)}×`;

    const plateW = (CONFIG.plate.width * options.scale).toFixed(1);
    const plateH = (CONFIG.plate.height * options.scale).toFixed(1);
    const holeDia =
      options.holeMode === 'none'
        ? 0
        : Math.min(8.0, Math.max(3.0, 3.5 * options.scale));

    if (els.holeMeta) {
      els.holeMeta.textContent = holeDia > 0 ? `孔徑 ${holeDia.toFixed(1)} mm` : '無穿繩孔';
    }

    const totalZ =
      options.style === 'inlay'
        ? options.thickness
        : options.thickness + options.reliefHeight;

    if (els.heightMeta) {
      els.heightMeta.textContent =
        options.style === 'inlay'
          ? `總厚 ${totalZ.toFixed(1)} mm（含 0.6 mm 平面鑲嵌）`
          : `總高 ${totalZ.toFixed(1)} mm（底板 ${options.thickness} + 字凸 1.0）`;
    }

    if (els.singleStlDesc) {
      els.singleStlDesc.textContent =
        options.style === 'inlay'
          ? '凹字單色版（平面鑲嵌底板）'
          : '合併單檔（單色／換層印用）';
    }

    if (els.scaleDims) {
      if (currentModel?.stats && options.holeMode === 'lug') {
        els.scaleDims.textContent = `牌面 ${plateW} × ${plateH} mm（含吊耳 ${currentModel.stats.totalWidth.toFixed(1)} × ${currentModel.stats.totalHeight.toFixed(1)} mm）`;
      } else {
        els.scaleDims.textContent = `牌面 ${plateW} × ${plateH} mm`;
      }
    }

    if (els.dimsPill) {
      els.dimsPill.textContent = `牌面 ${plateW} × ${plateH} mm · 總高 ${totalZ.toFixed(1)} mm`;
    }

    updateLegendAndHud(totalZ);
  }

  function setCameraView(preset) {
    if (!viewer.ready || !viewer.camera || !viewer.controls) return;
    const d = viewer.currentDist || 90;

    if (preset === 'front') {
      viewer.camera.position.set(0, -d * 0.08, d * 1.15);
    } else if (preset === 'back') {
      viewer.camera.position.set(0, -d * 0.08, -d * 1.15);
    } else {
      viewer.camera.position.set(d * 0.36, -d * 0.56, d * 0.96);
    }
    viewer.controls.target.set(0, 0, 0);
    viewer.controls.update();

    els.viewBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.k3dView === preset);
    });
  }

  function disposeGroupChildren(group) {
    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    }
  }

  function computeFitDistance(totalW, totalH) {
    const vFovRad = (36 * Math.PI) / 180;
    const tanHalfV = Math.tan(vFovRad / 2);
    const vpW = els.viewport?.clientWidth || 480;
    const vpH = els.viewport?.clientHeight || 540;
    const aspect = Math.max(0.5, viewer.camera?.aspect || vpW / Math.max(1, vpH));
    const distV = (totalH / 2) / tanHalfV;
    const distH = (totalW / 2) / (tanHalfV * aspect);
    return Math.max(distV, distH, 45) * 1.15;
  }

  function rescaleCameraToDist(nextDist) {
    const prevDist = viewer.currentDist;
    viewer.currentDist = nextDist;
    if (prevDist > 0 && Math.abs(nextDist - prevDist) > 1 && viewer.camera && viewer.controls) {
      const ratio = nextDist / prevDist;
      const offset = viewer.camera.position.clone().sub(viewer.controls.target).multiplyScalar(ratio);
      viewer.camera.position.copy(viewer.controls.target).add(offset);
      viewer.controls.update();
    }
  }

  function renderModelInViewer(model, preserveAngle = true) {
    if (!viewer.ready || !model) return;
    const THREE = viewer.THREE;
    disposeGroupChildren(viewer.modelGroup);

    const cx = (model.stats.totalWidth || 58) / 2;
    const cy = (model.stats.totalHeight || 42) / 2;
    const cz = (model.stats.totalDepth || 3) / 2;

    const materialConfig = {
      base: { color: 0xf8fafc, roughness: 0.42, metalness: 0.04 },
      blue: { color: 0x1a3fbf, roughness: 0.35, metalness: 0.06 },
      red: { color: 0xd71920, roughness: 0.35, metalness: 0.06 },
      text: { color: 0x1a3fbf, roughness: 0.35, metalness: 0.06 },
    };

    for (const part of model.parts) {
      if (!part.mesh || part.mesh.indices.length === 0) continue;

      const indexedGeom = new THREE.BufferGeometry();
      indexedGeom.setAttribute('position', new THREE.BufferAttribute(part.mesh.vertices, 3));
      indexedGeom.setIndex(new THREE.BufferAttribute(part.mesh.indices, 1));

      // 轉為非索引幾何以呈現俐落的 CAD 稜線，不影響匯出資料
      const flatGeom = indexedGeom.toNonIndexed();
      indexedGeom.dispose();
      flatGeom.computeVertexNormals();

      const matSpec =
        part.id === 'text'
          ? {
              color: new THREE.Color(part.colorHex),
              roughness: 0.35,
              metalness: 0.06,
            }
          : materialConfig[part.id] || materialConfig.base;

      const material = new THREE.MeshStandardMaterial(matSpec);
      const meshObj = new THREE.Mesh(flatGeom, material);
      meshObj.position.set(-cx, -cy, -cz);
      viewer.modelGroup.add(meshObj);
    }

    const nextDist = computeFitDistance(model.stats.totalWidth || 58, model.stats.totalHeight || 42);
    if (preserveAngle) {
      rescaleCameraToDist(nextDist);
    } else {
      viewer.currentDist = nextDist;
    }
  }

  function syncRendererSize() {
    if (!viewer.ready || !els.viewport || !viewer.renderer || !viewer.camera) return;
    const w = Math.round(els.viewport.clientWidth);
    const h = Math.round(els.viewport.clientHeight);
    if (w > 0 && h > 0 && (w !== viewer.lastW || h !== viewer.lastH)) {
      viewer.lastW = w;
      viewer.lastH = h;
      viewer.camera.aspect = w / h;
      viewer.camera.updateProjectionMatrix();
      viewer.renderer.setSize(w, h, false);
      if (currentModel?.stats) {
        rescaleCameraToDist(
          computeFitDistance(currentModel.stats.totalWidth || 58, currentModel.stats.totalHeight || 42)
        );
      }
    }
  }

  function startRenderLoop() {
    if (!viewer.ready || viewer.rafId || !isActive) return;
    const animate = () => {
      if (!isActive) {
        viewer.rafId = 0;
        return;
      }
      viewer.rafId = requestAnimationFrame(animate);
      viewer.controls.update();
      viewer.renderer.render(viewer.scene, viewer.camera);
    };
    animate();
  }

  function stopRenderLoop() {
    if (viewer.rafId) {
      cancelAnimationFrame(viewer.rafId);
      viewer.rafId = 0;
    }
  }

  async function initViewer() {
    if (!els.viewport) return;
    if (viewerInitPromise) return viewerInitPromise;

    viewerInitPromise = (async () => {
      try {
        const [THREE, { OrbitControls }] = await Promise.all([
          import('../lib/three.module.min.js'),
          import('../lib/OrbitControls.js'),
        ]);

        await new Promise((resolve) => requestAnimationFrame(resolve));
        const width = els.viewport.clientWidth || 480;
        const height = els.viewport.clientHeight || 540;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        els.viewport.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(36, width / height, 0.5, 3000);
        camera.up.set(0, 1, 0);

        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 1.35);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
        keyLight.position.set(120, 140, 220);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
        fillLight.position.set(-140, -100, 120);
        scene.add(fillLight);

        const backLight = new THREE.DirectionalLight(0xffffff, 0.6);
        backLight.position.set(0, -80, -200);
        scene.add(backLight);

        const modelGroup = new THREE.Group();
        scene.add(modelGroup);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.minDistance = 24;
        controls.maxDistance = 1400;
        controls.autoRotate = autoRotateEnabled;
        controls.autoRotateSpeed = 2.2;
        controls.addEventListener('start', () => {
          if (autoRotateEnabled) {
            setAutoRotate(false);
          }
        });

        viewer.THREE = THREE;
        viewer.scene = scene;
        viewer.camera = camera;
        viewer.renderer = renderer;
        viewer.controls = controls;
        viewer.modelGroup = modelGroup;
        viewer.lastW = Math.round(width);
        viewer.lastH = Math.round(height);
        viewer.ready = true;

        if (els.fallback) {
          els.fallback.hidden = true;
        }

        if (typeof ResizeObserver !== 'undefined') {
          viewer.resizeObserver = new ResizeObserver((entries) => {
            if (!isActive) return;
            for (const entry of entries) {
              const w = Math.round(entry.contentRect.width);
              const h = Math.round(entry.contentRect.height);
              if (w > 0 && h > 0 && (w !== viewer.lastW || h !== viewer.lastH) && viewer.renderer && viewer.camera) {
                viewer.lastW = w;
                viewer.lastH = h;
                viewer.camera.aspect = w / h;
                viewer.camera.updateProjectionMatrix();
                viewer.renderer.setSize(w, h, false);
                if (currentModel?.stats) {
                  rescaleCameraToDist(
                    computeFitDistance(currentModel.stats.totalWidth || 58, currentModel.stats.totalHeight || 42)
                  );
                }
              }
            }
          });
          viewer.resizeObserver.observe(els.viewport);
        }

        if (currentModel) {
          renderModelInViewer(currentModel, false);
        }
        setCameraView('iso');
        startRenderLoop();
      } catch (err) {
        viewer.ready = false;
        if (els.fallback) {
          els.fallback.hidden = false;
          const msg = err instanceof Error ? err.message : String(err);
          els.fallback.textContent = `此裝置不支援即時 3D 預覽（${msg}），但仍可直接下載 STL／3MF 檔案。`;
        }
      }
    })();

    return viewerInitPromise;
  }

  function rebuildModel(resetView = false) {
    const ctx = getContext();
    syncOptionUi();

    if (!ctx?.fonts) {
      currentModel = null;
      setButtonsEnabled(false);
      showError('字型仍在載入中，完成後即可生成 3D 鎖匙扣。');
      return;
    }

    if (!ctx.isValid) {
      currentModel = null;
      setButtonsEnabled(false);
      showError('牌面尚有無效或字庫未收錄之字元，請修正後再匯出 3D 模型。');
      return;
    }

    try {
      const signPolygons = buildSignPolygons(ctx.layoutId, ctx.signState, ctx.fonts, CONFIG);
      const model = buildKeychainModel(signPolygons, {
        ...options,
        colors: {
          white: CONFIG.plate.background,
          blue: CONFIG.colors.blue,
          red: CONFIG.colors.red,
        },
      });

      currentModel = model;
      needsRebuild = false;
      renderModelInViewer(model, !resetView);
      syncOptionUi();
      if (resetView) {
        setCameraView('iso');
      }

      if (!model.stats.hasText) {
        setButtonsEnabled(false);
        showError('目前牌面沒有任何文字，請先輸入文字後再匯出 3D 模型。');
      } else {
        setButtonsEnabled(true);
        showError('');
      }
    } catch (err) {
      currentModel = null;
      setButtonsEnabled(false);
      const msg = err instanceof Error ? err.message : String(err);
      showError(`3D 幾何生成失敗：${msg}`);
    }
  }

  function scheduleRebuild() {
    if (!isActive) {
      needsRebuild = true;
      return;
    }
    if (rebuildTimer) {
      clearTimeout(rebuildTimer);
    }
    rebuildTimer = setTimeout(() => {
      rebuildTimer = null;
      rebuildModel(false);
    }, 80);
  }

  function setActive(active) {
    const next = Boolean(active);
    if (next === isActive) return;
    isActive = next;

    if (!isActive) {
      stopRenderLoop();
      return;
    }

    const firstTime = !hasActivatedOnce;
    hasActivatedOnce = true;

    if (needsRebuild || !currentModel) {
      rebuildModel(firstTime);
    } else {
      syncOptionUi();
    }

    if (!viewer.ready) {
      initViewer();
    } else {
      requestAnimationFrame(() => {
        if (!isActive) return;
        syncRendererSize();
        startRenderLoop();
      });
    }
  }

  function setScaleValue(rawVal) {
    if (!Number.isFinite(rawVal)) return;
    const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(rawVal * 20) / 20));
    options.scale = clamped;
    rebuildModel(false);
  }

  async function handleExport(taskFn) {
    if (!currentModel || !currentModel.stats?.hasText || isExporting) return;
    isExporting = true;
    setButtonsEnabled(false);
    showError('');
    try {
      const result = await taskFn(currentModel, options);
      triggerBlobDownload(result.blob, result.filename);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showError(`檔案匯出失敗：${msg}`);
    } finally {
      isExporting = false;
      setButtonsEnabled(Boolean(currentModel?.stats?.hasText));
    }
  }

  // 綁定 UI 控制事件
  els.holeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.k3dHole;
      if (!next || next === options.holeMode) return;
      options.holeMode = next;
      rebuildModel(false);
    });
  });

  els.styleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.k3dStyle;
      if (!next || next === options.style) return;
      options.style = next;
      rebuildModel(false);
    });
  });

  els.thicknessBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.k3dThickness);
      if (!next || next === options.thickness) return;
      options.thickness = next;
      rebuildModel(false);
    });
  });

  els.colorModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.k3dColormode;
      if (!next || next === options.colorMode) return;
      options.colorMode = next;
      rebuildModel(false);
    });
  });

  els.scaleChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const val = parseFloat(chip.dataset.k3dScalePreset);
      if (Number.isFinite(val)) {
        setScaleValue(val);
      }
    });
  });

  if (els.scaleRange) {
    els.scaleRange.addEventListener('input', () => {
      setScaleValue(parseFloat(els.scaleRange.value));
    });
  }

  if (els.scaleNumber) {
    els.scaleNumber.addEventListener('change', () => {
      const parsed = parseFloat(els.scaleNumber.value);
      setScaleValue(Number.isFinite(parsed) ? parsed : options.scale);
    });
  }

  if (els.enSpacingRange) {
    els.enSpacingRange.addEventListener('input', () => {
      const val = parseFloat(els.enSpacingRange.value);
      if (!Number.isFinite(val)) return;
      setSliderProgress(
        els.enSpacingRange,
        val,
        CONFIG.englishSpacing.minScale,
        CONFIG.englishSpacing.maxScale
      );
      if (els.enSpacingVal) els.enSpacingVal.textContent = `${val.toFixed(1)}×`;
      if (typeof callbacks?.onEnSpacingScaleChange === 'function') {
        callbacks.onEnSpacingScaleChange(val);
      }
    });
  }

  if (els.strokeRange) {
    els.strokeRange.addEventListener('input', () => {
      const val = parseFloat(els.strokeRange.value);
      if (!Number.isFinite(val)) return;
      setSliderProgress(
        els.strokeRange,
        val,
        CONFIG.stroke.minScale,
        CONFIG.stroke.maxScale
      );
      if (els.strokeVal) els.strokeVal.textContent = `${val.toFixed(1)}×`;
      if (typeof callbacks?.onStrokeScaleChange === 'function') {
        callbacks.onStrokeScaleChange(val);
      }
    });
  }

  els.viewBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setAutoRotate(false);
      setCameraView(btn.dataset.k3dView || 'iso');
    });
  });

  if (els.btnAutoRotate) {
    els.btnAutoRotate.addEventListener('click', () => {
      setAutoRotate(!autoRotateEnabled);
    });
  }

  if (els.btn3mf) {
    els.btn3mf.addEventListener('click', () => handleExport(export3mfBlob));
  }
  if (els.btnSplitStl) {
    els.btnSplitStl.addEventListener('click', () => handleExport(exportSplitStlZipBlob));
  }
  if (els.btnSingleStl) {
    els.btnSingleStl.addEventListener('click', () => handleExport(exportSingleStlBlob));
  }

  syncOptionUi();

  return {
    notifySignChanged: () => scheduleRebuild(),
    setActive,
  };
}
