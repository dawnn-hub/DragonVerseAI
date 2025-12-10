import sharp from 'sharp';
import path from 'path';
import fs from 'fs';

const ATTACHED_ASSETS = path.join(process.cwd(), 'attached_assets');
const OUTPUT_DIR = path.join(ATTACHED_ASSETS, 'generated_images');

const TREE_IMAGES = [
  { 
    source: '1fae44fa-2c1a-457e-a0cd-dd575c0d20e5_1765377203949.png', 
    output: 'ancient_oak_tree_sprite.png',
    description: 'Dark branchy ancient oak'
  },
  { 
    source: '9034db43-78b2-4044-93da-68ff707e8820_1765377203949.png', 
    output: 'curved_birch_tree_sprite.png',
    description: 'Bright green curved birch'
  },
  { 
    source: '93d6638b-a6ed-4c1a-ab79-9589cb5314c1_1765377203948.png', 
    output: 'tall_elm_tree_sprite.png',
    description: 'Tall dark green elm'
  },
  { 
    source: '9882f08d-d7db-4e5a-abb3-eca6d89c46a8_1765377203950.png', 
    output: 'autumn_oak_tree_sprite.png',
    description: 'Big green/yellow autumn oak'
  },
  { 
    source: '9d53bba8-3d32-429a-8240-5fb857a11059_1765377203949.png', 
    output: 'gnarled_oak_tree_sprite.png',
    description: 'Gnarled twisted oak'
  },
  { 
    source: 'aa9387f4-a029-4934-b511-7b4916fb1cd1_1765377203949.png', 
    output: 'twisted_root_tree_sprite.png',
    description: 'Dark twisted root tree'
  },
  { 
    source: 'b93b9be8-3d9c-4fe8-913b-939966d3573e_1765377203948.png', 
    output: 'bright_maple_tree_sprite.png',
    description: 'Bright deciduous maple'
  },
  { 
    source: 'c231a1c2-0d8b-4370-9c79-75e64d7ca204_1765377203949.png', 
    output: 'pine_tree_sprite.png',
    description: 'Pine tree on grass base'
  },
];

async function removeBackground(inputPath: string, outputPath: string): Promise<void> {
  try {
    const image = sharp(inputPath);
    const metadata = await image.metadata();
    
    if (!metadata.width || !metadata.height) {
      throw new Error('Could not read image dimensions');
    }

    const { data, info } = await image
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pixelArray = new Uint8ClampedArray(data);
    
    const bgThreshold = 240;
    const tolerance = 25;
    
    for (let i = 0; i < pixelArray.length; i += 4) {
      const r = pixelArray[i];
      const g = pixelArray[i + 1];
      const b = pixelArray[i + 2];
      
      const isNearWhite = r > bgThreshold && g > bgThreshold && b > bgThreshold;
      
      const isLightGray = 
        r > 200 && g > 200 && b > 200 &&
        Math.abs(r - g) < tolerance && 
        Math.abs(g - b) < tolerance && 
        Math.abs(r - b) < tolerance;
      
      if (isNearWhite || isLightGray) {
        const lightness = (r + g + b) / 3;
        const fadeAmount = Math.min(1, (lightness - 180) / 75);
        pixelArray[i + 3] = Math.round(pixelArray[i + 3] * (1 - fadeAmount));
      }
    }

    await sharp(Buffer.from(pixelArray), {
      raw: {
        width: info.width,
        height: info.height,
        channels: 4
      }
    })
      .png({ compressionLevel: 9 })
      .toFile(outputPath);

    console.log(`✓ Processed: ${path.basename(outputPath)}`);
  } catch (error) {
    console.error(`✗ Failed to process ${inputPath}:`, error);
    throw error;
  }
}

async function main() {
  console.log('🌳 Processing tree sprites for forest/outdoor maps...\n');
  
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const results = {
    success: [] as string[],
    failed: [] as string[]
  };

  for (const tree of TREE_IMAGES) {
    const inputPath = path.join(ATTACHED_ASSETS, tree.source);
    const outputPath = path.join(OUTPUT_DIR, tree.output);
    
    if (!fs.existsSync(inputPath)) {
      console.log(`⚠ Source not found: ${tree.source}`);
      results.failed.push(tree.source);
      continue;
    }

    try {
      await removeBackground(inputPath, outputPath);
      results.success.push(tree.output);
    } catch (error) {
      results.failed.push(tree.source);
    }
  }

  console.log('\n📊 Processing Complete:');
  console.log(`   ✓ Success: ${results.success.length} sprites`);
  console.log(`   ✗ Failed: ${results.failed.length} sprites`);
  
  if (results.success.length > 0) {
    console.log('\n📁 Generated sprites:');
    results.success.forEach(name => console.log(`   - ${name}`));
  }
}

main().catch(console.error);
