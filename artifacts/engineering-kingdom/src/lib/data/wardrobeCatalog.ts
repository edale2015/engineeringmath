export interface WardrobeItem {
  id: string;
  label: string;
  category: string;
}

export const wardrobeCatalog: WardrobeItem[] = [
  // Hair Styles
  { id: 'short-curly', label: 'Short Curly', category: 'hairStyle' },
  { id: 'ponytail', label: 'Ponytail', category: 'hairStyle' },
  { id: 'long-straight', label: 'Long Straight', category: 'hairStyle' },
  { id: 'buzz-cut', label: 'Buzz Cut', category: 'hairStyle' },
  { id: 'afro', label: 'Afro', category: 'hairStyle' },
  { id: 'bob', label: 'Bob', category: 'hairStyle' },
  { id: 'braids', label: 'Braids', category: 'hairStyle' },
  { id: 'mohawk', label: 'Mohawk', category: 'hairStyle' },
  { id: 'bun', label: 'Bun', category: 'hairStyle' },
  { id: 'pigtails', label: 'Pigtails', category: 'hairStyle' },
  { id: 'spiky', label: 'Spiky', category: 'hairStyle' },
  { id: 'wavy', label: 'Wavy', category: 'hairStyle' },

  // Hats
  { id: 'hardhat-orange', label: 'Hard Hat (Orange)', category: 'hat' },
  { id: 'hardhat-yellow', label: 'Hard Hat (Yellow)', category: 'hat' },
  { id: 'baseball-cap', label: 'Baseball Cap', category: 'hat' },
  { id: 'beret-purple', label: 'Beret (Purple)', category: 'hat' },
  { id: 'cowboy-hat', label: 'Cowboy Hat', category: 'hat' },
  { id: 'beanie', label: 'Beanie', category: 'hat' },
  { id: 'top-hat', label: 'Top Hat', category: 'hat' },
  { id: 'viking-helmet', label: 'Viking Helmet', category: 'hat' },
  { id: 'wizard-hat', label: 'Wizard Hat', category: 'hat' },
  { id: 'propeller-hat', label: 'Propeller Hat', category: 'hat' },
  { id: 'crown', label: 'Crown', category: 'hat' },
  { id: 'none-hat', label: 'None', category: 'hat' },

  // Glasses
  { id: 'safety-goggles', label: 'Safety Goggles', category: 'glasses' },
  { id: 'round-glasses', label: 'Round Glasses', category: 'glasses' },
  { id: 'aviator-sunglasses', label: 'Aviator Sunglasses', category: 'glasses' },
  { id: 'rectangle-glasses', label: 'Rectangle Glasses', category: 'glasses' },
  { id: 'heart-sunglasses', label: 'Heart Sunglasses', category: 'glasses' },
  { id: 'monocle', label: 'Monocle', category: 'glasses' },
  { id: 'visor', label: 'Visor', category: 'glasses' },
  { id: '3d-glasses', label: '3D Glasses', category: 'glasses' },
  { id: 'steampunk-goggles', label: 'Steampunk Goggles', category: 'glasses' },
  { id: 'none-glasses', label: 'None', category: 'glasses' },

  // Shirts
  { id: 'polo-blue', label: 'Polo (Blue)', category: 'shirt' },
  { id: 'tshirt-red', label: 'T-Shirt (Red)', category: 'shirt' },
  { id: 'labcoat-white', label: 'Lab Coat (White)', category: 'shirt' },
  { id: 'flannel-plaid', label: 'Flannel (Plaid)', category: 'shirt' },
  { id: 'hoodie-gray', label: 'Hoodie (Gray)', category: 'shirt' },
  { id: 'button-up-white', label: 'Button-up (White)', category: 'shirt' },
  { id: 'striped-shirt', label: 'Striped Shirt', category: 'shirt' },
  { id: 'sweater-green', label: 'Sweater (Green)', category: 'shirt' },
  { id: 'vest-orange', label: 'Safety Vest (Orange)', category: 'shirt' },
  { id: 'tank-top', label: 'Tank Top', category: 'shirt' },
  { id: 'jersey', label: 'Jersey', category: 'shirt' },
  { id: 'tuxedo', label: 'Tuxedo', category: 'shirt' },

  // Pants
  { id: 'cargo-khaki', label: 'Cargo Pants (Khaki)', category: 'pants' },
  { id: 'jeans-blue', label: 'Jeans (Blue)', category: 'pants' },
  { id: 'slacks-gray', label: 'Slacks (Gray)', category: 'pants' },
  { id: 'shorts-red', label: 'Shorts (Red)', category: 'pants' },
  { id: 'overalls', label: 'Overalls', category: 'pants' },
  { id: 'sweatpants', label: 'Sweatpants', category: 'pants' },
  { id: 'leggings', label: 'Leggings', category: 'pants' },
  { id: 'khakis', label: 'Khakis', category: 'pants' },
  { id: 'cargo-shorts', label: 'Cargo Shorts', category: 'pants' },
  { id: 'joggers', label: 'Joggers', category: 'pants' },

  // Dresses
  { id: 'sundress-yellow', label: 'Sundress (Yellow)', category: 'dress' },
  { id: 'jumper-denim', label: 'Jumper (Denim)', category: 'dress' },
  { id: 'tunic-purple', label: 'Tunic (Purple)', category: 'dress' },
  { id: 'floral-dress', label: 'Floral Dress', category: 'dress' },
  { id: 'pinafore', label: 'Pinafore', category: 'dress' },
  { id: 'shirt-dress', label: 'Shirt Dress', category: 'dress' },
  { id: 'maxi-dress', label: 'Maxi Dress', category: 'dress' },
  { id: 'wrap-dress', label: 'Wrap Dress', category: 'dress' },
  { id: 'skater-dress', label: 'Skater Dress', category: 'dress' },
  { id: 'none-dress', label: 'None', category: 'dress' },

  // Shoes
  { id: 'boots-brown', label: 'Work Boots (Brown)', category: 'shoes' },
  { id: 'sneakers-white', label: 'Sneakers (White)', category: 'shoes' },
  { id: 'oxfords-black', label: 'Oxfords (Black)', category: 'shoes' },
  { id: 'sandals', label: 'Sandals', category: 'shoes' },
  { id: 'rain-boots', label: 'Rain Boots', category: 'shoes' },
  { id: 'high-tops', label: 'High-tops', category: 'shoes' },
  { id: 'loafers', label: 'Loafers', category: 'shoes' },
  { id: 'flip-flops', label: 'Flip-flops', category: 'shoes' },
  { id: 'cleats', label: 'Cleats', category: 'shoes' },
  { id: 'slippers', label: 'Slippers', category: 'shoes' },
  { id: 'moon-boots', label: 'Moon Boots', category: 'shoes' },
  { id: 'roller-skates', label: 'Roller Skates', category: 'shoes' },

  // Facial Hair
  { id: 'mustache', label: 'Mustache', category: 'facialHair' },
  { id: 'beard-full', label: 'Full Beard', category: 'facialHair' },
  { id: 'goatee', label: 'Goatee', category: 'facialHair' },
  { id: 'stubble', label: 'Stubble', category: 'facialHair' },
  { id: 'soul-patch', label: 'Soul Patch', category: 'facialHair' },
  { id: 'sideburns', label: 'Sideburns', category: 'facialHair' },
  { id: 'handlebar', label: 'Handlebar', category: 'facialHair' },
  { id: 'none-facial', label: 'None', category: 'facialHair' },

  // Tools
  { id: 'wrench', label: 'Wrench', category: 'tool' },
  { id: 'hammer', label: 'Hammer', category: 'tool' },
  { id: 'calculator', label: 'Calculator', category: 'tool' },
  { id: 'measuring-tape', label: 'Measuring Tape', category: 'tool' },
  { id: 'screwdriver', label: 'Screwdriver', category: 'tool' },
  { id: 'level', label: 'Level', category: 'tool' },
  { id: 'compass', label: 'Compass', category: 'tool' },
  { id: 'none-tool', label: 'None', category: 'tool' },

  // Backpacks
  { id: 'blueprint-tube', label: 'Blueprint Tube', category: 'backpack' },
  { id: 'toolbelt', label: 'Tool Belt', category: 'backpack' },
  { id: 'messenger-bag', label: 'Messenger Bag', category: 'backpack' },
  { id: 'hiking-backpack', label: 'Hiking Backpack', category: 'backpack' },
  { id: 'satchel', label: 'Satchel', category: 'backpack' },
  { id: 'rocket-pack', label: 'Rocket Pack', category: 'backpack' },
  { id: 'parachute', label: 'Parachute', category: 'backpack' },
  { id: 'none-backpack', label: 'None', category: 'backpack' },

  // Pets
  { id: 'robot-dog', label: 'Robot Dog', category: 'pet' },
  { id: 'parrot', label: 'Parrot', category: 'pet' },
  { id: 'owl', label: 'Owl', category: 'pet' },
  { id: 'cat', label: 'Cat', category: 'pet' },
  { id: 'ferret', label: 'Ferret', category: 'pet' },
  { id: 'hamster', label: 'Hamster', category: 'pet' },
  { id: 'gecko', label: 'Gecko', category: 'pet' },
  { id: 'dragon', label: 'Dragon', category: 'pet' },
  { id: 'phoenix', label: 'Phoenix', category: 'pet' },
  { id: 'none-pet', label: 'None', category: 'pet' },
];

export function getItemsByCategory(category: string): WardrobeItem[] {
  return wardrobeCatalog.filter((item) => item.category === category);
}

export default wardrobeCatalog;
