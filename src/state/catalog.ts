import type { BlockEntry, ItemEntry } from './types'

export const BLOCKS: BlockEntry[] = [
  { id: 'minecraft:stone', name: 'Stone', color: '#7f7f7f', category: 'Stone' },
  { id: 'minecraft:cobblestone', name: 'Cobblestone', color: '#7a7a7a', category: 'Stone' },
  { id: 'minecraft:stone_bricks', name: 'Stone Bricks', color: '#7a7a7a', category: 'Stone' },
  { id: 'minecraft:mossy_stone_bricks', name: 'Mossy Stone Bricks', color: '#6a7a5a', category: 'Stone' },
  { id: 'minecraft:smooth_stone', name: 'Smooth Stone', color: '#9a9a9a', category: 'Stone' },
  { id: 'minecraft:deepslate', name: 'Deepslate', color: '#4a4a4f', category: 'Stone' },
  { id: 'minecraft:blackstone', name: 'Blackstone', color: '#2b2530', category: 'Stone' },
  { id: 'minecraft:basalt', name: 'Basalt', color: '#4b4b52', category: 'Stone' },
  { id: 'minecraft:tuff', name: 'Tuff', color: '#6d6d62', category: 'Stone' },
  { id: 'minecraft:calcite', name: 'Calcite', color: '#dcdcd2', category: 'Stone' },
  { id: 'minecraft:dripstone_block', name: 'Dripstone Block', color: '#866c5c', category: 'Stone' },
  { id: 'minecraft:dirt', name: 'Dirt', color: '#79553a', category: 'Nature' },
  { id: 'minecraft:grass_block', name: 'Grass Block', color: '#6a9c3d', category: 'Nature' },
  { id: 'minecraft:podzol', name: 'Podzol', color: '#5a3d24', category: 'Nature' },
  { id: 'minecraft:mud', name: 'Mud', color: '#3c3129', category: 'Nature' },
  { id: 'minecraft:sand', name: 'Sand', color: '#dbcf9a', category: 'Nature' },
  { id: 'minecraft:red_sand', name: 'Red Sand', color: '#bf6b2f', category: 'Nature' },
  { id: 'minecraft:sandstone', name: 'Sandstone', color: '#d6c78f', category: 'Nature' },
  { id: 'minecraft:gravel', name: 'Gravel', color: '#8a8582', category: 'Nature' },
  { id: 'minecraft:clay', name: 'Clay', color: '#a0a8b8', category: 'Nature' },
  { id: 'minecraft:snow_block', name: 'Snow Block', color: '#f2fafa', category: 'Nature' },
  { id: 'minecraft:ice', name: 'Ice', color: '#9ac8f0', category: 'Nature' },
  { id: 'minecraft:packed_ice', name: 'Packed Ice', color: '#8ab4e8', category: 'Nature' },
  { id: 'minecraft:moss_block', name: 'Moss Block', color: '#4f6b2a', category: 'Nature' },
  { id: 'minecraft:oak_log', name: 'Oak Log', color: '#9a7a4a', category: 'Wood' },
  { id: 'minecraft:spruce_log', name: 'Spruce Log', color: '#4b3823', category: 'Wood' },
  { id: 'minecraft:birch_log', name: 'Birch Log', color: '#c8c0a8', category: 'Wood' },
  { id: 'minecraft:oak_planks', name: 'Oak Planks', color: '#b08a56', category: 'Wood' },
  { id: 'minecraft:spruce_planks', name: 'Spruce Planks', color: '#735231', category: 'Wood' },
  { id: 'minecraft:birch_planks', name: 'Birch Planks', color: '#c8b77a', category: 'Wood' },
  { id: 'minecraft:bricks', name: 'Bricks', color: '#965a4a', category: 'Building' },
  { id: 'minecraft:mud_bricks', name: 'Mud Bricks', color: '#8a5a44', category: 'Building' },
  { id: 'minecraft:quartz_block', name: 'Quartz Block', color: '#e8e4dc', category: 'Building' },
  { id: 'minecraft:terracotta', name: 'Terracotta', color: '#985e43', category: 'Building' },
  { id: 'minecraft:copper_block', name: 'Copper Block', color: '#c06a4a', category: 'Building' },
  { id: 'minecraft:prismarine', name: 'Prismarine', color: '#6fa898', category: 'Building' },
  { id: 'minecraft:dark_prismarine', name: 'Dark Prismarine', color: '#33584a', category: 'Building' },
  { id: 'minecraft:white_wool', name: 'White Wool', color: '#e9ecec', category: 'Wool' },
  { id: 'minecraft:orange_wool', name: 'Orange Wool', color: '#f07613', category: 'Wool' },
  { id: 'minecraft:magenta_wool', name: 'Magenta Wool', color: '#bd44b3', category: 'Wool' },
  { id: 'minecraft:light_blue_wool', name: 'Light Blue Wool', color: '#3aafd9', category: 'Wool' },
  { id: 'minecraft:yellow_wool', name: 'Yellow Wool', color: '#f8c627', category: 'Wool' },
  { id: 'minecraft:lime_wool', name: 'Lime Wool', color: '#70b919', category: 'Wool' },
  { id: 'minecraft:pink_wool', name: 'Pink Wool', color: '#ed8dac', category: 'Wool' },
  { id: 'minecraft:gray_wool', name: 'Gray Wool', color: '#3e4447', category: 'Wool' },
  { id: 'minecraft:light_gray_wool', name: 'Light Gray Wool', color: '#8e8e86', category: 'Wool' },
  { id: 'minecraft:cyan_wool', name: 'Cyan Wool', color: '#158991', category: 'Wool' },
  { id: 'minecraft:purple_wool', name: 'Purple Wool', color: '#792aac', category: 'Wool' },
  { id: 'minecraft:blue_wool', name: 'Blue Wool', color: '#35399d', category: 'Wool' },
  { id: 'minecraft:brown_wool', name: 'Brown Wool', color: '#724728', category: 'Wool' },
  { id: 'minecraft:green_wool', name: 'Green Wool', color: '#546d1b', category: 'Wool' },
  { id: 'minecraft:red_wool', name: 'Red Wool', color: '#a12722', category: 'Wool' },
  { id: 'minecraft:black_wool', name: 'Black Wool', color: '#141519', category: 'Wool' },
  { id: 'minecraft:glass', name: 'Glass', color: '#a8d8e8', category: 'Wool' },
  { id: 'minecraft:obsidian', name: 'Obsidian', color: '#15121f', category: 'Nether' },
  { id: 'minecraft:crying_obsidian', name: 'Crying Obsidian', color: '#26124a', category: 'Nether' },
  { id: 'minecraft:netherrack', name: 'Netherrack', color: '#6e2f2f', category: 'Nether' },
  { id: 'minecraft:nether_bricks', name: 'Nether Bricks', color: '#2d161a', category: 'Nether' },
  { id: 'minecraft:glowstone', name: 'Glowstone', color: '#f8d98a', category: 'Nether' },
  { id: 'minecraft:magma_block', name: 'Magma Block', color: '#8a3a1a', category: 'Nether' },
  { id: 'minecraft:soul_sand', name: 'Soul Sand', color: '#52413a', category: 'Nether' },
  { id: 'minecraft:end_stone', name: 'End Stone', color: '#dbde9e', category: 'End' },
  { id: 'minecraft:purpur_block', name: 'Purpur Block', color: '#a97aa9', category: 'End' },
  { id: 'minecraft:sculk', name: 'Sculk', color: '#0d2a2a', category: 'End' },
  { id: 'minecraft:amethyst_block', name: 'Amethyst Block', color: '#8561c8', category: 'End' },
  { id: 'minecraft:iron_block', name: 'Iron Block', color: '#d8d8d8', category: 'Metal' },
  { id: 'minecraft:gold_block', name: 'Gold Block', color: '#f6d33c', category: 'Metal' },
  { id: 'minecraft:diamond_block', name: 'Diamond Block', color: '#62e6d8', category: 'Metal' },
  { id: 'minecraft:emerald_block', name: 'Emerald Block', color: '#2ccf6a', category: 'Metal' },
  { id: 'minecraft:redstone_block', name: 'Redstone Block', color: '#a91b0d', category: 'Metal' },
  { id: 'minecraft:lapis_block', name: 'Lapis Block', color: '#2a4a9a', category: 'Metal' },
  { id: 'minecraft:coal_block', name: 'Coal Block', color: '#191919', category: 'Metal' },
]

export const ITEMS: ItemEntry[] = [
  { id: 'minecraft:paper', name: 'Paper', color: '#f2f2f2', category: 'Misc' },
  { id: 'minecraft:stick', name: 'Stick', color: '#a07a4a', category: 'Misc' },
  { id: 'minecraft:apple', name: 'Apple', color: '#d43a2a', category: 'Food' },
  { id: 'minecraft:bread', name: 'Bread', color: '#c88a3a', category: 'Food' },
  { id: 'minecraft:carrot', name: 'Carrot', color: '#e8781f', category: 'Food' },
  { id: 'minecraft:potato', name: 'Potato', color: '#c8a44a', category: 'Food' },
  { id: 'minecraft:egg', name: 'Egg', color: '#e8dcc0', category: 'Food' },
  { id: 'minecraft:cooked_beef', name: 'Steak', color: '#8a4a2a', category: 'Food' },
  { id: 'minecraft:golden_apple', name: 'Golden Apple', color: '#f6d33c', category: 'Food' },
  { id: 'minecraft:diamond', name: 'Diamond', color: '#62e6d8', category: 'Materials' },
  { id: 'minecraft:emerald', name: 'Emerald', color: '#2ccf6a', category: 'Materials' },
  { id: 'minecraft:gold_ingot', name: 'Gold Ingot', color: '#f6d33c', category: 'Materials' },
  { id: 'minecraft:iron_ingot', name: 'Iron Ingot', color: '#d8d8d8', category: 'Materials' },
  { id: 'minecraft:coal', name: 'Coal', color: '#222222', category: 'Materials' },
  { id: 'minecraft:brick', name: 'Brick', color: '#a05a4a', category: 'Materials' },
  { id: 'minecraft:quartz', name: 'Quartz', color: '#e8e4dc', category: 'Materials' },
  { id: 'minecraft:amethyst_shard', name: 'Amethyst Shard', color: '#8561c8', category: 'Materials' },
  { id: 'minecraft:ender_pearl', name: 'Ender Pearl', color: '#2a8a7a', category: 'Materials' },
  { id: 'minecraft:blaze_rod', name: 'Blaze Rod', color: '#f8c83a', category: 'Materials' },
  { id: 'minecraft:nether_star', name: 'Nether Star', color: '#f8f0c0', category: 'Materials' },
  { id: 'minecraft:heart_of_the_sea', name: 'Heart of the Sea', color: '#2a8a8a', category: 'Materials' },
  { id: 'minecraft:echo_shard', name: 'Echo Shard', color: '#1a4a5a', category: 'Materials' },
  { id: 'minecraft:book', name: 'Book', color: '#8a4a2a', category: 'Tools' },
  { id: 'minecraft:compass', name: 'Compass', color: '#c8b04a', category: 'Tools' },
  { id: 'minecraft:clock', name: 'Clock', color: '#d8b84a', category: 'Tools' },
  { id: 'minecraft:name_tag', name: 'Name Tag', color: '#d8c8a8', category: 'Tools' },
  { id: 'minecraft:leather', name: 'Leather', color: '#a06a3a', category: 'Misc' },
  { id: 'minecraft:feather', name: 'Feather', color: '#e8e8e8', category: 'Misc' },
  { id: 'minecraft:string', name: 'String', color: '#d8d8d8', category: 'Misc' },
  { id: 'minecraft:slime_ball', name: 'Slime Ball', color: '#7ac86a', category: 'Misc' },
  { id: 'minecraft:totem_of_undying', name: 'Totem of Undying', color: '#e8c83a', category: 'Tools' },
  { id: 'minecraft:elytra', name: 'Elytra', color: '#8a8a9a', category: 'Tools' },
  { id: 'minecraft:trident', name: 'Trident', color: '#3a8a8a', category: 'Tools' },
  { id: 'minecraft:shield', name: 'Shield', color: '#8a5a3a', category: 'Tools' },
]

export const BLOCK_MAP = new Map(BLOCKS.map((b) => [b.id, b]))
export const ITEM_MAP = new Map(ITEMS.map((i) => [i.id, i]))

export function blockEntry(id: string): BlockEntry {
  return (
    BLOCK_MAP.get(id) ?? {
      id,
      name: prettyName(id),
      color: hashColor(id),
      category: 'Unknown',
    }
  )
}

export function itemEntry(id: string): ItemEntry {
  return (
    ITEM_MAP.get(id) ?? {
      id,
      name: prettyName(id),
      color: hashColor(id),
      category: 'Unknown',
    }
  )
}

export function prettyName(id: string): string {
  const path = id.includes(':') ? id.split(':')[1] : id
  return path.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function hashColor(id: string): string {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0
  const hue = Math.abs(hash) % 360
  return `hsl(${hue} 45% 55%)`
}
