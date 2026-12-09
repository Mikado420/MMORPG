import { audio } from "./audio/audio";
import { DayBadge } from "./daynight/dayBadge";
import { nightAmount } from "./daynight/clock";
import { createTownLights } from "./town/townLights";
import type { Scene } from "@babylonjs/core/scene";
import {
  CAVE_ENTER_RANGE,
  CAVE_ENTRANCE_X,
  CAVE_ENTRANCE_Z,
  DUNGEON_ENTRANCES,
  HARBOR_BOATMAN_ID,
  SPAWN_X,
  SPAWN_Z,
  STELES,
  harborLines,
  type CaveEnterFailReason,
  type DungeonId,
} from "@mmorpg/shared";
import { createDecor } from "./decor";
import { graphicsLevel } from "./graphics";
import { GrassField } from "./grass/grassField";
import { createForest } from "./forest";
import { createGorge } from "./gorge";
import { createSanctuary } from "./sanctuary";
import { createRootEntrance } from "./forest/rootEntrance";
import { decorQuality } from "./decor/decorConfig";
import type { GameMode } from "./gameMode";
import { GatePrompt } from "./gatePrompt";
import { createHills } from "./hills";
import { createLake } from "./lake";
import { createLandmarks } from "./landmarks";
import { Ambience } from "./hills/ambience";
import { WorldLighting } from "./lighting/worldLighting";
import { createCaveEntrance } from "./hills/caveEntrance";
import { createPlainsCaveEntrance } from "./poi/plainsCaveEntrance";
import { moveToRoom } from "./net/roomUrl";
import { PoiMeshes } from "./poi/poiMeshes";
import { PoiUi } from "./poi/poiUi";
import { ShopUi } from "./poi/shopUi";
import { ShardView } from "./shards/shardView";
import { receptionLines } from "./shards/receptionLines";
import { createSteleMeshes } from "./steleMesh";
import { SteleUi } from "./steleUi";
import { loadHeightmap } from "./terrain/heightmap";
import { Terrain } from "./terrain/terrain";
import { createTown } from "./town/buildingMesh";
import { createHarbor } from "./town/harbor";
import { createCityLights } from "./town/cityLights";
import { Townsfolk } from "./town/townsfolk";
import { createHouses } from "./town/houseMeshes";
import { createCapitalDecor } from "./decor/capitalDecorMesh";
import { NpcView } from "./town/npcView";

/** 洞窟に入れなかった理由の表示 */
const ENTER_FAIL: Record<CaveEnterFailReason, string> = {
  dead: "倒れている間は入れません",
  far: "入口から離れています",
  full: "いっぱいで入れません",
};

/** ダンジョンに入るときの知らせ */
const ENTERING: Record<DungeonId, string> = {
  d1: "ゴブリンの洞窟に入ります…",
  d2: "舟で湖の小島へ渡ります…",
  d3: "古樹の根の迷宮に入ります…",
  d4: "祭壇の光に包まれ、守護神の眠る広場へ…",
  d5: "草原の洞穴の暗がりへ…",
};

/**
 * 外の大陸（第1大陸）：地形・王都・草原・風車の丘・鏡の湖・古樹の森と、鍛冶屋・転移の石碑・洞窟の入口・船頭の渡し・
 * 古樹の根の迷宮の入口の画面。
 * ?lod=0.6 のように付けると、細かく描く範囲を狭くして軽くできる
 */
export async function createWorldMode(scene: Scene): Promise<GameMode> {
  const lodParam = Number(new URLSearchParams(window.location.search).get("lod"));
  const heights = await loadHeightmap();
  const terrain = new Terrain(scene, heights, lodParam > 0 ? lodParam : 1);

  createDecor(scene, terrain);
  createHouses(scene, terrain, graphicsLevel());
  const occluders = createCapitalDecor(scene, terrain, graphicsLevel());
  const landmarkNight = createLandmarks(scene, terrain);
  createSteleMeshes(scene, terrain);
  const hills = createHills(scene, terrain, decorQuality());
  const lake = createLake(scene, terrain, decorQuality());
  const forest = createForest(scene, terrain, decorQuality());
  const gorge = createGorge(scene, terrain, decorQuality());
  const sanctuary = createSanctuary(scene, terrain, decorQuality());
  const grass = new GrassField(scene, terrain, graphicsLevel());
  const ambience = new Ambience(scene, (x, z) => terrain.standHeight(x, z));
  const lighting = new WorldLighting(scene, graphicsLevel());
  const labels = [
    ...createTown(scene, terrain),
    ...hills.labels,
    ...lake.labels,
    ...forest.labels,
    ...gorge.labels,
    ...createCaveEntrance(scene, terrain),
    ...createPlainsCaveEntrance(scene, terrain),
    ...createRootEntrance(scene, terrain),
  ];
  createHarbor(scene, terrain);
  const dayBadge = new DayBadge();
  const townNight = createTownLights(scene, terrain, decorQuality());
  const folk = new Townsfolk(scene, terrain, graphicsLevel());
  const cityNight = createCityLights(scene, terrain, graphicsLevel());
  const npcs = new NpcView(scene, terrain, labels, decorQuality());
  const steles = new SteleUi();
  const shop = new ShopUi();
  const poiUi = new PoiUi(new PoiMeshes(scene, terrain), shop);
  const shards = new ShardView(scene, terrain);
  npcs.onShop = (id) => shop.open(id);
  const gate = new GatePrompt("ゴブリンの洞窟に入る", "洞窟に入る");
  // 古樹の根元の、根の迷宮の入口
  const roots = DUNGEON_ENTRANCES.d3;
  const rootGate = new GatePrompt("古樹の根の迷宮に入る", "迷宮に入る");
  // 船頭の渡し：船頭に話しかけると、そばにいるあいだ「小島へ渡る」が出る
  const ferry = DUNGEON_ENTRANCES.d2;
  const ferryGate = new GatePrompt("舟で湖の小島へ渡る", "小島へ渡る", true);
  let ferryOffered = false;
  // 聖域の祭壇：触れると、守護神の戦いの場（入った人たちだけの空間）へ
  const altar = DUNGEON_ENTRANCES.d4;
  const altarGate = new GatePrompt("守護神の祭壇に触れる", "祭壇に触れる");
  // 草原の小さな洞穴の入口
  const plains = DUNGEON_ENTRANCES.d5;
  const plainsGate = new GatePrompt("洞穴に入る", "洞穴に入る");
  // 王都の港の船頭：守護神を倒した記録があると、第2大陸への航路の話をする
  let bosses: readonly DungeonId[] = [];
  npcs.linesFor = (def) =>
    def.id === HARBOR_BOATMAN_ID ? harborLines(bosses.includes("d4")) : def.role === "receptionist" ? receptionLines(def.lines, shards.collected.size, shards.rewards) : def.lines;
  npcs.onTalkTo = (role) => {
    if (role === "boatman") ferryOffered = true;
    if (role === "receptionist") shards.claim();
  };
  let online = false;

  return {
    ground: terrain,
    heights,
    start: { x: SPAWN_X, z: SPAWN_Z },
    respawnPlace: "王都",
    prepare: (x, z) => {
      terrain.prepare(x, z);
      grass.prepare(x, z);
    },
    setMist(level) {
      ambience.bossMist = level;
    },
    update(dt, player, camera) {
      npcs.update(dt, player);
      folk.update(dt, player.x, player.z);
      occluders.update(player.x, player.y, player.z, camera.x, camera.y, camera.z);
      steles.update(player.x, player.z);
      poiUi.update(player.x, player.z);
      shards.update(dt, player.x, player.z, online);
      shop.update(player.x, player.z);
      const near = Math.hypot(player.x - CAVE_ENTRANCE_X, player.z - CAVE_ENTRANCE_Z) <= CAVE_ENTER_RANGE;
      gate.update(online && near);
      rootGate.update(online && Math.hypot(player.x - roots.x, player.z - roots.z) <= roots.enterRange);
      if (Math.hypot(player.x - ferry.x, player.z - ferry.z) > ferry.enterRange) ferryOffered = false;
      ferryGate.update(online && ferryOffered);
      altarGate.update(online && Math.hypot(player.x - altar.x, player.z - altar.z) <= altar.enterRange);
      plainsGate.update(online && Math.hypot(player.x - plains.x, player.z - plains.z) <= plains.enterRange);
      hills.windmills.update(dt);
      dayBadge.update();
      const night = nightAmount();
      ambience.night = night;
      landmarkNight(night);
      townNight(night);
      cityNight(night, dt);
      ambience.update(dt, player.x, player.z);
      lighting.update(dt, player.x, terrain.standHeight(player.x, player.z), player.z, ambience);
      lake.mist.update(dt, ambience.lake, player.x, player.z);
      forest.update(player.x, player.z);
      gorge.update(dt, player.x, player.z);
      sanctuary.update(dt, player.x, player.z);
      terrain.update(camera.x, camera.z);
      grass.update(player.x, player.z);
    },
    showNames: (tags, camera) => npcs.showNames(tags, camera),
    attach(net, notices) {
      net.onCraftStarted = (r) => npcs.craft.showStarted(r);
      net.onCraftResult = (r) => npcs.craft.showResult(r);
      npcs.craft.onStart = (recipe, count) => net.craftStart(recipe, count);
      npcs.craft.onFinish = (scores) => net.craftFinish(scores);
      net.onCookStarted = (r) => npcs.cook.showStarted(r);
      net.onCookResult = (r) => npcs.cook.showResult(r);
      npcs.cook.onStart = (recipe, count) => net.cookStart(recipe, count);
      npcs.cook.onFinish = (scores) => net.cookFinish(scores);
      net.onBrewStarted = (r) => npcs.brew.showStarted(r);
      net.onBrewResult = (r) => npcs.brew.showResult(r);
      npcs.brew.onStart = (recipe, count) => net.brewStart(recipe, count);
      npcs.brew.onFinish = (scores) => net.brewFinish(scores);
      net.onEnhanceResult = (r) => npcs.enhance.showResult(r);
      npcs.enhance.onEnhance = (slot) => net.enhance(slot);
      sanctuary.guard.notify = (text, big) => notices.show(text, big);
      net.onSteles = (m) => {
        steles.setKnown(m.known);
        bosses = m.bosses ?? [];
        sanctuary.guard.setBosses(bosses);
        if (m.learned) notices.show(`転移の石碑に触れた：${STELES[m.learned].name}`, true);
      };
      net.onWarpResult = (r) => steles.showResult(r);
      // 見どころ・採取・採掘・釣り・宝箱・店
      poiUi.notify = (text, big) => notices.show(text, big, true);
      poiUi.onUse = (poi) => net.poiUse(poi);
      poiUi.onFinish = () => net.poiFinish();
      net.onPoiStarted = (m) => poiUi.showStarted(m);
      net.onPoiResult = (m) => poiUi.showResult(m);
      net.onPoiState = (m) => {
        poiUi.setState(m);
        shards.setState(m);
      };
      shards.notify = (text, big) => notices.show(text, big, true);
      shards.onPick = (id) => net.shardPick(id);
      shards.claim = () => net.shardClaim();
      net.onShardResult = (m) => shards.showResult(m);
      net.onShardClaimResult = (m) => shards.showClaim(m);
      shop.onBuy = (item, count) => net.shopBuy(item, count);
      shop.onSell = (item, count) => net.shopSell(item, count);
      net.onShopResult = (m) => {
        shop.showResult(m);
        audio.play(!m.ok ? "deny" : m.action === "buy" ? "buy" : "sell");
      };
      net.onJobResult = (r) => npcs.job.showResult(r);
      npcs.job.onChange = (job) => net.changeJob(job);
      npcs.job.onResetSkills = () => net.skillReset();
      net.onSkillReset = (r) => npcs.job.showResetResult(r);
      npcs.job.onResetStats = () => net.statReset();
      net.onStatReset = (r) => npcs.job.showStatResetResult(r);
      steles.onWarp = (to) => net.warp(to);
      // 洞窟の入口・船頭の渡し：入れたら、その部屋へ画面ごと移る（記録は server が預けてある）
      let entering: DungeonId = "d1";
      gate.onUse = () => net.enterCave((entering = "d1"));
      ferryGate.onUse = () => net.enterCave((entering = "d2"));
      rootGate.onUse = () => net.enterCave((entering = "d3"));
      altarGate.onUse = () => net.enterCave((entering = "d4"));
      plainsGate.onUse = () => net.enterCave((entering = "d5"));
      net.onCaveEnter = (r) => {
        if (r.ok) {
          notices.show(ENTERING[entering], true);
          moveToRoom(r.cave);
          return;
        }
        for (const g of [gate, ferryGate, rootGate, altarGate, plainsGate]) g.setBusy(false);
        notices.show(ENTER_FAIL[r.reason] ?? "入れませんでした");
      };
    },
    onInventory(items, gold) {
      shop.setInventory(items, gold);
      npcs.enhance.setItems(items, gold);
      npcs.craft.setItems(items);
      npcs.cook.setItems(items);
      npcs.brew.setItems(items);
    },
    onSelf: (self) => npcs.job.setSelf(self),
    onEquipment(view) {
      npcs.job.setEquipment(view);
      npcs.enhance.setEquipment(view);
      npcs.craft.setEquipment(view);
      npcs.cook.setEquipment(view);
      npcs.brew.setEquipment(view);
    },
    onStatus(status) {
      online = status === "online";
      poiUi.setOnline(online);
      if (!online) shards.reset();
      if (status === "moving") return;
      for (const g of [gate, ferryGate, rootGate, altarGate, plainsGate]) g.setBusy(false);
      if (!online) {
        npcs.enhance.hide();
        npcs.craft.hide();
        npcs.cook.hide();
        npcs.brew.hide();
        npcs.job.hide();
        steles.setKnown(null);
        shop.close();
      }
    },
  };
}
