import type { CatalogueSection } from '../catalogue';
import { heroSpearModel } from '../heroRelics';
import { recoloured } from '../catalogue';
import {
  arrowBundleModel,
  axeModel,
  bowModel,
  broadswordModel,
  daggerModel,
  FULLER,
  IRON,
  maceModel,
  rustedShortSwordModel,
  shortSwordModel,
  slingModel,
  slingStonesModel,
  spearModel,
  staffModel,
  STEEL,
  warHammerModel,
  weaponPickModel,
} from '../gear';

/** The eleven weapon types lying on the floor, their ammunition, and a few states they can be found in. */
export const section: CatalogueSection = {
  title: 'Weapons',
  order: 60,
  category: 'weapon',
  entries: [
    { id: 'miners-pick', name: 'pick', note: 'Pierce, strength. Digs as well as fights: the prospector starts with one', build: weaponPickModel },
    { id: 'dagger', name: 'dagger', note: 'Pierce, dexterity. Short broad blade, brass guard', build: daggerModel },
    { id: 'short-sword', name: 'short sword', note: 'Slash, dexterity. The all-rounder', build: shortSwordModel },
    { id: 'broadsword', name: 'broadsword', note: 'Slash, strength. Long wide blade, two-hand grip', build: broadswordModel },
    { id: 'axe', name: 'axe', note: 'Slash, strength. Crescent bit with a bright edge', build: axeModel },
    { id: 'mace', name: 'mace', note: 'Crush, strength. Flanged iron head', build: maceModel },
    { id: 'war-hammer', name: 'war hammer', note: 'Crush, strength. Flat face one side, beak the other', build: warHammerModel },
    { id: 'spear', name: 'spear', note: 'Pierce, dexterity. Longest weapon: reaches two squares', build: spearModel },
    { id: 'hero-spear', name: "the hero's spear", note: 'The Maze: lies with the fallen hero. Especially deadly against the minotaur', build: heroSpearModel },
    { id: 'staff', name: 'staff', note: 'Crush, dexterity. Iron-capped quarterstaff', build: staffModel },
    { id: 'sling', name: 'sling', note: 'Crush, ranged. Pouch and two cords', build: slingModel },
    { id: 'bow', name: 'bow', note: 'Pierce, ranged. Curved stave and string', build: bowModel },
    { id: 'arrows', name: 'bundle of arrows', note: 'Ammunition for the bow', build: arrowBundleModel },
    { id: 'sling-stones', name: 'sling stones', note: 'Ammunition for the sling', build: slingStonesModel },
    {
      id: 'glowing-broadsword',
      name: 'enchanted broadsword',
      note: 'Enchanted: the blade glows a cold blue',
      build: recoloured(broadswordModel, [[STEEL, 0xa8e4ff], [FULLER, 0x4fb4ff]], 0.35),
    },
    {
      id: 'glowing-axe',
      name: 'enchanted axe',
      note: 'Enchanted: the edge glows like a forge',
      build: recoloured(axeModel, [[STEEL, 0xffc070], [IRON, 0x8a6a58]], 0.3),
    },
    { id: 'rusted-short-sword', name: 'rusted short sword', note: 'Rust damage: matt brown blade, pitted and notched', build: rustedShortSwordModel },
  ],
};
