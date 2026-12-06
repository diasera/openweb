import { ExtrudeGeometry, Shape } from "three";

/**
 * Membuat bentuk 2D persegi panjang bersudut melengkung halus (squircle-feel)
 * yang dipakai bersama oleh Kartu ID 3D & Slab Media Galeri 3D.
 */
export function createRoundedRectShape(
  width: number,
  height: number,
  radius: number,
): Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new Shape();

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

/**
 * Menghasilkan geometri lempeng akrilik/kaca 3D ber-bevel halus yang terpusat
 * di origin (0, 0, 0) dengan normal UV bersih pada muka depan & belakang.
 */
export function createBeveledSlabGeometry(
  width: number,
  height: number,
  radius: number,
  depth = 0.08,
  bevelSize = 0.032,
): ExtrudeGeometry {
  const shape = createRoundedRectShape(width, height, radius);
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize,
    bevelThickness: bevelSize,
    curveSegments: 20,
  });
  geometry.center();
  return geometry;
}
