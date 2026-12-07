import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PMREMGenerator,
  PlaneGeometry,
  PointLight,
  Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { paletteToThreeColors, type ThemePalette3D } from "./theme-bridge";

export interface StudioEnvironmentHandle {
  target: WebGLRenderTarget;
  dispose: () => void;
}

/**
 * Menghasilkan environment map studio optik secara prosedural (0 kB aset `.hdr`
 * eksternal, 100% bekerja offline di PWA). Panel softbox studio diwarnai sangat
 * halus oleh palet tema aktif agar kaca 3D memantulkan kilau Fresnel yang
 * realistis baik di mode Terang maupun Gelap.
 */
export function createStudioEnvironment(
  renderer: WebGLRenderer,
  palette: ThemePalette3D,
): StudioEnvironmentHandle {
  const colors = paletteToThreeColors(palette);
  const envScene = new Scene();

  const shellGeo = new BoxGeometry(28, 20, 28);
  const shellColor = palette.dark
    ? new Color(0x0c111d)
    : new Color(0xe8f1fa);
  const shellMat = new MeshBasicMaterial({
    color: shellColor,
    side: BackSide,
  });
  envScene.add(new Mesh(shellGeo, shellMat));

  const panels: Array<{
    geo: PlaneGeometry;
    mat: MeshBasicMaterial;
  }> = [];

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    rot: [number, number, number],
    color: Color,
    boost: number,
  ) => {
    const geo = new PlaneGeometry(w, h);
    const boosted = color.clone().multiplyScalar(boost);
    const mat = new MeshBasicMaterial({ color: boosted, side: DoubleSide });
    const mesh = new Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(mesh);
    panels.push({ geo, mat });
  };

  // Softbox atas putih bersih (kilau tepi atas ala studio Apple)
  addPanel(
    18,
    12,
    [0, 9.2, 2],
    [Math.PI / 2, 0, 0],
    new Color(0xffffff),
    palette.dark ? 2.4 : 2.1,
  );
  // Key light kiri-atas (warna sky/canvas-a lembut)
  addPanel(
    10,
    12,
    [-11.5, 3, 4],
    [0, Math.PI / 2, 0],
    colors.glowA.clone().lerp(new Color(0xffffff), palette.dark ? 0.35 : 0.6),
    palette.dark ? 2.1 : 1.75,
  );
  // Rim light kanan (warna canvas-b / aksen lembut)
  addPanel(
    10,
    12,
    [11.5, 2.2, -2],
    [0, -Math.PI / 2, 0],
    colors.glowB.clone().lerp(new Color(0xffffff), palette.dark ? 0.3 : 0.55),
    palette.dark ? 1.9 : 1.65,
  );
  // Fill hangat bawah-belakang (sentuhan primary/accent)
  addPanel(
    14,
    8,
    [0, -5.5, -10.5],
    [0, 0, 0],
    colors.accent.clone().lerp(colors.glowC, 0.5).lerp(new Color(0xffffff), 0.35),
    palette.dark ? 1.5 : 1.2,
  );
  // Garis spekular tipis di depan atas untuk efek bevel tajam
  addPanel(
    16,
    2.4,
    [0, 5.2, 11.2],
    [0, Math.PI, 0],
    new Color(0xffffff),
    palette.dark ? 2.2 : 1.9,
  );

  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromScene(envScene, 0.035);

  shellGeo.dispose();
  shellMat.dispose();
  for (const panel of panels) {
    panel.geo.dispose();
    panel.mat.dispose();
  }
  pmrem.dispose();

  return {
    target,
    dispose: () => target.dispose(),
  };
}

export interface StudioLightRig {
  ambient: AmbientLight;
  key: DirectionalLight;
  rim: PointLight;
  fill: PointLight;
  syncTheme: (palette: ThemePalette3D) => void;
}

/**
 * Rig pencahayaan 3 titik studio yang seragam di seluruh panggung 3D.
 */
export function addStudioLights(
  scene: Scene,
  palette: ThemePalette3D,
): StudioLightRig {
  const ambient = new AmbientLight(0xffffff, 0.7);
  const key = new DirectionalLight(0xffffff, 1.85);
  key.position.set(5, 7, 8);

  const rim = new PointLight(0x88ccff, 18, 28, 1.6);
  rim.position.set(-6, 3.5, 4);

  const fill = new PointLight(0xff88bb, 12, 26, 1.6);
  fill.position.set(6, -3.5, 5);

  scene.add(ambient, key, rim, fill);

  const syncTheme = (next: ThemePalette3D) => {
    const c = paletteToThreeColors(next);
    ambient.intensity = next.dark ? 0.55 : 0.85;
    key.intensity = next.dark ? 1.85 : 1.55;
    rim.color.copy(c.glowA).lerp(new Color(0xffffff), next.dark ? 0.25 : 0.45);
    rim.intensity = next.dark ? 22 : 14;
    fill.color.copy(c.accent).lerp(c.glowB, 0.5);
    fill.intensity = next.dark ? 16 : 10;
  };

  syncTheme(palette);
  return { ambient, key, rim, fill, syncTheme };
}

/**
 * Pabrik material kaca optik bening terpusat (Apple Liquid Glass 3D optics):
 * kilau Fresnel jernih, clearcoat penuh, iridescence tipis, tanpa keruh/susu.
 */
export function createOpticalGlassMaterial(
  palette: ThemePalette3D,
  options: {
    tint?: Color;
    opacity?: number;
    roughness?: number;
    iridescence?: number;
    envMapIntensity?: number;
  } = {},
): MeshPhysicalMaterial {
  const colors = paletteToThreeColors(palette);
  const baseTint =
    options.tint ??
    colors.glowA
      .clone()
      .lerp(new Color(0xffffff), palette.dark ? 0.48 : 0.72);

  return new MeshPhysicalMaterial({
    color: baseTint,
    transparent: true,
    opacity: options.opacity ?? (palette.dark ? 0.34 : 0.28),
    roughness: options.roughness ?? 0.08,
    metalness: 0.04,
    ior: 1.46,
    reflectivity: 0.96,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: options.iridescence ?? 0.55,
    iridescenceIOR: 1.32,
    iridescenceThicknessMinimum: 140,
    iridescenceThicknessMaximum: 420,
    envMapIntensity: options.envMapIntensity ?? (palette.dark ? 1.8 : 1.35),
    depthWrite: false,
  });
}
