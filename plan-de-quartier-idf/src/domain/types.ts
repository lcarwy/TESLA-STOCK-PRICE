// 数据文件的格式：scripts/build-data.ts 写入，网页读取。

export type LonLat = [lon: number, lat: number];

export type Mode = 'METRO' | 'RER' | 'TRAIN' | 'TRAMWAY' | 'VAL' | 'CABLE';

export interface Line {
  id: string;
  mode: Mode;
  /** 线路标志上的文字，如 "3bis"、"T3a"、"A" */
  label: string;
  /** 底色，不带 # */
  color: string;
  /** 文字颜色，不带 # */
  text: string;
}

export interface Station {
  id: number;
  name: string;
  /** 其他官方写法，只用于搜索 */
  aliases?: string[];
  town: string;
  at: LonLat;
  /** Line.id，按显示顺序 */
  lines: string[];
}

/** public/data/stations.json */
export interface StationIndex {
  /** 数据日期 YYYY-MM-DD */
  updated: string;
  lines: Line[];
  stations: Station[];
}

export interface Exit {
  /** 出口编号；很多车站没有编号 */
  n?: number;
  /** 出口名；数据源只写 "Entrée / Sortie" 时省略 */
  name?: string;
  at: LonLat;
  /** 只进或只出 */
  only?: 'in' | 'out';
}

export interface BusStop {
  name: string;
  at: LonLat;
  /** StationPlan.busLines 的键 */
  lines: string[];
}

/** public/data/plans/<id>.json */
export interface StationPlan {
  id: number;
  exits: Exit[];
  busLines: Record<string, { label: string; color: string; text: string }>;
  bus: BusStop[];
  /** 从车站或出口步行 5 / 10 分钟可到达的范围，由一个或几个闭合环组成；IGN 没有结果时省略 */
  walk5?: LonLat[][];
  walk10?: LonLat[][];
}
