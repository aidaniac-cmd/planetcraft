export interface Vec3 { x: number; y: number; z: number }
export type BodyKind = "biome" | "structure";

export interface BodyPlan {
  key: string;
  cellX: number;
  cellZ: number;
  center: Vec3;
  radius: number;
  kind: BodyKind;
  themeIndex: number;
  meteor: MeteorPlan | null;
}

export interface MeteorPlan {
  center: Vec3;
  radius: 8 | 16;
  ore: string;
}

export interface BiomePalette {
  name: string;
  match: RegExp;
  crust: string;
  subsoil: string;
  mantle: string;
  core: string;
  accent: string;
}
