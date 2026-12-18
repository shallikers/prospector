import type { CatalogueSection } from '../catalogue';
import * as s from '../scenery';

/** Scenery props for every biome, from the hut at the top to the Oracle's sanctuary. */
export const section: CatalogueSection = {
  title: 'Scenery by biome',
  order: 80,
  category: 'scenery',
  entries: [
    { id: 'cellar-trapdoor', name: 'cellar trapdoor', note: 'The hut: the way down, set in the floor', build: () => s.cellarTrapdoorModel() },
    { id: 'ledger-table', name: 'table with the family ledger', note: 'The hut: the family book open by a candle', build: s.ledgerTableModel },
    { id: 'gem-cabinet', name: 'gem cabinet', note: "The hut: the family's collection, against a wall", build: s.gemCabinetModel },

    { id: 'pit-props', name: 'pit props', note: 'Old Mine (1–4): timber posts and beam holding up the roof', build: s.pitPropsModel },
    { id: 'rail-section', name: 'rail section', note: 'Old Mine: a straight piece of track, north to south', build: s.railSectionModel },
    { id: 'mine-cart', name: 'mine cart', note: 'Old Mine: a cart of ore on its rail, gems glinting', build: s.mineCartModel },
    { id: 'broken-cart', name: 'broken cart', note: 'Old Mine: tipped over, a wheel off, ore spilled', build: s.brokenCartModel },
    { id: 'ore-seam', name: 'ore seam', note: 'Old Mine: against a wall; gold streaks and gem glints', build: () => s.oreSeamModel() },
    { id: 'spoil-heap', name: 'spoil heap', note: 'Old Mine: waste rock left by the gnome miners', build: () => s.spoilHeapModel() },
    { id: 'hanging-lamp', name: 'hanging lamp', note: 'Old Mine: on a hook from a wall; glows', build: s.hangingLampModel },
    { id: 'mine-ladder', name: 'ladder', note: 'Old Mine: leaning on a wall', build: s.mineLadderModel },
    { id: 'leaning-tools', name: 'pick and shovel', note: 'Old Mine: leaning on a wall', build: s.leaningToolsModel },
    { id: 'barrel', name: 'barrel', note: 'Old Mine and Mine Town', build: s.barrelModel },
    { id: 'crate', name: 'crate', note: 'Old Mine and Mine Town', build: s.crateModel },

    { id: 'market-stall', name: 'market stall', note: 'Mine Town (5): goods under a striped awning', build: s.marketStallModel },
    { id: 'shop-counter', name: 'shop counter', note: 'Mine Town: brass scales, coins and a bell', build: s.shopCounterModel },
    { id: 'bunk-bed', name: 'bunk bed', note: 'Mine Town: gnome-sized, against a wall', build: s.bunkBedModel },
    { id: 'table-and-stools', name: 'table and stools', note: 'Mine Town: a round tavern table', build: s.tableStoolsModel },
    { id: 'notice-board', name: 'notice board', note: 'Mine Town: papers pinned under a little roof', build: s.noticeBoardModel },
    { id: 'well-winch', name: 'well-head and winch', note: 'Mine Town: rope drum, crank and bucket', build: () => s.wellWinchModel() },
    { id: 'gnome-house', name: 'gnome house front', note: 'Mine Town: round door and lit window, against a wall', build: () => s.gnomeHouseModel() },

    { id: 'stalagmites', name: 'stalagmites', note: 'Wild Deep (6–9): a cluster rising from the floor', build: () => s.stalagmitesModel() },
    { id: 'stalactite', name: 'stalactite', note: 'Wild Deep: hung from an overhang on a wall', build: () => s.stalactiteModel() },
    { id: 'crystal-cluster', name: 'crystal cluster', note: 'Wild Deep: violet prisms; glows', build: () => s.crystalClusterModel() },
    { id: 'cave-beehive', name: 'giant beehive', note: 'Wild Deep: a big papery hive', build: () => s.caveBeehiveModel() },
    { id: 'ant-mound', name: 'ant mound', note: 'Wild Deep: earth cone with big ants', build: s.antMoundModel },
    { id: 'bone-pile', name: 'bones', note: 'Wild Deep, and anywhere', build: s.bonePileModel },

    { id: 'stone-bridge', name: 'stone bridge', note: 'River Argand (10): one square of dwarven bridge over the chasm', build: () => s.stoneBridgeModel() },
    { id: 'river-water', name: 'river water', note: 'River Argand: clear water a quarter of a square below the floor', ownFloor: true, build: s.riverWaterModel },
    { id: 'reeds', name: 'reeds', note: "River Argand: a clump from the water's edge", build: s.reedsModel },
    { id: 'mooring-post', name: 'mooring post', note: 'River Argand: rope coiled round a timber', build: () => s.mooringPostModel() },

    { id: 'giant-mushroom', name: 'giant mushroom', note: 'Mushroom Forest (11): 1.2 tall', build: s.giantMushroomModel },
    { id: 'giant-mushroom-tall', name: 'tall giant mushroom', note: 'Mushroom Forest: thin and tawny, 1.6 tall, for the hedges', build: s.tallMushroomModel },
    { id: 'giant-mushroom-squat', name: 'squat giant mushroom', note: 'Mushroom Forest: low with a wide violet cap, for the hedges', build: s.squatMushroomModel },
    { id: 'mushroom-cluster', name: 'mushroom cluster', note: 'Mushroom Forest: medium mushrooms', build: s.mushroomClusterModel },
    { id: 'glowing-mushroom-patch', name: 'glowing mushroom patch', note: 'Mushroom Forest and Darkness; glows', build: s.glowingMushroomsModel },
    { id: 'spore-puff', name: 'spore puff', note: 'Mushroom Forest: a bursting puffball', build: s.sporePuffModel },

    { id: 'weapon-rack', name: 'weapon rack', note: 'Defences (12–14): against a wall', build: s.weaponRackModel },
    { id: 'barricade', name: 'barricade', note: 'Defences: sharpened stakes across the square', build: s.barricadeModel },
    { id: 'brazier', name: 'brazier', note: 'Defences: iron bowl of fire; glows', build: () => s.brazierModel() },
    { id: 'banner-pole', name: 'banner', note: 'Defences: dwarven red with a gold hammer', build: () => s.bannerPoleModel() },
    { id: 'dwarf-king-statue', name: 'statue of a dwarf king', note: 'Defences: chipped, the garrison gone bad', build: () => s.dwarfKingStatueModel() },
    { id: 'wall-torch', name: 'wall torch', note: 'Defences and anywhere: hangs on a wall; glows', build: s.wallTorchModel },
    { id: 'anvil', name: 'anvil', note: 'Defences and Fire Deep', build: () => s.anvilModel() },
    { id: 'mushroom-tray', name: 'mushroom-growing tray', note: "Defences: the garrison's addiction", build: s.mushroomTrayModel },

    { id: 'web-square', name: 'web across a square', note: 'Darkness (15–16): blocks the way, wall to wall', build: s.webSquareModel },
    { id: 'web-corner', name: 'web in a corner', note: 'Darkness: slung in the north-west corner', build: s.webCornerModel },
    { id: 'egg-sacs', name: 'egg sacs', note: 'Darkness: the spider lair', build: s.eggSacsModel },
    { id: 'cocoon', name: 'cocooned victim', note: 'Darkness: one boot showing', build: s.cocoonModel },
    { id: 'glowcap-rock', name: 'glowing mushrooms on a rock', note: 'Darkness: a little light; glows', build: () => s.glowcapRockModel() },

    { id: 'lava-pool', name: 'lava pool', note: 'Fire Deep (17–18): fills the square; glows', build: s.lavaPoolModel },
    { id: 'forge', name: 'forge with bellows', note: 'Fire Deep: against a wall; glows', build: () => s.forgeModel() },
    { id: 'steam-vent', name: 'steam vent', note: 'Fire Deep', build: () => s.steamVentModel() },
    { id: 'obsidian-shards', name: 'obsidian shards', note: 'Fire Deep: black volcanic glass', build: () => s.obsidianShardModel() },
    { id: 'hanging-chain', name: 'hanging chain', note: 'Fire Deep: hung from a wall bracket over the lava', build: s.hangingChainModel },

    { id: 'altar', name: 'altar', note: 'Temple of Yoblled (20)', build: () => s.altarModel() },
    { id: 'carved-pillar', name: 'great pillar', note: 'Temple: carved face and gold bands', build: () => s.carvedPillarModel() },
    { id: 'temple-brazier', name: 'temple brazier', note: 'Temple: the brazier in gold, on a step; glows', build: () => s.templeBrazierModel() },
    { id: 'collection-box', name: 'collection box', note: "Temple: for the Oracle's temple fund", build: () => s.collectionBoxModel() },
    { id: 'golden-statue', name: 'golden statue', note: 'Temple: holds up the Amulet', build: () => s.goldenStatueModel() },
    { id: 'temple-arch', name: 'temple doorway', note: 'Temple: a grand arch across the square', build: () => s.templeArchModel() },

    { id: 'fountain', name: 'fountain', note: "The Oracle's sanctuary: pale stone and clear water", build: s.fountainModel },
    { id: 'lantern-tree', name: 'lantern tree', note: 'Sanctuary: silver bark, small lanterns; glows', build: s.lanternTreeModel },
    { id: 'carved-bench', name: 'carved bench', note: 'Sanctuary: pale wood, leaf carving', build: s.carvedBenchModel },
    { id: 'oracle-tripod', name: "the Oracle's tripod", note: 'Sanctuary: a bronze bowl breathing vapour', build: s.oracleTripodModel },
  ],
};
