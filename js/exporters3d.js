function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getJsZip() {
  const JSZipCtor = globalThis.JSZip;
  if (!JSZipCtor) {
    throw new Error('JSZip 函式庫尚未載入，無法打包 ZIP／3MF 檔案');
  }
  return JSZipCtor;
}

/**
 * 組合一致的輸出檔名前綴。
 */
export function buildFilenamePrefix(options = {}) {
  const scale = Math.min(4.0, Math.max(0.75, Number(options.scale) || 1.0));
  const scaleStr = Number(scale.toFixed(2)).toString();
  const thicknessLabel = Number(options.thickness) === 3 ? '厚底3mm' : '薄底2mm';
  const styleLabel = options.style === 'inlay' ? '鑲嵌' : '浮雕';
  return `minibus-sign_${scaleStr}x_${thicknessLabel}_${styleLabel}`;
}

/**
 * 將 Indexed Mesh 編碼為標準 Binary STL ArrayBuffer（單位：mm）。
 */
export function encodeBinaryStl(mesh, headerText = 'HK Minibus Sign 3D Generator') {
  const vertices = mesh?.vertices;
  const indices = mesh?.indices;
  const triCount = indices ? Math.floor(indices.length / 3) : 0;
  const byteLength = 84 + triCount * 50;
  const buffer = new ArrayBuffer(byteLength);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const encoder = new TextEncoder();
  const headerBytes = encoder.encode(headerText.slice(0, 79));
  new Uint8Array(buffer, 0, 80).set(headerBytes);

  view.setUint32(80, triCount, true);

  let offset = 84;
  for (let i = 0; i < triCount; i += 1) {
    const ia = indices[i * 3] * 3;
    const ib = indices[i * 3 + 1] * 3;
    const ic = indices[i * 3 + 2] * 3;

    const ax = vertices[ia];
    const ay = vertices[ia + 1];
    const az = vertices[ia + 2];
    const bx = vertices[ib];
    const by = vertices[ib + 1];
    const bz = vertices[ib + 2];
    const cx = vertices[ic];
    const cy = vertices[ic + 1];
    const cz = vertices[ic + 2];

    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;

    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-12) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else {
      nx = 0;
      ny = 0;
      nz = 1;
    }

    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);

    view.setFloat32(offset + 12, ax, true);
    view.setFloat32(offset + 16, ay, true);
    view.setFloat32(offset + 20, az, true);

    view.setFloat32(offset + 24, bx, true);
    view.setFloat32(offset + 28, by, true);
    view.setFloat32(offset + 32, bz, true);

    view.setFloat32(offset + 36, cx, true);
    view.setFloat32(offset + 40, cy, true);
    view.setFloat32(offset + 44, cz, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return buffer;
}

/**
 * 取得模型所有頂點之精確最大 Y 與最大 Z，用於平面鑲嵌款自動翻轉為正面朝下貼齊 Z = 0。
 */
function getModelMaxYZ(model) {
  let maxY = 0;
  let maxZ = 0;
  const meshes = [
    ...(model?.parts || []).map((p) => p.mesh),
    model?.singleStlMesh,
  ];
  for (const mesh of meshes) {
    if (!mesh?.vertices) continue;
    const v = mesh.vertices;
    for (let i = 0; i < v.length; i += 3) {
      if (v[i + 1] > maxY) maxY = v[i + 1];
      if (v[i + 2] > maxZ) maxZ = v[i + 2];
    }
  }
  return { maxY, maxZ };
}

/**
 * 繞 X 軸剛體旋轉 180°（行列式 = +1，維持法線朝外與不鏡像）：
 * (x, y, z) -> (x, maxY - y, maxZ - z)，讓平面鑲嵌款匯出時正面朝下貼齊 Z = 0。
 */
function rotateMeshFaceDown(mesh, maxY, maxZ) {
  const src = mesh.vertices;
  const rotated = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    rotated[i] = src[i];
    rotated[i + 1] = maxY - src[i + 1];
    rotated[i + 2] = maxZ - src[i + 2];
  }
  return {
    vertices: rotated,
    indices: mesh.indices,
  };
}

function getExportMesh(mesh, model, options) {
  if (options?.style !== 'inlay') {
    return mesh;
  }
  const { maxY, maxZ } = getModelMaxYZ(model);
  return rotateMeshFaceDown(mesh, maxY, maxZ);
}

/**
 * 匯出單一合併 STL Blob（供單色列印或 Z 軸換層印用）。
 */
export function exportSingleStlBlob(model, options = {}) {
  if (!model?.singleStlMesh || model.singleStlMesh.indices.length === 0) {
    throw new Error('沒有可匯出的 3D 網格資料');
  }
  const prefix = buildFilenamePrefix(options);
  const suffix = options.style === 'inlay' ? 'engraved' : 'all';
  const exportMesh = getExportMesh(model.singleStlMesh, model, options);
  const stlBuf = encodeBinaryStl(exportMesh, `${prefix}_${suffix}`);
  return {
    blob: new Blob([stlBuf], { type: 'model/stl' }),
    filename: `${prefix}_${suffix}.stl`,
  };
}

/**
 * 匯出依顏色分檔的 STL ZIP 壓縮包。
 */
export async function exportSplitStlZipBlob(model, options = {}) {
  const JSZip = getJsZip();
  if (!model?.parts || model.parts.length === 0) {
    throw new Error('沒有可匯出的分色 STL 部件');
  }

  const prefix = buildFilenamePrefix(options);
  const zip = new JSZip();
  const isInlay = options?.style === 'inlay';
  const bounds = isInlay ? getModelMaxYZ(model) : null;

  for (const part of model.parts) {
    if (!part.mesh || part.mesh.indices.length === 0) continue;
    const partFilename = `${prefix}_${part.id}.stl`;
    const exportMesh = isInlay
      ? rotateMeshFaceDown(part.mesh, bounds.maxY, bounds.maxZ)
      : part.mesh;
    const stlBuf = encodeBinaryStl(exportMesh, `${prefix}_${part.id}`);
    zip.file(partFilename, stlBuf);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return {
    blob,
    filename: `${prefix}_分色STL.zip`,
  };
}

/**
 * 將 Indexed Mesh 序列化為 3MF <mesh> XML 字串。
 */
function build3mfMeshXml(mesh) {
  const v = mesh.vertices;
  const idx = mesh.indices;
  const vLines = [];
  for (let i = 0; i < v.length; i += 3) {
    vLines.push(
      `          <vertex x="${v[i].toFixed(4)}" y="${v[i + 1].toFixed(4)}" z="${v[i + 2].toFixed(4)}"/>`
    );
  }
  const tLines = [];
  for (let i = 0; i < idx.length; i += 3) {
    tLines.push(`          <triangle v1="${idx[i]}" v2="${idx[i + 1]}" v3="${idx[i + 2]}"/>`);
  }
  return [
    '      <mesh>',
    '        <vertices>',
    ...vLines,
    '        </vertices>',
    '        <triangles>',
    ...tLines,
    '        </triangles>',
    '      </mesh>',
  ].join('\n');
}

/**
 * 在瀏覽器組裝標準 + Creality Print / OrcaSlicer 相容的多色 3MF 檔案。
 * 所有分色子零件包裹於同一個父 <object> 組件內，確保文字座標鎖定不掉底。
 */
export async function export3mfBlob(model, options = {}) {
  const JSZip = getJsZip();
  const validParts = (model?.parts || []).filter((p) => p.mesh && p.mesh.indices.length > 0);
  if (validParts.length === 0) {
    throw new Error('沒有可匯出的 3MF 模型部件');
  }

  const prefix = buildFilenamePrefix(options);
  const colorLabel = `${validParts.length}色`;
  const assemblyId = 100;

  const baseMaterialNodes = validParts.map(
    (part) =>
      `        <base name="${escapeXml(part.name)}" displaycolor="${escapeXml(part.colorHex)}"/>`
  );

  const partObjectNodes = [];
  const componentRefs = [];
  const settingsPartNodes = [];

  const isInlay = options?.style === 'inlay';
  const bounds = isInlay ? getModelMaxYZ(model) : null;
  const identityTransform = '1 0 0 0 1 0 0 0 1 0 0 0';

  validParts.forEach((part, idx) => {
    const objId = idx + 2;
    const exportMesh = isInlay
      ? rotateMeshFaceDown(part.mesh, bounds.maxY, bounds.maxZ)
      : part.mesh;
    partObjectNodes.push(
      [
        `    <object id="${objId}" name="${escapeXml(part.name)}" type="model" pid="1" pindex="${idx}">`,
        build3mfMeshXml(exportMesh),
        '    </object>',
      ].join('\n')
    );
    componentRefs.push(`        <component objectid="${objId}" transform="${identityTransform}"/>`);
    settingsPartNodes.push(
      [
        `    <part id="${objId}" subtype="normal_part">`,
        `      <metadata key="name" value="${escapeXml(part.name)}"/>`,
        `      <metadata key="extruder" value="${part.extruder}"/>`,
        '    </part>',
      ].join('\n')
    );
  });

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>',
    '  <Default Extension="config" ContentType="application/xml"/>',
    '</Types>',
    '',
  ].join('\n');

  const relsXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>',
    '</Relationships>',
    '',
  ].join('\n');

  const modelXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<model unit="millimeter" xml:lang="zh-Hant-HK" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
    '  <metadata name="Title">HK Minibus Sign Keychain</metadata>',
    '  <metadata name="Application">minibus-sign-generator</metadata>',
    '  <resources>',
    '    <basematerials id="1">',
    ...baseMaterialNodes,
    '    </basematerials>',
    ...partObjectNodes,
    `    <object id="${assemblyId}" name="minibus-sign" type="model">`,
    '      <components>',
    ...componentRefs,
    '      </components>',
    '    </object>',
    '  </resources>',
    '  <build>',
    `    <item objectid="${assemblyId}" transform="${identityTransform}"/>`,
    '  </build>',
    '</model>',
    '',
  ].join('\n');

  const modelSettingsXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<config>',
    `  <object id="${assemblyId}">`,
    '    <metadata key="name" value="minibus-sign"/>',
    '    <metadata key="extruder" value="1"/>',
    ...settingsPartNodes,
    '  </object>',
    '</config>',
    '',
  ].join('\n');

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', relsXml);
  zip.file('3D/3dmodel.model', modelXml);
  zip.file('Metadata/model_settings.config', modelSettingsXml);

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return {
    blob,
    filename: `${prefix}_${colorLabel}.3mf`,
  };
}
