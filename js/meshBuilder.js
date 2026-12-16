import earcut from '../lib/earcut.js';

const INT_SCALE = 1000;
const VERTEX_QUANT = 10000;
const MIN_TRI_AREA_2D = 1e-10;
const MIN_TRI_AREA_3D_SQ = 1e-14;

/**
 * 計算 2D 環狀多邊形（Cartesian XY）的有向面積。
 * 正值為逆時針（CCW，外輪廓），負值為順時針（CW，內孔）。
 */
function ringSignedArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

/**
 * 去除連續重複頂點，並確保環狀多邊形方向符合預期（CCW 或 CW）。
 */
function normalizeRing(points, wantCCW) {
  const deduped = [];
  for (const pt of points) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.abs(prev.x - pt.x) > 1e-6 || Math.abs(prev.y - pt.y) > 1e-6) {
      deduped.push({ x: pt.x, y: pt.y });
    }
  }
  if (deduped.length >= 2) {
    const first = deduped[0];
    const last = deduped[deduped.length - 1];
    if (Math.abs(first.x - last.x) <= 1e-6 && Math.abs(first.y - last.y) <= 1e-6) {
      deduped.pop();
    }
  }
  if (deduped.length < 3) {
    return null;
  }
  const area = ringSignedArea(deduped);
  if (Math.abs(area) < 1e-8) {
    return null;
  }
  if ((wantCCW && area < 0) || (!wantCCW && area > 0)) {
    deduped.reverse();
  }
  return deduped;
}

function intPathToRing(intPath, wantCCW) {
  const pts = intPath.map((pt) => ({
    x: pt.X / INT_SCALE,
    y: pt.Y / INT_SCALE,
  }));
  return normalizeRing(pts, wantCCW);
}

function ringToIntPath(ring) {
  return ring.map((pt) => ({
    X: Math.round(pt.x * INT_SCALE),
    Y: Math.round(pt.y * INT_SCALE),
  }));
}

/**
 * 產生逆時針圓角矩形（左下角為 (0, 0)，右上角為 (width, height)）。
 */
function createRoundedRectRing(width, height, radius, cornerSteps = 12) {
  const r = Math.max(0, Math.min(radius, width / 2 - 0.01, height / 2 - 0.01));
  if (r <= 1e-4) {
    return normalizeRing(
      [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: height },
        { x: 0, y: height },
      ],
      true
    );
  }

  const pts = [];
  const addArc = (cx, cy, startAngle, endAngle) => {
    for (let i = 0; i <= cornerSteps; i += 1) {
      const t = i / cornerSteps;
      const a = startAngle + (endAngle - startAngle) * t;
      pts.push({
        x: cx + r * Math.cos(a),
        y: cy + r * Math.sin(a),
      });
    }
  };

  // 逆時針繞行：右下 -> 右上 -> 左上 -> 左下
  addArc(width - r, r, -Math.PI / 2, 0);
  addArc(width - r, height - r, 0, Math.PI / 2);
  addArc(r, height - r, Math.PI / 2, Math.PI);
  addArc(r, r, Math.PI, (Math.PI * 3) / 2);

  return normalizeRing(pts, true);
}

/**
 * 產生圓形多邊形（預設逆時針）。
 */
function createCircleRing(cx, cy, radius, segments = 48, wantCCW = true) {
  const pts = [];
  for (let i = 0; i < segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    pts.push({
      x: cx + radius * Math.cos(a),
      y: cy + radius * Math.sin(a),
    });
  }
  return normalizeRing(pts, wantCCW);
}

/**
 * 使用 ClipperLib 執行 2D 布林運算，回傳 IntPoint[][]。
 */
function runClipperPaths(subjectPaths, clipPaths, clipType, fillType = null) {
  const ClipperLib = globalThis.ClipperLib;
  if (!ClipperLib) {
    throw new Error('缺少 ClipperLib 幾何引擎');
  }
  const ft = fillType ?? ClipperLib.PolyFillType.pftNonZero;
  const clipper = new ClipperLib.Clipper();
  if (subjectPaths && subjectPaths.length > 0) {
    clipper.AddPaths(subjectPaths, ClipperLib.PolyType.ptSubject, true);
  }
  if (clipPaths && clipPaths.length > 0) {
    clipper.AddPaths(clipPaths, ClipperLib.PolyType.ptClip, true);
  }
  const solution = new ClipperLib.Paths();
  clipper.Execute(clipType, solution, ft, ft);
  return solution;
}

/**
 * 將 IntPoint[][] 轉為 Clipper PolyTree（精確區分外輪廓、內孔與巢狀島嶼）。
 */
function pathsToPolyTree(paths) {
  const ClipperLib = globalThis.ClipperLib;
  const tree = new ClipperLib.PolyTree();
  if (!paths || paths.length === 0) {
    return tree;
  }
  const simplified = ClipperLib.Clipper.SimplifyPolygons(paths, ClipperLib.PolyFillType.pftNonZero);
  const cleaned = ClipperLib.Clipper.CleanPolygons(simplified, 2); // 0.002 mm 微線段清理
  if (!cleaned || cleaned.length === 0) {
    return tree;
  }
  const clipper = new ClipperLib.Clipper();
  clipper.AddPaths(cleaned, ClipperLib.PolyType.ptSubject, true);
  clipper.Execute(
    ClipperLib.ClipType.ctUnion,
    tree,
    ClipperLib.PolyFillType.pftNonZero,
    ClipperLib.PolyFillType.pftNonZero
  );
  return tree;
}

/**
 * 對單一外輪廓 + 多個內孔進行 2D 三角化，回傳局部三角形索引陣列 [[a, b, c], ...] 與合併頂點表。
 */
function triangulatePolygonWithHoles(outerRing, holeRings) {
  const coords = [];
  const allPoints = [];
  const holeIndices = [];

  for (const pt of outerRing) {
    coords.push(pt.x, pt.y);
    allPoints.push(pt);
  }

  for (const hole of holeRings) {
    if (!hole || hole.length < 3) continue;
    holeIndices.push(allPoints.length);
    for (const pt of hole) {
      coords.push(pt.x, pt.y);
      allPoints.push(pt);
    }
  }

  const rawIndices = earcut(coords, holeIndices.length > 0 ? holeIndices : null, 2);
  const triangles = [];

  for (let i = 0; i + 2 < rawIndices.length; i += 3) {
    const i0 = rawIndices[i];
    const i1 = rawIndices[i + 1];
    const i2 = rawIndices[i + 2];
    const p0 = allPoints[i0];
    const p1 = allPoints[i1];
    const p2 = allPoints[i2];
    if (!p0 || !p1 || !p2) continue;

    // 確保 2D 叉積為正（+Z 法線）；退化零面積三角形直接捨棄
    const cross = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
    if (Math.abs(cross) <= MIN_TRI_AREA_2D) {
      continue;
    }
    if (cross > 0) {
      triangles.push([p0, p1, p2]);
    } else {
      triangles.push([p0, p2, p1]);
    }
  }

  return triangles;
}

/**
 * 帶頂點去重的 Indexed Triangle Mesh 建構器（確保共邊頂點索引一致，實現水密流形）。
 */
class IndexedMeshBuilder {
  constructor() {
    this.vertexMap = new Map();
    this.vertices = [];
    this.indices = [];
  }

  addVertex(x, y, z) {
    const qx = Math.round(x * VERTEX_QUANT);
    const qy = Math.round(y * VERTEX_QUANT);
    const qz = Math.round(z * VERTEX_QUANT);
    const key = `${qx},${qy},${qz}`;
    const existing = this.vertexMap.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const idx = this.vertices.length / 3;
    this.vertices.push(qx / VERTEX_QUANT, qy / VERTEX_QUANT, qz / VERTEX_QUANT);
    this.vertexMap.set(key, idx);
    return idx;
  }

  addTrianglePoints(a, b, c) {
    const ia = this.addVertex(a.x, a.y, a.z);
    const ib = this.addVertex(b.x, b.y, b.z);
    const ic = this.addVertex(c.x, c.y, c.z);
    if (ia === ib || ib === ic || ia === ic) {
      return;
    }
    const ux = this.vertices[ib * 3] - this.vertices[ia * 3];
    const uy = this.vertices[ib * 3 + 1] - this.vertices[ia * 3 + 1];
    const uz = this.vertices[ib * 3 + 2] - this.vertices[ia * 3 + 2];
    const vx = this.vertices[ic * 3] - this.vertices[ia * 3];
    const vy = this.vertices[ic * 3 + 1] - this.vertices[ia * 3 + 1];
    const vz = this.vertices[ic * 3 + 2] - this.vertices[ia * 3 + 2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz <= MIN_TRI_AREA_3D_SQ) {
      return;
    }
    this.indices.push(ia, ib, ic);
  }

  emitHorizontalFace(outerRing, holeRings, z, flipNormal) {
    const tris = triangulatePolygonWithHoles(outerRing, holeRings);
    for (const [p0, p1, p2] of tris) {
      if (flipNormal) {
        this.addTrianglePoints(
          { x: p0.x, y: p0.y, z },
          { x: p2.x, y: p2.y, z },
          { x: p1.x, y: p1.y, z }
        );
      } else {
        this.addTrianglePoints(
          { x: p0.x, y: p0.y, z },
          { x: p1.x, y: p1.y, z },
          { x: p2.x, y: p2.y, z }
        );
      }
    }
  }

  /**
   * 沿著有序環狀輪廓於 z0 -> z1 建立垂直側壁。
   * 呼叫者須確保：實體外輪廓為 CCW、實體內孔為 CW，則法線必定朝實體外部。
   */
  emitSideWall(ring, z0, z1) {
    for (let i = 0; i < ring.length; i += 1) {
      const p0 = ring[i];
      const p1 = ring[(i + 1) % ring.length];
      const v00 = { x: p0.x, y: p0.y, z: z0 };
      const v10 = { x: p1.x, y: p1.y, z: z0 };
      const v11 = { x: p1.x, y: p1.y, z: z1 };
      const v01 = { x: p0.x, y: p0.y, z: z1 };
      this.addTrianglePoints(v00, v10, v11);
      this.addTrianglePoints(v00, v11, v01);
    }
  }

  mergeMesh(otherMesh) {
    const v = otherMesh.vertices;
    const idx = otherMesh.indices;
    for (let i = 0; i < idx.length; i += 3) {
      const ia = idx[i] * 3;
      const ib = idx[i + 1] * 3;
      const ic = idx[i + 2] * 3;
      this.addTrianglePoints(
        { x: v[ia], y: v[ia + 1], z: v[ia + 2] },
        { x: v[ib], y: v[ib + 1], z: v[ib + 2] },
        { x: v[ic], y: v[ic + 1], z: v[ic + 2] }
      );
    }
  }

  build() {
    return {
      vertices: new Float32Array(this.vertices),
      indices: new Uint32Array(this.indices),
    };
  }
}

/**
 * 將 Clipper PolyTree（支援任意深度巢狀孔洞與島嶼）拉伸為 [z0, z1] 的閉合水密網格。
 */
function extrudePolyTreeToBuilder(polyTree, z0, z1, builder) {
  const processOuterNode = (node) => {
    const outerRing = intPathToRing(node.Contour(), true);
    if (!outerRing) return;

    const holeRings = [];
    const childNodes = node.Childs();
    for (const child of childNodes) {
      const holeRing = intPathToRing(child.Contour(), false);
      if (holeRing) {
        holeRings.push(holeRing);
        builder.emitSideWall(holeRing, z0, z1);
      }
      // 孔洞內的島嶼（孫節點）為獨立的外輪廓
      for (const island of child.Childs()) {
        processOuterNode(island);
      }
    }

    builder.emitSideWall(outerRing, z0, z1);
    builder.emitHorizontalFace(outerRing, holeRings, z1, false);
    builder.emitHorizontalFace(outerRing, holeRings, z0, true);
  };

  for (const topNode of polyTree.Childs()) {
    processOuterNode(topNode);
  }
}

function extrudePolyTree(polyTree, z0, z1) {
  const builder = new IndexedMeshBuilder();
  extrudePolyTreeToBuilder(polyTree, z0, z1, builder);
  return builder.build();
}

/**
 * 建構「平面鑲嵌（正面朝下印）」底板：
 * - Z = z0 ~ zRecess 為實心底板
 * - Z = zRecess ~ zTop 為文字／外框凹槽（共用完全一致的頂點環，保證 100% 流形水密）
 */
function buildInlayBaseMesh(basePolyTree, allTextPolyTree, z0, zRecess, zTop) {
  const textTopNodes = allTextPolyTree ? allTextPolyTree.Childs() : [];
  if (textTopNodes.length === 0) {
    return extrudePolyTree(basePolyTree, z0, zTop);
  }

  const builder = new IndexedMeshBuilder();

  // 1. 底板外輪廓與鎖匙扣內孔（底面 z0 + 外側壁 z0..zTop + 蒐集頂面孔洞）
  const baseOuterNodes = basePolyTree.Childs();
  for (let idx = 0; idx < baseOuterNodes.length; idx += 1) {
    const baseNode = baseOuterNodes[idx];
    const baseOuter = intPathToRing(baseNode.Contour(), true);
    if (!baseOuter) continue;

    const baseHoles = [];
    for (const child of baseNode.Childs()) {
      const holeRing = intPathToRing(child.Contour(), false);
      if (holeRing) {
        baseHoles.push(holeRing);
        builder.emitSideWall(holeRing, z0, zTop);
      }
      for (const island of child.Childs()) {
        extrudePolyTreeToBuilder({ Childs: () => [island] }, z0, zTop, builder);
      }
    }

    builder.emitSideWall(baseOuter, z0, zTop);
    builder.emitHorizontalFace(baseOuter, baseHoles, z0, true);

    // 主牌面頂層：除了原本的鎖匙扣內孔外，加上文字第一層外輪廓作為凹槽孔洞
    if (idx === 0) {
      const topHoles = [...baseHoles];
      for (const txtNode of textTopNodes) {
        const pocketBoundaryForBase = intPathToRing(txtNode.Contour(), false);
        if (pocketBoundaryForBase) {
          topHoles.push(pocketBoundaryForBase);
        }
      }
      builder.emitHorizontalFace(baseOuter, topHoles, zTop, false);
    } else {
      builder.emitHorizontalFace(baseOuter, baseHoles, zTop, false);
    }
  }

  // 2. 文字凹槽底面（zRecess，朝上 +Z）、凹槽側壁（zRecess..zTop）與字內白色島嶼（zRecess..zTop）
  const processPocketNode = (txtNode) => {
    // 文字外輪廓：對文字本身為 CCW，對凹槽底面（朝上 +Z）亦為 CCW，對底板側壁為 CW 孔洞
    const floorOuter = intPathToRing(txtNode.Contour(), true);
    const wallHole = intPathToRing(txtNode.Contour(), false);
    if (!floorOuter || !wallHole) return;

    const floorHoles = [];
    builder.emitSideWall(wallHole, zRecess, zTop);

    for (const islandNode of txtNode.Childs()) {
      // 字內孔洞（如「口」「O」中間）對文字而言是 CW，對底板而言是凸起的白色島嶼（CCW）
      const floorHole = intPathToRing(islandNode.Contour(), false);
      const islandOuter = intPathToRing(islandNode.Contour(), true);
      if (floorHole && islandOuter) {
        floorHoles.push(floorHole);
        builder.emitSideWall(islandOuter, zRecess, zTop);

        // 島嶼的頂面（zTop，朝上 +Z），其內部若有孫孔洞（如「回」字內框）再遞迴挖槽
        const islandTopHoles = [];
        for (const innerPocketNode of islandNode.Childs()) {
          const innerHole = intPathToRing(innerPocketNode.Contour(), false);
          if (innerHole) {
            islandTopHoles.push(innerHole);
          }
          processPocketNode(innerPocketNode);
        }
        builder.emitHorizontalFace(islandOuter, islandTopHoles, zTop, false);
      }
    }

    builder.emitHorizontalFace(floorOuter, floorHoles, zRecess, false);
  };

  for (const txtNode of textTopNodes) {
    processPocketNode(txtNode);
  }

  return builder.build();
}

/**
 * 建構底板（含可選左上角外凸吊耳或左上內孔）之 2D Clipper 多邊形與文字安全遮罩。
 */
function buildBasePlateGeometry(plateW, plateH, cornerR, scale, holeMode) {
  const ClipperLib = globalThis.ClipperLib;
  const plateRing = createRoundedRectRing(plateW, plateH, cornerR, 14);
  const plateInt = [ringToIntPath(plateRing)];

  const holeDia = holeMode === 'none' ? 0 : Math.min(8.0, Math.max(3.0, 3.5 * scale));
  const holeR = holeDia / 2;

  let basePaths = plateInt;
  let innerHoleClearanceInt = null;

  if (holeMode === 'inner') {
    const margin = Math.max(holeR + 1.6, Math.min(12.0, 4.0 * scale));
    const cx = margin;
    const cy = plateH - margin;
    const holeRing = createCircleRing(cx, cy, holeR, 48, true);
    basePaths = runClipperPaths(plateInt, [ringToIntPath(holeRing)], ClipperLib.ClipType.ctDifference);

    const clearanceRing = createCircleRing(cx, cy, holeR + 0.15, 48, true);
    innerHoleClearanceInt = [ringToIntPath(clearanceRing)];
  } else if (holeMode === 'lug') {
    const wall = Math.min(4.0, Math.max(2.0, 2.2 * scale));
    const lugOuterR = holeR + wall;
    const cx = Math.max(lugOuterR * 0.72, 2.8 * Math.min(scale, 2.0));
    const cy = plateH + holeR + 0.45;

    const lugOuterRing = createCircleRing(cx, cy, lugOuterR, 48, true);
    const joinBottomY = Math.max(plateH * 0.5, plateH - cornerR - 1.5);
    const joinRightX = Math.min(plateW - cornerR, Math.max(cornerR + 2.0, cx + lugOuterR + 1.8));
    const connectorRing = normalizeRing(
      [
        { x: 0, y: joinBottomY },
        { x: joinRightX, y: joinBottomY },
        { x: joinRightX, y: plateH },
        { x: cx + lugOuterR * 0.96, y: cy },
        { x: cx - lugOuterR * 0.96, y: cy },
        { x: 0, y: plateH - cornerR * 0.5 },
      ],
      true
    );

    const unioned = runClipperPaths(
      plateInt,
      [ringToIntPath(lugOuterRing), ringToIntPath(connectorRing)],
      ClipperLib.ClipType.ctUnion
    );
    const holeRing = createCircleRing(cx, cy, holeR, 48, true);
    basePaths = runClipperPaths(unioned, [ringToIntPath(holeRing)], ClipperLib.ClipType.ctDifference);
  }

  // 安全遮罩：向內縮 0.15 mm，避免平面鑲嵌模式下文字頂到牌面外緣或鎖匙扣內孔
  const co = new ClipperLib.ClipperOffset(2.0, 0.01 * INT_SCALE);
  co.AddPaths(plateInt, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  const insetSolution = new ClipperLib.Paths();
  co.Execute(insetSolution, -0.15 * INT_SCALE);

  let safeMaskPaths = insetSolution;
  if (innerHoleClearanceInt) {
    safeMaskPaths = runClipperPaths(
      safeMaskPaths,
      innerHoleClearanceInt,
      ClipperLib.ClipType.ctDifference
    );
  }

  return {
    basePolyTree: pathsToPolyTree(basePaths),
    safeMaskPaths,
    innerHoleClearanceInt,
    holeDia,
  };
}

/**
 * 將原始 SVG 多邊形轉換為 3D 座標系並進行縮放與安全裁切。
 */
function prepareColorIntPaths(rawPolys, srcScale, plateHeight, scale, safeMaskPaths, innerHoleClearanceInt, clipToPlate) {
  const ClipperLib = globalThis.ClipperLib;
  if (!rawPolys || rawPolys.length === 0) {
    return [];
  }

  const transformed = [];
  for (const poly of rawPolys) {
    if (!poly || poly.length < 3) continue;
    const pts = poly.map((pt) => ({
      x: (pt.X / srcScale) * scale,
      y: (plateHeight - pt.Y / srcScale) * scale,
    }));
    // 保留原始內外方向（SVG Y-down 翻轉為 Y-up 後反轉）
    const origAreaSign = ringSignedArea(
      poly.map((pt) => ({ x: pt.X / srcScale, y: pt.Y / srcScale }))
    );
    // 在 SVG Y-down 中正面積（文字外框）對應 Y-up 應為 CCW (>0)，負面積（字內孔）對應為 CW (<0)
    const wantCCW = origAreaSign >= 0;
    const ring = normalizeRing(pts, wantCCW);
    if (ring) {
      transformed.push(ringToIntPath(ring));
    }
  }

  if (transformed.length === 0) {
    return [];
  }

  let unioned = runClipperPaths(transformed, null, ClipperLib.ClipType.ctUnion);
  if (clipToPlate && safeMaskPaths && safeMaskPaths.length > 0) {
    unioned = runClipperPaths(unioned, safeMaskPaths, ClipperLib.ClipType.ctIntersection);
  } else if (innerHoleClearanceInt) {
    unioned = runClipperPaths(unioned, innerHoleClearanceInt, ClipperLib.ClipType.ctDifference);
  }
  return unioned;
}

/**
 * 平移所有網格使其 XY 最小值對齊 (0, 0)，同時保持各部件相對座標完全一致。
 */
function computeAndShiftOrigin(meshes) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const mesh of meshes) {
    if (!mesh || !mesh.vertices) continue;
    const v = mesh.vertices;
    for (let i = 0; i < v.length; i += 3) {
      if (v[i] < minX) minX = v[i];
      if (v[i] > maxX) maxX = v[i];
      if (v[i + 1] < minY) minY = v[i + 1];
      if (v[i + 1] > maxY) maxY = v[i + 1];
      if (v[i + 2] > maxZ) maxZ = v[i + 2];
    }
  }

  if (!Number.isFinite(minX)) {
    return { totalWidth: 0, totalHeight: 0, totalDepth: 0 };
  }

  const dx = Math.abs(minX) > 1e-6 ? -minX : 0;
  const dy = Math.abs(minY) > 1e-6 ? -minY : 0;

  if (dx !== 0 || dy !== 0) {
    for (const mesh of meshes) {
      if (!mesh || !mesh.vertices) continue;
      const v = mesh.vertices;
      for (let i = 0; i < v.length; i += 3) {
        v[i] = Math.round((v[i] + dx) * VERTEX_QUANT) / VERTEX_QUANT;
        v[i + 1] = Math.round((v[i + 1] + dy) * VERTEX_QUANT) / VERTEX_QUANT;
      }
    }
  }

  return {
    totalWidth: Math.round((maxX - minX) * 100) / 100,
    totalHeight: Math.round((maxY - minY) * 100) / 100,
    totalDepth: Math.round(maxZ * 100) / 100,
  };
}

/**
 * 依設定與多邊形資料建構 3D 鎖匙扣各分色水密網格與單一合併 STL 網格。
 *
 * @param {ReturnType<import('./renderSvg.js').buildSignPolygons>} signPolygons
 * @param {{
 *   scale?: number,
 *   thickness?: number,
 *   style?: 'emboss'|'inlay',
 *   holeMode?: 'lug'|'inner'|'none',
 *   colorMode?: '3color'|'2color',
 *   reliefHeight?: number,
 *   inlayDepth?: number,
 *   colors?: { white?: string, blue?: string, red?: string },
 * }} [options]
 */
export function buildKeychainModel(signPolygons, options = {}) {
  const ClipperLib = globalThis.ClipperLib;
  if (!ClipperLib) {
    throw new Error('ClipperLib 尚未載入，無法建立 3D 模型');
  }

  const scale = Math.min(4.0, Math.max(0.75, Number(options.scale) || 1.0));
  const thickness = Number(options.thickness) === 3 ? 3 : 2;
  const style = options.style === 'inlay' ? 'inlay' : 'emboss';
  const holeMode = ['lug', 'inner', 'none'].includes(options.holeMode) ? options.holeMode : 'lug';
  const colorMode = options.colorMode === '2color' ? '2color' : '3color';
  const reliefHeight = Number(options.reliefHeight) > 0 ? Number(options.reliefHeight) : 1.0;
  const inlayDepth = Number(options.inlayDepth) > 0 ? Number(options.inlayDepth) : 0.6;
  const palette = {
    white: options.colors?.white || '#FFFFFF',
    blue: options.colors?.blue || '#1A3FBF',
    red: options.colors?.red || '#D71920',
  };

  const plateW = signPolygons.plateWidth * scale;
  const plateH = signPolygons.plateHeight * scale;
  const cornerR = signPolygons.cornerRadius * scale;
  const srcScale = signPolygons.clipperScale || 1000;

  const { basePolyTree, safeMaskPaths, innerHoleClearanceInt, holeDia } = buildBasePlateGeometry(
    plateW,
    plateH,
    cornerR,
    scale,
    holeMode
  );

  const clipToPlate = style === 'inlay';
  const redPaths = prepareColorIntPaths(
    signPolygons.colors?.red,
    srcScale,
    signPolygons.plateHeight,
    scale,
    safeMaskPaths,
    innerHoleClearanceInt,
    clipToPlate
  );
  let bluePaths = prepareColorIntPaths(
    signPolygons.colors?.blue,
    srcScale,
    signPolygons.plateHeight,
    scale,
    safeMaskPaths,
    innerHoleClearanceInt,
    clipToPlate
  );

  // 防止紅藍雙色彼此重疊（確保多色列印無共體干涉）
  if (redPaths.length > 0 && bluePaths.length > 0) {
    bluePaths = runClipperPaths(bluePaths, redPaths, ClipperLib.ClipType.ctDifference);
  }

  const allTextPaths =
    redPaths.length > 0 && bluePaths.length > 0
      ? runClipperPaths(redPaths, bluePaths, ClipperLib.ClipType.ctUnion)
      : redPaths.length > 0
        ? redPaths
        : bluePaths;

  const hasText = allTextPaths.length > 0;
  const allTextPolyTree = hasText ? pathsToPolyTree(allTextPaths) : null;

  const parts = [];
  let singleStlMesh = null;

  if (style === 'inlay') {
    const zRecess = Math.max(0.4, thickness - inlayDepth);
    const zTop = thickness;
    const baseMesh = buildInlayBaseMesh(basePolyTree, allTextPolyTree, 0, zRecess, zTop);
    parts.push({
      id: 'base',
      name: '白底板 (Base)',
      colorHex: palette.white,
      extruder: 1,
      mesh: baseMesh,
    });
    singleStlMesh = {
      vertices: new Float32Array(baseMesh.vertices),
      indices: new Uint32Array(baseMesh.indices),
    };

    if (colorMode === '2color') {
      if (hasText) {
        const textMesh = extrudePolyTree(allTextPolyTree, zRecess, zTop);
        if (textMesh.indices.length > 0) {
          parts.push({
            id: 'text',
            name: '文字層 (Text)',
            colorHex: bluePaths.length > 0 ? palette.blue : palette.red,
            extruder: 2,
            mesh: textMesh,
          });
        }
      }
    } else {
      let nextExtruder = 2;
      if (bluePaths.length > 0) {
        const blueMesh = extrudePolyTree(pathsToPolyTree(bluePaths), zRecess, zTop);
        if (blueMesh.indices.length > 0) {
          parts.push({
            id: 'blue',
            name: '藍字 (Blue)',
            colorHex: palette.blue,
            extruder: nextExtruder,
            mesh: blueMesh,
          });
          nextExtruder += 1;
        }
      }
      if (redPaths.length > 0) {
        const redMesh = extrudePolyTree(pathsToPolyTree(redPaths), zRecess, zTop);
        if (redMesh.indices.length > 0) {
          parts.push({
            id: 'red',
            name: '紅字 (Red)',
            colorHex: palette.red,
            extruder: nextExtruder,
            mesh: redMesh,
          });
        }
      }
    }
  } else {
    // 立體浮雕模式：底板 Z = 0..thickness；文字 Z = thickness..thickness + reliefHeight
    const zBaseTop = thickness;
    const zTextTop = thickness + reliefHeight;
    const baseMesh = extrudePolyTree(basePolyTree, 0, zBaseTop);

    parts.push({
      id: 'base',
      name: '白底板 (Base)',
      colorHex: palette.white,
      extruder: 1,
      mesh: baseMesh,
    });

    const singleBuilder = new IndexedMeshBuilder();
    singleBuilder.mergeMesh(baseMesh);

    if (hasText) {
      // 單一合併 STL 向下重疊 0.02 mm，確保無縫連成一體
      const overlapTextMesh = extrudePolyTree(allTextPolyTree, zBaseTop - 0.02, zTextTop);
      singleBuilder.mergeMesh(overlapTextMesh);
    }
    singleStlMesh = singleBuilder.build();

    if (colorMode === '2color') {
      if (hasText) {
        const textMesh = extrudePolyTree(allTextPolyTree, zBaseTop, zTextTop);
        if (textMesh.indices.length > 0) {
          parts.push({
            id: 'text',
            name: '文字層 (Text)',
            colorHex: bluePaths.length > 0 ? palette.blue : palette.red,
            extruder: 2,
            mesh: textMesh,
          });
        }
      }
    } else {
      let nextExtruder = 2;
      if (bluePaths.length > 0) {
        const blueMesh = extrudePolyTree(pathsToPolyTree(bluePaths), zBaseTop, zTextTop);
        if (blueMesh.indices.length > 0) {
          parts.push({
            id: 'blue',
            name: '藍字 (Blue)',
            colorHex: palette.blue,
            extruder: nextExtruder,
            mesh: blueMesh,
          });
          nextExtruder += 1;
        }
      }
      if (redPaths.length > 0) {
        const redMesh = extrudePolyTree(pathsToPolyTree(redPaths), zBaseTop, zTextTop);
        if (redMesh.indices.length > 0) {
          parts.push({
            id: 'red',
            name: '紅字 (Red)',
            colorHex: palette.red,
            extruder: nextExtruder,
            mesh: redMesh,
          });
        }
      }
    }
  }

  const allMeshes = [...parts.map((p) => p.mesh), singleStlMesh];
  const bboxStats = computeAndShiftOrigin(allMeshes);

  const triangleCount = parts.reduce((sum, p) => sum + p.mesh.indices.length / 3, 0);

  return {
    parts,
    singleStlMesh,
    stats: {
      plateWidth: Math.round(plateW * 100) / 100,
      plateHeight: Math.round(plateH * 100) / 100,
      totalWidth: bboxStats.totalWidth,
      totalHeight: bboxStats.totalHeight,
      totalDepth: bboxStats.totalDepth,
      holeDiameter: Math.round(holeDia * 100) / 100,
      triangleCount,
      hasText,
    },
  };
}
