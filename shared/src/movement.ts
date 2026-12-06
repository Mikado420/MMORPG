// 移動の計算（client と server で同じ式を使う）

/** 地面の上の向き（x：東、z：北。y は使わない） */
export interface Vec2 {
  x: number;
  z: number;
}

/**
 * 入力とカメラの向きから、移動方向（長さ0か1）を求める。
 * forward / right は -1〜1（前・右が正）。
 * cameraAlpha は Babylon の ArcRotateCamera の alpha。
 * カメラが見ている向きは (-cos α, -sin α)。
 */
export function moveDirection(forward: number, right: number, cameraAlpha: number): Vec2 {
  const fx = -Math.cos(cameraAlpha);
  const fz = -Math.sin(cameraAlpha);
  // 左手系なので、右向きは (fz, -fx)
  const x = fx * forward + fz * right;
  const z = fz * forward - fx * right;
  const len = Math.hypot(x, z);
  if (len < 1e-6) return { x: 0, z: 0 };
  return { x: x / len, z: z / len };
}
