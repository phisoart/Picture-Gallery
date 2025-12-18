/**
 * garden.js
 * Handles all garden/landscape generation and management.
 * Separated from script.js for better modularity.
 */

const GardenModule = (() => {

	// Private variables
	let gardenGroup = null;
	let gardenMinimapCanvas = null;
	let gardenMinimapCtx = null;
	let gardenBounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };

	// Tour Interaction Variables
	const gardenRaycaster = new THREE.Raycaster();
	const gardenMouse = new THREE.Vector2();
	let appState = null;
	let appCamera = null;

	// --- Public Methods ---

	function init(scene, centerZ) {
		console.log("Initializing Garden Module...");
		createRestGarden(scene, centerZ);
		initGardenMinimap();
	}

	function initTourControls(state, camera) {
		appState = state;
		appCamera = camera;
		console.log("Initializing Garden Tour Interaction via Module");

		setupInteractionListeners();
	}

	function update(deltaTime, playerPos) {
		// Optional: Animate water or trees here
		if (playerPos) {
			updateGardenMinimap(playerPos);
		}
	}

	// --- Internal Functions ---

	function setupInteractionListeners() {
		// 1. Single Click: Toggle Pause & Look
		window.addEventListener('click', (e) => {
			const sp = document.getElementById('settings-panel');
			const ip = document.getElementById('interior-panel');
			if ((sp && !sp.classList.contains('hidden')) || (ip && !ip.classList.contains('hidden'))) return;

			if (!appState || !appCamera) return;
			// Ignore UI/Button clicks
			if (e.target.closest('.ui-panel') || e.target.closest('button')) return;
			if (!appState.isIntroActive && !appState.isTourActive) return; // Only in Auto modes

			// Toggle Pause or Force Resume (Modified Logic)
			if (appState.isAutoMoving) {
				// currently moving -> pause
				appState.isGardenPaused = true;
				appState.isAutoMoving = false; // Stop processCommand
				console.log("Garden: Paused. Looking at mouse.");
			} else {
				// Any stop state (Paused, Idle, Dragged) -> Resume
				appState.isGardenPaused = false;
				appState.isAutoMoving = true; // Resume processCommand
				console.log("Garden: Resumed.");
			}
		});

		// 2. Mouse Move: Head Tracking (only when paused)
		window.addEventListener('mousemove', (e) => {
			const sp = document.getElementById('settings-panel');
			const ip = document.getElementById('interior-panel');
			if ((sp && !sp.classList.contains('hidden')) || (ip && !ip.classList.contains('hidden'))) return;

			if (!appState || !appState.isGardenPaused) return;

			// Screen Center is (0, 0)
			const centerX = window.innerWidth / 2;

			// Map mouse X to rotation Y offset (Left/Right)
			const factorX = (centerX - e.clientX) / centerX; // +1 (Left) to -1 (Right)

			// Store Mouse Normals for animate loop in script.js to read
			appState.gardenMouseX = factorX;
		});

		// 3. Double Click: Detour (Capture Phase)
		window.addEventListener('dblclick', (e) => {
			const sp = document.getElementById('settings-panel');
			const ip = document.getElementById('interior-panel');
			if ((sp && !sp.classList.contains('hidden')) || (ip && !ip.classList.contains('hidden'))) return;

			// Block legacy handlers (Folder Open etc)
			e.preventDefault();
			e.stopImmediatePropagation();

			if (!appState || (!appState.isIntroActive && !appState.isTourActive)) return;
			if (e.target.closest('.ui-panel') || e.target.closest('button')) return;

			// Raycast to Floor
			gardenMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
			gardenMouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

			gardenRaycaster.setFromCamera(gardenMouse, appCamera);

			// Create a temporary floor plane for intersection if no mesh checks
			const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
			const targetPt = new THREE.Vector3();
			gardenRaycaster.ray.intersectPlane(plane, targetPt);

			if (targetPt) {
				console.log("Garden Detour to:", targetPt);
				const detourPos = targetPt.clone();
				detourPos.y = appState.position.y; // Keep height

				if (appState.isAutoMoving || appState.isGardenPaused) {
					// Case A: Moving (or Paused middle of move)
					// Plan: [MoveTo Click] -> [MoveTo ResumePoint] -> [Continue]
					const resumePos = appState.position.clone();
					const outdoorSpeedFactor = (appState.outdoorSpeed || 1) * 7.5; // 기본 7.5에 배속 적용
					const detourCmd = { action: 'moveTo', pos: detourPos, speedFactor: outdoorSpeedFactor };
					const returnCmd = { action: 'moveTo', pos: resumePos, speedFactor: outdoorSpeedFactor };

					// !!! CRITICAL: Restore Interrupted Destination
					if (appState.currentCommand) {
						appState.autoMoveQueue.unshift(appState.currentCommand);
					}

					// Insert Return -> Detour
					appState.autoMoveQueue.unshift(returnCmd);
					appState.autoMoveQueue.unshift(detourCmd);

					// Force Resume if paused
					appState.isGardenPaused = false;
					appState.isAutoMoving = true;
					appState.currentCommand = null; // Reset current to pick up new detour immediately
				} else {
					// Case B: Not Moving (Idle)
					// Just walk there and stop
					const outdoorSpeedFactor = (appState.outdoorSpeed || 1) * 7.5; // 기본 7.5에 배속 적용
					appState.autoMoveQueue = [{ action: 'moveTo', pos: detourPos, speedFactor: outdoorSpeedFactor }];
					appState.isAutoMoving = true;
					appState.isGardenPaused = false;
				}
			}
		}, true); // Capture Phase
	}

	function createRestGarden(scene, centerZ) {
		if (gardenGroup) {
			scene.remove(gardenGroup);
			// Optional: Dispose geometries/materials
		}
		gardenGroup = new THREE.Group();

		const gardenWidth = 160;
		const gardenLength = 160;
		const gardenCenterX = 0; // Center X of Garden (건물 정면)
		const gardenCenterZ = -33; // Center Z of Garden (경로 중간: -50과 -16의 중간)

		// 1. Horizon / Ground
		// Extending far beyond visual range to prevent gaps
		// 1. Horizon / Ground (Undulating Terrain)
		// Increased segments for displacement (2000m / 32 = ~60m per quad... too low. Need higher density near center)
		// Let's use a smaller high-detail plane for the garden area and a larger simple plane for far horizon?
		// For simplicity, let's just make the main plane distinct and undulating.

		// Create a specific Garden Terrain Mesh (separate from infinite horizon to save poly count far away)
		const terrainSize = 300; // Covers garden (160x160) comfortably
		const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 64, 64);

		// Displacement Logic
		const posAttribute = terrainGeo.attributes.position;
		const vertex = new THREE.Vector3();

		for (let i = 0; i < posAttribute.count; i++) {
			vertex.fromBufferAttribute(posAttribute, i);

			// Local Plane Coords (X, Y) -> World Coords (X, -Z) after rotation
			// But we are modifying before rotation.
			// Center is (0,0). 
			const wx = vertex.x + gardenCenterX;
			const wz = -vertex.y + gardenCenterZ; // vertex.y is effectively -WorldZ

			const height = getTerrainHeight(wx, wz);

			// Apply Height (Z axis in Plane geometry is the normal direction)
			vertex.z = height;
			posAttribute.setZ(i, height);
		}

		terrainGeo.computeVertexNormals();

		const terrainMat = new THREE.MeshStandardMaterial({
			color: 0x1e3a1e, // Dark Green
			roughness: 1.0,
			side: THREE.DoubleSide
		});

		const terrain = new THREE.Mesh(terrainGeo, terrainMat);
		terrain.rotation.x = -Math.PI / 2;
		// Position at Garden Center Y=0
		terrain.position.set(gardenCenterX, -0.1, gardenCenterZ);
		terrain.receiveShadow = true;
		gardenGroup.add(terrain);

		// 8. Ground Details (Pebbles, Grass, Flowers) - User Request
		createGroundDetails(gardenGroup, gardenCenterX, gardenCenterZ);

		// Global Horizon for far distance (Simple Flat)

		// Global Horizon for far distance (Simple Flat)
		const horizonGeo = new THREE.PlaneGeometry(2000, 2000);
		const horizonMat = new THREE.MeshStandardMaterial({
			color: 0x183018, // Slightly darker/distant
			roughness: 1.0
		});
		const horizon = new THREE.Mesh(horizonGeo, horizonMat);
		horizon.rotation.x = -Math.PI / 2;
		horizon.position.set(0, -0.2, 0); // Below terrain
		gardenGroup.add(horizon);

		const isNearPath = (gx, gz) => {
			const p1 = { x: 0, z: -50 }; // 출발점: 건물 입구 남쪽 (-50)
			const p2 = { x: 0, z: -16 };

			const l2 = (p1.x - p2.x) ** 2 + (p1.z - p2.z) ** 2;
			if (l2 === 0) return false;

			let t = ((gx - p1.x) * (p2.x - p1.x) + (gz - p1.z) * (p2.z - p1.z)) / l2;
			t = Math.max(0, Math.min(1, t));

			const projX = p1.x + t * (p2.x - p1.x);
			const projZ = p1.z + t * (p2.z - p1.z);

			const dist = Math.sqrt((gx - projX) ** 2 + (gz - projZ) ** 2);
			return dist < 12.0; // 12m clear radius
		};

		// 3. Trees (Removed per user request)
		/*
		const treeCount = 100;
		for (let i = 0; i < treeCount; i++) {
			let xLocal = (Math.random() - 0.5) * gardenWidth;
			let x = gardenCenterX + xLocal;
			const zOffset = (Math.random() - 0.5) * gardenLength;
			const z = gardenCenterZ + zOffset;

			// Constraint 1: Building buffer
			if (x > -8) x = -8 - Math.random() * 5;

			// Constraint 2: Clear Walking Path
			if (isNearPath(x, z)) continue;

			createSimpleTree(gardenGroup, x, 0, z);
		}
		*/

		// 4. Bushes (Removed per user request)
		/*
		const bushGeo = new THREE.DodecahedronGeometry(0.6, 0);
		const bushMat = new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.9 });

		for (let i = 0; i < 80; i++) {
			const x = gardenCenterX + (Math.random() - 0.5) * gardenWidth;
			const z = gardenCenterZ + (Math.random() - 0.5) * gardenLength;

			if (isNearPath(x, z)) continue;

			const s = 0.5 + Math.random() * 0.8;
			const mesh = new THREE.Mesh(bushGeo, bushMat);
			mesh.scale.set(s, s * 0.7, s);
			mesh.position.set(x, s * 0.3, z);
			mesh.castShadow = true;
			gardenGroup.add(mesh);
		}
		*/

		// 6. Pond
		createWaterPond(gardenGroup, gardenCenterZ, gardenCenterX);

		// 7. Perimeter Fence (1m High)
		// 7. Perimeter Fence - Removed

		scene.add(gardenGroup);
	}

	function createSimpleTree(group, x, y, z) {
		const trunkGeo = new THREE.CylinderGeometry(0.2, 0.4, 1.5, 8);
		const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3c31, roughness: 0.9 });
		const trunk = new THREE.Mesh(trunkGeo, trunkMat);
		trunk.position.set(x, y + 0.75, z);
		trunk.castShadow = true;
		group.add(trunk);

		// Foliage (Low Poly Cone)
		const folGeo = new THREE.ConeGeometry(1.5, 3, 8);
		const folMat = new THREE.MeshStandardMaterial({ color: 0x2d4c1e, roughness: 0.8 });
		const foliage = new THREE.Mesh(folGeo, folMat);
		foliage.position.set(x, y + 2.2, z);
		foliage.castShadow = true;
		group.add(foliage);
	}

	function createWaterPond(group, centerZ, centerX) {
		// Pond: 10m x 40m.
		const width = 10;
		const length = 40;

		const geo = new THREE.PlaneGeometry(width, length);
		const mat = new THREE.MeshStandardMaterial({
			color: 0x224466,
			roughness: 0.05,
			metalness: 0.9,
			opacity: 0.9,
		});

		const pond = new THREE.Mesh(geo, mat);
		pond.rotation.x = -Math.PI / 2;
		// Place South-West
		pond.position.set(centerX - 10, 0.02, centerZ + 30);
		pond.receiveShadow = true;
		group.add(pond);
	}



	function getTerrainHeight(wx, wz) {
		// 1. Base Undulation (Gentle Hills)
		let height = Math.sin(wx * 0.05) * Math.cos(wz * 0.05) * 1.5;
		height += Math.sin(wx * 0.15 + 2) * Math.cos(wz * 0.12 + 1) * 0.5; // Detail

		// 2. Flattening Masks

		// A. Path Mask
		let pathDist = Math.abs(wx); // Distance from X=0 line
		if (wz > -60 && wz < -10) {
			if (pathDist < 6.0) {
				height = 0; // Flat on path
			} else if (pathDist < 12.0) {
				const t = (pathDist - 6.0) / 6.0;
				height *= t;
			}
		}

		// B. Building Entrance Area Mask (Z > -20)
		if (wz > -20) {
			height = 0;
		}

		return height;
	}

	function createGroundDetails(group, centerX, centerZ) {
		// --- 1. Texture Generation (Procedural via Canvas) ---

		const grassTexture = createGrassTexture();
		const flowerTexture = createFlowerTexture();
		const stoneTexture = createStoneTexture();

		// Shared Material Props
		// We use AlphaTest to handle transparency efficiently in InstancedMesh depth sorting
		const foliageMat = new THREE.MeshStandardMaterial({
			map: grassTexture,
			color: 0xaaaaaa, // Tint
			roughness: 1.0,
			side: THREE.DoubleSide,
			alphaTest: 0.5, // Crisp edges, handles z-sorting issues better for instances
			transparent: false // Set false with alphaTest is a common trick for instanced grass
		});

		const flowerMat = new THREE.MeshStandardMaterial({
			map: flowerTexture,
			color: 0xffffff, // White base, tinted by instance color
			roughness: 0.8,
			side: THREE.DoubleSide,
			alphaTest: 0.5,
			transparent: false
		});

		const stoneMat = new THREE.MeshStandardMaterial({
			map: stoneTexture,
			color: 0x888888,
			roughness: 0.8,
			bumpMap: stoneTexture,
			bumpScale: 0.02
		});

		// --- 2. Geometries ---

		// A. Crossed Planes for Grass/Flowers (Better volume than single billboard)
		// Plane 1: 0 deg, Plane 2: 60 deg, Plane 3: 120 deg
		const planeGeo = new THREE.PlaneGeometry(0.5, 0.5);
		planeGeo.translate(0, 0.25, 0); // Pivot at bottom center

		// Simplify to 2 crossed planes for performance (90 deg)
		const foliageGeo = new THREE.BufferGeometry();
		// Merge 2 planes
		const geo1 = planeGeo.clone();
		const geo2 = planeGeo.clone();
		geo2.rotateY(Math.PI / 2);
		// Note: BufferGeometryUtils is not imported. Let's simpler way: 
		// Just one plane instanced 2x per spot? Or just random rotation?
		// Random rotation of a single plane often looks thin from side.
		// Let's stick to billboard-style random rotation but with enough density.
		// Actually, let's manually merge 2 planes into one geometry for the mesh.
		// Since we can't easily merge without utils, let's just use a simple Plane and rely on high count + random rotations?
		// User asked for "Image types", typically sprite or cross-plane.

		// Let's manually create a simple crossed plane geometry
		const crossGeo = new THREE.PlaneGeometry(0.4, 0.4);
		crossGeo.translate(0, 0.2, 0);
		const positions = crossGeo.attributes.position.array;
		const uvs = crossGeo.attributes.uv.array;
		const indices = crossGeo.index.array;

		// Minimal implementation of merging 2 planes rotated 90 deg
		// It's a bit complex to raw-code buffers here without util. 
		// Alternative: Use 1 plane but rotated to face camera? InstancedMesh doesn't billboard easily.
		// Best compromise: Randomly rotated planes.

		// B. Pebble Geometry (Textured)
		const pebbleGeo = new THREE.IcosahedronGeometry(0.08, 0); // Rounded


		const dummy = new THREE.Object3D();
		const _color = new THREE.Color();

		// Helper to check valid spot
		const isValidSpot = (wx, wz) => {
			if (wz > -20) return false; // Near building
			if (wz > -60 && wz < -10 && Math.abs(wx) < 7.0) return false; // On path
			return true;
		};

		// --- 3. Place Pebbles (Textured) ---
		const pebbleCount = 1000;
		const pebbles = new THREE.InstancedMesh(pebbleGeo, stoneMat, pebbleCount);

		for (let i = 0; i < pebbleCount; i++) {
			const wx = (Math.random() - 0.5) * 140;
			const wz = -33 + (Math.random() - 0.5) * 140;

			if (!isValidSpot(wx, wz)) {
				dummy.position.set(0, -100, 0);
			} else {
				const h = getTerrainHeight(wx, wz);
				dummy.position.set(wx, h + 0.05, wz);
				dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
				const s = 0.8 + Math.random() * 1.5;
				dummy.scale.set(s, s * 0.6, s); // Flattened stones
			}
			dummy.updateMatrix();
			pebbles.setMatrixAt(i, dummy.matrix);
		}
		pebbles.instanceMatrix.needsUpdate = true;
		pebbles.castShadow = true;
		pebbles.receiveShadow = true;
		group.add(pebbles);

		// --- 4. Place Grass (Textured Planes) ---
		const grassCount = 5000;
		const grass = new THREE.InstancedMesh(planeGeo, foliageMat, grassCount);

		for (let i = 0; i < grassCount; i++) {
			const wx = (Math.random() - 0.5) * 140;
			const wz = -33 + (Math.random() - 0.5) * 140;

			if (!isValidSpot(wx, wz)) {
				dummy.position.set(0, -100, 0);
			} else {
				const h = getTerrainHeight(wx, wz);
				dummy.position.set(wx, h, wz); // Pivot is at bottom
				dummy.rotation.set(0, Math.random() * Math.PI, 0);
				// Random scale
				const s = 0.8 + Math.random() * 0.8;
				dummy.scale.set(s, s, s);
			}
			dummy.updateMatrix();
			grass.setMatrixAt(i, dummy.matrix);
		}
		grass.instanceMatrix.needsUpdate = true;
		// Grass usually doesn't cast shadow in optimized scenes, but receives
		grass.receiveShadow = true;
		group.add(grass);


		// --- 5. Place Flowers (Textured Planes) ---
		const flowerCount = 3000; // Increased by 5x
		const flowers = new THREE.InstancedMesh(planeGeo, flowerMat, flowerCount);

		for (let i = 0; i < flowerCount; i++) {
			const wx = (Math.random() - 0.5) * 140;
			const wz = -33 + (Math.random() - 0.5) * 140;

			if (!isValidSpot(wx, wz)) {
				dummy.position.set(0, -100, 0);
			} else {
				const h = getTerrainHeight(wx, wz);
				dummy.position.set(wx, h, wz);
				dummy.rotation.set(0, Math.random() * Math.PI, 0);
				const s = (1.0 + Math.random()) * 0.2; // 80% smaller (0.2x scale)
				dummy.scale.set(s, s, s);

				// Tint
				if (Math.random() > 0.6) _color.setHex(0xffaaee); // Pink
				else if (Math.random() > 0.3) _color.setHex(0xffdd44); // Yellow
				else _color.setHex(0xffffff); // White

				flowers.setColorAt(i, _color);
			}
			dummy.updateMatrix();
			flowers.setMatrixAt(i, dummy.matrix);
		}
		flowers.instanceMatrix.needsUpdate = true;
		flowers.instanceColor.needsUpdate = true;
		group.add(flowers);
	}

	// --- Texture Generators ---

	function createGrassTexture() {
		const canvas = document.createElement('canvas');
		canvas.width = 128; // Small texture is enough
		canvas.height = 128;
		const ctx = canvas.getContext('2d');

		// Clear (Transparent)
		ctx.clearRect(0, 0, 128, 128);

		// Draw Blades
		const drawBlade = (x, h, w, c) => {
			ctx.fillStyle = c;
			ctx.beginPath();
			ctx.moveTo(x - w, 128); // Bottom Left
			ctx.quadraticCurveTo(x + w * 2, 128 - h / 2, x, 128 - h); // Curving tip
			ctx.quadraticCurveTo(x - w * 2, 128 - h / 2, x + w, 128); // Bottom Right
			ctx.fill();
		};

		// Cluster
		for (let i = 0; i < 8; i++) {
			const x = 32 + Math.random() * 64;
			const h = 80 + Math.random() * 40;
			const w = 2 + Math.random() * 3;
			const c = `rgb(${40 + Math.random() * 40}, ${100 + Math.random() * 50}, ${30 + Math.random() * 30})`;
			drawBlade(x, h, w, c);
		}

		const tex = new THREE.CanvasTexture(canvas);
		tex.colorSpace = THREE.SRGBColorSpace;
		return tex;
	}

	function createFlowerTexture() {
		const canvas = document.createElement('canvas');
		canvas.width = 128;
		canvas.height = 128;
		const ctx = canvas.getContext('2d');

		// Stem
		ctx.strokeStyle = '#4a8a4a';
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.moveTo(64, 128);
		ctx.quadraticCurveTo(64, 90, 64, 60);
		ctx.stroke();

		// Leaf
		ctx.fillStyle = '#4a8a4a';
		ctx.beginPath();
		ctx.ellipse(64, 100, 10, 4, Math.PI / 4, 0, Math.PI * 2);
		ctx.fill();

		// Flower Head
		const centerX = 64;
		const centerY = 40;
		const radius = 25;

		// Petals
		const petals = 6;
		ctx.fillStyle = '#ffffff'; // Base white, will be tinted
		for (let i = 0; i < petals; i++) {
			const angle = (i / petals) * Math.PI * 2;
			const px = centerX + Math.cos(angle) * 15;
			const py = centerY + Math.sin(angle) * 15;
			ctx.beginPath();
			ctx.ellipse(px, py, 12, 8, angle, 0, Math.PI * 2);
			ctx.fill();
		}

		// Center
		ctx.fillStyle = '#ffcc00';
		ctx.beginPath();
		ctx.arc(centerX, centerY, 8, 0, Math.PI * 2);
		ctx.fill();

		const tex = new THREE.CanvasTexture(canvas);
		tex.colorSpace = THREE.SRGBColorSpace;
		return tex;
	}

	function createStoneTexture() {
		const canvas = document.createElement('canvas');
		canvas.width = 64;
		canvas.height = 64;
		const ctx = canvas.getContext('2d');

		// Base
		ctx.fillStyle = '#888888';
		ctx.fillRect(0, 0, 64, 64);

		// Noise
		for (let i = 0; i < 400; i++) {
			ctx.fillStyle = Math.random() > 0.5 ? '#999999' : '#777777';
			const x = Math.random() * 64;
			const y = Math.random() * 64;
			const s = 1 + Math.random() * 2;
			ctx.fillRect(x, y, s, s);
		}

		const tex = new THREE.CanvasTexture(canvas);
		tex.colorSpace = THREE.SRGBColorSpace;
		return tex;
	}

	// --- Garden Minimap Functions ---

	function initGardenMinimap() {
		gardenMinimapCanvas = document.getElementById('garden-minimap');
		if (!gardenMinimapCanvas) {
			console.warn('Garden minimap canvas not found');
			return;
		}
		gardenMinimapCtx = gardenMinimapCanvas.getContext('2d');

		// 정원 경계 설정 (160x160, 중심 (0, -58))
		const gardenWidth = 160;
		const gardenLength = 160;
		const gardenCenterX = 0;
		const gardenCenterZ = -33;


		// 정원 미니맵 표시 범위 설정 (사용자 요청: 출발점 + 건물 전체 포함)
		// 가로: 160m (-80 ~ 80)
		// 세로: 160m (-60 ~ 100) -> 출발점(-50) ~ 건물끝(90) + 여유
		gardenBounds = {
			minX: -80,
			maxX: 80,
			minZ: -60,
			maxZ: 100
		};

		// 초기 그리기
		drawGardenMinimap();
	}

	function drawGardenMinimap() {
		if (!gardenMinimapCtx) return;

		const canvas = gardenMinimapCanvas;
		const ctx = gardenMinimapCtx;
		const width = canvas.width;
		const height = canvas.height;

		// 배경 (어두운 파란색)
		ctx.fillStyle = '#0a1a2a';
		ctx.fillRect(0, 0, width, height);

		// 정원 영역 (약간 밝은 파란색)
		ctx.fillStyle = '#102540';
		ctx.fillRect(0, 0, width, height);

		// 그리드 라인
		ctx.strokeStyle = 'rgba(0, 191, 255, 0.15)'; // Cyan Grid
		ctx.lineWidth = 1;
		for (let i = 0; i <= 10; i++) {
			const x = (i / 10) * width;
			const y = (i / 10) * height;
			ctx.beginPath();
			ctx.moveTo(x, 0);
			ctx.lineTo(x, height);
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(width, y);
			ctx.stroke();
		}

		// 경로 표시 (밝은 Cyan 선)
		const pathStart = worldToMinimapCoords(0, -50);
		const pathEnd = worldToMinimapCoords(0, -16);

		ctx.strokeStyle = 'rgba(100, 220, 255, 0.7)'; // Cyan Path
		ctx.lineWidth = 4;
		ctx.beginPath();
		ctx.moveTo(pathStart.x, pathStart.y);
		ctx.lineTo(pathEnd.x, pathEnd.y);
		ctx.stroke();

		// 건물 평면도 그리기 (Building Floor Plan)
		ctx.fillStyle = 'rgba(100, 120, 150, 0.4)'; // 반투명 블루그레이 (내부)
		ctx.strokeStyle = 'rgba(200, 220, 255, 0.8)'; // 밝은 블루 화이트 테두리
		ctx.lineWidth = 2;

		// 1. Main Exhibition Hall (본관)
		// 가로 80m (X: -40 ~ 40), 세로 90m (Z: 0 ~ 90)
		const mainTL = worldToMinimapCoords(-40, 90);
		const mainBR = worldToMinimapCoords(40, 0);

		ctx.fillRect(mainTL.x, mainTL.y, mainBR.x - mainTL.x, mainBR.y - mainTL.y);
		ctx.strokeRect(mainTL.x, mainTL.y, mainBR.x - mainTL.x, mainBR.y - mainTL.y);

		// 2. Entrance (입구) - 심플하게 튀어나온 구조
		// 너비 12m, 길이 6m (Z: 0 ~ -6)
		const entTL = worldToMinimapCoords(-6, 0);
		const entBR = worldToMinimapCoords(6, -6);

		ctx.fillRect(entTL.x, entTL.y, entBR.x - entTL.x, entBR.y - entTL.y);
		ctx.strokeRect(entTL.x, entTL.y, entBR.x - entTL.x, entBR.y - entTL.y);

		// 3. Door/Steps
		ctx.fillStyle = 'rgba(200, 240, 255, 0.6)'; // 밝은 Cyan 계단
		const stepTL = worldToMinimapCoords(-4, -6);
		const stepBR = worldToMinimapCoords(4, -8);
		ctx.fillRect(stepTL.x, stepTL.y, stepBR.x - stepTL.x, stepBR.y - stepTL.y);

		// 출발점 표시
		const startPos = worldToMinimapCoords(0, -50);
		ctx.fillStyle = 'rgba(0, 191, 255, 0.9)'; // Deep Sky Blue Point
		ctx.beginPath();
		ctx.arc(startPos.x, startPos.y, 5, 0, Math.PI * 2);
		ctx.fill();
	}

	function updateGardenMinimap(playerPos) {
		if (!gardenMinimapCtx) return;

		// 플레이어가 정원 영역에 있는지 확인 (건물 입구 도착 시 OFF)
		// gardenBounds는 그리기 범위이므로, 활성화 범위는 별도로 제한
		// 건물 입구(Z = -16)를 지나면 숨김 (Z > -14)
		const inGarden =
			playerPos.x >= gardenBounds.minX &&
			playerPos.x <= gardenBounds.maxX &&
			playerPos.z >= gardenBounds.minZ &&
			playerPos.z <= gardenBounds.maxZ &&
			playerPos.z < -14; // 입구 도착 시 숨김

		// 정원 미니맵 표시/숨김
		const container = document.getElementById('garden-minimap-container');
		if (container) {
			container.style.opacity = inGarden ? '0.8' : '0';
		}

		if (!inGarden) return;

		// 미니맵 다시 그리기
		drawGardenMinimap();

		// 플레이어 위치 표시
		const playerMinimapPos = worldToMinimapCoords(playerPos.x, playerPos.z);
		const ctx = gardenMinimapCtx;

		// 플레이어 아이콘 (빨간 점)
		ctx.fillStyle = '#ff3333';
		ctx.beginPath();
		ctx.arc(playerMinimapPos.x, playerMinimapPos.y, 6, 0, Math.PI * 2);
		ctx.fill();

		// 플레이어 외곽선
		ctx.strokeStyle = '#ffffff';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.arc(playerMinimapPos.x, playerMinimapPos.y, 6, 0, Math.PI * 2);
		ctx.stroke();
	}

	function worldToMinimapCoords(worldX, worldZ) {
		const canvas = gardenMinimapCanvas;
		if (!canvas) return { x: 0, y: 0 };

		// 월드 좌표를 미니맵 좌표로 변환
		const normalizedX = (worldX - gardenBounds.minX) / (gardenBounds.maxX - gardenBounds.minX);
		const normalizedZ = (worldZ - gardenBounds.minZ) / (gardenBounds.maxZ - gardenBounds.minZ);

		return {
			x: normalizedX * canvas.width,
			y: (1 - normalizedZ) * canvas.height // Z축 반전 (화면 좌표계)
		};
	}

	return {
		init,
		update,
		initTourControls
	};
})();
