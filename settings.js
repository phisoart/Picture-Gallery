
// ==========================================================================
// ⚙️ SETTINGS & MATERIALS ENGINE
// ==========================================================================
// This file handles:
// 1. Procedural Texture Generation (createMaterialTexture)
// 2. Material Definitions (wallMaterials, floorMaterials, glassMaterials)
// 3. Settings UI Logic & Event Handlers
// ==========================================================================

console.log("⚙️ Settings Module Loaded");

// --- 1. Procedural Texture Generation ---

/**
 * Generates high-quality procedural textures on the fly.
 * Supports various genres: Modern, Classic, Nature, Industrial, Cyber.
 */
window.createMaterialTexture = function (type) {
	const canvas = document.createElement('canvas');
	canvas.width = 1024; canvas.height = 1024;
	const ctx = canvas.getContext('2d');

	// --- Helpers ---
	const fill = (c) => { ctx.fillStyle = c; ctx.fillRect(0, 0, 1024, 1024); }
	const noise = (alpha = 0.05) => {
		for (let i = 0; i < 60000; i++) {
			ctx.fillStyle = `rgba(0,0,0,${Math.random() * alpha})`;
			ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 1, 1);
		}
	}
	const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }

	// --- 1. MODERN & MINIMALISM ---
	if (type.startsWith('modern_')) {
		if (type.includes('paint')) {
			const color = type.includes('white') ? '#f8f9fa' : (type.includes('grey') ? '#e9ecef' : (type.includes('dark') ? '#343a40' : '#f1f3f5'));
			fill(color); noise(0.04);
		}
		else if (type.includes('concrete')) {
			const base = type.includes('rough') ? '#adb5bd' : '#ced4da';
			fill(base); noise(0.15);
			// Formwork lines (Exposed Concrete)
			if (type.includes('formwork')) {
				ctx.fillStyle = 'rgba(0,0,0,0.1)';
				for (let i = 0; i < 1024; i += 256) ctx.fillRect(0, i, 1024, 2);
				for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(Math.random() * 1024, Math.random() * 1024, 3, 0, Math.PI * 2); ctx.fill(); } // Holes
			}
		}
		else if (type.includes('metal')) {
			fill(type.includes('alum') ? '#e2e6ea' : '#495057');
			// Brushed effect
			ctx.fillStyle = 'rgba(255,255,255,0.05)';
			for (let i = 0; i < 1000; i++) ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 50, 1);
		}
		else if (type.includes('terrazzo')) {
			fill('#f8f9fa');
			const colors = type.includes('grey') ? ['#dee2e6', '#ced4da', '#adb5bd'] : ['#ffec99', '#ffc9c9', '#b2f2bb'];
			for (let i = 0; i < 1500; i++) {
				ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
				const s = Math.random() * 8 + 2;
				ctx.fillRect(Math.random() * 1024, Math.random() * 1024, s, s);
			}
		}
		else if (type.includes('tile')) {
			fill('#f8f9fa');
			ctx.strokeStyle = '#dee2e6'; ctx.lineWidth = 2;
			const sz = type.includes('large') ? 512 : 256;
			for (let i = 0; i < 1024; i += sz) { ctx.strokeRect(i, 0, 1, 1024); ctx.strokeRect(0, i, 1024, 1); }
		}
	}

	// --- 2. CLASSIC & LUXURY ---
	else if (type.startsWith('classic_')) {
		if (type.includes('wainscoting')) {
			fill('#f8f9fa'); noise(0.02);
			const inset = type.includes('double') ? 80 : 120;
			ctx.strokeStyle = '#e9ecef'; ctx.lineWidth = 15;
			ctx.strokeRect(100, 100, 824, 824); // Main
			if (type.includes('double')) { ctx.lineWidth = 10; ctx.strokeRect(200, 200, 624, 624); } // Inner
			// Gold accent
			if (type.includes('gold')) { ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 2; ctx.strokeRect(107, 107, 810, 810); }
		}
		else if (type.includes('marble')) {
			const isBlack = type.includes('nero');
			const isGreen = type.includes('verde');
			fill(isBlack ? '#212529' : (isGreen ? '#2b580c' : '#f8f9fa'));
			const veinC = isBlack ? 'rgba(255,255,255,0.6)' : (isGreen ? 'rgba(255,255,255,0.4)' : 'rgba(33,37,41,0.2)');
			ctx.strokeStyle = veinC; ctx.lineWidth = 3;
			for (let i = 0; i < 30; i++) {
				ctx.beginPath(); ctx.moveTo(Math.random() * 1024, Math.random() * 1024);
				ctx.bezierCurveTo(Math.random() * 1024, Math.random() * 1024, Math.random() * 1024, Math.random() * 1024, Math.random() * 1024, Math.random() * 1024);
				ctx.stroke();
			}
		}
		else if (type.includes('wood')) { // Herringbone & Chevron
			const c1 = type.includes('dark') ? '#341f17' : '#8d6e63';
			const c2 = type.includes('dark') ? '#4e2a1e' : '#a1887f';
			fill(c1);
			const w = 120, h = 60;
			if (type.includes('chevron')) {
				// Chevron Pattern
				for (let y = 0; y < 1024; y += h) {
					for (let x = 0; x < 1024; x += w) {
						ctx.fillStyle = ((x / w) % 2 === 0) ? c1 : c2;
						ctx.beginPath();
						ctx.moveTo(x, y); ctx.lineTo(x + w / 2, y + h); ctx.lineTo(x + w, y); ctx.lineTo(x + w / 2, y - h);
						ctx.fill();
					}
				}
			} else {
				// Herringbone
				ctx.lineWidth = 2; ctx.strokeStyle = '#3e2723';
				for (let y = 0; y < 1024; y += h) {
					for (let x = 0; x < 1024; x += w) {
						ctx.fillStyle = ((x / w + y / h) % 2 === 0) ? c1 : c2;
						ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
					}
				}
			}
		}
		else if (type.includes('gold_leaf')) {
			fill('#ffd43b');
			ctx.fillStyle = '#fab005';
			for (let i = 0; i < 5000; i++) ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 4, 4);
		}
	}

	// --- 3. INDUSTRIAL & LOFT ---
	else if (type.startsWith('ind_')) {
		if (type.includes('brick')) {
			const c = type.includes('white') ? '#f8f9fa' : (type.includes('black') ? '#343a40' : '#d9480f');
			fill('#ced4da'); // Mortar
			const bw = 180, bh = 80;
			ctx.fillStyle = c;
			for (let y = 0; y < 1024; y += bh) {
				const off = (y / bh) % 2 ? 0 : bw / 2;
				for (let x = -bw; x < 1024; x += bw) {
					rect(x + off + 4, y + 4, bw - 8, bh - 8, c);
					// Dirty look
					if (Math.random() > 0.5) { ctx.fillStyle = 'rgba(0,0,0,0.2)'; rect(x + off + 4, y + 4, bw - 8, bh - 8); ctx.fillStyle = c; }
				}
			}
		}
		else if (type.includes('corrugated')) { // Corrugated Iron
			fill(type.includes('rusty') ? '#ad3d00' : '#adb5bd');
			const grad = ctx.createLinearGradient(0, 0, 50, 0);
			grad.addColorStop(0, 'rgba(0,0,0,0.3)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.2)'); grad.addColorStop(1, 'rgba(0,0,0,0.3)');
			ctx.fillStyle = grad;
			for (let x = 0; x < 1024; x += 50) { ctx.save(); ctx.translate(x, 0); ctx.fillRect(0, 0, 50, 1024); ctx.restore(); }
			if (type.includes('rusty')) { noise(0.3); }
		}
		else if (type.includes('mesh')) {
			fill('#343a40');
			ctx.strokeStyle = '#868e96'; ctx.lineWidth = 2;
			for (let i = 0; i < 1024; i += 30) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(0, i); ctx.stroke(); }
			for (let i = 0; i < 1024; i += 30) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(1024, 1024 - i); ctx.stroke(); }
		}
	}

	// --- 4. NORDIC & SCANDINAVIAN ---
	else if (type.startsWith('nordic_')) {
		if (type.includes('wood')) {
			const c = type.includes('ash') ? '#f1f3f5' : (type.includes('birch') ? '#fff9db' : '#e9ecef');
			fill(c);
			ctx.strokeStyle = '#ced4da'; ctx.lineWidth = 1;
			for (let i = 0; i < 1024; i += 150) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke(); }
		}
		else if (type.includes('fabric')) {
			fill(type.includes('grey') ? '#ced4da' : '#fff4e6');
			ctx.fillStyle = 'rgba(0,0,0,0.05)';
			for (let i = 0; i < 1024; i += 4) { ctx.fillRect(i, 0, 1, 1024); ctx.fillRect(0, i, 1024, 1); }
		}
		else if (type.includes('knit')) {
			fill('#ffec99'); // Cozy yellow
			// Knit V pattern
			ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 2;
			for (let y = 0; y < 1024; y += 20) for (let x = 0; x < 1024; x += 20) {
				ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 10, y + 20); ctx.lineTo(x + 20, y); ctx.stroke();
			}
		}
	}

	// --- 5. VINTAGE & RETRO ---
	else if (type.startsWith('vintage_')) {
		if (type.includes('floral')) {
			fill('#f3d9fa'); // Lilac base
			for (let i = 0; i < 50; i++) {
				const x = Math.random() * 1024, y = Math.random() * 1024;
				ctx.fillStyle = '#e03131'; ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill(); // Flower
				ctx.fillStyle = '#2f9e44'; ctx.beginPath(); ctx.arc(x + 20, y + 20, 20, 0, Math.PI * 2); ctx.fill(); // Leaf
			}
		}
		else if (type.includes('hex')) {
			fill('#fff');
			const r = 30, h = r * Math.sqrt(3);
			ctx.strokeStyle = '#dee2e6'; ctx.lineWidth = 2;
			// Hex grid logic approximation
			for (let y = 0; y < 1024; y += h) {
				for (let x = 0; x < 1024; x += r * 3) {
					ctx.strokeRect(x, y, r, r); // Just placeholder squares for now to save logic complexity
				}
			}
		}
		else if (type.includes('check_bw')) {
			fill('#ffffff'); ctx.fillStyle = '#000000';
			for (let y = 0; y < 1024; y += 128) for (let x = 0; x < 1024; x += 128) if ((x / 128 + y / 128) % 2 === 0) ctx.fillRect(x, y, 128, 128);
		}
	}
	// --- 1. BASIC ---
	else {
		fill('#ffffff'); noise(0.05);
	}

	const tex = new THREE.CanvasTexture(canvas);
	tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(2, 2);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
};


// --- 2. Material Definitions ---

// 1. MODERN (Concrete, Metal, Glass, Porcelain)
const mat_modern = {
	modern_concrete_polished: new THREE.MeshStandardMaterial({ color: 0xced4da, roughness: 0.2, metalness: 0.1, map: createMaterialTexture('modern_concrete_polished'), name: 'Polished Concrete' }),
	modern_concrete_raw: new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.9, metalness: 0.0, map: createMaterialTexture('modern_concrete_rough'), name: 'Raw Concrete' }),
	modern_concrete_dark: new THREE.MeshStandardMaterial({ color: 0x495057, roughness: 0.8, metalness: 0.0, map: createMaterialTexture('modern_concrete_rough'), name: 'Dark Concrete' }),
	modern_porcelain_white: new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.3, metalness: 0.0, map: createMaterialTexture('modern_tile_large'), name: 'White Porcelain' }),
	modern_porcelain_grey: new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.3, metalness: 0.0, map: createMaterialTexture('modern_tile_large'), name: 'Grey Porcelain' }),
	modern_porcelain_black: new THREE.MeshStandardMaterial({ color: 0x212529, roughness: 0.2, metalness: 0.1, map: createMaterialTexture('modern_tile_large'), name: 'Black Porcelain' }),
	modern_terrazzo_white: new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.4, metalness: 0.0, map: createMaterialTexture('modern_terrazzo_grey'), name: 'White Terrazzo' }),
	modern_terrazzo_grey: new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.4, metalness: 0.0, map: createMaterialTexture('modern_terrazzo_grey'), name: 'Grey Terrazzo' }),
	modern_metal_brushed: new THREE.MeshStandardMaterial({ color: 0xc0c0c0, roughness: 0.4, metalness: 0.8, map: createMaterialTexture('modern_metal_alum'), name: 'Brushed Steel' }),
	modern_metal_black: new THREE.MeshStandardMaterial({ color: 0x212529, roughness: 0.3, metalness: 0.9, map: createMaterialTexture('modern_metal_alum'), name: 'Black Steel' }),
	modern_metal_copper: new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.4, metalness: 0.8, map: createMaterialTexture('modern_metal_alum'), name: 'Copper' }),
	modern_metal_brass: new THREE.MeshStandardMaterial({ color: 0xb5a642, roughness: 0.3, metalness: 0.9, map: createMaterialTexture('modern_metal_alum'), name: 'Brass' }),
};

// 2. CLASSIC (Marble, Hardwood, Leather, Velvet)
const mat_classic = {
	classic_marble_carrara: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.1, clearcoat: 1.0, map: createMaterialTexture('classic_marble_white'), name: 'Carrara Marble' }),
	classic_marble_nero: new THREE.MeshPhysicalMaterial({ color: 0x1a1a1a, roughness: 0.05, metalness: 0.1, clearcoat: 1.0, map: createMaterialTexture('classic_marble_nero'), name: 'Nero Marble' }),
	classic_marble_emperador: new THREE.MeshPhysicalMaterial({ color: 0x6b4423, roughness: 0.1, metalness: 0.1, clearcoat: 0.8, map: createMaterialTexture('classic_marble_nero'), name: 'Emperador' }),
	classic_marble_verde: new THREE.MeshPhysicalMaterial({ color: 0x2b580c, roughness: 0.1, metalness: 0.1, clearcoat: 0.8, map: createMaterialTexture('classic_marble_verde'), name: 'Verde Marble' }),
	classic_granite_grey: new THREE.MeshStandardMaterial({ color: 0x708090, roughness: 0.6, metalness: 0.1, map: createMaterialTexture('ind_concrete'), name: 'Grey Granite' }),
	classic_granite_black: new THREE.MeshStandardMaterial({ color: 0x2f2f2f, roughness: 0.5, metalness: 0.1, map: createMaterialTexture('ind_concrete'), name: 'Black Granite' }),
	classic_wood_oak: new THREE.MeshStandardMaterial({ color: 0xb5895c, roughness: 0.5, metalness: 0.0, map: createMaterialTexture('nordic_wood_ash'), name: 'Oak Wood' }),
	classic_wood_walnut: new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.4, metalness: 0.0, map: createMaterialTexture('classic_wood_chevron_dark'), name: 'Walnut Wood' }),
	classic_wood_mahogany: new THREE.MeshStandardMaterial({ color: 0x6b3a2e, roughness: 0.4, metalness: 0.0, map: createMaterialTexture('vintage_wood_teak'), name: 'Mahogany' }),
	classic_wood_herringbone: new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.4, metalness: 0.0, map: createMaterialTexture('classic_herringbone_oak'), name: 'Herringbone Oak' }),
	classic_wood_parquet: new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.5, metalness: 0.0, map: createMaterialTexture('classic_herringbone_oak'), name: 'Parquet' }),
	classic_leather_brown: new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.7, metalness: 0.0, map: createMaterialTexture('nordic_fabric_grey'), name: 'Brown Leather' }),
	classic_leather_black: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6, metalness: 0.1, map: createMaterialTexture('nordic_fabric_grey'), name: 'Black Leather' }),
	classic_leather_tan: new THREE.MeshStandardMaterial({ color: 0xd2691e, roughness: 0.7, metalness: 0.0, map: createMaterialTexture('nordic_fabric_grey'), name: 'Tan Leather' }),
	classic_velvet_burgundy: new THREE.MeshStandardMaterial({ color: 0x722f37, roughness: 0.95, metalness: 0.0, map: createMaterialTexture('nordic_knit_warm'), name: 'Burgundy Velvet' }),
	classic_velvet_navy: new THREE.MeshStandardMaterial({ color: 0x000080, roughness: 0.95, metalness: 0.0, map: createMaterialTexture('nordic_knit_warm'), name: 'Navy Velvet' }),
	classic_velvet_emerald: new THREE.MeshStandardMaterial({ color: 0x046307, roughness: 0.95, metalness: 0.0, map: createMaterialTexture('nordic_knit_warm'), name: 'Emerald Velvet' }),
};

// 3. INDUSTRIAL (Brick, Metal, Concrete, Rubber)
const mat_industrial = {
	ind_brick_red: new THREE.MeshStandardMaterial({ color: 0xb5473d, roughness: 0.9, metalness: 0.0, map: createMaterialTexture('ind_brick_red'), name: 'Red Brick' }),
	ind_brick_aged: new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.95, metalness: 0.0, map: createMaterialTexture('ind_brick_red'), name: 'Aged Brick' }),
	ind_brick_white: new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.9, metalness: 0.0, map: createMaterialTexture('ind_brick_white'), name: 'White Brick' }),
	ind_brick_grey: new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.9, metalness: 0.0, map: createMaterialTexture('ind_brick_white'), name: 'Grey Brick' }),
	ind_concrete_raw: new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.9, metalness: 0.0, map: createMaterialTexture('ind_concrete'), name: 'Raw Concrete' }),
	ind_concrete_stained: new THREE.MeshStandardMaterial({ color: 0x6b6b6b, roughness: 0.85, metalness: 0.0, map: createMaterialTexture('ind_concrete'), name: 'Stained Concrete' }),
	ind_metal_rust: new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.7, metalness: 0.5, map: createMaterialTexture('ind_metal_rust'), name: 'Rusted Metal' }),
	ind_metal_corten: new THREE.MeshStandardMaterial({ color: 0x8b4000, roughness: 0.7, metalness: 0.4, map: createMaterialTexture('ind_metal_rust'), name: 'Corten Steel' }),
	ind_metal_corrugated: new THREE.MeshStandardMaterial({ color: 0xadb5bd, roughness: 0.4, metalness: 0.8, map: createMaterialTexture('ind_corrugated'), name: 'Corrugated Iron' }),
	ind_metal_mesh: new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.6, metalness: 0.6, map: createMaterialTexture('ind_mesh'), name: 'Metal Mesh' }),
	ind_rubber_black: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.95, metalness: 0.0, map: createMaterialTexture('ind_concrete'), name: 'Rubber Floor' }),
	ind_epoxy_dark: new THREE.MeshPhysicalMaterial({ color: 0x212529, roughness: 0.1, metalness: 0.2, clearcoat: 1.0, map: createMaterialTexture('ind_epoxy'), name: 'Dark Epoxy' }),
	ind_epoxy_grey: new THREE.MeshPhysicalMaterial({ color: 0x6c757d, roughness: 0.1, metalness: 0.2, clearcoat: 1.0, map: createMaterialTexture('ind_epoxy'), name: 'Grey Epoxy' }),
};

// 4. NORDIC (Light Wood, Linen, Wool, Cork)
const mat_nordic = {
	nordic_wood_ash: new THREE.MeshStandardMaterial({ color: 0xf0ebe3, roughness: 0.7, metalness: 0.0, map: createMaterialTexture('nordic_wood_ash'), name: 'Ash Wood' }),
	nordic_wood_birch: new THREE.MeshStandardMaterial({ color: 0xfff9db, roughness: 0.6, metalness: 0.0, map: createMaterialTexture('nordic_wood_birch'), name: 'Birch Wood' }),
	nordic_wood_pine: new THREE.MeshStandardMaterial({ color: 0xdeb887, roughness: 0.7, metalness: 0.0, map: createMaterialTexture('nordic_wood_ash'), name: 'Pine Wood' }),
	nordic_wood_oak_light: new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.6, metalness: 0.0, map: createMaterialTexture('nordic_wood_ash'), name: 'Light Oak' }),
	nordic_wood_whitewash: new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.8, metalness: 0.0, map: createMaterialTexture('nordic_wood_ash'), name: 'Whitewashed Wood' }),
	nordic_plywood: new THREE.MeshStandardMaterial({ color: 0xd4b896, roughness: 0.7, metalness: 0.0, map: createMaterialTexture('nordic_wood_birch'), name: 'Plywood' }),
	nordic_linen_natural: new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 1.0, metalness: 0.0, map: createMaterialTexture('nordic_fabric_grey'), name: 'Natural Linen' }),
	nordic_linen_grey: new THREE.MeshStandardMaterial({ color: 0xced4da, roughness: 1.0, metalness: 0.0, map: createMaterialTexture('nordic_fabric_grey'), name: 'Grey Linen' }),
	nordic_wool_cream: new THREE.MeshStandardMaterial({ color: 0xf5f0e1, roughness: 1.0, metalness: 0.0, map: createMaterialTexture('nordic_knit_warm'), name: 'Cream Wool' }),
	nordic_wool_grey: new THREE.MeshStandardMaterial({ color: 0xa9a9a9, roughness: 1.0, metalness: 0.0, map: createMaterialTexture('nordic_knit_warm'), name: 'Grey Wool' }),
	nordic_cork_natural: new THREE.MeshStandardMaterial({ color: 0xc19a6b, roughness: 0.9, metalness: 0.0, map: createMaterialTexture('nordic_wood_birch'), name: 'Natural Cork' }),
	nordic_cork_dark: new THREE.MeshStandardMaterial({ color: 0x8b6914, roughness: 0.9, metalness: 0.0, map: createMaterialTexture('nordic_wood_birch'), name: 'Dark Cork' }),
};

// 5. VINTAGE (Hardwood, Tile, Carpet, Wallpaper)
const mat_vintage = {
	vintage_wood_teak: new THREE.MeshStandardMaterial({ color: 0x4e3524, roughness: 0.5, metalness: 0.0, map: createMaterialTexture('vintage_wood_teak'), name: 'Teak Wood' }),
	vintage_wood_cherry: new THREE.MeshStandardMaterial({ color: 0x804040, roughness: 0.4, metalness: 0.0, map: createMaterialTexture('vintage_wood_teak'), name: 'Cherry Wood' }),
	vintage_wood_rosewood: new THREE.MeshStandardMaterial({ color: 0x4a2c2a, roughness: 0.3, metalness: 0.1, map: createMaterialTexture('vintage_wood_teak'), name: 'Rosewood' }),
	vintage_tile_hex_white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.0, map: createMaterialTexture('vintage_hex'), name: 'Hex Tile White' }),
	vintage_tile_hex_black: new THREE.MeshStandardMaterial({ color: 0x212529, roughness: 0.4, metalness: 0.0, map: createMaterialTexture('vintage_hex'), name: 'Hex Tile Black' }),
	vintage_tile_subway: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.0, map: createMaterialTexture('modern_tile_large'), name: 'Subway Tile' }),
	vintage_tile_check_bw: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.0, map: createMaterialTexture('vintage_check_bw'), name: 'Checkered B&W' }),
	vintage_terrazzo: new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.4, metalness: 0.1, map: createMaterialTexture('vintage_terrazzo_colorful'), name: 'Retro Terrazzo' }),
	vintage_wallpaper_floral: new THREE.MeshStandardMaterial({ color: 0xfff8dc, roughness: 0.9, metalness: 0.0, map: createMaterialTexture('vintage_floral'), name: 'Floral Wallpaper' }),
	vintage_wallpaper_damask: new THREE.MeshStandardMaterial({ color: 0x722f37, roughness: 0.8, metalness: 0.0, map: createMaterialTexture('vintage_pattern'), name: 'Damask Wallpaper' }),
};

// 6. SKY GRADIENTS (~30 Time Steps)
window.skyMaterials = {};
const skyColors = [
	{ id: 'sky_00_midnight', name: '00:00 Midnight', stops: ['#000000', '#0a0a1a'] },
	{ id: 'sky_01_deep_night', name: '01:00 Deep Night', stops: ['#020205', '#101020'] },
	{ id: 'sky_02_starry', name: '02:00 Starry', stops: ['#050510', '#151525'] },
	{ id: 'sky_03_calm_night', name: '03:00 Calm Night', stops: ['#080815', '#1a1a30'] },
	{ id: 'sky_04_pre_dawn', name: '04:00 Pre Dawn', stops: ['#101020', '#202040'] },
	{ id: 'sky_05_breaking_dawn', name: '05:00 Breaking Dawn', stops: ['#1a1a30', '#303050', '#a05050'] }, // Hint of red
	{ id: 'sky_05_30_early_sunrise', name: '05:30 Early Sunrise', stops: ['#202040', '#604060', '#ff8060'] },
	{ id: 'sky_06_sunrise', name: '06:00 Sunrise', stops: ['#406090', '#c09070', '#ffaa60'] },
	{ id: 'sky_06_30_golden_hour', name: '06:30 Golden Hour', stops: ['#6090c0', '#ffd080', '#ffe0a0'] },
	{ id: 'sky_07_morning_blue', name: '07:00 Morning Blue', stops: ['#60a0e0', '#b0d0ff'] },
	{ id: 'sky_08_bright_morning', name: '08:00 Bright Morning', stops: ['#5090e0', '#c0e0ff'] },
	{ id: 'sky_09_clear_sky', name: '09:00 Clear Sky', stops: ['#4080e0', '#d0efff'] },
	{ id: 'sky_10_soft_day', name: '10:00 Soft Day', stops: ['#4080d0', '#e0f0ff'] },
	{ id: 'sky_11_high_noon_approach', name: '11:00 Noon Approach', stops: ['#3070d0', '#d0ebff'] },
	{ id: 'sky_12_noon', name: '12:00 High Noon', stops: ['#2060c0', '#c0e0ff'] },
	{ id: 'sky_13_afternoon_sun', name: '13:00 Afternoon Sun', stops: ['#3070d0', '#d0ecff'] },
	{ id: 'sky_14_bright_afternoon', name: '14:00 Bright Afternoon', stops: ['#4080e0', '#cceeff'] },
	{ id: 'sky_15_calm_afternoon', name: '15:00 Calm Afternoon', stops: ['#5090e0', '#d0f0ff'] },
	{ id: 'sky_16_late_afternoon', name: '16:00 Late Afternoon', stops: ['#5080c0', '#e0d0b0'] }, // Warmth starting
	{ id: 'sky_17_evening_approaching', name: '17:00 Evening Coming', stops: ['#4070b0', '#f0b080'] },
	{ id: 'sky_18_sunset_begin', name: '18:00 Sunset Begin', stops: ['#305090', '#f0b080'] },
	{ id: 'sky_18_30_golden_sunset', name: '18:30 Golden Sunset', stops: ['#404080', '#c06050', '#ffcc80'] },
	{ id: 'sky_19_sunset_peak', name: '19:00 Sunset Peak', stops: ['#203060', '#a04040', '#ff8040'] },
	{ id: 'sky_19_30_dusk', name: '19:30 Dusk', stops: ['#1a2040', '#804060', '#d06050'] },
	{ id: 'sky_20_twilight', name: '20:00 Twilight', stops: ['#101030', '#503050', '#804050'] },
	{ id: 'sky_21_deep_twilight', name: '21:00 Deep Twilight', stops: ['#0a0a25', '#302040'] },
	{ id: 'sky_22_night_fall', name: '22:00 Night Fall', stops: ['#050520', '#1a1a30'] },
	{ id: 'sky_23_quiet_night', name: '23:00 Quiet Night', stops: ['#020215', '#101025'] },
	{ id: 'sky_fantasy_pink', name: 'Fantasy Pink', stops: ['#602060', '#ffb0ff'] },
	{ id: 'sky_fantasy_purple', name: 'Purple Dream', stops: ['#300050', '#a040a0'] },
	{ id: 'sky_fantasy_aurora', name: 'Aurora Borealis', stops: ['#000033', '#00ff99', '#000066'] },
	{ id: 'sky_fantasy_mars', name: 'Mars Atmosphere', stops: ['#330000', '#cc3300', '#660000'] },
	{ id: 'sky_fantasy_cyber', name: 'Cyber Neon', stops: ['#100020', '#ff00aa', '#00ffff'] },
	{ id: 'sky_fantasy_gold', name: 'Golden Heaven', stops: ['#332200', '#ffd700', '#ffffff'] }
];

skyColors.forEach(s => {
	window.skyMaterials[s.id] = { name: s.name, stops: s.stops };
});

// Combine Wall Materials
window.wallMaterials = {
	...mat_modern, ...mat_classic, ...mat_industrial, ...mat_nordic, ...mat_vintage,
	transparent: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false, name: 'Transparent' }),
	neon_cyan: new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 0.5, name: 'Neon Cyan' }),
};

// Floor Materials (Real Materials Only)
window.floorMaterials = {
	// Stone & Tile
	floor_marble_white: mat_classic.classic_marble_carrara,
	floor_marble_black: mat_classic.classic_marble_nero,
	floor_granite_grey: mat_classic.classic_granite_grey,
	floor_terrazzo_white: mat_modern.modern_terrazzo_white,
	floor_porcelain_white: mat_modern.modern_porcelain_white,
	floor_porcelain_grey: mat_modern.modern_porcelain_grey,
	floor_porcelain_black: mat_modern.modern_porcelain_black,
	floor_tile_hex: mat_vintage.vintage_tile_hex_white,
	floor_tile_check: mat_vintage.vintage_tile_check_bw,
	// Wood
	floor_oak: mat_classic.classic_wood_oak,
	floor_walnut: mat_classic.classic_wood_walnut,
	floor_herringbone: mat_classic.classic_wood_herringbone,
	floor_parquet: mat_classic.classic_wood_parquet,
	floor_ash: mat_nordic.nordic_wood_ash,
	floor_birch: mat_nordic.nordic_wood_birch,
	floor_pine: mat_nordic.nordic_wood_pine,
	floor_teak: mat_vintage.vintage_wood_teak,
	// Industrial
	floor_concrete_polished: mat_modern.modern_concrete_polished,
	floor_concrete_raw: mat_industrial.ind_concrete_raw,
	floor_epoxy_dark: mat_industrial.ind_epoxy_dark,
	floor_rubber: mat_industrial.ind_rubber_black,
	// Soft
	floor_cork: mat_nordic.nordic_cork_natural,
};

window.glassMaterials = {
	clear: new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.15, roughness: 0.05, metalness: 0.0, side: THREE.DoubleSide }),
	frosted: new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.8, metalness: 0.0, side: THREE.DoubleSide }),
	tinted: new THREE.MeshStandardMaterial({ color: 0x88aaff, transparent: true, opacity: 0.25, roughness: 0.1, metalness: 0.0, side: THREE.DoubleSide }),
	mirror: new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, roughness: 0.0, metalness: 0.9, side: THREE.DoubleSide }),
};

// --- 3. Settings UI Logic ---

document.addEventListener('DOMContentLoaded', () => {
	// We need to wait until script.js initializes window.GalleryApp for the state/funcs
	// But this file (settings.js) handles the sliders which need to exist in DOM.
	// Let's attach listeners to DOM elements immediately, and they will update Global State.

	// BUT script.js might not have exposed GalleryApp yet if it runs after this?
	// script.js runs AFTER this file now. So GalleryApp won't exist yet properly globally.
	// However, the event listeners will trigger AFTER user interaction (which is well after load).
	// So it's safe to bind them now, and access window.GalleryApp inside the callback.

	initSettingsUI();
});

function initSettingsUI() {
	console.log("Initializing Settings UI Handlers...");

	// --- Slider & Control Logic ---
	const controls = [
		// { id: 'set-scale', stateKey: 'photoScale', labelId: 'val-scale', float: true }, // Removed
		{ id: 'set-camera-speed', stateKey: 'cameraSpeed', labelId: 'val-camera-speed', float: true },
		{ id: 'set-turn-speed', stateKey: 'tourTurnSpeed', labelId: 'val-turn-speed', float: true }, // Fixed Key
		{ id: 'set-wait-time', stateKey: 'tourActionDelay', labelId: 'val-wait-time', float: true }, // Fixed Key
		{ id: 'set-view-time', stateKey: 'closeupTime', labelId: 'val-view-time', float: true }, // Fixed Key
		{ id: 'set-height', stateKey: 'eyeHeight', labelId: 'val-height', float: true },
		{ id: 'set-dist', stateKey: 'tourViewDist', labelId: 'val-dist', float: true }, // Fixed Key
		{ id: 'set-closeup-freq', stateKey: 'closeupFrequency', labelId: 'val-closeup-freq', float: false }, // Fixed Key
		{ id: 'set-outdoor-speed', stateKey: 'outdoorSpeed', labelId: 'val-outdoor-speed', float: false },
		{ id: 'set-pass-speed', stateKey: 'passSpeed', labelId: 'val-pass-speed', float: false }
	];

	controls.forEach(ctrl => {
		const el = document.getElementById(ctrl.id);
		const label = document.getElementById(ctrl.labelId);
		if (!el) return;

		// Load initial value from localStorage
		const storedValue = localStorage.getItem(ctrl.stateKey);
		if (storedValue !== null) {
			const val = ctrl.float ? parseFloat(storedValue) : parseInt(storedValue);
			el.value = val;
			if (label) label.textContent = val;
			// Update State if GalleryApp is ready
			if (window.GalleryApp && window.GalleryApp.state) {
				window.GalleryApp.state[ctrl.stateKey] = val;
			}
		}

		el.addEventListener('input', (e) => {
			const val = ctrl.float ? parseFloat(e.target.value) : parseInt(e.target.value);
			if (label) label.textContent = val;

			// Update State via Global App
			if (window.GalleryApp && window.GalleryApp.state) {
				window.GalleryApp.state[ctrl.stateKey] = val;

				// Always Auto-Save to LocalStorage
				localStorage.setItem(ctrl.stateKey, String(val));

				// Special handlers
				if (ctrl.stateKey === 'eyeHeight' && window.GalleryApp.camera) window.GalleryApp.camera.position.y = val;
			}
		});

		// Trigger heavy updates on 'change' (after drag) and ensure save
		el.addEventListener('change', (e) => {
			const val = ctrl.float ? parseFloat(e.target.value) : parseInt(e.target.value);
			// Ensure save on change event
			localStorage.setItem(ctrl.stateKey, String(val));
			if (window.GalleryApp && window.GalleryApp.state) {
				window.GalleryApp.state[ctrl.stateKey] = val;
			}
			if (ctrl.stateKey === 'photoScale' && window.GalleryApp && window.GalleryApp.updatePhotoScale) {
				window.GalleryApp.updatePhotoScale();
			}
		});
	});

	// Init Visual Panel
	// Wait for GalleryApp init to be sure (although we have data locally now)
	const checkInit = setInterval(() => {
		if (window.GalleryApp) {
			clearInterval(checkInit);
			initVisualPanel();
		}
	}, 100);
}

function initVisualPanel() {
	// Old 방식(작동하던 방식)으로 되돌림: 직접 ID로 찾기 (창 분리 후에도 안정적)
	const materialListContainer = document.getElementById('material-list');
	const tabBtns = document.querySelectorAll('.tab-btn');
	const getApp = () => window.GalleryApp; // Always use latest (script.js overrides GalleryApp later)
	
	// Safety check
	if (!materialListContainer) {
		console.error('[Settings] material-list container not found!');
		return;
	}

	let currentTab = 'floor';

	tabBtns.forEach(btn => {
		// User Request: Merge Corridor Floor into Floor (hide corridor tab)
		if (btn.dataset.tab === 'corridor') {
			btn.style.display = 'none';
		}

		btn.addEventListener('click', () => {
			tabBtns.forEach(b => b.classList.remove('active'));
			btn.classList.add('active');
			currentTab = btn.dataset.tab;
			renderMaterials(currentTab);
		});
	});

	// Initial Render (Fix for empty list on load)
	renderMaterials(currentTab);

	function renderMaterials(type) {
		materialListContainer.innerHTML = '';

		let materials = {};
		// 벽/하늘 전체 샘플 추가
		if (type === 'wall') materials = window.wallMaterials || {};
		else if (type === 'floor' || type === 'corridor') materials = window.floorMaterials; // Corridor shares floor mats
		else if (type === 'sky') materials = window.skyMaterials || {};
		else if (type === 'ceiling') {
			materials = {
				// 텍스 (석고텍스, 마이텍스, 마이톤)
				'ceiling_gypsum_tex': { name: '석고텍스 (Gypsum Tex)', category: 'texture' },
				'ceiling_mytex': { name: '마이텍스 (Mytex)', category: 'texture' },
				'ceiling_myton': { name: '마이톤 (Myton)', category: 'texture' },
				'ceiling_gypsum_tex_white': { name: '석고텍스 화이트', category: 'texture' },
				'ceiling_gypsum_tex_ivory': { name: '석고텍스 아이보리', category: 'texture' },
				
				// 석고보드
				'ceiling_gypsum_board': { name: '석고보드 기본', category: 'gypsum' },
				'ceiling_gypsum_board_white': { name: '석고보드 화이트', category: 'gypsum' },
				'ceiling_gypsum_board_painted': { name: '석고보드 도장', category: 'gypsum' },
				'ceiling_gypsum_board_textured': { name: '석고보드 텍스처', category: 'gypsum' },
				
				// SMC/AL (금속)
				'ceiling_smc_silver': { name: 'SMC 실버', category: 'metal' },
				'ceiling_smc_white': { name: 'SMC 화이트', category: 'metal' },
				'ceiling_aluminum_brushed': { name: '알루미늄 브러시드', category: 'metal' },
				'ceiling_aluminum_mirror': { name: '알루미늄 미러', category: 'metal' },
				'ceiling_aluminum_perforated': { name: '알루미늄 천공', category: 'metal' },
				'ceiling_steel_galvanized': { name: '아연도금강판', category: 'metal' },
				
				// 우드 (목재)
				'ceiling_wood_oak': { name: '오크 우드', category: 'wood' },
				'ceiling_wood_pine': { name: '파인 우드', category: 'wood' },
				'ceiling_wood_walnut': { name: '월넛 우드', category: 'wood' },
				'ceiling_wood_teak': { name: '티크 우드', category: 'wood' },
				'ceiling_wood_cedar': { name: '시더 우드', category: 'wood' },
				'ceiling_wood_panel': { name: '우드 패널', category: 'wood' },
				'ceiling_wood_beam': { name: '우드 빔', category: 'wood' },
				
				// 도장 마감
				'ceiling_paint_white': { name: '도장 화이트', category: 'paint' },
				'ceiling_paint_ivory': { name: '도장 아이보리', category: 'paint' },
				'ceiling_paint_beige': { name: '도장 베이지', category: 'paint' },
				'ceiling_paint_light_grey': { name: '도장 라이트 그레이', category: 'paint' },
				'ceiling_paint_matte': { name: '도장 매트', category: 'paint' },
				'ceiling_paint_semi_gloss': { name: '도장 세미글로스', category: 'paint' },
				
				// 특수 소재 (PVC필름, 돔 등)
				'ceiling_pvc_film_white': { name: 'PVC필름 화이트', category: 'special' },
				'ceiling_pvc_film_wood': { name: 'PVC필름 우드', category: 'special' },
				'ceiling_pvc_film_marble': { name: 'PVC필름 마블', category: 'special' },
				'ceiling_dome_glass': { name: '돔 글라스', category: 'special' },
				'ceiling_dome_acrylic': { name: '돔 아크릴', category: 'special' },
				'ceiling_fabric_stretch': { name: '스트레치 천', category: 'special' },
				'ceiling_fabric_acoustic': { name: '흡음 천', category: 'special' },
				'ceiling_mineral_fiber': { name: '미네랄 파이버', category: 'special' },
				'ceiling_metal_tile': { name: '메탈 타일', category: 'special' },
				
				// 투명 소재
				'transparent_full': { name: '완전 투명', category: 'transparent' },
				// 색 유리 종류 (9종)
				'transparent_glass_clear': { name: '클리어 유리', category: 'transparent' },
				'transparent_glass_blue': { name: '블루 유리', category: 'transparent' },
				'transparent_glass_green': { name: '그린 유리', category: 'transparent' },
				'transparent_glass_red': { name: '레드 유리', category: 'transparent' },
				'transparent_glass_yellow': { name: '옐로우 유리', category: 'transparent' },
				'transparent_glass_purple': { name: '퍼플 유리', category: 'transparent' },
				'transparent_glass_orange': { name: '오렌지 유리', category: 'transparent' },
				'transparent_glass_amber': { name: '앰버 유리', category: 'transparent' },
				'transparent_glass_smoke': { name: '스모크 유리', category: 'transparent' },
				'transparent_glass_frosted': { name: '프로스티드 유리', category: 'transparent' },
				// 색 유리 종류 추가 (9종) - 반사 효과 포함
				'transparent_glass_mirror': { name: '미러 유리', category: 'transparent' },
				'transparent_glass_metallic': { name: '메탈릭 유리', category: 'transparent' },
				'transparent_glass_bronze': { name: '브론즈 유리', category: 'transparent' },
				'transparent_glass_rose_gold': { name: '로즈골드 유리', category: 'transparent' },
				'transparent_glass_titan': { name: '티탄 유리', category: 'transparent' },
				'transparent_glass_chrome': { name: '크롬 유리', category: 'transparent' },
				'transparent_glass_iris': { name: '아이리스 유리', category: 'transparent' },
				'transparent_glass_gradient_blue': { name: '그라디언트 블루 유리', category: 'transparent' },
				'transparent_glass_reflective': { name: '리플렉티브 유리', category: 'transparent' }
			};
		}

		// NOTE (근본 해결):
		// Walls/Sky처럼 항목 수가 많은 탭은 카드/캔버스를 한 번에 수백개 생성하면
		// 브라우저가 프리징 → "안 뜨는" 증상이 발생함.
		// 그래서 "전부 보여주되", requestAnimationFrame으로 배치 렌더링한다.
		const allKeys = Object.keys(materials || {});

		// UI info line (오른쪽에 표시)
		const infoElement = document.getElementById('material-info');
		if (infoElement) {
			infoElement.textContent = `${type.toUpperCase()} : 0 / ${allKeys.length}`;
			infoElement.style.display = 'block';
		}

		// Grouping
		const groups = {};
		Object.keys(materials).forEach(key => {
			let groupName = 'Others';

			// 5-style Grouping
			if (key.startsWith('transparent')) groupName = '투명 소재';
			else if (key.startsWith('classic_')) groupName = '2. Classic & Luxury';
			else if (key.startsWith('ind_')) groupName = '3. Industrial & Loft';
			else if (key.startsWith('nordic_')) groupName = '4. Nordic & Scandinavian';
			else if (key.startsWith('vintage_')) groupName = '5. Vintage & Retro';
			else if (key.startsWith('glass_')) groupName = 'Glass';
			else if (key.startsWith('sky_')) {
				const hour = parseInt(key.split('_')[1]);
				if (isNaN(hour)) groupName = 'Fantasy Sky';
				else if (hour >= 5 && hour < 12) groupName = 'Morning';
				else if (hour >= 12 && hour < 17) groupName = 'Afternoon';
				else if (hour >= 17 && hour < 20) groupName = 'Evening / Sunset';
				else groupName = 'Night';
			}
			else groupName = 'Special / Others';

			if (!groups[groupName]) groups[groupName] = [];
			groups[groupName].push(key);
		});

		const order = ['투명 소재', '2. Classic & Luxury', '3. Industrial & Loft', '4. Nordic & Scandinavian', '5. Vintage & Retro', 'Glass', 'Morning', 'Afternoon', 'Evening / Sunset', 'Night', 'Fantasy Sky', 'Special / Others'];

		const sortedGroupNames = Object.keys(groups).sort((a, b) => order.indexOf(a) - order.indexOf(b));

		// Flatten render items (header + cards)
		const renderItems = [];
		sortedGroupNames.forEach(groupName => {
			const keys = groups[groupName];
			if (!keys || keys.length === 0) return;
			renderItems.push({ kind: 'header', groupName });
			keys.forEach(key => renderItems.push({ kind: 'card', key }));
		});

		// Cancel previous render jobs if user switches tabs fast
		if (!renderMaterials._token) renderMaterials._token = 0;
		const token = ++renderMaterials._token;

		let renderedCards = 0;
		const BATCH_SIZE = 24;
		let idx = 0;

		function renderBatch() {
			if (token !== renderMaterials._token) return; // cancelled

			const end = Math.min(idx + BATCH_SIZE, renderItems.length);
			for (; idx < end; idx++) {
				const item = renderItems[idx];
				if (item.kind === 'header') {
					const header = document.createElement('div');
					header.className = 'group-header';
					header.textContent = item.groupName;
					header.style.gridColumn = "1 / -1";
					header.style.marginTop = "15px";
					header.style.marginBottom = "5px";
					header.style.color = "#aaa";
					header.style.fontSize = "0.9em";
					header.style.fontWeight = "600";
					header.style.borderBottom = "1px solid #444";
					materialListContainer.appendChild(header);
				} else {
					const card = createCard(item.key, type, materials[item.key]);
					materialListContainer.appendChild(card);
					renderedCards++;
				}
			}

			const infoElement = document.getElementById('material-info');
			if (infoElement) {
				infoElement.textContent = `${type.toUpperCase()} : ${renderedCards} / ${allKeys.length}`;
			}

			if (idx < renderItems.length) {
				requestAnimationFrame(renderBatch);
			} else {
				console.log(`renderMaterials: Rendered ${type} with ${renderedCards} items.`);
			}
		}

		requestAnimationFrame(renderBatch);
	}

	function createCard(key, type, materialObj) {
		const card = document.createElement('div');
		card.className = 'material-card';
		const App = getApp();
		if (App && App.state && App.state[type + 'Type'] === key) card.classList.add('selected');

		const canvas = document.createElement('canvas');
		canvas.width = 80; canvas.height = 80;
		card.appendChild(canvas);

		if (type === 'ceiling') drawCeilingThumbnail(canvas, key);
		else if (type === 'sky') {
			// 하늘 샘플 썸네일 그리기
			const ctx = canvas.getContext('2d');
			if (ctx && materialObj && materialObj.stops) {
				const gr = ctx.createLinearGradient(0, 0, 0, 80);
				const stops = materialObj.stops;
				stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s));
				ctx.fillStyle = gr;
				ctx.fillRect(0, 0, 80, 80);
			} else {
				ctx.fillStyle = '#000';
				ctx.fillRect(0, 0, 80, 80);
			}
		}
		else if (type === 'wall') {
			// 벽 샘플 썸네일 그리기
			const ctx = canvas.getContext('2d');
			if (ctx) generatePreview(ctx, key, type);
		}
		else {
			const ctx = canvas.getContext('2d');
			if (ctx) generatePreview(ctx, key, type); // floor만 렌더
		}

		// Label
		const label = document.createElement('div');
		label.className = 'label';
		let niceName = key.replace(/^(modern_|classic_|nature_|industrial_|ind_|cyber_|concept_)/, '')
			.replace(/_/g, ' ')
			.replace(/\b\w/g, l => l.toUpperCase());
		if (materialObj && materialObj.name) niceName = materialObj.name;
		label.textContent = niceName;
		card.appendChild(label);

		card.addEventListener('click', () => {
			// Only clear selections within the current material list
			materialListContainer.querySelectorAll('.material-card').forEach(c => c.classList.remove('selected'));
			card.classList.add('selected');
			applyMaterial(type, key);
		});

		return card;
	}

	function drawCeilingThumbnail(canvas, key) {
		const ctx = canvas.getContext('2d');
		ctx.fillStyle = '#111'; ctx.fillRect(0, 0, 80, 80);
		ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
		
		// 텍스 (석고텍스, 마이텍스, 마이톤)
		if (key.includes('gypsum_tex') || key.includes('mytex') || key.includes('myton')) {
			ctx.fillStyle = key.includes('white') ? '#f5f5f5' : key.includes('ivory') ? '#fff8e1' : '#f0f0f0';
			ctx.fillRect(5, 5, 70, 70);
			// 텍스처 패턴
			for (let i = 0; i < 8; i++) {
				for (let j = 0; j < 8; j++) {
					ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.1})`;
					ctx.fillRect(5 + i * 9, 5 + j * 9, 2, 2);
				}
			}
		}
		// 석고보드
		else if (key.includes('gypsum_board')) {
			ctx.fillStyle = key.includes('white') ? '#ffffff' : '#f8f8f8';
			ctx.fillRect(5, 5, 70, 70);
			ctx.strokeStyle = '#ddd';
			ctx.lineWidth = 1;
			ctx.strokeRect(5, 5, 70, 70);
			if (key.includes('textured')) {
				// 텍스처 라인
				for (let i = 0; i < 5; i++) {
					ctx.beginPath();
					ctx.moveTo(5, 5 + i * 14);
					ctx.lineTo(75, 5 + i * 14);
					ctx.stroke();
				}
			}
		}
		// SMC/AL (금속)
		else if (key.includes('smc') || key.includes('aluminum') || key.includes('steel')) {
			ctx.fillStyle = key.includes('silver') ? '#c0c0c0' : key.includes('white') ? '#f0f0f0' : key.includes('mirror') ? '#e0e0e0' : '#d0d0d0';
			ctx.fillRect(5, 5, 70, 70);
			// 금속 질감
			for (let i = 0; i < 20; i++) {
				ctx.strokeStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.3})`;
				ctx.beginPath();
				ctx.moveTo(Math.random() * 70 + 5, 5);
				ctx.lineTo(Math.random() * 70 + 5, 75);
				ctx.stroke();
			}
			if (key.includes('perforated')) {
				// 천공 패턴
				for (let i = 0; i < 6; i++) {
					for (let j = 0; j < 6; j++) {
						ctx.fillStyle = '#000';
						ctx.beginPath();
						ctx.arc(10 + i * 12, 10 + j * 12, 2, 0, Math.PI * 2);
						ctx.fill();
					}
				}
			}
		}
		// 우드 (목재)
		else if (key.includes('wood')) {
			const woodColors = {
				'oak': '#d4a574',
				'pine': '#f4e4bc',
				'walnut': '#5c4033',
				'teak': '#b8860b',
				'cedar': '#8b4513'
			};
			let woodColor = '#d4a574';
			for (const [wood, color] of Object.entries(woodColors)) {
				if (key.includes(wood)) { woodColor = color; break; }
			}
			ctx.fillStyle = woodColor;
			ctx.fillRect(5, 5, 70, 70);
			// 나무 결
			ctx.strokeStyle = `rgba(0,0,0,0.2)`;
			ctx.lineWidth = 1;
			for (let i = 0; i < 10; i++) {
				ctx.beginPath();
				ctx.moveTo(5, 5 + i * 7);
				ctx.lineTo(75, 5 + i * 7);
				ctx.stroke();
			}
			if (key.includes('beam')) {
				// 빔 패턴
				ctx.fillStyle = '#8b4513';
				ctx.fillRect(5, 30, 70, 20);
			}
		}
		// 도장 마감
		else if (key.includes('paint')) {
			const paintColors = {
				'white': '#ffffff',
				'ivory': '#fff8e1',
				'beige': '#f5f5dc',
				'light_grey': '#e0e0e0'
			};
			let paintColor = '#ffffff';
			for (const [color, hex] of Object.entries(paintColors)) {
				if (key.includes(color)) { paintColor = hex; break; }
			}
			ctx.fillStyle = paintColor;
			ctx.fillRect(5, 5, 70, 70);
			if (key.includes('matte')) {
				// 매트 효과
				ctx.fillStyle = 'rgba(0,0,0,0.05)';
				ctx.fillRect(5, 5, 70, 70);
			} else if (key.includes('semi_gloss')) {
				// 세미글로스 효과
				const grad = ctx.createLinearGradient(5, 5, 75, 75);
				grad.addColorStop(0, 'rgba(255,255,255,0.3)');
				grad.addColorStop(1, 'rgba(255,255,255,0)');
				ctx.fillStyle = grad;
				ctx.fillRect(5, 5, 70, 70);
			}
		}
		// 특수 소재
		else if (key.includes('pvc_film')) {
			ctx.fillStyle = key.includes('white') ? '#ffffff' : key.includes('wood') ? '#d4a574' : '#f0f0f0';
			ctx.fillRect(5, 5, 70, 70);
			// 필름 질감
			const grad = ctx.createLinearGradient(5, 5, 75, 75);
			grad.addColorStop(0, 'rgba(255,255,255,0.5)');
			grad.addColorStop(1, 'rgba(255,255,255,0)');
			ctx.fillStyle = grad;
			ctx.fillRect(5, 5, 70, 70);
		}
		else if (key.includes('dome')) {
			ctx.fillStyle = key.includes('glass') ? '#aaccff' : '#ffffff';
			ctx.globalAlpha = 0.6;
			ctx.beginPath();
			ctx.arc(40, 40, 30, 0, Math.PI * 2);
			ctx.fill();
			ctx.globalAlpha = 1.0;
		}
		else if (key.includes('fabric')) {
			ctx.fillStyle = '#f5f5f5';
			ctx.fillRect(5, 5, 70, 70);
			// 천 질감
			for (let i = 0; i < 15; i++) {
				ctx.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.1})`;
				ctx.beginPath();
				ctx.moveTo(5, 5 + i * 5);
				ctx.lineTo(75, 5 + i * 5);
				ctx.stroke();
			}
		}
		else if (key.includes('mineral_fiber')) {
			ctx.fillStyle = '#e8e8e8';
			ctx.fillRect(5, 5, 70, 70);
			// 미네랄 파이버 패턴
			for (let i = 0; i < 50; i++) {
				ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.2})`;
				ctx.fillRect(Math.random() * 70 + 5, Math.random() * 70 + 5, 2, 2);
			}
		}
		else if (key.includes('metal_tile')) {
			ctx.fillStyle = '#c0c0c0';
			ctx.fillRect(5, 5, 70, 70);
			// 타일 패턴
			ctx.strokeStyle = '#999';
			ctx.lineWidth = 1;
			for (let i = 0; i < 4; i++) {
				for (let j = 0; j < 4; j++) {
					ctx.strokeRect(5 + i * 17.5, 5 + j * 17.5, 17.5, 17.5);
				}
			}
		}
		// 투명 소재
		else if (key === 'transparent_full') {
			// 완전 투명 - 배경만 표시
			ctx.fillStyle = '#000';
			ctx.fillRect(0, 0, 80, 80);
			ctx.strokeStyle = '#666';
			ctx.lineWidth = 2;
			ctx.strokeRect(5, 5, 70, 70);
			// 투명 표시 아이콘
			ctx.strokeStyle = '#888';
			ctx.lineWidth = 1;
			ctx.setLineDash([3, 3]);
			ctx.strokeRect(7, 7, 66, 66);
			ctx.setLineDash([]);
		}
		// 색 유리 종류 (9종)
		else if (key === 'transparent_glass_clear') {
			ctx.globalAlpha = 0.15;
			ctx.fillStyle = '#ffffff';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_blue') {
			ctx.globalAlpha = 0.3;
			ctx.fillStyle = '#4a90e2';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_green') {
			ctx.globalAlpha = 0.3;
			ctx.fillStyle = '#50c878';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_red') {
			ctx.globalAlpha = 0.3;
			ctx.fillStyle = '#e74c3c';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_yellow') {
			ctx.globalAlpha = 0.3;
			ctx.fillStyle = '#f1c40f';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_purple') {
			ctx.globalAlpha = 0.3;
			ctx.fillStyle = '#9b59b6';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_orange') {
			ctx.globalAlpha = 0.3;
			ctx.fillStyle = '#e67e22';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_amber') {
			ctx.globalAlpha = 0.35;
			ctx.fillStyle = '#ffbf00';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_smoke') {
			ctx.globalAlpha = 0.25;
			ctx.fillStyle = '#708090';
			ctx.fillRect(7, 7, 66, 66);
			ctx.globalAlpha = 1.0;
		}
		else if (key === 'transparent_glass_frosted') {
			ctx.globalAlpha = 0.4;
			ctx.fillStyle = '#ffffff';
			ctx.fillRect(7, 7, 66, 66);
			// 프로스티드 효과
			for (let i = 0; i < 20; i++) {
				ctx.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.3})`;
				ctx.fillRect(7 + Math.random() * 66, 7 + Math.random() * 66, 5, 5);
			}
			ctx.globalAlpha = 1.0;
		}
	}

	// 벽/하늘 썸네일 함수 백업 (테스트용 제거)
	/*
	function drawSkyThumbnail(canvas, key, matData) {
		const ctx = canvas.getContext('2d');
		if (matData && matData.stops) {
			const gr = ctx.createLinearGradient(0, 0, 0, 80);
			const stops = matData.stops;
			stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s));
			ctx.fillStyle = gr;
			ctx.fillRect(0, 0, 80, 80);
		} else {
			ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 80, 80);
		}
	}
	*/

	// Helper to generate preview thumbnail from ACTUAL Material
	function generatePreview(ctx, key, type) {
		const w = ctx.canvas.width;
		const h = ctx.canvas.height;

		// 1. Find Material Object
		let material = null;
		const registries = [window.floorMaterials, window.wallMaterials, window.ceilingMaterials, window.corridorFloorMaterials];
		for (const reg of registries) { if (reg && reg[key]) { material = reg[key]; break; } }

		// Sky
		if (key.startsWith('sky_')) {
			const sky = Array.isArray(window.skyPresets) ? window.skyPresets.find(s => s.id === key) : null;
			if (sky) {
				const grad = ctx.createLinearGradient(0, 0, 0, h);
				sky.stops.forEach((c, i) => grad.addColorStop(i / (sky.stops.length - 1), c));
				ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h); return;
			}
		}

		if (!material) {
			ctx.fillStyle = '#888'; ctx.fillRect(0, 0, w, h);
			if (!key.startsWith('sky')) {
				ctx.fillStyle = '#000'; ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', w / 2, h / 2);
			}
			return;
		}

		// 2. Draw Material
		if (material.map && material.map.image) {
			try {
				ctx.drawImage(material.map.image, 0, 0, w, h);
				const col = material.color;
				if (col && col.getHex() !== 0xffffff) {
					ctx.save(); ctx.globalCompositeOperation = 'multiply';
					ctx.fillStyle = '#' + col.getHexString(); ctx.fillRect(0, 0, w, h); ctx.restore();
				}
			} catch (e) { ctx.fillStyle = '#' + (material.color ? material.color.getHexString() : 'f00'); ctx.fillRect(0, 0, w, h); }
		} else {
			if (material.color) {
				ctx.fillStyle = '#' + material.color.getHexString(); ctx.fillRect(0, 0, w, h);
				const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0.1)');
				ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
			} else { ctx.fillStyle = '#aaa'; ctx.fillRect(0, 0, w, h); }
		}
		ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.lineWidth = 1; ctx.strokeRect(0, 0, w, h);
	}
	/*
			if (key.includes('marble')) {
				ctx.fillStyle = key.includes('black') ? '#1a1a1a' : '#fff'; ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = key.includes('black') ? '#444' : '#ccc'; ctx.beginPath(); ctx.moveTo(20, 80); ctx.bezierCurveTo(40, 20, 80, 100, 100, 40); ctx.stroke();
			} else if (key.includes('granite')) {
				ctx.fillStyle = '#708090'; ctx.fillRect(0, 0, w, h); addNoise(0.2);
			} else if (key.includes('terrazzo')) {
				ctx.fillStyle = '#f5f5f5'; ctx.fillRect(0, 0, w, h);
				['#aaa', '#888', '#bbb'].forEach(c => { ctx.fillStyle = c; for (let i = 0; i < 15; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3); });
			} else if (key.includes('porcelain')) {
				ctx.fillStyle = key.includes('black') ? '#212529' : (key.includes('grey') ? '#adb5bd' : '#f8f9fa'); ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.strokeRect(0, 0, w, h);
			} else if (key.includes('hex')) {
				ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = '#ccc'; for (let y = 0; y < h; y += 20) for (let x = 0; x < w; x += 20) ctx.strokeRect(x, y, 18, 18);
			} else if (key.includes('check')) {
				ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
				ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w / 2, h / 2); ctx.fillRect(w / 2, h / 2, w / 2, h / 2);
			} else if (key.includes('oak') || key.includes('walnut') || key.includes('herringbone') || key.includes('parquet')) {
				ctx.fillStyle = key.includes('walnut') ? '#5c4033' : '#b5895c'; ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = 'rgba(0,0,0,0.2)'; for (let i = 0; i < w; i += 15) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); }
			} else if (key.includes('ash') || key.includes('birch') || key.includes('pine')) {
				ctx.fillStyle = key.includes('birch') ? '#fff9db' : (key.includes('pine') ? '#deb887' : '#f0ebe3'); ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = 'rgba(0,0,0,0.1)'; for (let i = 0; i < w; i += 20) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); }
			} else if (key.includes('teak')) {
				ctx.fillStyle = '#4e3524'; ctx.fillRect(0, 0, w, h); addNoise(0.15);
			} else if (key.includes('concrete')) {
				ctx.fillStyle = key.includes('raw') ? '#808080' : '#ced4da'; ctx.fillRect(0, 0, w, h); addNoise(0.15);
			} else if (key.includes('epoxy')) {
				ctx.fillStyle = key.includes('dark') ? '#212529' : '#6c757d'; ctx.fillRect(0, 0, w, h);
				const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
			} else if (key.includes('rubber')) {
				ctx.fillStyle = '#1a1a1a'; ctx.fillRect(0, 0, w, h); addNoise(0.1);
			} else if (key.includes('cork')) {
				ctx.fillStyle = '#c19a6b'; ctx.fillRect(0, 0, w, h); addNoise(0.2);
			} else {
				ctx.fillStyle = '#aaa'; ctx.fillRect(0, 0, w, h);
			}
			return;
		}

		// 1. Modern
		if (key.includes('modern')) {
			if (key.includes('concrete')) {
				ctx.fillStyle = key.includes('dark') ? '#495057' : (key.includes('raw') ? '#adb5bd' : '#ced4da'); ctx.fillRect(0, 0, w, h); addNoise(0.15);
			} else if (key.includes('porcelain')) {
				ctx.fillStyle = key.includes('black') ? '#212529' : (key.includes('grey') ? '#adb5bd' : '#f8f9fa'); ctx.fillRect(0, 0, w, h);
			} else if (key.includes('terrazzo')) {
				ctx.fillStyle = '#f5f5f5'; ctx.fillRect(0, 0, w, h);
				['#ccc', '#aaa', '#ddd'].forEach(c => { ctx.fillStyle = c; for (let i = 0; i < 15; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 4, 4); });
			} else if (key.includes('metal')) {
				ctx.fillStyle = key.includes('black') ? '#212529' : (key.includes('copper') ? '#b87333' : (key.includes('brass') ? '#b5a642' : '#c0c0c0')); ctx.fillRect(0, 0, w, h);
				ctx.fillStyle = 'rgba(255,255,255,0.1)'; for (let i = 0; i < 50; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 20, 1);
			} else {
				ctx.fillStyle = '#e9ecef'; ctx.fillRect(0, 0, w, h);
			}
		}
		// 2. Classic
		else if (key.includes('classic')) {
			if (key.includes('marble')) {
				ctx.fillStyle = key.includes('nero') ? '#1a1a1a' : (key.includes('verde') ? '#2b580c' : (key.includes('emperador') ? '#6b4423' : '#fff')); ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = key.includes('nero') ? '#444' : 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.moveTo(20, 80); ctx.bezierCurveTo(40, 20, 80, 100, 100, 40); ctx.stroke();
			} else if (key.includes('granite')) {
				ctx.fillStyle = key.includes('black') ? '#2f2f2f' : '#708090'; ctx.fillRect(0, 0, w, h); addNoise(0.25);
			} else if (key.includes('wood')) {
				ctx.fillStyle = key.includes('walnut') ? '#5c4033' : (key.includes('mahogany') ? '#6b3a2e' : '#b5895c'); ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = 'rgba(0,0,0,0.2)'; for (let i = 0; i < w; i += 15) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); }
			} else if (key.includes('leather')) {
				ctx.fillStyle = key.includes('black') ? '#1a1a1a' : (key.includes('tan') ? '#d2691e' : '#8b4513'); ctx.fillRect(0, 0, w, h); addNoise(0.1);
			} else if (key.includes('velvet')) {
				ctx.fillStyle = key.includes('burgundy') ? '#722f37' : (key.includes('navy') ? '#000080' : '#046307'); ctx.fillRect(0, 0, w, h);
				ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(0, 0, w, h / 2);
			} else {
				ctx.fillStyle = '#f5f5f5'; ctx.fillRect(0, 0, w, h);
			}
		}
		// 3. Industrial
		else if (key.includes('ind')) {
			if (key.includes('brick')) {
				ctx.fillStyle = key.includes('white') ? '#f0f0f0' : (key.includes('grey') ? '#6c757d' : (key.includes('aged') ? '#8b5a2b' : '#b5473d')); ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = 'rgba(200,200,200,0.5)'; for (let y = 10; y < h; y += 20) for (let x = (y / 20) % 2 ? 0 : 30; x < w; x += 60) ctx.strokeRect(x, y, 55, 15);
			} else if (key.includes('concrete')) {
				ctx.fillStyle = key.includes('stained') ? '#6b6b6b' : '#808080'; ctx.fillRect(0, 0, w, h); addNoise(0.2);
			} else if (key.includes('metal')) {
				ctx.fillStyle = key.includes('rust') || key.includes('corten') ? '#8b4513' : '#adb5bd'; ctx.fillRect(0, 0, w, h);
				if (key.includes('rust')) addNoise(0.3);
			} else if (key.includes('mesh')) {
				ctx.fillStyle = '#3a3a3a'; ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = '#666'; for (let i = 0; i < w; i += 10) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(0, i); ctx.stroke(); ctx.moveTo(i, 0); ctx.lineTo(w, w - i); ctx.stroke(); }
			} else if (key.includes('rubber')) {
				ctx.fillStyle = '#1a1a1a'; ctx.fillRect(0, 0, w, h); addNoise(0.1);
			} else if (key.includes('epoxy')) {
				ctx.fillStyle = key.includes('grey') ? '#6c757d' : '#212529'; ctx.fillRect(0, 0, w, h);
				const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
			} else {
				ctx.fillStyle = '#868e96'; ctx.fillRect(0, 0, w, h);
			}
		}
		// 4. Nordic
		else if (key.includes('nordic')) {
			if (key.includes('wood')) {
				ctx.fillStyle = key.includes('birch') ? '#fff9db' : (key.includes('pine') ? '#deb887' : (key.includes('oak') ? '#e8dcc8' : '#f0ebe3')); ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = 'rgba(0,0,0,0.1)'; for (let i = 0; i < w; i += 20) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); }
			} else if (key.includes('plywood')) {
				ctx.fillStyle = '#d4b896'; ctx.fillRect(0, 0, w, h); addNoise(0.1);
			} else if (key.includes('linen')) {
				ctx.fillStyle = key.includes('grey') ? '#ced4da' : '#e8dcc8'; ctx.fillRect(0, 0, w, h);
				ctx.fillStyle = 'rgba(0,0,0,0.05)'; for (let i = 0; i < w; i += 2) ctx.fillRect(i, 0, 1, h);
			} else if (key.includes('wool')) {
				ctx.fillStyle = key.includes('grey') ? '#a9a9a9' : '#f5f0e1'; ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = 'rgba(0,0,0,0.05)'; for (let y = 0; y < h; y += 5) for (let x = 0; x < w; x += 5) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y + 5); ctx.lineTo(x + 6, y); ctx.stroke(); }
			} else if (key.includes('cork')) {
				ctx.fillStyle = key.includes('dark') ? '#8b6914' : '#c19a6b'; ctx.fillRect(0, 0, w, h); addNoise(0.2);
			} else {
				ctx.fillStyle = '#fefefe'; ctx.fillRect(0, 0, w, h);
			}
		}
		// 5. Vintage
		else if (key.includes('vintage')) {
			if (key.includes('wood')) {
				ctx.fillStyle = key.includes('cherry') ? '#804040' : (key.includes('rosewood') ? '#4a2c2a' : '#4e3524'); ctx.fillRect(0, 0, w, h); addNoise(0.15);
			} else if (key.includes('tile') || key.includes('hex')) {
				ctx.fillStyle = key.includes('black') ? '#212529' : '#fff'; ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = '#ccc'; for (let y = 5; y < h; y += 20) for (let x = 5; x < w; x += 20) ctx.strokeRect(x, y, 15, 15);
			} else if (key.includes('check')) {
				ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
				ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w / 2, h / 2); ctx.fillRect(w / 2, h / 2, w / 2, h / 2);
			} else if (key.includes('terrazzo')) {
				ctx.fillStyle = '#f5f5f5'; ctx.fillRect(0, 0, w, h);
				['#ef9a9a', '#9fa8da', '#a5d6a7', '#fff59d'].forEach(c => { ctx.fillStyle = c; for (let i = 0; i < 10; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 5, 5); });
			} else if (key.includes('carpet')) {
				ctx.fillStyle = key.includes('kilim') ? '#cd853f' : (key.includes('oriental') ? '#191970' : '#8b0000'); ctx.fillRect(0, 0, w, h);
				ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.strokeRect(15, 15, w - 30, h - 30); ctx.strokeRect(25, 25, w - 50, h - 50);
			} else if (key.includes('wallpaper') || key.includes('floral') || key.includes('damask')) {
				ctx.fillStyle = key.includes('damask') ? '#722f37' : '#fff8dc'; ctx.fillRect(0, 0, w, h);
				ctx.fillStyle = key.includes('damask') ? 'rgba(255,255,255,0.2)' : '#e03131'; ctx.beginPath(); ctx.arc(60, 60, 15, 0, Math.PI * 2); ctx.fill();
			} else {
				ctx.fillStyle = '#c92a2a'; ctx.fillRect(0, 0, w, h);
			}
	*/


	function applyMaterial(type, key) {
		console.log(`Applying ${type}: ${key}`);
		const App = getApp();
		if (!App || !App.state) return;
		// 벽/하늘 적용 추가 (샘플 없이)
		if (type === 'wall') {
			App.state.wallType = key;
			localStorage.setItem('wallType', key);
			if (App.updateWalls) App.updateWalls();
		} else if (type === 'sky') {
			App.state.skyType = key;
			localStorage.setItem('skyType', key);
			if (App.updateSky) App.updateSky();
		} else if (type === 'floor') {
			App.state.floorType = key;
			localStorage.setItem('floorType', key);
			// Merge: corridor floor follows room floor
			App.state.corridorFloorType = key;
			localStorage.setItem('corridorFloorType', key);
			App.updateFloors();
			if (App.updateCorridorFloors) App.updateCorridorFloors();
		} else if (type === 'corridor') {
			App.state.corridorFloorType = key;
			localStorage.setItem('corridorFloorType', key);
			if (App.updateCorridorFloors) App.updateCorridorFloors();
		} else if (type === 'ceiling') {
			App.state.ceilingType = key;
			localStorage.setItem('ceilingType', key);
			if (App.initCeilingParticles) {
				App.initCeilingParticles(false); // false를 명시적으로 전달하여 재질 업데이트
			}
			// 천정 메시들도 업데이트
			if (App.scene) {
				App.scene.traverse((child) => {
					if (child.isMesh && child.userData && child.userData.type === 'ceiling') {
						if (typeof window.ceilingMaterial !== 'undefined' && window.ceilingMaterial) {
							child.material = window.ceilingMaterial;
							child.material.needsUpdate = true;
						}
					}
				});
			}
		}
	}

	// Initial Render
	renderMaterials('floor');

	// Initialize Theme Manager
	if (window.ThemeManager) {
		window.ThemeManager.init(window.GalleryApp);
		console.log('[Settings] Theme Manager initialized');
	}
}
