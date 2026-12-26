# Plan du quartier – Île-de-France

**👉 Voir le site : <https://lcarwy.github.io/plan-de-quartier-idf/>**

Les plans de quartier affichés dans les stations, en version interactive, pour **toutes les gares et stations d'Île-de-France** : métro, RER, Transilien, tram, câble et navettes.

Pour chaque station :

- les rues, numéros, parcs et équipements publics du quartier ;
- les **sorties**, avec leur numéro et leur nom ;
- les **arrêts de bus** à moins de 650 m et leurs lignes, Noctilien compris ;
- la zone accessible **à pied en 5 et 10 minutes** ;
- les stations voisines.

Le site existe en français et en chinois. Il trouve la station la plus proche (la position reste dans le navigateur), s'installe sur le téléphone, et les plans déjà consultés s'ouvrent **sans réseau**.

> Site indépendant, sans lien avec la RATP, SNCF ou Île-de-France Mobilités.

## Sources

| Données                                     | Source                                                                                                                                               | Licence             |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Gares, stations, accès, tracés ferrés       | [Île-de-France Mobilités](https://data.iledefrance-mobilites.fr)                                                                                     | Licence Ouverte 2.0 |
| Lignes et couleurs, arrêts de bus           | [Île-de-France Mobilités](https://data.iledefrance-mobilites.fr)                                                                                     | ODbL                |
| Zones de marche                             | [IGN – Géoplateforme](https://geoservices.ign.fr)                                                                                                    | Licence Ouverte 2.0 |
| Fond de plan (rues, bâtiments, équipements) | [OpenStreetMap](https://www.openstreetmap.org/copyright), via [OpenMapTiles](https://www.openmaptiles.org) et [OpenFreeMap](https://openfreemap.org) | ODbL                |
| Pictogrammes · police                       | [Maki](https://labs.mapbox.com/maki-icons/) · [Fira Sans](https://github.com/mozilla/Fira)                                                           | CC0 · SIL OFL       |

Limites connues :

- Une cinquantaine de gares se trouvent juste hors de la région, là où vont les trains franciliens (Creil, Chartres, Malesherbes…).
- Environ 220 arrêts, presque tous des arrêts de tram en surface, n'ont pas d'accès dans les données publiques.
- Certaines sorties n'ont ni numéro ni nom dans les données.
- Les zones de marche sont des estimations de l'IGN, arrondies pour l'affichage.

## 开发

Vite + Preact + TypeScript，地图用 MapLibre GL。需要 Node 22.18 以上。

```bash
npm install
npm run dev       # 本地预览
npm test          # 单元测试 + 数据检查
npm run build     # 类型检查 + 构建到 dist/
npm run data      # 从 IDFM / IGN 重新生成 public/data
```

```
scripts/build-data.ts     下载开放数据，生成 public/data（车站索引、每站一个 JSON、线路走向）
data/walk.json            IGN 步行范围的缓存：车站位置没变就不重新请求
src/domain/               搜索、距离等纯函数
src/map/                  海报风格的地图样式，站牌和出口牌用 canvas 现画
src/sw.ts                 离线缓存规则
.github/workflows/        部署；每周一自动更新数据
```

数据更新时，如果车站、出口或公交站比上次少了 10% 以上，脚本会中止，网站继续使用旧数据。

## 部署到 GitHub Pages

1. 推送到仓库的 `main` 分支。
2. _Settings → Pages → Build and deployment → Source_ 选 **GitHub Actions**。
3. 之后每次推送自动发布，网址是 `https://<用户名>.github.io/<仓库名>/`。

## Licence

Code : MIT. Données : voir ci-dessus.
