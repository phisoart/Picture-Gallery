// Three.js is loaded from CDN as a global variable

// --- Configuration ---
const ROOM_SIZE = 8; // 8m x 8m
const ROOM_HEIGHT = 3; // 3m
const CORRIDOR_LENGTH = 1; // 1m corridor (벽 두께 정도)
const CORRIDOR_WIDTH = 1.6; // 1.6m wide (User Requested)
const MOVEMENT_SPEED = 0.4;

// --- Tour Mode Constants ---
const TOUR_MODE = {
	STOP: 0,      // 정지 - 투어 비활성, 수동 조작
	STANDBY: 1,   // 대기 - 실내에서 대기 중
	GARDEN: 2,    // 정원 - 정원 투어 중
	VIEWING: 3,   // 관람 - 갤러리 관람 중
	PASS: 4       // 패스 - 방 간 이동 중
};

// 초기 관람자 자세 (위치, 방향)
// 초기 관람자 자세 (위치, 방향)
// [실내관람대기지점] 로비 입구와 중앙의 중간 지점 (Z = -4)
// 파일 로드 후 또는 리셋 시 항상 이 지점에서 관람을 시작합니다.
const INITIAL_POSITION = new THREE.Vector3(0, 1.6, -4);
const INITIAL_ROTATION = { x: 0, y: Math.PI, z: 0 }; // 180도 회전 (북쪽 방향, 복도 방향)
const WHEEL_SPEED = 1.0;
const MAX_VIEW_ANGLE = 30 * (Math.PI / 180);
const ROTATION_SPEED = 0.02;

// --- State ---
const state = {
	position: new THREE.Vector3(0, parseFloat(localStorage.getItem('eyeHeight')) || 1.8, 0),
	rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
	moveLeft: false,
	moveRight: false,
	rotateLeft: false,
	rotateRight: false,
	rotateUp: false,
	rotateDown: false,
	moveForward: false,
	moveBackward: false,
	isCtrlPressed: false,

	// Settings (with localStorage defaults)
	eyeHeight: parseFloat(localStorage.getItem('eyeHeight')) || 1.8,
	tourViewDist: parseFloat(localStorage.getItem('tourViewDist')) || 2.0,
	// Tour Basic Settings

	// Tour Entry/Exit (재사용 가능한 공통 속도) - KM/h unit
	cameraSpeed: parseFloat(localStorage.getItem('cameraSpeed')) || 8.0,

	// Consolidated Tour Settings
	tourTurnSpeed: parseFloat(localStorage.getItem('tourTurnSpeed')) || 0.2, // Factor (0.5 - 3.0)
	tourActionDelay: parseFloat(localStorage.getItem('tourActionDelay')) || 3.0, // Seconds

	// Tour Content Settings
	tourRadialMaxArtworks: parseInt(localStorage.getItem('tourRadialMaxArtworks')) || 10,
	closeupFrequency: parseInt(localStorage.getItem('closeupFrequency')) || 20, // 근접보기 빈도 (%)
	closeupTime: parseInt(localStorage.getItem('closeupTime')) || 5, // 근접 감상 시간 (초) - Can be part of Action Delay? Let's keep separate as it is content logic.

	// Tour Speed Multipliers
	outdoorSpeed: parseInt(localStorage.getItem('outdoorSpeed')) || 8, // 정원 투어 속도 배속 (1~50)
	passSpeed: parseInt(localStorage.getItem('passSpeed')) || 4, // 방이동시 속도 배속 (1~50)
	photoScale: parseFloat(localStorage.getItem('photoScale')) || 1.0,
	wallDesignEnabled: localStorage.getItem('wallDesignEnabled') !== null ? localStorage.getItem('wallDesignEnabled') === 'true' : true,

	wallType: localStorage.getItem('wallType') || 'glass_clear', // matte, glossy, metallic, concrete, marble, polished, satin, neon_*, glass_*
	floorType: localStorage.getItem('floorType') || 'grid', // grid, wood_dark, wood_light, marble_white, marble_black, concrete_polished, tile_checkered
	corridorFloorType: localStorage.getItem('corridorFloorType') || 'grid', // Separate corridor setting
	corridorFloorType: localStorage.getItem('corridorFloorType') || 'grid', // Separate corridor setting
	ceilingType: localStorage.getItem('ceilingType') || 'digital', // digital, milkyway, clouds, aurora, simple, grid
	skyType: localStorage.getItem('skyType') || 'sky_00_midnight', // Sky Gradient


	// --- Tour Mode는 getter/setter로 관리됨 (아래 defineProperty 참조) ---

	// Navigation & Tour
	autoMoveQueue: [],
	currentAutoTarget: null,
	tourWaitTime: 0,
	currentRoomIndex: 0,
	tourStartTime: 0, // Track tour start time for elapsed display

	// UI Auto-hide
	uiVisible: true,
	lastUserInteraction: Date.now(),
	uiHideTimeout: null,
	hasTriggeredAutoLoad: false,

	// File Ready State
	isGalleryReady: false,
	isIntroActive: false, // Flag for intro sequence
	subSteps: 32, // Sampling Rate
	updateSteps: 32, // Update Rate
	lockRate: true, // Lock Ratio

	// --- Global Status Flags ---
	isSettingsOpen: false // 설정 패널이 열려 있는지
};

// --- Backward Compatibility: Legacy Variables as Getters/Setters ---
// 기존 코드와의 호환성을 위해 tourMode 기반으로 작동하는 getter/setter 추가
Object.defineProperty(state, 'isTourActive', {
	get() {
		return this.tourMode === TOUR_MODE.VIEWING;
	},
	set(value) {
		if (value) {
			this.tourMode = TOUR_MODE.VIEWING;
		} else {
			// 투어 비활성화 시 대기 모드로
			this.tourMode = TOUR_MODE.STANDBY;
		}
	}
});

Object.defineProperty(state, 'isAutoMoving', {
	get() {
		// 정지 모드가 아니면 자동 이동 중으로 간주
		return this.tourMode !== TOUR_MODE.STOP;
	},
	set(value) {
		if (value) {
			// 자동 이동 시작 - 현재 모드 유지 또는 대기 모드로
			if (this.tourMode === TOUR_MODE.STOP) {
				this.tourMode = TOUR_MODE.STANDBY;
			}
		} else {
			// 자동 이동 중지 - 정지 모드로
			this.tourMode = TOUR_MODE.STOP;
		}
	}
});

Object.defineProperty(state, 'isGarden', {
	get() {
		return this.tourMode === TOUR_MODE.GARDEN;
	},
	set(value) {
		if (value) {
			this.tourMode = TOUR_MODE.GARDEN;
		} else {
			// 정원 모드 해제 시 대기 모드로
			if (this.tourMode === TOUR_MODE.GARDEN) {
				this.tourMode = TOUR_MODE.STANDBY;
			}
		}
	}
});

Object.defineProperty(state, 'isPassMode', {
	get() {
		return this.tourMode === TOUR_MODE.PASS;
	},
	set(value) {
		if (value) {
			this.tourMode = TOUR_MODE.PASS;
		} else {
			// 패스 모드 해제 시 대기 모드로
			if (this.tourMode === TOUR_MODE.PASS) {
				this.tourMode = TOUR_MODE.STANDBY;
			}
		}
	}
});

// --- Tour Mode Change Logging (디버깅용) ---
// tourMode 변경 시 자동으로 로그 출력
let _tourMode = TOUR_MODE.STOP;
Object.defineProperty(state, 'tourMode', {
	get() {
		return _tourMode;
	},
	set(value) {
		const modeNames = ['정지(STOP)', '대기(STANDBY)', '정원(GARDEN)', '관람(VIEWING)', '패스(PASS)'];
		const oldMode = modeNames[_tourMode] || `Unknown(${_tourMode})`;
		const newMode = modeNames[value] || `Unknown(${value})`;

		if (_tourMode !== value) {
			console.log(`🎯 Tour Mode: ${oldMode} → ${newMode}`);
			_tourMode = value;

			// 속도 정보도 출력
			const speed = getCurrentMoveSpeed();
			const turnSpeed = getCurrentTurnSpeed();
			console.log(`   ├─ Move Speed: ${speed.toFixed(1)} km/h`);
			console.log(`   └─ Turn Speed: ${turnSpeed.toFixed(1)}x`);
		}
	}
});

// 전역 노출 (다른 파일에서 접근 가능하도록)
window.TOUR_MODE = TOUR_MODE;
window.state = state;
window.getCurrentMoveSpeed = getCurrentMoveSpeed;
window.getCurrentTurnSpeed = getCurrentTurnSpeed;



// --- Scene Setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x121212);
scene.fog = new THREE.FogExp2(0x121212, 0.03);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.rotation.order = 'YXZ';

const canvas = document.querySelector('#webgl-canvas');
let renderer;

try {
	renderer = new THREE.WebGLRenderer({
		canvas: canvas,
		antialias: false,
		powerPreference: "high-performance"
	});
	renderer.setSize(window.innerWidth, window.innerHeight);
	renderer.shadowMap.enabled = false;
} catch (e) {
	console.error("WebGL Init Failed", e);
	alert("WebGL 초기화 실패.");
}

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
scene.add(ambientLight);

// --- Shared Resources ---
const sharedPlaneGeo = new THREE.PlaneGeometry(1, 1);
const sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);

// --- Tour Mode Speed Helpers ---
/**
 * tourMode에 따른 현재 이동 속도 반환
 * @returns {number} 속도 (km/h 단위)
 */
function getCurrentMoveSpeed() {
	switch (state.tourMode) {
		case TOUR_MODE.STOP:
		case TOUR_MODE.STANDBY:
			return state.cameraSpeed; // 기본 카메라 속도 (4.0 km/h)
		case TOUR_MODE.GARDEN:
			return state.cameraSpeed * state.outdoorSpeed; // 정원 투어 속도 배속
		case TOUR_MODE.VIEWING:
			return state.cameraSpeed; // 갤러리 관람 속도
		case TOUR_MODE.PASS:
			return state.cameraSpeed * state.passSpeed; // 방 이동 속도 배속
		default:
			return state.cameraSpeed;
	}
}

/**
 * tourMode에 따른 현재 회전 속도 반환
 * @returns {number} 회전 속도 배율
 */
function getCurrentTurnSpeed() {
	switch (state.tourMode) {
		case TOUR_MODE.STOP:
		case TOUR_MODE.STANDBY:
			return state.tourTurnSpeed; // 기본 회전 속도
		case TOUR_MODE.GARDEN:
			return state.tourTurnSpeed * state.outdoorSpeed; // 정원 투어 회전 속도
		case TOUR_MODE.VIEWING:
			return state.tourTurnSpeed; // 갤러리 관람 회전 속도
		case TOUR_MODE.PASS:
			return state.tourTurnSpeed * state.passSpeed; // 방 이동 회전 속도
		default:
			return state.tourTurnSpeed;
	}
}

function createGridTexture() {
	const canvas = document.createElement('canvas');
	canvas.width = 512; canvas.height = 512;
	const ctx = canvas.getContext('2d');
	// Darker background for floor
	ctx.fillStyle = '#050505';
	ctx.fillRect(0, 0, 512, 512);
	// Subtle grid lines
	ctx.strokeStyle = '#151515';
	ctx.lineWidth = 2;
	ctx.beginPath();
	for (let i = 0; i <= 512; i += 64) {
		ctx.moveTo(i, 0); ctx.lineTo(i, 512);
		ctx.moveTo(0, i); ctx.lineTo(512, i);
	}
	ctx.stroke();
	const tex = new THREE.CanvasTexture(canvas);
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(ROOM_SIZE / 2, ROOM_SIZE / 2);
	return tex;
}

// 파티클 데이터 저장 (애니메이션용)
// 파티클 데이터 저장 (애니메이션용)
let starParticles = [];
let particleEnabled = true; // 파티클 표시 여부 (기본값: true)
let starTextureCanvas = null;
let starTextureCtx = null;
let starTexture = null;

// 정원 하늘용 별도 파티클 시스템
let gardenParticles = [];
let gardenTextureCanvas = null;
let gardenTextureCtx = null;
let gardenTexture = null;

// Minimap Globals
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
let tourResumeTimeout = null;

// Radar Globals
const radarCanvas = document.getElementById('radar');
const radarCtx = radarCanvas ? radarCanvas.getContext('2d') : null;

function createStarTexture() {
	starTextureCanvas = document.createElement('canvas');
	starTextureCanvas.width = 1024; starTextureCanvas.height = 1024;
	starTextureCtx = starTextureCanvas.getContext('2d');

	// 파티클 초기화 및 생성 (실내 천정: 개수 3배, 30배에서 1/10로 줄임)
	starParticles = [];
	const type = state.ceilingType;
	let count = 0;
	if (type === 'digital' || type === 'grid') count = 1000 * 3; // 3배 (30배에서 1/10)
	else if (type === 'milkyway') count = 1800 * 3; // 3배 (30배에서 1/10)
	else if (type === 'aurora') count = 600 * 3; // 3배 (30배에서 1/10)
	else if (type === 'clouds') count = 250 * 3; // 3배 (30배에서 1/10)
	else if (type === 'simple') count = 60 * 3; // 3배 (30배에서 1/10)
	else if (type === 'transparent_full') count = 60 * 3; // 완전 투명 - 천정 재질만 투명, 파티클은 보임 (3배)
	else if (type.startsWith('transparent_glass_')) count = 0; // 색 유리 종류 - 파티클 없음
	else if (type.includes('gypsum_tex') || type.includes('mytex') || type.includes('myton')) count = 0;
	else if (type.includes('gypsum_board')) count = 0;
	else if (type.includes('smc') || type.includes('aluminum') || type.includes('steel')) count = 0;
	else if (type.includes('wood')) count = 0;
	else if (type.includes('paint')) count = 0;
	else if (type.includes('pvc_film')) count = 0;
	else if (type.includes('dome')) count = 0;
	else if (type.includes('fabric')) count = 0;
	else if (type.includes('mineral_fiber')) count = 0;
	else if (type.includes('metal_tile')) count = 0;
	else count = 1800 * 3; // 기본값: milkyway 수준 * 3배 (30배에서 1/10로 줄임)

	// 파티클 생성
	for (let i = 0; i < count; i++) {
		const x = Math.random() * 1024;
		const y = Math.random() * 1024;
		let baseSize = Math.random() * 0.15 + 0.05;
		let hue = Math.random() * 360;
		let sat = 100;
		let light = 60 + Math.random() * 10;
		let speed = 5.0 + Math.random() * 10.0;
		const shape = Math.random() < 0.1 ? 'sparkle' : 'circle';

		starParticles.push({
			x, y, baseSize, maxSize: baseSize * 3.0,
			hue, sat, light,
			phase: Math.random() * Math.PI * 2,
			speed,
			shape,
			isTwinkling: Math.random() < 0.012 // 반짝임 비율 1/5
		});
	}

	// Initial Render
	updateStarTexture(0);

	starTexture = new THREE.CanvasTexture(starTextureCanvas);
	starTexture.needsUpdate = true;
	return starTexture;
}

function initCeilingParticles(isInitial = false) {
	starParticles = [];
	const type = state.ceilingType;

	// Particle Count - 실내 천정: 개수 3배 (30배에서 1/10로 줄임)
	let count = 0;
	if (type === 'digital' || type === 'grid') count = 1000 * 3; // 3배
	else if (type === 'milkyway') count = 1800 * 3; // 3배
	else if (type === 'aurora') count = 600 * 3; // 3배
	else if (type === 'clouds') count = 250 * 3; // 3배
	else if (type === 'simple') count = 60 * 3; // 3배
	else if (type === 'transparent_full') count = 60 * 3; // 완전 투명 - 천정 재질만 투명, 파티클은 보임 (3배)
	else if (type === 'transparent' || type.startsWith('transparent_')) count = 0; // 투명 소재 - 파티클 없음 (하늘 보임)
	// 새로운 천정 소재들
	else if (type.includes('gypsum_tex') || type.includes('mytex') || type.includes('myton')) count = 0; // 텍스 - 파티클 없음
	else if (type.includes('gypsum_board')) count = 0; // 석고보드 - 파티클 없음
	else if (type.includes('smc') || type.includes('aluminum') || type.includes('steel')) count = 0; // 금속 - 파티클 없음
	else if (type.includes('wood')) count = 0; // 우드 - 파티클 없음
	else if (type.includes('paint')) count = 0; // 도장 - 파티클 없음
	else if (type.includes('pvc_film')) count = 0; // PVC필름 - 파티클 없음
	else if (type.includes('dome')) count = 0; // 돔 - 파티클 없음
	else if (type.includes('fabric')) count = 0; // 천 - 파티클 없음
	else if (type.includes('mineral_fiber')) count = 0; // 미네랄 파이버 - 파티클 없음
	else if (type.includes('metal_tile')) count = 0; // 메탈 타일 - 파티클 없음

	// 천정 재질 투명도 설정 (항상 적용, ceilingMaterial이 있을 때만)
	const mat = typeof ceilingMaterial !== 'undefined' ? ceilingMaterial : (typeof window.ceilingMaterial !== 'undefined' ? window.ceilingMaterial : null);
	if (mat && !isInitial) {
		if (type === 'transparent_full') {
			// 완전 투명 - 배경만 투명, 파티클은 보임
			mat.visible = true;
			mat.opacity = 1.0; // 파티클을 보이기 위해 재질은 보이게
		} else if (type.startsWith('transparent_glass_')) {
			// 색 유리 종류 - 색상에 따라 투명도 조정
			mat.visible = true;

			// 반사율이 적용된 유리들 (10종: 기존 5종 + 추가 5종)
			const reflectiveGlasses = ['mirror', 'metallic', 'chrome', 'reflective', 'rose_gold', 'bronze', 'titan', 'iris', 'smoke', 'gradient_blue'];
			const isReflective = reflectiveGlasses.some(rg => type.includes(rg));

			if (isReflective) {
				// 반사율 적용: MeshStandardMaterial로 변경하거나 metalness/roughness 설정
				if (mat.type !== 'MeshStandardMaterial' && mat.type !== 'MeshPhysicalMaterial') {
					// MeshBasicMaterial을 MeshStandardMaterial로 변경
					const newMat = new THREE.MeshStandardMaterial({
						map: mat.map,
						transparent: true,
						side: mat.side,
						metalness: type.includes('chrome') ? 0.9 :
							(type.includes('metallic') ? 0.8 :
								(type.includes('bronze') || type.includes('titan') ? 0.75 :
									(type.includes('rose_gold') ? 0.7 :
										(type.includes('iris') || type.includes('smoke') || type.includes('gradient_blue') ? 0.65 : 0.7)))),
						roughness: type.includes('mirror') ? 0.1 :
							(type.includes('chrome') ? 0.2 :
								(type.includes('metallic') || type.includes('bronze') || type.includes('titan') ? 0.25 :
									(type.includes('iris') || type.includes('smoke') || type.includes('gradient_blue') ? 0.3 : 0.3))),
						envMapIntensity: 1.0
					});
					// 기존 메시들의 재질 교체
					if (window.ceilingMeshes) {
						window.ceilingMeshes.forEach(mesh => {
							if (mesh.material === mat) {
								mesh.material = newMat;
							}
						});
					}
					// 전역 재질 업데이트
					window.ceilingMaterial = newMat;
					mat = newMat;
				} else {
					// 이미 MeshStandardMaterial이면 속성만 업데이트
					mat.metalness = type.includes('chrome') ? 0.9 :
						(type.includes('metallic') ? 0.8 :
							(type.includes('bronze') || type.includes('titan') ? 0.75 :
								(type.includes('rose_gold') ? 0.7 :
									(type.includes('iris') || type.includes('smoke') || type.includes('gradient_blue') ? 0.65 : 0.7))));
					mat.roughness = type.includes('mirror') ? 0.1 :
						(type.includes('chrome') ? 0.2 :
							(type.includes('metallic') || type.includes('bronze') || type.includes('titan') ? 0.25 :
								(type.includes('iris') || type.includes('smoke') || type.includes('gradient_blue') ? 0.3 : 0.3)));
					mat.envMapIntensity = 1.0;
				}
			} else {
				// 반사율 없는 유리는 기본 재질 유지
				if (mat.metalness !== undefined) {
					mat.metalness = 0.0;
					mat.roughness = 1.0;
				}
			}

			// 투명도 설정
			if (type.includes('frosted')) {
				mat.opacity = 0.4;
			} else if (type.includes('amber')) {
				mat.opacity = 0.35;
			} else if (type.includes('metallic') || type.includes('mirror') || type.includes('reflective') ||
				type.includes('bronze') || type.includes('titan') || type.includes('iris') ||
				type.includes('smoke') || type.includes('gradient_blue')) {
				mat.opacity = 0.25;
			} else if (type.includes('chrome')) {
				mat.opacity = 0.2;
			} else if (type.includes('rose_gold')) {
				mat.opacity = 0.3;
			} else if (type.includes('clear')) {
				mat.opacity = 0.15;
			} else if (type.includes('smoke')) {
				mat.opacity = 0.25;
			} else {
				mat.opacity = 0.3; // 기본 색 유리
			}
		} else {
			mat.visible = true;
			mat.opacity = 1.0;
		}
		mat.needsUpdate = true;
		console.log(`[Ceiling] Applied ${type}, visible: ${mat.visible}, opacity: ${mat.opacity}`);
	}

	// 텍스처 업데이트 (투명 소재도 포함)
	if (typeof updateStarTexture === 'function') {
		updateStarTexture(0);
	}

	for (let i = 0; i < count; i++) {
		const x = Math.random() * 1024;
		const y = Math.random() * 1024;

		let baseSize = Math.random() * 0.15 + 0.05;
		let maxSize = baseSize * 4.0;
		let hue = 0, sat = 0, light = 100;

		// 사용자 요청: 속도 아주 빠르게! (Fast Twinkle)
		// 기존 0.5~2.0 -> 5.0~15.0 (약 10배)
		let speed = 5.0 + Math.random() * 10.0;

		// 사용자 요청: Y성분(명도) 낮추고 컬러 강조! (Vivid Color)
		// 모든 타입에 대해 화려한 색상 적용
		hue = Math.random() * 360; // 모든 색상 (0~360)
		sat = 100; // 채도 최대 (Vivid, Pure Color)
		light = 60 + Math.random() * 10; // 명도 60~70 (흰색 기운 뺌, 색상 가장 진함)

		// 기본 사이즈 조정 (너무 작지 않게)
		if (baseSize < 0.1) baseSize = 0.1 + Math.random() * 0.2;
		maxSize = baseSize * 3.0;

		/* 기존 타입별 로직 무시하고 화려하게 통일
		if (type === 'digital' || type === 'grid') { ... } 
		else if (type === 'milkyway' || type === 'transparent') { ... } 
		else if (type === 'aurora') { ... }
		*/

		// 모양 랜덤 설정 (10% 확률로 날카로운 Sparkle - 기존 대비 50% 감소)
		const shape = Math.random() < 0.1 ? 'sparkle' : 'circle';

		// 반짝임 여부 랜덤 설정 (사용자 요청: 반짝임 비율을 1/5로 줄임)
		const isTwinkling = Math.random() < 0.012; // 0.06 / 5 = 0.012 (1.2%)

		starParticles.push({
			x, y, baseSize, maxSize,
			hue, sat, light,
			phase: Math.random() * Math.PI * 2,
			speed,
			shape,
			isTwinkling
		});
	}
}

function updateStarTexture(time) {
	if (!starTextureCtx || !starTextureCanvas) return;

	const width = starTextureCanvas.width;
	const height = starTextureCanvas.height;
	const type = state.ceilingType;

	// --- 1. Background ---
	// 실내 천정용 배경 처리 (정원 하늘은 별도 함수에서 처리)
	if (type === 'transparent_full') {
		// 완전 투명 - 배경만 투명하게 (천정 재질은 투명, 파티클은 보임)
		starTextureCtx.clearRect(0, 0, width, height);
		// 파티클은 아래에서 렌더링됨
	} else if (type.startsWith('transparent_glass_')) {
		// 색 유리 종류 - 색상 틴트 적용
		const glassColors = {
			'clear': 'rgba(255,255,255,0.1)',
			'blue': 'rgba(74,144,226,0.25)',
			'green': 'rgba(80,200,120,0.25)',
			'red': 'rgba(231,76,60,0.25)',
			'yellow': 'rgba(241,196,15,0.25)',
			'purple': 'rgba(155,89,182,0.25)',
			'orange': 'rgba(230,126,34,0.25)',
			'amber': 'rgba(255,191,0,0.3)',
			'smoke': 'rgba(112,128,144,0.2)',
			'frosted': 'rgba(255,255,255,0.3)',
			'mirror': 'rgba(200,200,200,0.3)',
			'metallic': 'rgba(192,192,192,0.3)',
			'bronze': 'rgba(205,127,50,0.25)',
			'rose_gold': 'rgba(232,180,184,0.25)',
			'titan': 'rgba(135,134,129,0.25)',
			'chrome': 'rgba(232,232,232,0.2)',
			'iris': 'rgba(128,128,128,0.2)',
			'gradient_blue': 'rgba(74,144,226,0.25)',
			'reflective': 'rgba(255,255,255,0.15)'
		};
		const colorKey = type.replace('transparent_glass_', '');
		const glassColor = glassColors[colorKey] || glassColors['clear'];
		starTextureCtx.fillStyle = glassColor;
		starTextureCtx.fillRect(0, 0, width, height);

		// 특수 효과
		if (colorKey === 'frosted') {
			// 프로스티드 효과
			for (let i = 0; i < 100; i++) {
				starTextureCtx.fillStyle = `rgba(255,255,255,${0.1 + Math.random() * 0.2})`;
				starTextureCtx.fillRect(Math.random() * width, Math.random() * height, 10, 10);
			}
		} else if (colorKey === 'mirror' || colorKey === 'reflective') {
			// 반사 효과
			const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
			grad.addColorStop(0, 'rgba(255,255,255,0.4)');
			grad.addColorStop(0.5, 'rgba(200,200,200,0.2)');
			grad.addColorStop(1, 'rgba(100,100,100,0.1)');
			starTextureCtx.fillStyle = grad;
			starTextureCtx.fillRect(0, 0, width, height);
			// 반사 하이라이트
			starTextureCtx.fillStyle = 'rgba(255,255,255,0.3)';
			starTextureCtx.fillRect(width * 0.1, height * 0.1, width * 0.4, height * 0.3);
		} else if (colorKey === 'metallic' || colorKey === 'chrome') {
			// 금속 반사 효과
			for (let i = 0; i < 30; i++) {
				starTextureCtx.strokeStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.3})`;
				starTextureCtx.lineWidth = 1;
				starTextureCtx.beginPath();
				starTextureCtx.moveTo(Math.random() * width, 0);
				starTextureCtx.lineTo(Math.random() * width, height);
				starTextureCtx.stroke();
			}
		} else if (colorKey === 'bronze' || colorKey === 'rose_gold' || colorKey === 'titan') {
			// 금속 색상 반사
			const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
			if (colorKey === 'bronze') {
				grad.addColorStop(0, 'rgba(255,200,100,0.3)');
				grad.addColorStop(1, 'rgba(205,127,50,0.15)');
			} else if (colorKey === 'rose_gold') {
				grad.addColorStop(0, 'rgba(255,220,200,0.3)');
				grad.addColorStop(1, 'rgba(232,180,184,0.15)');
			} else if (colorKey === 'titan') {
				grad.addColorStop(0, 'rgba(200,200,200,0.3)');
				grad.addColorStop(1, 'rgba(135,134,129,0.15)');
			}
			starTextureCtx.fillStyle = grad;
			starTextureCtx.fillRect(0, 0, width, height);
		} else if (colorKey === 'iris') {
			// 무지개 효과
			const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
			grad.addColorStop(0, 'rgba(255,0,0,0.25)');
			grad.addColorStop(0.2, 'rgba(255,165,0,0.25)');
			grad.addColorStop(0.4, 'rgba(255,255,0,0.25)');
			grad.addColorStop(0.6, 'rgba(0,255,0,0.25)');
			grad.addColorStop(0.8, 'rgba(0,0,255,0.25)');
			grad.addColorStop(1, 'rgba(128,0,128,0.25)');
			starTextureCtx.fillStyle = grad;
			starTextureCtx.fillRect(0, 0, width, height);
		} else if (colorKey === 'gradient_blue') {
			// 그라디언트 블루
			const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
			grad.addColorStop(0, 'rgba(74,144,226,0.3)');
			grad.addColorStop(1, 'rgba(30,60,120,0.15)');
			starTextureCtx.fillStyle = grad;
			starTextureCtx.fillRect(0, 0, width, height);
		}
	}
	// 텍스 (석고텍스, 마이텍스, 마이톤)
	else if (type.includes('gypsum_tex') || type.includes('mytex') || type.includes('myton')) {
		starTextureCtx.fillStyle = type.includes('white') ? '#f5f5f5' : type.includes('ivory') ? '#fff8e1' : '#f0f0f0';
		starTextureCtx.fillRect(0, 0, width, height);
		// 텍스처 패턴
		for (let i = 0; i < 50; i++) {
			for (let j = 0; j < 50; j++) {
				starTextureCtx.fillStyle = `rgba(0,0,0,${Math.random() * 0.1})`;
				starTextureCtx.fillRect(i * 20, j * 20, 2, 2);
			}
		}
	}
	// 석고보드
	else if (type.includes('gypsum_board')) {
		starTextureCtx.fillStyle = type.includes('white') ? '#ffffff' : '#f8f8f8';
		starTextureCtx.fillRect(0, 0, width, height);
		starTextureCtx.strokeStyle = '#ddd';
		starTextureCtx.lineWidth = 2;
		starTextureCtx.strokeRect(10, 10, width - 20, height - 20);
		if (type.includes('textured')) {
			// 텍스처 라인
			for (let i = 0; i < 20; i++) {
				starTextureCtx.beginPath();
				starTextureCtx.moveTo(10, 10 + i * 50);
				starTextureCtx.lineTo(width - 10, 10 + i * 50);
				starTextureCtx.stroke();
			}
		}
	}
	// SMC/AL (금속)
	else if (type.includes('smc') || type.includes('aluminum') || type.includes('steel')) {
		const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
		if (type.includes('silver')) {
			grad.addColorStop(0, '#c0c0c0');
			grad.addColorStop(1, '#d0d0d0');
		} else if (type.includes('white')) {
			grad.addColorStop(0, '#f0f0f0');
			grad.addColorStop(1, '#ffffff');
		} else if (type.includes('mirror')) {
			grad.addColorStop(0, '#e0e0e0');
			grad.addColorStop(1, '#f0f0f0');
		} else {
			grad.addColorStop(0, '#d0d0d0');
			grad.addColorStop(1, '#e0e0e0');
		}
		starTextureCtx.fillStyle = grad;
		starTextureCtx.fillRect(0, 0, width, height);
		// 금속 질감
		for (let i = 0; i < 30; i++) {
			starTextureCtx.strokeStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.3})`;
			starTextureCtx.lineWidth = 1;
			starTextureCtx.beginPath();
			starTextureCtx.moveTo(Math.random() * width, 0);
			starTextureCtx.lineTo(Math.random() * width, height);
			starTextureCtx.stroke();
		}
		if (type.includes('perforated')) {
			// 천공 패턴
			for (let i = 0; i < 20; i++) {
				for (let j = 0; j < 20; j++) {
					starTextureCtx.fillStyle = '#000';
					starTextureCtx.beginPath();
					starTextureCtx.arc(25 + i * 50, 25 + j * 50, 3, 0, Math.PI * 2);
					starTextureCtx.fill();
				}
			}
		}
	}
	// 우드 (목재)
	else if (type.includes('wood')) {
		const woodColors = {
			'oak': '#d4a574',
			'pine': '#f4e4bc',
			'walnut': '#5c4033',
			'teak': '#b8860b',
			'cedar': '#8b4513'
		};
		let woodColor = '#d4a574';
		for (const [wood, color] of Object.entries(woodColors)) {
			if (type.includes(wood)) { woodColor = color; break; }
		}
		starTextureCtx.fillStyle = woodColor;
		starTextureCtx.fillRect(0, 0, width, height);
		// 나무 결
		starTextureCtx.strokeStyle = `rgba(0,0,0,0.2)`;
		starTextureCtx.lineWidth = 2;
		for (let i = 0; i < 30; i++) {
			starTextureCtx.beginPath();
			starTextureCtx.moveTo(0, i * 34);
			starTextureCtx.lineTo(width, i * 34);
			starTextureCtx.stroke();
		}
		if (type.includes('beam')) {
			// 빔 패턴
			starTextureCtx.fillStyle = '#8b4513';
			starTextureCtx.fillRect(0, height / 2 - 100, width, 200);
		}
	}
	// 도장 마감
	else if (type.includes('paint')) {
		const paintColors = {
			'white': '#ffffff',
			'ivory': '#fff8e1',
			'beige': '#f5f5dc',
			'light_grey': '#e0e0e0'
		};
		let paintColor = '#ffffff';
		for (const [color, hex] of Object.entries(paintColors)) {
			if (type.includes(color)) { paintColor = hex; break; }
		}
		starTextureCtx.fillStyle = paintColor;
		starTextureCtx.fillRect(0, 0, width, height);
		if (type.includes('matte')) {
			// 매트 효과
			starTextureCtx.fillStyle = 'rgba(0,0,0,0.05)';
			starTextureCtx.fillRect(0, 0, width, height);
		} else if (type.includes('semi_gloss')) {
			// 세미글로스 효과
			const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
			grad.addColorStop(0, 'rgba(255,255,255,0.3)');
			grad.addColorStop(1, 'rgba(255,255,255,0)');
			starTextureCtx.fillStyle = grad;
			starTextureCtx.fillRect(0, 0, width, height);
		}
	}
	// 특수 소재 - PVC필름
	else if (type.includes('pvc_film')) {
		starTextureCtx.fillStyle = type.includes('white') ? '#ffffff' : type.includes('wood') ? '#d4a574' : '#f0f0f0';
		starTextureCtx.fillRect(0, 0, width, height);
		// 필름 질감
		const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
		grad.addColorStop(0, 'rgba(255,255,255,0.5)');
		grad.addColorStop(1, 'rgba(255,255,255,0)');
		starTextureCtx.fillStyle = grad;
		starTextureCtx.fillRect(0, 0, width, height);
	}
	// 특수 소재 - 돔
	else if (type.includes('dome')) {
		starTextureCtx.fillStyle = type.includes('glass') ? '#aaccff' : '#ffffff';
		starTextureCtx.globalAlpha = 0.6;
		starTextureCtx.beginPath();
		starTextureCtx.arc(width / 2, height / 2, Math.min(width, height) / 2, 0, Math.PI * 2);
		starTextureCtx.fill();
		starTextureCtx.globalAlpha = 1.0;
	}
	// 특수 소재 - 천
	else if (type.includes('fabric')) {
		starTextureCtx.fillStyle = '#f5f5f5';
		starTextureCtx.fillRect(0, 0, width, height);
		// 천 질감
		for (let i = 0; i < 50; i++) {
			starTextureCtx.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.1})`;
			starTextureCtx.lineWidth = 1;
			starTextureCtx.beginPath();
			starTextureCtx.moveTo(0, i * 20);
			starTextureCtx.lineTo(width, i * 20);
			starTextureCtx.stroke();
		}
	}
	// 특수 소재 - 미네랄 파이버
	else if (type.includes('mineral_fiber')) {
		starTextureCtx.fillStyle = '#e8e8e8';
		starTextureCtx.fillRect(0, 0, width, height);
		// 미네랄 파이버 패턴
		for (let i = 0; i < 200; i++) {
			starTextureCtx.fillStyle = `rgba(0,0,0,${Math.random() * 0.2})`;
			starTextureCtx.fillRect(Math.random() * width, Math.random() * height, 3, 3);
		}
	}
	// 특수 소재 - 메탈 타일
	else if (type.includes('metal_tile')) {
		starTextureCtx.fillStyle = '#c0c0c0';
		starTextureCtx.fillRect(0, 0, width, height);
		// 타일 패턴
		starTextureCtx.strokeStyle = '#999';
		starTextureCtx.lineWidth = 2;
		const tileSize = width / 8;
		for (let i = 0; i < 8; i++) {
			for (let j = 0; j < 8; j++) {
				starTextureCtx.strokeRect(i * tileSize, j * tileSize, tileSize, tileSize);
			}
		}
	}
	else if (type === 'modern_minimal') {
		// Clean White/Grey Soft
		starTextureCtx.fillStyle = '#f8f9fa';
		starTextureCtx.fillRect(0, 0, width, height);
		// Soft Grid - Enhanced Density (20% Denser)
		starTextureCtx.strokeStyle = 'rgba(0, 0, 0, 0.04)'; // 0.03 -> 0.04
		starTextureCtx.lineWidth = 1;
		const gridSize = 210; // 256 -> 210 (~20% smaller cells)
		starTextureCtx.beginPath();
		for (let i = 0; i <= width; i += gridSize) {
			starTextureCtx.moveTo(i, 0); starTextureCtx.lineTo(i, height);
			starTextureCtx.moveTo(0, i); starTextureCtx.lineTo(width, i);
		}
		starTextureCtx.stroke();
	} else if (type === 'future_glass') {
		// Dark Reflective Glass
		const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
		grad.addColorStop(0, '#0a0a10');
		grad.addColorStop(1, '#1a1a25');
		starTextureCtx.fillStyle = grad;
		starTextureCtx.fillRect(0, 0, width, height);

		// Diagonal Grid Pattern
		starTextureCtx.strokeStyle = 'rgba(0, 255, 255, 0.05)';
		starTextureCtx.lineWidth = 2;
		starTextureCtx.beginPath();
		for (let i = -width; i <= width * 2; i += 100) {
			starTextureCtx.moveTo(i, 0); starTextureCtx.lineTo(i + height, height);
		}
		starTextureCtx.stroke();

	} else if (type === 'cyber_linear') {
		starTextureCtx.fillStyle = '#050505';
		starTextureCtx.fillRect(0, 0, width, height);
		// Moving Lines
		const offset = (time * 50) % 200;
		starTextureCtx.strokeStyle = 'rgba(0, 255, 255, 0.2)';
		starTextureCtx.lineWidth = 2;
		starTextureCtx.beginPath();
		for (let i = 0; i < height + 200; i += 200) {
			let y = i + offset - 200;
			if (y < 0) y += height + 200; // Wrap fix roughly
			starTextureCtx.moveTo(0, y); starTextureCtx.lineTo(width, y);
		}
		starTextureCtx.stroke();
	} else if (type === 'metallic_panel') {
		const grad = starTextureCtx.createLinearGradient(0, 0, 0, height);
		grad.addColorStop(0, '#2c3e50');
		grad.addColorStop(1, '#4ca1af');
		starTextureCtx.fillStyle = grad;
		starTextureCtx.fillRect(0, 0, width, height);
		// Panel Lines
		starTextureCtx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
		starTextureCtx.lineWidth = 5;
		starTextureCtx.strokeRect(10, 10, width - 20, height - 20);
		starTextureCtx.beginPath();
		starTextureCtx.lineWidth = 2;
		starTextureCtx.moveTo(width / 2, 0); starTextureCtx.lineTo(width / 2, height);
		starTextureCtx.stroke();
	} else if (type === 'simple') {
		starTextureCtx.fillStyle = '#111111';
		starTextureCtx.fillRect(0, 0, width, height);
	} else if (type === 'clouds') {
		// Dark Blue Night Sky
		starTextureCtx.fillStyle = '#050510';
		starTextureCtx.fillRect(0, 0, width, height);

		// Draw Clouds (Noise)
		for (let i = 0; i < 5; i++) {
			const alpha = 0.05 + Math.sin(time * 0.2 + i) * 0.02;
			starTextureCtx.fillStyle = `rgba(20, 20, 35, ${alpha})`;
			const offset = Math.sin(time * 0.05 + i) * 50;
			starTextureCtx.beginPath();
			starTextureCtx.arc(width / 2 + (i - 2) * 150 + offset, height / 2 + Math.cos(time * 0.1) * 50, 300 + Math.sin(time * 0.2) * 50, 0, Math.PI * 2);
			starTextureCtx.fill();
		}

	} else if (type === 'milkyway') {
		// Deep Space Black
		starTextureCtx.fillStyle = '#000000';
		starTextureCtx.fillRect(0, 0, width, height);

		// Milky Way Band (Soft White/Purple Diagonal)
		const grad = starTextureCtx.createLinearGradient(0, 0, width, height);
		grad.addColorStop(0, '#000000');
		grad.addColorStop(0.4, 'rgba(20, 10, 40, 0.4)');
		grad.addColorStop(0.5, 'rgba(50, 40, 80, 0.6)'); // Core
		grad.addColorStop(0.6, 'rgba(20, 10, 40, 0.4)');
		grad.addColorStop(1, '#000000');
		starTextureCtx.fillStyle = grad;
		starTextureCtx.fillRect(0, 0, width, height);

	} else if (type === 'aurora') {
		starTextureCtx.fillStyle = '#000510'; // Dark Green/Blue Black
		starTextureCtx.fillRect(0, 0, width, height);

		// Draw Wavy Aurora Lines
		starTextureCtx.globalCompositeOperation = 'screen';
		for (let i = 0; i < 3; i++) {
			starTextureCtx.beginPath();
			starTextureCtx.moveTo(0, height / 2);
			for (let x = 0; x <= width; x += 20) {
				// Sine wave + Time offset
				const y = height / 2 + Math.sin(x * 0.01 + time * 0.5 + i) * 100 + Math.cos(x * 0.02 - time * 0.2) * 50;
				starTextureCtx.lineTo(x, y);
			}
			starTextureCtx.lineTo(width, height);
			starTextureCtx.lineTo(0, height);
			starTextureCtx.closePath();

			const opacity = 0.2 + Math.sin(time * 0.5 + i) * 0.1;
			const color = i === 0 ? `rgba(0, 255, 100, ${opacity})` : (i === 1 ? `rgba(0, 200, 255, ${opacity})` : `rgba(150, 0, 255, ${opacity})`);
			starTextureCtx.fillStyle = color;
			starTextureCtx.shadowBlur = 50;
			starTextureCtx.shadowColor = color;
			starTextureCtx.fill();
		}
		starTextureCtx.globalCompositeOperation = 'source-over';
		starTextureCtx.shadowBlur = 0;

	} else {
		// Default / Digital / Grid
		const gradient = starTextureCtx.createRadialGradient(width / 2, height / 2, width / 4, width / 2, height / 2, width);
		gradient.addColorStop(0, '#0a0a1a'); // Deep Blue center
		gradient.addColorStop(1, '#000000'); // Black edges
		starTextureCtx.fillStyle = gradient;
		starTextureCtx.fillRect(0, 0, width, height);
	}

	// --- 2. Grid (Digital/Grid Only) ---
	if (type === 'digital' || type === 'grid') {
		starTextureCtx.strokeStyle = type === 'grid' ? 'rgba(0, 255, 200, 0.1)' : 'rgba(100, 200, 255, 0.03)';
		starTextureCtx.lineWidth = type === 'grid' ? 2 : 1;
		const gridSize = 128;
		starTextureCtx.beginPath();
		for (let i = 0; i <= width; i += gridSize) {
			starTextureCtx.moveTo(i, 0); starTextureCtx.lineTo(i, height);
			starTextureCtx.moveTo(0, i); starTextureCtx.lineTo(width, i);
		}
		starTextureCtx.stroke();
	}

	// --- 3. Particles ---
	// 파티클 비활성화 시 렌더링하지 않음
	if (!particleEnabled) {
		// 파티클 비활성화 - 아무것도 렌더링하지 않음
	} else {
		// 새로운 천정 소재들은 파티클 없음
		const hasNoParticles = type === 'simple' ||
			// 완전 투명은 파티클 보임 (천정 재질만 투명)
			type.includes('gypsum_tex') || type.includes('mytex') || type.includes('myton') ||
			type.includes('gypsum_board') || type.includes('smc') || type.includes('aluminum') || type.includes('steel') ||
			type.includes('wood') || type.includes('paint') || type.includes('pvc_film') ||
			type.includes('dome') || type.includes('fabric') || type.includes('mineral_fiber') || type.includes('metal_tile') ||
			type.startsWith('transparent_glass_'); // 색 유리 종류 - 파티클 없음

		if (hasNoParticles) {
			// 파티클 없는 모드 (simple만 최소한의 별 표시)
			if (type === 'simple') {
				starTextureCtx.fillStyle = '#555';
				for (let i = 0; i < 150; i++) { // 50 * 3 = 150 (3배, 30배에서 1/10로 줄임)
					const p = starParticles[i];
					if (p) {
						starTextureCtx.beginPath();
						starTextureCtx.arc(p.x, p.y, p.baseSize * (1 / 8), 0, Math.PI * 2); // 크기 1/8
						starTextureCtx.fill();
					}
				}
			}
			// 다른 새로운 천정 소재들은 파티클 없음 (배경만 표시)
		} else {
			const strobeIndex = Math.floor(Math.random() * starParticles.length);

			starParticles.forEach((particle, index) => {
				// 사용자 요청: 밝은 빛(White) 말고 진한 컬러(Deep Color) 강조!
				// 실내 천정: 크기를 1/8로 줄임
				let currentSize = particle.baseSize * 3.0 * 2.0 * (1 / 8); // 기본 크기의 2배 * 1/8 = 1/4

				// Pulse (Light Only) - 반짝이는 대상이 계속 바뀜 (Random Shift)
				// 사용자 요청: 반짝임과 일반 파티클 크기를 동일하게 유지
				// 1. 느린 파동(Mask): 시간이 지나면서 반짝이는 그룹이 바뀜 (0.5 속도)
				const maskWave = Math.sin(time * 0.5 + particle.phase * 7.0);

				// 2. 마스크가 0.9 이상일 때만(상위 5%~10%) 진짜 반짝임(Pulse) 활성화
				const isTwinklingNow = maskWave > 0.9;

				// 3. 반짝일 때는 매우 빠르게(Speed) 깜빡임 (명도만 변경, 크기는 동일)
				const pulse = isTwinklingNow ? Math.sin(time * particle.speed + particle.phase) : 0;
				// 크기는 변하지 않음 (반짝임과 일반 파티클 크기 동일)

				// 명도(L)를 60% 근처로 유지하여 색상(Hue)을 가장 진하게 표현 (50%~70%)
				// 100%에 가까우면 흰색이 됨
				// 반짝일 때만 명도가 변함
				let currentLight = 60 + pulse * 10;

				// Prevent negative radius (정원과 실내 동일한 최소값)
				currentSize = Math.max(0.2, currentSize);

				// Strobe (Digital Only)
				if ((type === 'digital' || type === 'grid') && index === strobeIndex) {
					currentSize *= 2.0;
					currentLight = 95; // Strobe는 아주 밝게
				}

				// 파티클 색상: Opacity 1.0 유지
				starTextureCtx.fillStyle = `hsla(${particle.hue}, ${particle.sat}%, ${currentLight}%, 1.0)`;

				starTextureCtx.beginPath();

				if (particle.shape === 'sparkle') {
					// 십자 모양 (✨ Sparkle) 그리기
					// 중심에서 4방향으로 뾰족하게
					const r = currentSize * 2.5; // Sparkle은 좀 더 크게
					const cx = particle.x;
					const cy = particle.y;

					starTextureCtx.moveTo(cx, cy - r);
					starTextureCtx.quadraticCurveTo(cx + r * 0.1, cy - r * 0.1, cx + r, cy);
					starTextureCtx.quadraticCurveTo(cx + r * 0.1, cy + r * 0.1, cx, cy + r);
					starTextureCtx.quadraticCurveTo(cx - r * 0.1, cy + r * 0.1, cx - r, cy);
					starTextureCtx.quadraticCurveTo(cx - r * 0.1, cy - r * 0.1, cx, cy - r);
					starTextureCtx.closePath();
				} else {
					// 기본 원형
					starTextureCtx.arc(particle.x, particle.y, currentSize, 0, Math.PI * 2);
				}
				starTextureCtx.fill();

				// Glow (모든 파티클에 강력한 글로우)
				if (type !== 'clouds') {
					starTextureCtx.shadowBlur = 8; // 글로우 2배
					// 글로우는 본체보다 조금 더 밝게 (Lightness + 20%)
					starTextureCtx.shadowColor = `hsl(${particle.hue}, 100%, ${Math.min(100, currentLight + 20)}%)`;
					starTextureCtx.fill();
					starTextureCtx.shadowBlur = 0;
				}
			});
		}
	}

	if (starTexture) {
		starTexture.needsUpdate = true;
	}
}

const floorMaterial = new THREE.MeshBasicMaterial({ map: createGridTexture() });
const ceilingMaterial = new THREE.MeshBasicMaterial({
	map: createStarTexture(),
	transparent: true, // Enable transparency for the 'transparent' ceiling type
	side: THREE.FrontSide
});
// 전역으로 노출하여 settings.js에서 접근 가능하도록
window.ceilingMaterial = ceilingMaterial;

// ceilingMaterial 초기화 후 초기 재질 속성 설정
(function () {
	const type = state.ceilingType || 'digital';
	if (type === 'transparent_full') {
		// 완전 투명 - 배경만 투명, 파티클은 보임
		ceilingMaterial.visible = true;
		ceilingMaterial.opacity = 1.0; // 파티클을 보이기 위해 재질은 보이게
	} else if (type.startsWith('transparent_glass_')) {
		ceilingMaterial.visible = true;
		if (type.includes('frosted')) {
			ceilingMaterial.opacity = 0.4;
		} else if (type.includes('amber')) {
			ceilingMaterial.opacity = 0.35;
		} else if (type.includes('metallic') || type.includes('mirror') || type.includes('reflective') ||
			type.includes('bronze') || type.includes('titan') || type.includes('iris') ||
			type.includes('smoke') || type.includes('gradient_blue')) {
			ceilingMaterial.opacity = 0.25;
		} else if (type.includes('chrome')) {
			ceilingMaterial.opacity = 0.2;
		} else if (type.includes('clear')) {
			ceilingMaterial.opacity = 0.15;
		} else {
			ceilingMaterial.opacity = 0.3; // 기본 색 유리
		}
	} else {
		ceilingMaterial.visible = true;
		ceilingMaterial.opacity = 1.0;
	}
	ceilingMaterial.needsUpdate = true;
})();

function updateSky() {
	const type = state.skyType || 'sky_00_midnight';
	console.log("Updating Sky to:", type);

	const matData = window.skyMaterials ? window.skyMaterials[type] : null;
	if (matData && matData.stops) {
		const canvas = document.createElement('canvas');
		canvas.width = 512; canvas.height = 512;
		const ctx = canvas.getContext('2d');

		// Vertical Gradient
		const grad = ctx.createLinearGradient(0, 0, 0, 512);
		const stops = matData.stops;
		stops.forEach((s, i) => grad.addColorStop(i / (stops.length - 1), s));

		ctx.fillStyle = grad;
		ctx.fillRect(0, 0, 512, 512);

		const tex = new THREE.CanvasTexture(canvas);
		tex.colorSpace = THREE.SRGBColorSpace;

		scene.background = tex;
		// Optional: Update Fog for smoother blend with horizon (bottom color)
		if (stops.length > 0) {
			const horizonColor = new THREE.Color(stops[stops.length - 1]);
			// If fog exists, update it. Note: FogExp2 uses density, Fog uses near/far.
			// Current fog is FogExp2(0x121212, 0.03)
			// Let's adjust fog color but keep density low or 0 if sky is bright?
			// For now, just match color.
			scene.fog.color.copy(horizonColor);
		}
	} else {
		// Fallback
		scene.background = new THREE.Color(0x121212);
		scene.fog.color.setHex(0x121212);
	}
}
// Initial Sky Update
setTimeout(updateSky, 100);


// 실제 재질 느낌의 텍스처 생성 함수들
const _texLoader = new THREE.TextureLoader();
const _texCache = {};

// createMaterialTexture removed - sourced from settings.js

// 네온 텍스처 생성 함수들
function createNeonTexture(color, pattern = 'solid') {
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 512;
	const ctx = canvas.getContext('2d');

	// 어두운 배경
	ctx.fillStyle = '#0a0a0a';
	ctx.fillRect(0, 0, 512, 512);

	if (pattern === 'solid') {
		// 단색 네온 효과
		const gradient = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
		gradient.addColorStop(0, color);
		gradient.addColorStop(0.3, color + '80');
		gradient.addColorStop(0.6, color + '40');
		gradient.addColorStop(1, '#0a0a0a');
		ctx.fillStyle = gradient;
		ctx.fillRect(0, 0, 512, 512);
	} else if (pattern === 'grid') {
		// 그리드 패턴
		ctx.strokeStyle = color;
		ctx.lineWidth = 2;
		ctx.shadowBlur = 10;
		ctx.shadowColor = color;

		// 수직선
		for (let i = 0; i <= 512; i += 32) {
			ctx.beginPath();
			ctx.moveTo(i, 0);
			ctx.lineTo(i, 512);
			ctx.stroke();
		}
		// 수평선
		for (let i = 0; i <= 512; i += 32) {
			ctx.beginPath();
			ctx.moveTo(0, i);
			ctx.lineTo(512, i);
			ctx.stroke();
		}
	} else if (pattern === 'circuit') {
		// 회로판 패턴
		ctx.strokeStyle = color;
		ctx.lineWidth = 3;
		ctx.shadowBlur = 15;
		ctx.shadowColor = color;

		// 회로선 그리기
		for (let i = 0; i < 8; i++) {
			const x = (i + 1) * 64;
			ctx.beginPath();
			ctx.moveTo(x, 0);
			ctx.lineTo(x, 512);
			ctx.stroke();

			// 연결점
			for (let j = 0; j < 8; j++) {
				const y = (j + 1) * 64;
				ctx.beginPath();
				ctx.arc(x, y, 4, 0, Math.PI * 2);
				ctx.fillStyle = color;
				ctx.fill();
			}
		}
	} else if (pattern === 'holographic') {
		// 홀로그래픽 효과
		for (let i = 0; i < 512; i += 2) {
			const hue = (i / 512) * 360;
			const sat = 80 + (i % 20);
			ctx.fillStyle = `hsl(${hue}, ${sat}%, 50%)`;
			ctx.fillRect(0, i, 512, 2);
		}
	}

	const tex = new THREE.CanvasTexture(canvas);
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(4, 4);
	return tex;
}

// 프레임 텍스처 생성 함수
function createFrameTexture() {
	const canvas = document.createElement('canvas');
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext('2d');

	// Gold Gradient Base
	const grd = ctx.createLinearGradient(0, 0, 256, 256);
	grd.addColorStop(0, '#AA771C');
	grd.addColorStop(0.3, '#FCF6BA');
	grd.addColorStop(0.5, '#B38728');
	grd.addColorStop(0.7, '#FBF5B7');
	grd.addColorStop(1, '#BF953F');
	ctx.fillStyle = grd;
	ctx.fillRect(0, 0, 256, 256);

	// Horizontal Brush Strokes (Blurry)
	ctx.globalAlpha = 0.1;
	ctx.fillStyle = '#000000';
	for (let i = 0; i < 300; i++) {
		const y = Math.random() * 256;
		const h = Math.random() * 2 + 1;
		ctx.fillRect(0, y, 256, h);
	}

	// Perlin-ish Noise for "Cloudy/Blurry" feel
	for (let i = 0; i < 5000; i++) {
		ctx.fillStyle = Math.random() > 0.5 ? '#FFFFFF' : '#000000';
		ctx.globalAlpha = 0.03;
		ctx.beginPath();
		ctx.arc(Math.random() * 256, Math.random() * 256, Math.random() * 10 + 5, 0, Math.PI * 2);
		ctx.fill();
	}

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

// 프레임 재질 헬퍼 함수
function getFrameMaterial() {
	const frameTexture = createFrameTexture();
	frameTexture.wrapS = THREE.RepeatWrapping;
	frameTexture.wrapT = THREE.RepeatWrapping;
	frameTexture.repeat.set(1, 1); // Adjust repeat as needed for frame size

	return new THREE.MeshStandardMaterial({
		map: frameTexture,
		metalness: 0.8,
		roughness: 0.4,
	});
}

// 벽 재질 옵션들 (실제 재질 느낌의 다색 톤 텍스처)
// Premium Material Textures
// Premium Material Textures - Enhanced for Genres
// Materials sourced from settings.js
const wallMaterials = window.wallMaterials;
const floorMaterials = window.floorMaterials;
const glassMaterials = window.glassMaterials;
const createMaterialTexture = window.createMaterialTexture;

// Default Wall
let currentWallMaterial = wallMaterials.matte;
let currentGlassMaterial = glassMaterials.clear;


// 액자 재질 (황금색)
// 액자 재질 (이미지 텍스처 사용, 약간 흐리게)
const frameTexture = createMaterialTexture('gold_brushed');
const frameMaterial = new THREE.MeshStandardMaterial({
	map: frameTexture,
	color: 0xffdd44, // 틴트
	metalness: 0.8,
	roughness: 0.6, // 흐릿한 느낌 (떨림 방지)
	envMapIntensity: 0.8
});

// ... (Room Management & Building functions remain the same) ...

// --- Tour Logic ---


// --- Room Management ---
let roomGroups = [];
let wallColliders = [];
let colliderGrid = {}; // Spatial Partitioning for Optimized Collision
let roomPlacements = [];
let savedImageSpecs = null; // 원본 이미지 정보 저장
let floorMaterialCache = {};
let doors = []; // Store door objects for animation


function getFloorMaterial() {
	const type = state.floorType || 'grid';
	// Ensure we read the latest from window (settings.js)
	const mats = window.floorMaterials || floorMaterials;
	const mat = mats[type] || mats.grid;

	if (!mat) {
		return new THREE.MeshStandardMaterial({ color: 0x808080 });
	}

	// Clone to apply standard tiling
	const clonedMat = mat.clone();
	if (clonedMat.map) {
		clonedMat.map = clonedMat.map.clone();
		clonedMat.map.wrapS = THREE.RepeatWrapping;
		clonedMat.map.wrapT = THREE.RepeatWrapping;
		clonedMat.map.repeat.set(4, 4); // Standard Tiling for Wood/Concrete/Tile
		clonedMat.map.needsUpdate = true;
	}

	return clonedMat;
}

// Corridor Floor helper
// Corridor Floor helper - Merged with Room Floor
// Corridor Floor helper
function getCorridorFloorMaterial() {
	// User Request: Unify Corridor & Room Floor
	// We ignore state.corridorFloorType and ALWAYS use state.floorType
	const type = state.floorType || 'grid';

	// Ensure we read the latest from window (settings.js)
	const mats = window.floorMaterials || floorMaterials;
	const mat = mats[type] ? mats[type] : mats.grid;

	if (!mat) {
		return new THREE.MeshStandardMaterial({ color: 0x808080 });
	}

	// Clone to apply custom tiling for Corridor
	const clonedMat = mat.clone();
	if (clonedMat.map) {
		clonedMat.map = clonedMat.map.clone();
		clonedMat.map.wrapS = THREE.RepeatWrapping;
		clonedMat.map.wrapT = THREE.RepeatWrapping;

		// Corridor is smaller (7m) vs Room (16m).
		// Scale repeat down to match visual density.
		clonedMat.map.repeat.set(2, 2);
		clonedMat.map.needsUpdate = true;
	}

	return clonedMat;
}

function updateCorridorFloors() {
	if (roomGroups.length === 0) return;
	console.log('Updating corridor floors to:', state.corridorFloorType);
	roomGroups.forEach(roomGroup => {
		roomGroup.children.forEach(child => {
			if (child.userData && child.userData.type === 'corridor-floor') {
				if (child.material) child.material.dispose();
				child.material = getCorridorFloorMaterial();
				child.material.needsUpdate = true;
			}
		});
	});
}


// 재질 선택 헬퍼 함수
function getWallMaterial() {
	if (!state.wallDesignEnabled) {
		return Object.values(wallMaterials)[0].clone(); // Safe fallback
	}
	if (state.wallType && state.wallType.startsWith('glass_')) {
		const glassType = state.wallType.replace('glass_', '');
		return glassMaterials[glassType] ? glassMaterials[glassType].clone() : glassMaterials.clear.clone();
	}
	// Safe fallback if wallType is invalid
	const mat = wallMaterials[state.wallType] || Object.values(wallMaterials)[0];
	return mat.clone();
}

// Floor Materials
// Floor Materials (Updated)
// Floor Materials Expansion
// Floor Materials (Removed duplicate - now in settings.js and loaded via window.floorMaterials)

// Removed carpetMaterial (standalone) as it's now integrated above

// Update textures for floor materials (Basic procedural textures)
// Init Floor helper removed (auto-init above)
function initFloorMaterials() {
	// Already set in definition
}


// (Deleted Top-level code causing syntax error)
/*
	
roomGroups.forEach(roomGroup => {
	roomGroup.children.forEach(child => {
		if (child.userData && child.userData.type === 'floor') {
			// Dispose old material
			if (child.material) child.material.dispose();
			child.material = getFloorMaterial();
			child.material.needsUpdate = true;
		}
	
*/

function buildGallery(numRooms) {
	roomGroups.forEach(g => scene.remove(g));
	roomGroups = [];
	wallColliders = [];
	colliderGrid = {}; // Reset Grid

	const roomOffsetZ = ROOM_SIZE + CORRIDOR_LENGTH;

	for (let i = 0; i < numRooms; i++) {
		const roomGroup = new THREE.Group();
		roomGroup.position.z = i * roomOffsetZ;
		scene.add(roomGroup);
		roomGroups.push(roomGroup);

		// Floor (Extended to include corridor - Simple Solution)
		const floorDepth = (i < numRooms - 1) ? ROOM_SIZE + CORRIDOR_LENGTH : ROOM_SIZE;
		const floorCenterZ = (i < numRooms - 1) ? CORRIDOR_LENGTH / 2 : 0;
		const floor = new THREE.Mesh(sharedPlaneGeo, getFloorMaterial());
		floor.rotation.x = -Math.PI / 2;
		floor.position.z = floorCenterZ;
		floor.scale.set(ROOM_SIZE, floorDepth, 1);
		floor.userData = { type: 'floor' };
		roomGroup.add(floor);

		// Ceiling (Extended to include corridor - matches floor)
		const ceilingDepth = (i < numRooms - 1) ? ROOM_SIZE + CORRIDOR_LENGTH : ROOM_SIZE;
		const ceilingCenterZ = (i < numRooms - 1) ? CORRIDOR_LENGTH / 2 : 0;
		const ceiling = new THREE.Mesh(sharedPlaneGeo, ceilingMaterial);
		ceiling.rotation.x = Math.PI / 2;
		ceiling.position.y = ROOM_HEIGHT;
		ceiling.position.z = ceilingCenterZ;
		ceiling.scale.set(ROOM_SIZE, ceilingDepth, 1);
		roomGroup.add(ceiling);

		// Walls
		// User Request: Simplify! Restore standard walls. No "Open" transit rooms.
		createWallWithDoor(roomGroup, 0, -ROOM_SIZE / 2, 'N', i > 0, i * roomOffsetZ, i);
		createWallWithDoor(roomGroup, 0, ROOM_SIZE / 2, 'S', i < numRooms - 1, i * roomOffsetZ, i + 1);

		// East
		const wallEMaterial = getWallMaterial();
		const wallE = new THREE.Mesh(sharedPlaneGeo, wallEMaterial);
		wallE.position.set(ROOM_SIZE / 2, ROOM_HEIGHT / 2, 0);
		wallE.rotation.y = -Math.PI / 2;
		wallE.scale.set(ROOM_SIZE, ROOM_HEIGHT, 1);
		wallE.userData = { type: 'wall', dir: 'E' };
		roomGroup.add(wallE);
		const wE = { x: ROOM_SIZE / 2, z: i * roomOffsetZ, width: 0.1, depth: ROOM_SIZE };
		wallColliders.push(wE);
		if (!colliderGrid[i]) colliderGrid[i] = [];
		colliderGrid[i].push(wE);

		// West
		const wallWMaterial = getWallMaterial();
		const wallW = new THREE.Mesh(sharedPlaneGeo, wallWMaterial);
		wallW.position.set(-ROOM_SIZE / 2, ROOM_HEIGHT / 2, 0);
		wallW.rotation.y = Math.PI / 2;
		wallW.scale.set(ROOM_SIZE, ROOM_HEIGHT, 1);
		wallW.userData = { type: 'wall', dir: 'W' };
		roomGroup.add(wallW);
		const wW = { x: -ROOM_SIZE / 2, z: i * roomOffsetZ, width: 0.1, depth: ROOM_SIZE };
		wallColliders.push(wW);
		if (!colliderGrid[i]) colliderGrid[i] = [];
		colliderGrid[i].push(wW);

		if (i < numRooms - 1) {
			buildCorridor(roomGroup, ROOM_SIZE / 2, i * roomOffsetZ, i);
			// Room number removed as per request
		}



		// Add Room Lights (Center Warm Light)
		// Condition: Always add lights (User Request: Fix dark empty rooms)
		createRoomLights(roomGroup, 0, 0);

		// Lobby Interior
		if (i === 0) {
			createLobbyInterior(roomGroup);
		}
	}
}

function createRoomLights(group, x, z) {
	// Central Warm PointLight
	const light = new THREE.PointLight(0xfffae6, 0.8, 12);
	light.position.set(x, ROOM_HEIGHT - 0.5, z);
	group.add(light);

	// Optional: Corner Ambient lights for "Mood" (Blue/Purple tint heavily decayed)
	const cornerLight1 = new THREE.PointLight(0x8888ff, 0.3, 8);
	cornerLight1.position.set(x - 3, 0.5, z - 3);
	group.add(cornerLight1);

	const cornerLight2 = new THREE.PointLight(0xff8888, 0.3, 8);
	cornerLight2.position.set(x + 3, 0.5, z + 3);
	group.add(cornerLight2);
}





function createLobbyInterior(group) {
	// 1. Central Art Piece (Modern Sculpture) - Moved to (-2.0, 2.0)
	const geometry = new THREE.TorusKnotGeometry(1, 0.3, 100, 16);
	const material = new THREE.MeshPhysicalMaterial({
		color: 0xaaaaaa,
		metalness: 1.0,
		roughness: 0.1,
		clearcoat: 1.0,
		clearcoatRoughness: 0.1
	});
	const sculpture = new THREE.Mesh(geometry, material);
	sculpture.position.set(+2.0, 1.5, -2.0); // User Requested Coords JJD
	sculpture.scale.set(0.68, 0.68, 0.68); // Reduced by further 20%
	sculpture.castShadow = true;

	// Add to a holder to potentially rotate
	const sculptureGroup = new THREE.Group();
	sculptureGroup.add(sculpture);
	group.add(sculptureGroup);

	// Base for sculpture
	const baseGeo = new THREE.CylinderGeometry(1.2, 1.5, 0.5, 32);
	const baseMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
	const base = new THREE.Mesh(baseGeo, baseMat);
	base.position.set(-2.0, 0.25, 2.0); // User Requested Coords
	group.add(base);

	// 2. Welcome Slogan on Wall (North)
	// Text Removed as per user request

	/* 
	const canvas = document.createElement('canvas');
	...
	group.add(sign);
	*/

	// 3. Reflective Chrome Lamps (Decor)
	createReflectiveProp(group, -3.5, 0, -3.5);
	createReflectiveProp(group, 3.5, 0, -3.5);
	createReflectiveProp(group, -3.5, 0, 3.5);
	createReflectiveProp(group, 3.5, 0, 3.5);

	// 4. Typography Art Wall (East & West Walls) - User Request
	// 서쪽 벽 (동쪽을 바라봄)
	createLobbyArtWall(group, -3.95, 0, 'E');
	// 동쪽 벽 (서쪽을 바라봄)
	createLobbyArtWall(group, 3.95, 0, 'W');
}

// 로비 아트월 생성 함수
function createLobbyArtWall(group, x, z, facingDir) {
	// 1. Art Panel Canvas
	const width = 512;
	const height = 256;
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');

	// Background (Chic Dark Grey)
	ctx.fillStyle = '#1a1a1a';
	ctx.fillRect(0, 0, width, height);

	// Border Line
	ctx.strokeStyle = '#333';
	ctx.lineWidth = 10;
	ctx.strokeRect(0, 0, width, height);

	// Text: PICTURE GARDEN
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';

	// Subtitle
	ctx.font = '22.8px Arial';
	ctx.fillStyle = '#888';
	ctx.fillText("MUSEUM OF", width / 2, height / 2 - 40);

	// Main Title
	ctx.font = 'bold 60px "Times New Roman", serif'; // Serif font for elegance
	ctx.fillStyle = '#ddd'; // Off-white
	ctx.fillText("PICTURE", width / 2, height / 2 + 10);
	ctx.fillText("ART", width / 2, height / 2 + 70);

	const texture = new THREE.CanvasTexture(canvas);
	const panelGeo = new THREE.PlaneGeometry(4, 2); // 4m x 2m Panel
	const panelMat = new THREE.MeshStandardMaterial({
		map: texture,
		roughness: 0.8,
		metalness: 0.1
	});

	const panel = new THREE.Mesh(panelGeo, panelMat);

	// Position & Rotation
	// Wall X is +/- 4. Panel should be slightly inward.
	panel.position.set(x, 2.0, z); // Center Height 2.0m

	if (facingDir === 'E') {
		panel.rotation.y = Math.PI / 2;
	} else {
		panel.rotation.y = -Math.PI / 2;
	}

	group.add(panel);

	// 2. Spotlight (Above the panel)
	const spotLight = new THREE.SpotLight(0xffaa55, 2.0); // Warm Light
	// Light Position: Slightly in front of the wall, high up
	const lightX = facingDir === 'E' ? x - 1.5 : x + 1.5;
	spotLight.position.set(lightX, 2.8, z);

	// Target: Center of panel
	spotLight.target = panel;
	spotLight.angle = Math.PI / 6;
	spotLight.penumbra = 0.5;
	spotLight.decay = 2;
	spotLight.distance = 10;
	spotLight.castShadow = true;

	group.add(spotLight);
	// group.add(spotLight.target); // Target needs to be in scene/group too (added automatically by three.js mostly but safe to add)
}

// 관람실 소품 - 반사형 램프 (Chrome Lamp)
function createReflectiveProp(group, x, y, z) {
	// Base/Stand
	const standGeo = new THREE.CylinderGeometry(0.05, 0.1, 1.0, 16);
	const standMat = new THREE.MeshStandardMaterial({
		color: 0x111111,
		metalness: 0.8,
		roughness: 0.2
	});
	const stand = new THREE.Mesh(standGeo, standMat);
	stand.position.set(x, y + 0.5, z);
	stand.castShadow = true;
	group.add(stand);

	// Reflective Head (Chrome Sphere)
	const headGeo = new THREE.SphereGeometry(0.4, 32, 32);
	const headMat = new THREE.MeshPhysicalMaterial({
		color: 0xffffff,
		metalness: 1.0,
		roughness: 0.0, // Perfect mirror
		clearcoat: 1.0,
		clearcoatRoughness: 0.0,
		envMapIntensity: 1.0 // Needs env map to look good, but will verify scene env
	});
	const head = new THREE.Mesh(headGeo, headMat);
	head.position.set(x, y + 1.2, z); // Top of stand
	head.castShadow = true;
	group.add(head);

	// Lamp Light (PointLight)
	const light = new THREE.PointLight(0xffffff, 0.4, 6);
	light.position.set(x, y + 1.8, z); // Slightly above the chrome head
	group.add(light);
}

// 방 번호 표시 함수 - 네온 박스 스타일 (3D)
function addRoomNumber(roomGroup, roomNumber, x, z, dir) {
	// Canvas로 텍스트 생성 (3D 효과)
	const canvas = document.createElement('canvas');
	const context = canvas.getContext('2d');
	canvas.width = 512;
	canvas.height = 256;

	// 네온 배경색 (텍스처 내부)
	const neonColorStr = '#00FFFF'; // Cyan Neon
	context.fillStyle = neonColorStr;
	context.fillRect(0, 0, canvas.width, canvas.height); // Full fill

	// 텍스트 설정
	const fontSize = 100;
	context.font = `bold ${fontSize}px Arial`;
	context.textAlign = 'center';
	context.textBaseline = 'middle';
	const cx = canvas.width / 2;
	const cy = canvas.height / 2;
	const text = `ROOM ${roomNumber}`;

	// 1. Shadow (3D Depth) - Solid Black
	context.fillStyle = '#000000';
	context.fillText(text, cx + 5, cy + 5);

	// 2. Darker Edge (Bevel)
	context.fillStyle = '#004444'; // Darker Teal for bevel
	context.fillText(text, cx + 2, cy + 2);

	// 3. Main Text (Bright)
	context.fillStyle = '#0000AA'; // Deep Blue for contrast on Cyan
	context.fillText(text, cx, cy);

	// 텍스처 생성
	const texture = new THREE.CanvasTexture(canvas);
	// texture.anisotropy = 16;
	texture.needsUpdate = true;

	// Materials
	const neonMat = new THREE.MeshPhysicalMaterial({
		color: 0x00FFFF,
		emissive: 0x00AAAA, // Glowing
		emissiveIntensity: 0.8,
		metalness: 0.1,
		roughness: 0.1,
	});

	const topMat = new THREE.MeshPhysicalMaterial({
		map: texture,
		color: 0xffffff,
		emissive: 0x004444, // Slight glow on top
		emissiveIntensity: 0.5,
		metalness: 0.0,
		roughness: 0.2
	});

	// Box Geometry (1.5 x 0.1 x 0.8)
	// Materials: Right, Left, Top, Bottom, Front, Back. 
	// Make sure Top (Index 2 in standard, or check documentation... Usually +x, -x, +y, -y, +z, -z)
	// Index 2 is +Y (Top).
	const materials = [
		neonMat, // Right
		neonMat, // Left
		topMat,  // Top (+Y) - Text here
		neonMat, // Bottom
		neonMat, // Front
		neonMat  // Back
	];

	const geometry = new THREE.BoxGeometry(1.5, 0.1, 0.75);
	const mesh = new THREE.Mesh(geometry, materials);

	// 바닥에 약간 솟아오르게 배치
	mesh.position.set(x, 0.05, z); // Center at y=0.05 (Bottom at 0)

	// 회전: PlaneLogic was -PI/2 X. Box Top is Natural +Y.
	// We just need Y rotation for direction.
	// Canvas Text is drawn upright.
	// On Box Top, Text 'Up' is Usually -Z.

	// If dir === 'S', we rotate 180 (PI).
	if (dir === 'S') {
		mesh.rotation.y = Math.PI;
	}

	roomGroup.add(mesh);
}

function createWallWithDoor(group, x, z, dir, hasDoor, globalZOffset, roomNumber) {
	if (!hasDoor) {
		const wallMaterial = getWallMaterial();
		const wall = new THREE.Mesh(sharedPlaneGeo, wallMaterial);
		wall.position.set(x, ROOM_HEIGHT / 2, z);
		if (dir === 'S') wall.rotation.y = Math.PI;
		wall.scale.set(ROOM_SIZE, ROOM_HEIGHT, 1);
		wall.userData = { type: 'wall', dir: dir };
		group.add(wall);
		const w = { x: x, z: globalZOffset + z, width: ROOM_SIZE, depth: 0.1 };
		wallColliders.push(w);
		if (!colliderGrid[roomNumber]) colliderGrid[roomNumber] = [];
		colliderGrid[roomNumber].push(w);
	} else {
		// "따내는 방법" (Shape with Hole) - Solves texture stitching issues
		const width = ROOM_SIZE;    // 16
		const height = ROOM_HEIGHT; // 3.5
		const doorW = CORRIDOR_WIDTH; // 4
		const doorH = 2.5;

		// 1. Draw Wall Shape (Full Rect)
		const wallShape = new THREE.Shape();
		// Centered X, Bottom Y=0
		wallShape.moveTo(-width / 2, 0);
		wallShape.lineTo(width / 2, 0);
		wallShape.lineTo(width / 2, height);
		wallShape.lineTo(-width / 2, height);
		wallShape.lineTo(-width / 2, 0);

		// 2. Draw Door Hole
		const holePath = new THREE.Path();
		// Door at bottom center
		holePath.moveTo(-doorW / 2, 0);
		holePath.lineTo(-doorW / 2, doorH);
		holePath.lineTo(doorW / 2, doorH);
		holePath.lineTo(doorW / 2, 0);
		// holePath.lineTo(-doorW / 2, 0); // Open loop? THREE.Path handles holes usually as loops.
		// It's safer to close it explicitly or use absarc if needed, but linear is fine.
		holePath.autoClose = true;

		wallShape.holes.push(holePath);

		// 3. Create Geometry (Simple 2D Shape)
		const geometry = new THREE.ShapeGeometry(wallShape);

		// 4. Normalize UVs (Crucial for correct texture mapping)
		const posAttribute = geometry.attributes.position;
		const uvAttribute = geometry.attributes.uv;
		for (let i = 0; i < posAttribute.count; i++) {
			const px = posAttribute.getX(i);
			const py = posAttribute.getY(i);
			const u = (px + width / 2) / width;
			const v = py / height;
			uvAttribute.setXY(i, u, v);
		}
		geometry.attributes.uv.needsUpdate = true;
		geometry.computeVertexNormals();

		// 5. Material & Mesh
		const wallMaterial = getWallMaterial();
		// Set DoubleSide to fix pink backface issue (simple solution!)
		const doubleSidedMat = wallMaterial.clone();
		doubleSidedMat.side = THREE.DoubleSide;

		const wall = new THREE.Mesh(geometry, doubleSidedMat);

		// ShapeGeometry is at Y=0 (bottom)
		wall.position.set(x, 0, z);

		if (dir === 'S') {
			wall.rotation.y = Math.PI;
		}

		wall.userData = { type: 'wall', dir: dir };
		group.add(wall);

		// 6. Colliders (Invisible logic)
		const leftW = (width - doorW) / 2;
		const rightW = leftW;
		// Left collider
		let cX1 = x - doorW / 2 - leftW / 2;
		if (dir === 'S') cX1 = x + doorW / 2 + leftW / 2; // Approximate mirroring logic
		// Actually simpler: Colliders are defined in global space.
		// If Wall is N, Left part is at x - ...
		// If Wall is S, Left part (from camera view) is x + ...
		// Let's keep logic simple: Two side colliders.
		const w1 = { x: x - (doorW / 2 + leftW / 2), z: globalZOffset + z, width: leftW, depth: 0.1 };
		const w2 = { x: x + (doorW / 2 + leftW / 2), z: globalZOffset + z, width: leftW, depth: 0.1 };

		wallColliders.push(w1);
		wallColliders.push(w2);
		if (!colliderGrid[roomNumber]) colliderGrid[roomNumber] = [];
		colliderGrid[roomNumber].push(w1);
		colliderGrid[roomNumber].push(w2);

		// 7. Door Sign
		const myIndex = Math.round(globalZOffset / (ROOM_SIZE + CORRIDOR_LENGTH));
		const targetIndex = dir === 'S' ? myIndex + 1 : myIndex - 1;
		if (targetIndex >= 0) {
			const label = targetIndex === 0 ? "LOBBY" : `GALLERY ${targetIndex}`;
			const signZ = dir === 'N' ? z + 0.05 : z - 0.05;
			createDoorSign(group, x, 2.74, signZ, label, dir);
		}
	}
}

function createDoorSign(group, x, y, z, text, dir) {
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 128;
	const ctx = canvas.getContext('2d');

	// Transparent background (no fill)
	ctx.clearRect(0, 0, 512, 128);

	// Neon cyan text with strong glow
	ctx.shadowColor = '#00ffff';
	ctx.shadowBlur = 25;
	ctx.fillStyle = '#00ffff';
	ctx.font = 'bold 52px "Outfit", sans-serif';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(text, 256, 64);

	// Second pass for brighter center
	ctx.shadowBlur = 10;
	ctx.fillStyle = '#ffffff';
	ctx.fillText(text, 256, 64);

	const tex = new THREE.CanvasTexture(canvas);
	const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
	// 20% smaller: 1.4 * 0.8 = 1.12, 0.35 * 0.8 = 0.28
	const geo = new THREE.PlaneGeometry(1.12, 0.28);
	const mesh = new THREE.Mesh(geo, mat);

	mesh.position.set(x, y, z);
	if (dir === 'S') mesh.rotation.y = Math.PI;
	mesh.userData = { type: 'door-sign' }; // Tag for animation

	group.add(mesh);
}

function buildCorridor(group, startZ, globalZOffset, roomIndex) {
	// Use original corridor length (floor/ceiling already unified)
	const len = CORRIDOR_LENGTH;
	const centerZ = startZ + CORRIDOR_LENGTH / 2;

	// Floor removed - now part of room floor (unified mesh)
	// (Corridor floor is integrated into room floor in buildGallery)

	// Ceiling removed - now part of room ceiling (unified mesh)
	// (Corridor ceiling is integrated into room ceiling in buildGallery)

	// Walls
	const corridorMaterial = getWallMaterial();
	const wallL = new THREE.Mesh(sharedPlaneGeo, corridorMaterial.clone());
	wallL.rotation.y = Math.PI / 2;
	wallL.position.set(-CORRIDOR_WIDTH / 2, ROOM_HEIGHT / 2, centerZ);
	wallL.scale.set(len, ROOM_HEIGHT, 1);
	wallL.userData = { type: 'wall', dir: 'corridor', side: 'L' };
	wallL.receiveShadow = true;
	group.add(wallL);

	const wallR = new THREE.Mesh(sharedPlaneGeo, corridorMaterial.clone());
	wallR.rotation.y = -Math.PI / 2;
	wallR.position.set(CORRIDOR_WIDTH / 2, ROOM_HEIGHT / 2, centerZ);
	wallR.scale.set(len, ROOM_HEIGHT, 1);
	wallR.userData = { type: 'wall', dir: 'corridor', side: 'R' };
	wallR.receiveShadow = true;
	group.add(wallR);

	// Add Sliding Door
	// Add Sliding Door
	createSlidingDoor(group, centerZ);

	// Colliders
	const c1 = { x: -CORRIDOR_WIDTH / 2, z: globalZOffset + centerZ, width: 0.1, depth: len };
	const c2 = { x: CORRIDOR_WIDTH / 2, z: globalZOffset + centerZ, width: 0.1, depth: len };
	wallColliders.push(c1);
	wallColliders.push(c2);

	if (roomIndex !== undefined) {
		if (!colliderGrid[roomIndex]) colliderGrid[roomIndex] = [];
		colliderGrid[roomIndex].push(c1);
		colliderGrid[roomIndex].push(c2);
	}

	// === Neon Strip Lights (on both sides) ===
	const neonGeo = new THREE.BoxGeometry(0.05, 0.05, len * 0.8);
	const neonMatCyan = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.9 });
	const neonMatMagenta = new THREE.MeshBasicMaterial({ color: 0xff00ff, transparent: true, opacity: 0.7 });

	const neonL = new THREE.Mesh(neonGeo, neonMatCyan);
	neonL.position.set(-CORRIDOR_WIDTH / 2 + 0.1, ROOM_HEIGHT - 0.1, centerZ);
	group.add(neonL);

	const neonR = new THREE.Mesh(neonGeo, neonMatMagenta);
	neonR.position.set(CORRIDOR_WIDTH / 2 - 0.1, ROOM_HEIGHT - 0.1, centerZ);
	group.add(neonR);

	// === Main Candlelight Warm Light ===
	const mainLight = new THREE.PointLight(0xffaa55, 1.2, 10); // Candlelight orange
	mainLight.position.set(0, ROOM_HEIGHT - 0.3, centerZ);
	mainLight.castShadow = true;
	mainLight.shadow.mapSize.width = 512;
	mainLight.shadow.mapSize.height = 512;
	mainLight.shadow.radius = 4;
	group.add(mainLight);

	// === Accent Neon Point Lights for color splash ===
	const neonLightL = new THREE.PointLight(0x00ffff, 0.4, 5);
	neonLightL.position.set(-CORRIDOR_WIDTH / 2 + 0.2, ROOM_HEIGHT - 0.5, centerZ);
	group.add(neonLightL);

	const neonLightR = new THREE.PointLight(0xff00ff, 0.3, 5);
	neonLightR.position.set(CORRIDOR_WIDTH / 2 - 0.2, ROOM_HEIGHT - 0.5, centerZ);
	group.add(neonLightR);


	// === Floor Edge Shadow Accents (decorative dark strips) ===
	const shadowStripGeo = new THREE.PlaneGeometry(0.15, len);
	const shadowStripMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 });

	const shadowL = new THREE.Mesh(shadowStripGeo, shadowStripMat);
	shadowL.rotation.x = -Math.PI / 2;
	shadowL.position.set(-CORRIDOR_WIDTH / 2 + 0.1, 0.01, centerZ);
	group.add(shadowL);

	const shadowR = new THREE.Mesh(shadowStripGeo, shadowStripMat);
	shadowR.rotation.x = -Math.PI / 2;
	shadowR.position.set(CORRIDOR_WIDTH / 2 - 0.1, 0.01, centerZ);
	group.add(shadowR);
}

function createOptimizedTexture(img) {
	const MAX_SIZE = 1024;
	let width = img.width;
	let height = img.height;

	if (width > MAX_SIZE || height > MAX_SIZE) {
		const ratio = Math.min(MAX_SIZE / width, MAX_SIZE / height);
		width = Math.floor(width * ratio);
		height = Math.floor(height * ratio);
	}

	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	ctx.drawImage(img, 0, 0, width, height);

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.minFilter = THREE.LinearFilter;
	texture.generateMipmaps = false;
	return texture;
}

// --- Input Handling ---
// const uiContainer = document.getElementById('ui-container'); // Removed from HTML
const folderInput = document.getElementById('folder-input');
const loadingOverlay = document.getElementById('loading-overlay');

if (folderInput) {
	folderInput.addEventListener('change', handleFileSelect);
	console.log('Folder input event listener registered');
} else {
	console.error('folder-input element not found!');
}

// label 클릭도 확인
const fileUploadLabel = document.querySelector('.custom-file-upload');
if (fileUploadLabel) {
	fileUploadLabel.addEventListener('click', (e) => {
		console.log('File upload label clicked');
		if (folderInput) {
			console.log('Triggering folder input click');
		}
	});
}

function resetGallery() {
	// 투어 중지
	stopTour();

	// 상태 초기화 - 초기 자세로 설정 (북쪽 방향)
	state.position.copy(INITIAL_POSITION);
	state.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');
	state.moveLeft = false;
	state.moveRight = false;
	state.rotateLeft = false;
	state.rotateRight = false;
	state.rotateUp = false;
	state.rotateDown = false;
	state.moveForward = false;
	state.moveBackward = false;
	state.isCtrlPressed = false;
	state.isAutoMoving = false;
	state.autoMoveQueue = [];
	state.currentAutoTarget = null;
	state.isTourActive = false;

	// New State Resets
	state.activeTourMode = null;
	state.isGalleryReady = false;
	state.isIntroActive = false; // Reset Intro Flag

	// UI 초기화
	updateTourUI();
	state.tourWaitTime = 0;
	state.currentRoomIndex = 0;
	state.isGalleryReady = false; // Reset Ready State

	// 카메라 초기화 - 초기 자세로 설정 (북쪽 방향)
	camera.position.copy(INITIAL_POSITION);
	camera.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');

	// 씬에서 모든 룸 그룹 제거
	roomGroups.forEach(g => scene.remove(g));
	roomGroups = [];
	wallColliders = [];
	roomPlacements = [];
	doors = []; // Clear Doors


	// UI 초기화
	// UI 초기화
	const settingsPanel = document.getElementById('settings-panel');
	if (settingsPanel) settingsPanel.classList.add('hidden');
	// Keep tourMenuPanel logic if we want to hide it on reset?
	const tourMenuPanel = document.getElementById('tour-menu-panel');
	// If it's a reset, maybe we want to hide tour menu until re-init?
	// But initializeEmptyGallery calls resetGallery.
	if (tourMenuPanel) tourMenuPanel.classList.add('hidden');

	// Tour button (in menu) reset
	const tBtnAuto = document.getElementById('tbtn-auto');
	if (tBtnAuto) tBtnAuto.classList.remove('active-mode');

	const btnFolder = document.getElementById('tbtn-folder');
	if (btnFolder) btnFolder.classList.remove('active-mode');

	// Room Nav removed
}

// 기본 방 개수 (빈 갤러리 초기화용)
// 기본 방 개수 (빈 갤러리 초기화용) - User requested 100 rooms always
const DEFAULT_NUM_ROOMS = 100;

// 빈 갤러리 초기화 함수 (폴더 선택 없이 실행)
function initializeEmptyGallery() {
	// 초기 상태 설정
	state.position.copy(INITIAL_POSITION);
	state.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');
	camera.position.copy(INITIAL_POSITION);
	camera.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');

	// 빈 roomPlacements 초기화 (0번 방은 빈 방)
	roomPlacements = [];
	roomPlacements[0] = [];
	for (let i = 1; i < DEFAULT_NUM_ROOMS; i++) {
		roomPlacements[i] = [];
	}

	// 빈 갤러리 생성
	buildGallery(DEFAULT_NUM_ROOMS);
	createRoomNavigation(DEFAULT_NUM_ROOMS);

	// UI 컨테이너 숨기기 (폴더 선택 모달 숨김)
	// uiContainer removed from HTML

	// Bottom bar Logic removed
	const tourMenuPanel = document.getElementById('tour-menu-panel');
	if (tourMenuPanel) tourMenuPanel.classList.remove('hidden');
}

function handleFileSelect(event) {
	console.log('handleFileSelect called', event.target.files);

	if (!event.target.files || event.target.files.length === 0) {
		console.warn('No files selected');
		return;
	}

	const files = Array.from(event.target.files).filter(file =>
		file.type.startsWith('image/') && !file.name.startsWith('.')
	);

	console.log('Filtered files:', files.length, 'out of', event.target.files.length);

	if (files.length === 0) {
		alert('이미지 파일이 없습니다. 폴더에 이미지 파일(jpg, png, gif 등)이 있는지 확인해주세요.');
		return;
	}

	// 전체 초기화
	// 전체 초기화는 processGallery 내부에서 수행 (로딩 중 화면 유지 위해)
	// resetGallery(); // Moved to processGallery

	// if (uiContainer) uiContainer.classList.add('hidden'); // Removed
	if (loadingOverlay) loadingOverlay.classList.remove('hidden');

	processGallery(files);
}

async function processGallery(files) {
	const loadingText = document.getElementById('loading-text');
	const loadingOverlay = document.getElementById('loading-overlay');

	// Set Loading State
	document.body.style.cursor = 'wait';
	state.isProcessing = true;

	try {
		loadingText.textContent = "진행 중...";
		const specs = await analyzeImages(files); // Removed loadingText arg
		if (specs.length === 0) throw new Error("No valid images");

		// 원본 정보 저장
		savedImageSpecs = specs;

		// 분석 완료 후, 렌더링 직전에 갤러리 초기화 (암전 최소화)
		// resetGallery(); // <-- This calls stopTour and resets positions. 
		// If we are in Intro Mode, we DON'T want to jerk the camera or stop the sequence.
		// However, we DO need to clear old meshes.
		// Let's call a "Soft Reset" or manually clear meshes here.

		// If we are in Intro Mode, we DON'T want to jerk the camera or stop the sequence.
		// However, we DO need to clear old meshes.
		// Let's call a "Soft Reset" or manually clear meshes here.

		if (!state.isIntroActive) {
			stopTour(); // Stop any existing tour logic
		}

		// Manually clear meshes without resetting camera IF intro is active
		if (state.isIntroActive) {
			console.log("Intro Active: Soft clearing gallery (keeping camera)...");
			// Clear roomGroups visuals only
			roomGroups.forEach(g => {
				while (g.children.length > 0) {
					const c = g.children[0];
					if (c.material) c.material.dispose();
					if (c.geometry) c.geometry.dispose();
					g.remove(c);
				}
			});
			// Re-add basics like floor/walls? buildGallery does this.
			// Actually buildGallery clears roomGroups[i] before adding.
			// So we just proceed to buildGallery.

			// Warning: buildGallery pushes to roomGroups.
			// We need to ensure basic structure exists.
			// initializeEmptyGallery does: roomPlacements=[]; buildGallery(DEFAULT);

			// Let's just update roomPlacements and visual layout
			// The existing resetGallery logic is destructive to state.

		} else {
			resetGallery();
		}

		const layout = calculateLayout(specs);
		savedLayout = layout;

		// layout.numRooms는 이미 0번 방을 포함한 총 방 개수
		if (layout.numRooms < 1) layout.numRooms = 1;
		console.log(`Gallery Layout Calculated: ${layout.numRooms} rooms.`);

		buildGallery(layout.numRooms);
		buildGallery(layout.numRooms);
		createRoomNavigation(layout.numRooms);

		const tourMenuPanel = document.getElementById('tour-menu-panel');
		if (tourMenuPanel) tourMenuPanel.classList.remove('hidden');

		loadingOverlay.classList.add('hidden');
		document.body.focus();

		await renderGallery(layout.placements);

		// 초기 자세로 설정 (북쪽 방향, 복도 방향)
		// *** CRITICAL CHANGE ***
		// If Intro is Active, DO NOT reset camera to initial position.
		// The Entry Sequence is driving the camera.
		if (!state.isIntroActive) {
			state.position.copy(INITIAL_POSITION);
			state.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');
			camera.position.copy(INITIAL_POSITION);
			camera.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');
		} else {
			console.log("Intro Active: Skipping Camera Reset in processGallery.");
		}


		// Highlight Folder Button to indicate "Ready"
		state.isGalleryReady = true;
		updateTourUI();


	} catch (error) {
		console.error(error);
		alert("오류 발생: " + error.message);
		loadingOverlay.classList.add('hidden');
		// uiContainer.classList.remove('hidden'); // Removed
	} finally {
		// Reset Loading State
		document.body.style.cursor = 'default';
		state.isProcessing = false;
	}
}

async function analyzeImages(files) {
	const specs = [];
	const BATCH_SIZE = 20;

	for (let i = 0; i < files.length; i += BATCH_SIZE) {
		const batch = files.slice(i, i + BATCH_SIZE);
		await Promise.all(batch.map(async (file) => {
			try {
				let width, height;
				if (typeof file === 'string') {
					// Use Image object for local paths (avoids CORS fetch issues)
					const img = new Image();
					img.src = file;
					await new Promise((resolve, reject) => {
						img.onload = resolve;
						img.onerror = reject;
					});
					width = img.width;
					height = img.height;
				} else {
					const bmp = await createImageBitmap(file);
					width = bmp.width;
					height = bmp.height;
					bmp.close();
				}

				// Extract Folder logic
				let folderName = 'General';
				if (typeof file === 'string') {
					const parts = file.split('/');
					if (parts.length > 1) folderName = parts[parts.length - 2];
				} else if (file.webkitRelativePath) {
					const parts = file.webkitRelativePath.split('/');
					if (parts.length > 1) folderName = parts[parts.length - 2];
				}

				specs.push({
					file: file,
					width: width,
					height: height,
					aspectRatio: width / height,
					folder: folderName
				});
				console.log(`Loaded & Analyzed: ${typeof file === 'string' ? file : file.name}`);
			} catch (e) { console.warn("Skip", typeof file === 'string' ? file : file.name); }
		}));

		// loadingText.textContent = ... (Removed as per request)
		await new Promise(r => setTimeout(r, 0));
	}
	return specs;
}

function calculateLayout(specs) {
	const placements = [];
	// Initialize roomPlacements for at least 100 rooms
	for (let i = 0; i < 100; i++) {
		roomPlacements[i] = [];
	}

	let currentRoom = 1; // 두 번째 방(1번)부터 시작
	const roomOffsetZ = ROOM_SIZE + CORRIDOR_LENGTH;
	let specIndex = 0;

	while (specIndex < specs.length) {


		if (!roomPlacements[currentRoom]) roomPlacements[currentRoom] = [];

		const walls = [
			{ dir: 'N', segments: [[-3.5, -1.0], [1.0, 3.5]] }, // 통로 있음: 2 segments
			{ dir: 'E', segments: [[-3.5, 3.5]] },               // 통로 없음: 전체 벽면
			{ dir: 'S', segments: [[-3.5, -1.0], [1.0, 3.5]] }, // 통로 있음: 2 segments
			{ dir: 'W', segments: [[-3.5, 3.5]] }                // 통로 없음: 전체 벽면
		];
		if (currentRoom === 0) walls[0].segments = [[-3.5, 3.5]];

		for (const wall of walls) {
			for (const segment of wall.segments) {
				for (let r = 0; r < 2; r++) {
					// === User Request: 4-Step Placement Algorithm ===

					// 1. 배치 가능한 면적 계산
					const availableWidth = segment[1] - segment[0];
					const segmentCenter = (segment[0] + segment[1]) / 2;

					// 2. 가상 배치 (실제 배치 전 시뮬레이션)
					const virtualPlacements = [];
					let totalWidth = 0;
					let tempIndex = specIndex;
					const margin = 0.2;

					while (tempIndex < specs.length) {
						const spec = specs[tempIndex];
						let w = Math.min(2.5, 1.0 * spec.aspectRatio) * state.photoScale;
						let h = w / spec.aspectRatio;

						const widthNeeded = w + (virtualPlacements.length > 0 ? margin : 0);

						if (totalWidth + widthNeeded <= availableWidth) {
							virtualPlacements.push({ spec, w, h });
							totalWidth += widthNeeded;
							tempIndex++;
						} else break;
					}

					// 3. 틀어짐 계산
					const placementsCenter = segment[0] + totalWidth / 2;
					const offset = segmentCenter - placementsCenter;

					// 4. 틀어짐 보정 후 배치
					let currentPos = segment[0] + offset;
					const yPos = r === 0 ? 1.0 : 2.2;

					for (const vPlacement of virtualPlacements) {
						const xCenter = currentPos + vPlacement.w / 2;
						let pos = new THREE.Vector3();
						let rot = new THREE.Euler();
						let norm = new THREE.Vector3();

						if (wall.dir === 'N') { pos.set(xCenter, yPos, -ROOM_SIZE / 2 + 0.02); norm.set(0, 0, 1); }
						else if (wall.dir === 'E') { pos.set(ROOM_SIZE / 2 - 0.02, yPos, xCenter); rot.y = -Math.PI / 2; norm.set(-1, 0, 0); }
						else if (wall.dir === 'S') { pos.set(-xCenter, yPos, ROOM_SIZE / 2 - 0.02); rot.y = Math.PI; norm.set(0, 0, -1); }
						else if (wall.dir === 'W') { pos.set(-ROOM_SIZE / 2 + 0.02, yPos, -xCenter); rot.y = Math.PI / 2; norm.set(1, 0, 0); }

						const placement = {
							file: vPlacement.spec.file,
							width: vPlacement.w,
							height: vPlacement.h,
							pos: pos,
							rot: rot,
							norm: norm,
							roomIndex: currentRoom,
							wall: wall.dir,
							row: r
						};

						placements.push(placement);
						roomPlacements[currentRoom].push(placement);

						currentPos += vPlacement.w + margin;
						specIndex++;
					}
				}
			}
		}
		currentRoom++;
	}
	// currentRoom은 마지막 방 번호 + 1이므로, 실제 필요한 방 개수는 currentRoom (0번 방 포함)
	// User Request: Always 100 Rooms
	const finalNumRooms = Math.max(100, currentRoom);

	// Ensure roomPlacements has empty arrays for all rooms
	for (let i = 0; i < finalNumRooms; i++) {
		if (!roomPlacements[i]) roomPlacements[i] = [];
	}

	return { numRooms: finalNumRooms, placements };
}

function createRoomNavigation(numRooms) {
	// Room navigation buttons removed as per user request
	// Bottom bar removed as per user request
	// No action needed here currently
	console.log(`Room navigation setup skipped (UI removed). ${numRooms} rooms ready.`);
}

async function renderGallery(placements) {
	return new Promise((resolve) => {
		let index = 0;
		const BATCH_SIZE = 50; // Fast mesh creation
		const loadingText = document.getElementById('loading-text');

		function loadNextBatch() {
			if (index >= placements.length) {
				resolve();
				// Trigger initial load for starting room immediately
				updateTextureLoading(true);
				return;
			}

			// Progress (Fast)
			if (loadingText) {
				const percent = Math.floor((index / placements.length) * 100);
				loadingText.textContent = `전시관 준비 중... ${percent}%`;
			}

			for (let i = 0; i < BATCH_SIZE && index < placements.length; i++) {
				const item = placements[index];
				index++;

				// Placeholder Material (White)
				const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
				const mesh = new THREE.Mesh(sharedPlaneGeo, material);
				mesh.position.copy(item.pos);
				mesh.rotation.copy(item.rot);
				mesh.scale.set(item.width, item.height, 1);

				// Store metadata for Lazy Loading
				mesh.userData = {
					w: item.width,
					h: item.height,
					type: 'photo',
					file: item.file,
					isLoaded: false,
					isLoading: false
				};

				// Create unique frame material per mesh, or shared if texture is static. 
				// Using getFrameMaterial() creates a new material (with new texture instance) which is safer for mapping but memory heavy?
				// Actually createFrameTexture runs canvas ops.
				// Let's instantiate ONE shared material derived from the function if we want efficiency, 
				// BUT user wants image texture. Ideally shared is fine if mapping is UV based.
				// For now let's use the replacement as requested.

				const frame = new THREE.Mesh(sharedBoxGeo, getFrameMaterial());
				frame.position.copy(item.pos).sub(item.norm.clone().multiplyScalar(0.02)); // 프레임을 더 뒤로 이동 (사진이 보이도록)
				frame.rotation.copy(item.rot);
				frame.scale.set(item.width + 0.08, item.height + 0.08, 0.03); // 두께 1/2로 감소 (0.06 -> 0.03)
				frame.userData = { w: item.width + 0.08, h: item.height + 0.08, type: 'frame' };

				if (roomGroups[item.roomIndex]) {
					roomGroups[item.roomIndex].add(frame);
					roomGroups[item.roomIndex].add(mesh);
				}
			}
			requestAnimationFrame(loadNextBatch);
		}
		loadNextBatch();
	});
}

// --- Lazy Loading Logic (Queued) ---
const textureLoadQueue = [];
let activeTexturesLoading = 0;
const MAX_CONCURRENT_LOADS = 2; // Limit parallel processing

let lastLoadCheckTime = 0;
function updateTextureLoading(force = false) {
	const now = Date.now();
	if (!force && now - lastLoadCheckTime < 200) return; // Check every 200ms
	lastLoadCheckTime = now;

	const roomOffsetZ = ROOM_SIZE + CORRIDOR_LENGTH;
	// Calculate Current Room Index
	const currentRoomIndex = Math.max(0, Math.round(state.position.z / roomOffsetZ));

	// Strategy: Load Current, Next, and Previous rooms
	const targetRooms = new Set([currentRoomIndex, currentRoomIndex + 1]);
	if (currentRoomIndex > 0) targetRooms.add(currentRoomIndex - 1);

	targetRooms.forEach(rIdx => {
		if (!roomGroups[rIdx]) return;
		roomGroups[rIdx].children.forEach(child => {
			if (child.userData.type === 'photo' &&
				!child.userData.isLoaded &&
				!child.userData.isLoading &&
				!child.userData.isQueued) {
				child.userData.isQueued = true;
				textureLoadQueue.push(child);
			}
		});
	});
	// Start processing the queue if new items were added
	processLoadQueue();
}

function processLoadQueue() {
	// Load as many as possible up to MAX_CONCURRENT_LOADS
	while (activeTexturesLoading < MAX_CONCURRENT_LOADS && textureLoadQueue.length > 0) {
		// Get next item
		const mesh = textureLoadQueue.shift();
		if (!mesh) continue; // Should not happen if length > 0

		// Double check state (might have been loaded by another process or removed from queue)
		if (mesh.userData.isLoaded || mesh.userData.isLoading) {
			mesh.userData.isQueued = false; // No longer queued if already loaded/loading
			continue;
		}

		activeTexturesLoading++;
		loadTextureForMesh(mesh, () => {
			activeTexturesLoading--;
			mesh.userData.isQueued = false; // Mark as no longer queued
			processLoadQueue(); // Try to load next item
		});
	}
}

function loadTextureForMesh(mesh, onComplete) {
	mesh.userData.isLoading = true;
	const file = mesh.userData.file;
	if (!file) {
		if (onComplete) onComplete();
		return;
	}

	const img = new Image();
	let objectUrl = null;
	let isBlob = false;

	if (typeof file === 'string') {
		// URL Path
		objectUrl = file;
	} else {
		// File Object
		objectUrl = URL.createObjectURL(file);
		isBlob = true;
	}

	img.onload = () => {
		const texture = createOptimizedTexture(img);
		if (isBlob) URL.revokeObjectURL(objectUrl);

		mesh.material.map = texture;
		mesh.material.color.setHex(0xffffff); // Restore white for texture
		mesh.material.needsUpdate = true;

		mesh.userData.isLoaded = true;
		mesh.userData.isLoading = false;
		if (onComplete) onComplete();
	};
	img.onerror = () => {
		console.warn("Retrying image load...", typeof file === 'string' ? file : file.name);
		mesh.userData.isLoading = false; // Allow retry?
		if (onComplete) onComplete();
	};
	img.src = objectUrl;
}

// --- Controls & Navigation ---
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let dragMode = null; // 'rotate' or 'move'
let isDragging = false;
let previousMousePosition = { x: 0, y: 0 };

function stopTour() {
	// 투어 상태 강제 중지
	state.isTourActive = false;
	state.autoMoveQueue = [];
	state.currentAutoTarget = null;

	const tourInfo = document.getElementById('tour-info');
	if (tourInfo) tourInfo.classList.remove('visible');

	// 투어 종료 시 초기 자세로 복귀 로직 삭제
	// User Request: "Delete Move to Start Point logic"
	// Just stop.
	state.isAutoMoving = false;

	state.tourWaitTime = 0;

	// UI 표시 (투어 중지 시 항상 표시)
	if (state.uiHideTimeout) {
		clearTimeout(state.uiHideTimeout);
		state.uiHideTimeout = null;
	}
	showUI(); // 투어 중지 시 UI 강제 표시

	const btn = document.getElementById('btn-tour');
	if (btn) {
		btn.classList.remove('active');
		const icon = btn.querySelector('.icon');
		if (icon) icon.textContent = '▶';
	}
}

function _deprecated_toggleTour() { // Renamed to fix duplicate identifier error
	// 현재 상태를 즉시 확인하고 토글
	const wasActive = state.isTourActive;

	if (wasActive) {
		// 투어가 활성화되어 있으면 즉시 중지
		state.isTourActive = false;
		state.isAutoMoving = false;
		state.autoMoveQueue = [];
		state.currentAutoTarget = null;
		state.tourWaitTime = 0;

		// UI 표시
		if (state.uiHideTimeout) {
			clearTimeout(state.uiHideTimeout);
		}
		showUI();

		const btn = document.getElementById('btn-tour');
		if (btn) {
			btn.classList.remove('active');
			const icon = btn.querySelector('.icon');
			if (icon) icon.textContent = '▶';
		}

		// Sync Auto Button in Menu
		const autoBtn = document.getElementById('tbtn-auto');
		if (autoBtn) autoBtn.classList.remove('active-mode');
	} else {
		// 투어가 비활성화되어 있으면 시작
		state.isTourActive = true;
		const btn = document.getElementById('btn-tour');
		if (btn) {
			btn.classList.add('active');
			const icon = btn.querySelector('.icon');
			if (icon) icon.textContent = '⏹';
		}

		// Sync Auto Button in Menu
		const autoBtn = document.getElementById('tbtn-auto');
		if (autoBtn) autoBtn.classList.add('active-mode');

		startTour();
		initTourUI(); // UI 자동 숨김 시작
	}
}

// --- UI Auto-hide Functions ---
function showUI() {
	if (state.isIntroActive) return; // Prevent show if intro is active

	const tourMenu = document.getElementById('tour-menu-panel');
	if (tourMenu) {
		tourMenu.style.opacity = '1';
		tourMenu.style.pointerEvents = 'auto';
		state.uiVisible = true;
	}
}

function hideUI() {
	const tourMenu = document.getElementById('tour-menu-panel');
	// 투어 중일 때만 숨김
	if (tourMenu && state.isTourActive) {
		tourMenu.style.opacity = '0';
		tourMenu.style.pointerEvents = 'none';
		state.uiVisible = false;
	}
}

function onUserInteraction(e) {
	// 1. UI Visibility Management
	state.lastUserInteraction = Date.now();
	showUI();

	if (state.uiHideTimeout) {
		clearTimeout(state.uiHideTimeout);
	}

	// Hide UI after 2 seconds of inactivity
	state.uiHideTimeout = setTimeout(() => {
		if (Date.now() - state.lastUserInteraction >= 2000) {
			hideUI();
		}
	}, 2000);

	// 2. Resume Tour Logic (if active)
	if (state.isTourActive) {
		// Stop current auto-move temporarily to allow manual override
		// But only if we are actually dragging or interacting significantly?
		// For now simple mousemove calls this, so we shouldn't stop auto-move on every frame 
		// unless user is dragging. 
		// However, the original logic was to pause auto-move on interaction.

		// Let's only pause if it's a significant interaction (like Drag or Click) which are handled elsewhere.
		// `mousemove` calls this just to show UI.

		// If we want to support "Resume after idle", we need to know if we are "paused".
		// Currently `stopTour()` is called on Drag.

		// Re-implementing the "Resume" logic if it was paused handled elsewhere?
		// The previous code had a block trying to resume.

		// Actually, simpler approach:
		// If user interacts, just keep UI up. 
		// Tour pause/resume is handled by specific events (mousedown -> stopTour).
		// We don't need complex logic here for now.
	}
}


// 투어 시작시 UI 초기 숨김 타이머 설정
function initTourUI() {
	showUI();
	state.uiHideTimeout = setTimeout(() => {
		if (state.isTourActive) {
			hideUI();
		}
	}, 3000); // 투어 시작 3초 후 숨김
}

// 투어 패턴 계산 함수
function calculateTourPattern() {
	// 총 작품 수 계산
	const totalArtworks = roomPlacements.reduce((sum, room) => sum + (room ? room.length : 0), 0);
	if (totalArtworks === 0) {
		return {
			mode: 'quick',
			artworksToView: 0,
			timePerArtwork: 0,
			detailLevel: 0
		};
	}

	// 총 분을 초로 변환
	const totalSeconds = state.tourDuration * 60;

	// 방 개수
	const numRooms = roomGroups.length;

	// 오버헤드 계산 (방 이동, 둘러보기 등)
	const roomTransitionTime = 5; // 방당 5초
	const roomOverhead = numRooms * roomTransitionTime;

	// 실제 작품 감상 가능 시간
	const availableTime = totalSeconds - roomOverhead;

	// 작품당 평균 시간
	const timePerArtwork = availableTime / totalArtworks;

	// 작품당 시간에 따라 모드 결정
	let mode, artworksPercentage, detailLevel, includeLeftRight, includeFullscreen;

	if (timePerArtwork < 8) {
		// Quick mode: 매우 빠르게 훑어보기
		mode = 'quick';
		artworksPercentage = 0.3; // 30%만 감상
		detailLevel = 1; // 최소한
		includeLeftRight = false;
		includeFullscreen = Math.random() < 0.2; // 0% → 20%로 증가
	} else if (timePerArtwork < 20) {
		// Normal mode: 일반 감상
		mode = 'normal';
		artworksPercentage = 0.5; // 50% 감상
		detailLevel = 2;
		includeLeftRight = false;
		includeFullscreen = Math.random() < 0.4; // 10% → 40%로 증가
	} else if (timePerArtwork < 45) {
		// Detailed mode: 상세 감상
		mode = 'detailed';
		artworksPercentage = 0.7; // 70% 감상
		detailLevel = 3;
		includeLeftRight = true;
		includeFullscreen = Math.random() < 0.6; // 15% → 60%로 증가
	} else {
		// Extended mode: 아주 상세하게
		mode = 'extended';
		artworksPercentage = 0.9; // 90% 감상
		detailLevel = 4;
		includeLeftRight = true;
		includeFullscreen = Math.random() < 0.8; // 20% → 80%로 증가
	}

	return {
		mode,
		artworksPercentage,
		timePerArtwork,
		detailLevel,
		includeLeftRight,
		includeFullscreen,
		totalArtworks,
		numRooms
	};
}


function startTour() {
	const roomOffsetZ = ROOM_SIZE + CORRIDOR_LENGTH;
	let roomIndex = Math.round(state.position.z / roomOffsetZ);
	if (roomIndex < 0) roomIndex = 0;

	// 투어 활성화
	state.isTourActive = true;
	state.isAutoMoving = true;

	// 첫 번째 방에서 시작하면 바로 다음 방으로 이동
	if (roomIndex === 0) {
		const nextRoomZ = 1 * roomOffsetZ;
		const nextRoomCenter = new THREE.Vector3(0, state.eyeHeight, nextRoomZ);

		state.autoMoveQueue = [];
		state.autoMoveQueue.push({
			pos: nextRoomCenter,
			action: 'move',
			speed: state.walkSpeed, // 관람 속도로 자연스럽게 이동
			onComplete: () => {
				if (state.isTourActive) {
					generateTourPath(1); // 두 번째 방부터 투어 시작
				}
			}
		});
	} else {
		// 첫 번째 방이 아니면 바로 투어 시작
		generateTourPath(roomIndex);
	}
}

// 헬퍼 함수들
function getCorridorCenter(roomIndex) {
	// 방과 방 사이 복도 중간 지점 계산
	// roomIndex 방의 입구 앞 복도 중심
	const roomOffsetZ = ROOM_SIZE + CORRIDOR_LENGTH;
	const corridorZ = roomIndex * roomOffsetZ - CORRIDOR_LENGTH / 2;
	return new THREE.Vector3(0, state.eyeHeight, corridorZ);
}

function getPhotoCenterY(painting, roomCenterZ) {
	// 작품의 실제 3D 위치에서 중앙 Y 좌표 반환
	// painting.pos.y는 작품의 중심 Y 좌표 (로컬 좌표)
	// Three.js PlaneGeometry는 중심 기준이므로 pos.y가 이미 중심
	return painting.pos.y;
}

function clampToRoomBounds(pos, roomCenterZ) {
	// 방 범위 내로 제한 (플레이어 반경 고려)
	// 충돌 영역보다 약간 안쪽으로 제한하여 이동 시 걸리지 않도록 함
	const playerRadius = 0.5;
	const margin = 0.1; // 추가 안전 여백
	const minX = -ROOM_SIZE / 2 + playerRadius + margin;
	const maxX = ROOM_SIZE / 2 - playerRadius - margin;
	const minZ = roomCenterZ - ROOM_SIZE / 2 + playerRadius + margin;
	const maxZ = roomCenterZ + ROOM_SIZE / 2 - playerRadius + margin;

	pos.x = Math.max(minX, Math.min(maxX, pos.x));
	pos.z = Math.max(minZ, Math.min(maxZ, pos.z));

	return pos;
}

function getWallNearPosition(wallDir, painting, roomCenterZ) {
	// 벽 방향에 따라 벽 가까이(tourViewDist) 위치 계산
	const viewDist = Math.min(state.tourViewDist, ROOM_SIZE / 2 - 0.6); // 방 범위 내로 제한
	const pos = painting.pos.clone();

	if (wallDir === 'N') {
		pos.z = roomCenterZ - ROOM_SIZE / 2 + viewDist;
	} else if (wallDir === 'S') {
		pos.z = roomCenterZ + ROOM_SIZE / 2 - viewDist;
	} else if (wallDir === 'E') {
		pos.x = ROOM_SIZE / 2 - viewDist;
	} else if (wallDir === 'W') {
		pos.x = -ROOM_SIZE / 2 + viewDist;
	}

	pos.y = state.eyeHeight; // 시선 높이는 기본 높이 유지

	// 방 범위 내로 제한
	return clampToRoomBounds(pos, roomCenterZ);
}

function generateTourPath(roomIndex) {
	if (roomIndex >= roomPlacements.length) roomIndex = 0;

	// Update State
	state.currentRoomIndex = roomIndex;
	state.autoMoveQueue = [];

	const roomZ = roomIndex * (ROOM_SIZE + CORRIDOR_LENGTH);
	const center = new THREE.Vector3(0, state.eyeHeight, roomZ);

	// --- PHASE 1: ENTER (입장) ---
	// Move to Center
	state.autoMoveQueue.push({
		action: 'moveTo',
		pos: center,
		speedFactor: 1.0
	});

	// --- PHASE 2: OVERVIEW (전체보기) ---
	// 360 Spin (4 steps of 90 degrees)
	for (let i = 0; i < 4; i++) {
		state.autoMoveQueue.push({
			action: 'rotate',
			da: Math.PI / 2,
			turnFactor: 0.5
		});
	}
	state.autoMoveQueue.push({ action: 'wait', duration: 1000 });

	// --- PHASE 3: BROWSE (둘러보기) - Wall View ---
	// Visit 4 corners
	const halfSize = ROOM_SIZE / 2;
	const wallDist = state.tourViewDist || 2.0; // Configured Wall Dist
	const safe = Math.max(0.5, halfSize - wallDist);

	// Counters: NW, NE, SE, SW
	const corners = [
		{ x: -safe, z: roomZ - safe, a: 0 },          // Face N
		{ x: safe, z: roomZ - safe, a: -Math.PI / 2 },  // Face E
		{ x: safe, z: roomZ + safe, a: Math.PI },     // Face S
		{ x: -safe, z: roomZ + safe, a: Math.PI / 2 }   // Face W
	];

	corners.forEach(c => {
		state.autoMoveQueue.push({ action: 'moveTo', pos: new THREE.Vector3(c.x, center.y, c.z), speedFactor: 1.0 });
		state.autoMoveQueue.push({ action: 'rotate', a: c.a, turnFactor: 1.0 });
		state.autoMoveQueue.push({ action: 'wait', duration: 1500 });
	});

	// Return to Center
	state.autoMoveQueue.push({ action: 'moveTo', pos: center, speedFactor: 1.0 });

	// --- PHASE 4: FOCUS (집중보기) ---
	const photos = roomPlacements[roomIndex] || [];
	if (photos.length > 0) {
		const freq = (state.closeupFrequency !== undefined) ? state.closeupFrequency : 30;
		const targetCount = Math.max(1, Math.round(photos.length * (freq / 100)));

		// Shuffle & Select
		const shuffled = [...photos].sort(() => Math.random() - 0.5);
		const selectedPhotos = shuffled.slice(0, targetCount);

		selectedPhotos.forEach(targetPhoto => {
			if (!targetPhoto || !targetPhoto.pos) return;

			// Force numerical values from Vector3 pos
			let pX = parseFloat(targetPhoto.pos.x);
			let pY = targetPhoto.pos.y; // Photo center Y
			let pZ = parseFloat(targetPhoto.pos.z);
			let pWidth = targetPhoto.width || 1.0;
			let pHeight = targetPhoto.height || 1.0;

			// Calculate Optimal View Distance for Full Screen (90% fill)
			const fovRad = camera.fov * (Math.PI / 180);
			const aspect = window.innerWidth / window.innerHeight;
			const margin = 0.9;
			const minDistance = Math.max(
				pHeight / (Math.tan(fovRad / 2) * 2 * margin),
				pWidth / (Math.tan(fovRad / 2) * 2 * aspect * margin)
			);
			const viewDist = Math.max(minDistance, 0.5);

			let tx = pX;
			let ty = pY;
			let tz = pZ + roomZ; // Corrected: pZ is local, roomZ is offset
			let lookDir = 0;

			// Corrected Rotations & Positions specific to Wall
			if (targetPhoto.wall === 'N') {
				tz = (roomZ + pZ) + viewDist;
				tx = pX;
				lookDir = 0;
			} else if (targetPhoto.wall === 'S') {
				tz = (roomZ + pZ) - viewDist;
				tx = pX;
				lookDir = Math.PI;
			} else if (targetPhoto.wall === 'E') {
				tx = pX - viewDist;
				tz = roomZ + pZ;
				lookDir = -Math.PI / 2;
			} else if (targetPhoto.wall === 'W') {
				tx = pX + viewDist;
				tz = roomZ + pZ;
				lookDir = Math.PI / 2;
			}

			// Move to Photo
			state.autoMoveQueue.push({
				action: 'moveTo',
				pos: new THREE.Vector3(tx, ty, tz),
				speedFactor: 0.5
			});

			// Face the Artwork
			state.autoMoveQueue.push({
				action: 'rotate',
				a: lookDir,
				h: ty,
				turnFactor: 0.5
			});

			// Show Photo Date
			state.autoMoveQueue.push({
				action: 'showPhotoDate',
				photoData: targetPhoto
			});

			// Admire (Use configured View Time)
			const waitTime = (state.tourViewTime || 5.0) * 1000;
			state.autoMoveQueue.push({ action: 'wait', duration: waitTime });

			// Hide Photo Date
			state.autoMoveQueue.push({
				action: 'hidePhotoDate'
			});

			// Return to Center (Prepare for next)
			state.autoMoveQueue.push({
				action: 'moveTo',
				pos: new THREE.Vector3(0, center.y, roomZ),
				speedFactor: 1.0
			});
		});
	}

	// --- PHASE 5: EXIT (퇴장) ---
	// Find Next Room with content, or loop to 1
	let nextIndex = roomIndex + 1;
	let foundNext = false;
	for (let i = nextIndex; i < roomPlacements.length; i++) {
		if (roomPlacements[i] && roomPlacements[i].length > 0) {
			nextIndex = i;
			foundNext = true;
			break;
		}
	}
	if (!foundNext) nextIndex = 1;

	const nextZ = nextIndex * (ROOM_SIZE + CORRIDOR_LENGTH);
	const nextCenter = new THREE.Vector3(0, state.eyeHeight, nextZ);

	state.autoMoveQueue.push({
		action: 'moveTo',
		pos: nextCenter,
		speedFactor: 1.0,
		onComplete: () => {
			if (state.isTourActive) generateTourPath(nextIndex);
		}
	});

	state.isAutoMoving = true;
	calculateTourDuration(state.autoMoveQueue);
}

function calculateTourDuration(queue) {
	let totalTime = 0;
	let moveTime = 0;
	let turnTime = 0;
	let waitTime = 0;

	// Simulate State
	let simPos = state.position ? state.position.clone() : new THREE.Vector3();
	let simRotY = state.rotation ? state.rotation.y : 0;

	// Constants
	const baseTurnSpeed = (Math.PI / 2) * (state.tourTurnSpeed || 1.0); // rad/s
	const baseMoveSpeed = (state.cameraSpeed || 4.0) / 3.6; // m/s
	const baseWaitTime = state.tourWaitTime || 1.0;
	const baseViewTime = state.tourViewTime || 5.0;

	queue.forEach(cmd => {
		if (cmd.action === 'wait') {
			const base = cmd.useViewTime ? baseViewTime : baseWaitTime;
			const t = (cmd.waitFactor || 1.0) * base;
			waitTime += t;
			totalTime += t;
		} else if (cmd.action === 'moveTo') {
			if (cmd.pos) {
				const dist = simPos.distanceTo(cmd.pos);
				const speed = baseMoveSpeed * (cmd.speedFactor || 1.0);
				if (speed > 0) {
					const t = dist / speed;
					moveTime += t;
					totalTime += t;
				}
				simPos.copy(cmd.pos);
			}
		} else if (cmd.action === 'rotate') {
			let t = 0;
			if (cmd.da !== undefined) {
				const angle = Math.abs(cmd.da);
				t = angle / (baseTurnSpeed * (cmd.turnFactor || 1.0));
			} else if (cmd.a !== undefined) {
				let diff = Math.abs(cmd.a - simRotY);
				// Normalize diff to 0-PI?
				// Simple calc
				t = diff / (baseTurnSpeed * (cmd.turnFactor || 1.0));
				simRotY = cmd.a;
			}
			turnTime += t;
			totalTime += t;
		}
	});

	const logMsg = `[Tour Estimate] Room ${state.currentRoomIndex || 0}: ~${totalTime.toFixed(1)}s (Move: ${moveTime.toFixed(1)}s, Turn: ${turnTime.toFixed(1)}s, Wait: ${waitTime.toFixed(1)}s)`;
	console.log(logMsg);

	const tourInfo = document.getElementById('tour-info');
	if (tourInfo) {
		const photos = roomPlacements[state.currentRoomIndex] || [];
		const photoCount = photos.length;

		tourInfo.innerHTML = `
			<h5>Room ${state.currentRoomIndex || 0} | ${photoCount} Photos</h5>
			<div class="time-val" id="tour-elapsed-time">00:00</div>
		`;
		tourInfo.classList.add('visible');
	}
	return totalTime;
}

function moveToRoom(targetZ, roomButtonIndex = null) {
	stopTour();

	const roomOffsetZ = ROOM_SIZE + CORRIDOR_LENGTH;
	// Calculate indices for semantic checks if needed
	const targetRoomIndex = Math.round(targetZ / roomOffsetZ);

	state.autoMoveQueue = [];

	const curX = state.position.x;
	const curZ = state.position.z;

	// Step 1: Align X (Manhattan Move)
	// If we are off-center, turn and walk to center line.
	const dx = 0 - curX;
	if (Math.abs(dx) > 0.2) {
		// Turn West(PI/2) or East(-PI/2)
		// +X is Right/East. -X is Left/West.
		// If dx > 0 (Move +X/Right): Turn Right (-PI/2)
		// If dx < 0 (Move -X/Left): Turn Left (PI/2)
		const xRot = dx > 0 ? -Math.PI / 2 : Math.PI / 2;

		state.autoMoveQueue.push({
			action: 'rotate',
			a: xRot,
			turnFactor: 2.0
		});
		const passSpeedFactor = (state.passSpeed || 1) * 1.5; // 방 이동 배속 적용
		state.autoMoveQueue.push({
			pos: new THREE.Vector3(0, 1.6, curZ), // Keep Z, change X
			action: 'moveTo',
			speedFactor: passSpeedFactor
		});
	}

	// Step 2: Travel Z (Main Corridor)
	const dz = targetZ - curZ;
	if (Math.abs(dz) > 0.5) {
		// Turn South(PI) or North(0)
		// +Z is South. -Z is North.
		const zRot = dz > 0 ? Math.PI : 0;

		state.autoMoveQueue.push({
			action: 'rotate',
			a: zRot,
			turnFactor: 1.5
		});
		// then move
		const passSpeedFactor = (state.passSpeed || 1) * 1.0; // 방 이동 배속 적용
		state.autoMoveQueue.push({
			pos: new THREE.Vector3(0, 1.6, targetZ),
			action: 'moveTo',
			speedFactor: passSpeedFactor
		});
	} else {
		// If Z move is small (already there), ensure we are exactly at target
		const passSpeedFactor = (state.passSpeed || 1) * 1.0; // 방 이동 배속 적용
		state.autoMoveQueue.push({
			pos: new THREE.Vector3(0, 1.6, targetZ),
			action: 'moveTo',
			speedFactor: passSpeedFactor
		});
	}

	// Step 3: Final Orientation
	if (targetRoomIndex === 0) {
		// Lobby: Face South (Corridor) - User Request "Face Corridor and Stop"
		state.autoMoveQueue.push({
			action: 'rotate',
			a: Math.PI,
			turnFactor: 1.0
		});
	}
	// For other rooms, we stay facing the travel direction (usually into the room or corridor), which is natural.

	state.isAutoMoving = true;
}

// Event Listeners
window.addEventListener('keydown', (e) => {
	// User Request: Block Interaction when any panel is Open
	const settingsPanel = document.getElementById('settings-panel');
	const interiorPanel = document.getElementById('interior-panel');
	if ((settingsPanel && !settingsPanel.classList.contains('hidden')) ||
		(interiorPanel && !interiorPanel.classList.contains('hidden'))) {

		// Block other keys (Movement etc.)
		return;
	}

	onUserInteraction(e); // UI Visibility

	// Space Bar: Toggle Tour
	if (e.key === ' ' || e.code === 'Space') {
		e.preventDefault(); // Prevent scroll
		toggleTourBehavior();
		return;
	}



	// For other keys (Movement), we stop the tour (Manual Override)
	if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(e.key)) {
		stopTour();
	}

	if (e.key === 'Control') state.isCtrlPressed = true;
	if (state.isCtrlPressed) {
		switch (e.key) {
			case 'ArrowLeft': state.rotateLeft = true; break;
			case 'ArrowRight': state.rotateRight = true; break;
			case 'ArrowUp': state.rotateUp = true; break;
			case 'ArrowDown': state.rotateDown = true; break;
		}
	} else {
		switch (e.key) {
			// User Request: "Walk Only Forward" - Map Arrows to Rotate instead of Strafe
			case 'ArrowLeft': state.rotateLeft = true; break;
			case 'ArrowRight': state.rotateRight = true; break;
			case 'ArrowUp': state.moveForward = true; break;
			case 'ArrowDown': state.moveBackward = true; break;
		}
	}
});

window.addEventListener('keyup', (e) => {
	if (e.key === 'Control') state.isCtrlPressed = false;
	switch (e.key) {
		case 'ArrowLeft': state.moveLeft = false; state.rotateLeft = false; break;
		case 'ArrowRight': state.moveRight = false; state.rotateRight = false; break;
		case 'ArrowUp': state.rotateUp = false; state.moveForward = false; break;
		case 'ArrowDown': state.rotateDown = false; state.moveBackward = false; break;
	}
});

window.addEventListener('mousedown', (e) => {
	// User Request: Block 3D Interaction when any panel is Open
	const settingsPanel = document.getElementById('settings-panel');
	const interiorPanel = document.getElementById('interior-panel');
	if ((settingsPanel && !settingsPanel.classList.contains('hidden')) ||
		(interiorPanel && !interiorPanel.classList.contains('hidden'))) {
		// Allow interaction WITH panels, block everything else
		if (!e.target.closest('#settings-panel') && !e.target.closest('#interior-panel')) {
			e.stopPropagation();
			return;
		}
		// If clicking panel, let it propagate to UI handlers
	}

	onUserInteraction(e); // UI Interaction & Auto-Load


	// Only allow Left Click (0) for navigation
	if (e.button !== 0) return;

	// Ignore if Intro Active (Let entry sequence finish)
	if (state.isIntroActive) return;

	// Ignore clicks on UI elements
	if (e.target.closest('#context-menu') ||
		e.target.closest('#tour-controls') ||
		e.target.closest('#room-nav') ||
		// e.target.closest('#bottom-bar') || // Removed
		e.target.closest('#settings-panel') ||
		e.target.closest('#interior-panel') ||
		e.target.closest('#minimap-overlay') || // Block Minimap Clicks
		e.target.closest('.tour-btn') || // Updated class name
		e.target.closest('.room-icon')) {
		return;
	}

	// If in Garden and Moving, just Pause (don't clear queue) to allow Resume later
	if (state.position.z < -14 && state.isAutoMoving) {
		state.isGardenPaused = true;
		state.isAutoMoving = false;
	} else {
		stopTour();
	}
	isDragging = true;
	previousMousePosition = { x: e.clientX, y: e.clientY };

	mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
	mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
	raycaster.setFromCamera(mouse, camera);

	const intersects = raycaster.intersectObjects(roomGroups, true);
	if (intersects.length > 0) {
		const object = intersects[0].object;
		// Check if floor
		if (object.geometry === sharedPlaneGeo && object.rotation.x === -Math.PI / 2) {
			dragMode = 'move';
			document.body.style.cursor = 'move';
		} else {
			dragMode = 'rotate';
			document.body.style.cursor = 'grab';
		}
	} else {
		dragMode = 'rotate';
	}
});

window.addEventListener('mouseup', (e) => {
	// Check for Click (Not Drag)
	const dx = e.clientX - (previousMousePosition ? previousMousePosition.x : 0);
	const dy = e.clientY - (previousMousePosition ? previousMousePosition.y : 0);
	const dist = Math.sqrt(dx * dx + dy * dy);

	// if (dist < 5 && e.target.tagName === 'CANVAS') {
	// 	// Empty Click -> Toggle Tour (Removed, separate Logic)
	// 	// toggleTourBehavior();
	// }

	isDragging = false;
	dragMode = null;
	document.body.style.cursor = 'default';
});

// Context Menu Logic
const contextMenu = document.getElementById('context-menu');
window.addEventListener('contextmenu', (e) => {
	e.preventDefault();
	if (contextMenu) {
		contextMenu.style.left = e.clientX + 'px';
		contextMenu.style.top = e.clientY + 'px';
		contextMenu.classList.remove('hidden');
	}
});

// 클릭 시 메뉴 숨기기
window.addEventListener('click', (e) => {
	if (contextMenu && !contextMenu.classList.contains('hidden')) {
		// 메뉴 내부 클릭이 아니면 숨기기
		if (!contextMenu.contains(e.target)) {
			contextMenu.classList.add('hidden');
		}
	}
});

// 🖱️ 마우스가 메뉴 범위를 벗어나면 자동으로 숨기기
if (contextMenu) {
	contextMenu.addEventListener('mouseleave', () => {
		contextMenu.classList.add('hidden');
	});

	// 메뉴 항목 클릭 시에도 숨기기
	contextMenu.addEventListener('click', () => {
		contextMenu.classList.add('hidden');
	});
}

// Menu Items
const ctxTour = document.getElementById('ctx-tour');
if (ctxTour) ctxTour.addEventListener('click', () => toggleTourBehavior());

const ctxFolder = document.getElementById('ctx-folder');
if (ctxFolder) ctxFolder.addEventListener('click', () => { if (folderInput) folderInput.click(); });

const ctxSettings = document.getElementById('ctx-settings');
if (ctxSettings) ctxSettings.addEventListener('click', () => {
	const interiorPanel = document.getElementById('interior-panel');
	if (interiorPanel) interiorPanel.classList.add('hidden');
	settingsPanel.classList.toggle('hidden');
	state.isSettingsOpen = !settingsPanel.classList.contains('hidden'); // Update Global Flag

	if (!settingsPanel.classList.contains('hidden')) centerSettingsPanel();
});

const ctxInterior = document.getElementById('ctx-interior');
if (ctxInterior) ctxInterior.addEventListener('click', () => {
	const interiorPanel = document.getElementById('interior-panel');
	if (!interiorPanel) return;
	// Exclusive open
	settingsPanel.classList.add('hidden');
	interiorPanel.classList.toggle('hidden');
	if (!interiorPanel.classList.contains('hidden')) centerInteriorPanel();
});

const ctxExit = document.getElementById('ctx-exit');
if (ctxExit) ctxExit.addEventListener('click', () => location.reload()); // Exit -> Reload

function toggleTourBehavior() {
	if (state.isTourActive) {
		// Turn OFF
		stopTour();
		// User Request: Delete Move to Start/Room 1 logic.
		// Just stop where we are.
		state.isAutoMoving = false; // Ensure no lingering moves

		// Update Button Icon (Manual 'btn-tour' removed but maybe this code is shared?)
		// 'btn-tour' is gone, logic is handled in toggleTour() which updates tbtn-auto
	} else {
		// Turn ON conditions: 
		// 1. Tour is OFF (checked by else)
		// 2. Files Loaded (roomPlacements check)

		if (!roomPlacements || roomPlacements.length === 0 || !roomPlacements[1] || roomPlacements[1].length === 0) {
			console.warn("Cannot start tour: No images loaded.");
			return;
		}

		// Turn ON
		toggleTour(); // This handles start logic
	}
}



// Double Click to Toggle Tour OR Maximize Photo View
window.addEventListener('dblclick', (e) => {
	// Ignore if on UI
	if (e.target.closest('.tour-btn') || e.target.closest('#settings-panel') || e.target.closest('#interior-panel')) return;

	// Check for Photo Click first using Raycaster
	mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
	mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
	raycaster.setFromCamera(mouse, camera);

	const intersects = raycaster.intersectObjects(roomGroups, true);
	if (intersects.length > 0) {
		// Look for 'photo' or 'frame' type in hierarchy
		let targetObj = intersects[0].object;
		while (targetObj && (!targetObj.userData || (!targetObj.userData.type && targetObj.parent))) {
			targetObj = targetObj.parent;
		}

		if (targetObj && targetObj.userData && (targetObj.userData.type === 'photo' || targetObj.userData.type === 'frame')) {
			console.log("Double Click on Photo -> Maximize View");
			stopTour(); // Ensure tour is off

			// Target is the photo mesh (or frame)
			// Calculate view position: Center + Normal * Dist
			const box = new THREE.Box3().setFromObject(targetObj);
			const center = new THREE.Vector3();
			box.getCenter(center);
			const size = new THREE.Vector3();
			box.getSize(size);

			// Find Normal - assume plane facing specific way based on rotation or use world direction
			// Since our walls are axis aligned, we can infer, or just look at it.
			// Easier: Move to a position "in front" of it.
			// Use camera position to determine "front" (which side we are on)?
			// Or just use the known wall normals if linked.
			// Let's deduce normal from object rotation.
			const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(targetObj.getWorldQuaternion(new THREE.Quaternion()));

			// Adjust View Distance based on size
			const viewDist = Math.max(size.x, size.y) * 1.5; // Fit largely

			// Calculate candidate position
			const viewPos = center.clone().add(normal.multiplyScalar(viewDist));

			// Move There
			state.autoMoveQueue = [];

			// 1. Turn to face it
			// Calculate angle to target
			const dx = center.x - state.position.x;
			const dz = center.z - state.position.z;
			const targetAngle = Math.atan2(dx, dz); // Basic atan2(dx, dz) gives angle from +Z? 
			// Three.js Y-rotation 0 is -Z direction? No.
			// Let's just use lookAt logic helper in processCommand or just set target rotation.
			// Easier: let's just queue a "moveTo" which handles position, 
			// AND a "lookAt" equivalent (rotate).

			// Queue: Move To Position
			state.autoMoveQueue.push({
				action: 'moveTo',
				pos: viewPos,
				speedFactor: 2.0
			});

			// Queue: Rotate to Face Photo EXACTLY (inverted normal)
			// Normal points OUT from wall. We want to look OPPOSITE to normal.
			const lookDir = normal.clone().negate();
			const targetRotY = Math.atan2(lookDir.x, lookDir.z);

			state.autoMoveQueue.push({
				action: 'rotate',
				a: targetRotY, // Absolute angle
				turnFactor: 2.0
			});

			state.isAutoMoving = true;
			return; // Handled Photo Click
		}
	}

	// If not photo, toggle tour (Original Behavior)
	// toggleTourBehavior(); // User Request: "Verify Move/Rotate... Delete Move to Start" implies maybe they only want manual control?
	// But usually double click on empty space is Toggle Tour. Keeping it as fallback or removing if interferes?
	// User didn't explicitly ask to remove "Double Click Space -> Tour".
	// They asked to "Add Double Click Photo -> Max View".
	// So we keep Tour Toggle for empty space.
	toggleTourBehavior();
});

window.addEventListener('mousemove', (e) => {
	onUserInteraction(e); // UI 표시 트리거

	if (isDragging && dragMode) {
		const deltaMove = {
			x: e.clientX - previousMousePosition.x,
			y: e.clientY - previousMousePosition.y
		};

		if (dragMode === 'rotate') {
			state.rotation.y += deltaMove.x * 0.005;
		} else if (dragMode === 'move') {
			const moveSpeed = 0.02;
			const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.rotation.y);
			// User Request: "Walk Only Forward" - Disable strafing (rightStep)

			const fwdStep = forward.multiplyScalar(-deltaMove.y * moveSpeed);
			// NO rightStep

			const nextPos = state.position.clone().add(fwdStep);
			if (!checkCollision(nextPos)) state.position.copy(nextPos);
		}
		previousMousePosition = { x: e.clientX, y: e.clientY };
	}
});



window.addEventListener('wheel', (e) => {
	// Ignore if over UI elements
	if (e.target.closest('#settings-panel') ||
		e.target.closest('#interior-panel') ||
		e.target.closest('#tour-menu-panel') ||
		e.target.closest('.scrollable-content')) return;

	onUserInteraction(e); // UI 표시 트리거
	stopTour();
	const direction = new THREE.Vector3();
	camera.getWorldDirection(direction);
	direction.y = 0;
	direction.normalize();
	// 휠 스크롤: 위로 스크롤 = 앞으로 이동, 아래로 스크롤 = 뒤로 이동
	const moveVector = direction.multiplyScalar(-Math.sign(e.deltaY) * WHEEL_SPEED);
	const nextPos = state.position.clone().add(moveVector);
	if (!checkCollision(nextPos)) state.position.copy(nextPos);
});

window.addEventListener('resize', () => {
	camera.aspect = window.innerWidth / window.innerHeight;
	camera.updateProjectionMatrix();
	renderer.setSize(window.innerWidth, window.innerHeight);
});

function resetPosition() {
	// 초기 자세로 복귀 (자동 이동으로, 북쪽 방향)
	stopTour();
	state.autoMoveQueue = [];
	state.currentAutoTarget = null;

	// 초기 위치로 이동 (북쪽 방향, 복도 방향)
	state.autoMoveQueue.push({
		pos: INITIAL_POSITION.clone(),
		action: 'move',
		targetRotY: INITIAL_ROTATION.y // 북쪽 방향 (y=0)
	});
	state.isAutoMoving = true;
}

function checkCollision(pos) {
	const playerRadius = 0.5;
	const rZ = ROOM_SIZE + CORRIDOR_LENGTH; // Room Unit Z length

	// Calculate roughly which room index we are in
	const centerIndex = Math.round(pos.z / rZ);

	// Check current room and immediate neighbors (prevent tunneling at boundaries)
	const indicesToCheck = [centerIndex - 1, centerIndex, centerIndex + 1];

	for (const idx of indicesToCheck) {
		const walls = colliderGrid[idx];
		if (!walls) continue;

		for (const wall of walls) {
			const minX = wall.x - wall.width / 2 - playerRadius;
			const maxX = wall.x + wall.width / 2 + playerRadius;
			const minZ = wall.z - wall.depth / 2 - playerRadius;
			const maxZ = wall.z + wall.depth / 2 + playerRadius;

			if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
				return true; // Collision detected
			}
		}
	}
	return false;
}

function updateVisibleRooms() {
	const currentZ = state.position.z;
	const roomOffsetZ = ROOM_SIZE + CORRIDOR_LENGTH;
	const currentRoomIndex = Math.round(currentZ / roomOffsetZ);

	roomGroups.forEach((group, index) => {
		const visible = Math.abs(index - currentRoomIndex) <= 1;
		group.visible = visible;
	});

	document.querySelectorAll('.room-icon').forEach((btn, idx) => {
		if (idx === currentRoomIndex) btn.classList.add('active');
		else btn.classList.remove('active');
	});
}

// --- Command Processor ---
function processCommand(deltaTime) {
	// 1. Fetch Command
	if (!state.currentCommand) {
		if (state.autoMoveQueue.length > 0) {
			const rawCmd = state.autoMoveQueue.shift();
			// Convert legacy/raw to standardized Command
			state.currentCommand = normalizeCommand(rawCmd);
			state.commandState = { timer: 0, phase: 'start' }; // Reset state
		} else {
			// Queue Empty Logic
			if (state.isTourActive) {
				// --- TOUR LOOP LOGIC ---
				// "Tour Wait State": Lobby (Room 0)
				const currentRoom = Math.max(0, Math.round(state.position.z / (ROOM_SIZE + CORRIDOR_LENGTH)));

				if (currentRoom !== 0) {
					console.log("Tour Loop: Returning to Lobby...");
					// Return to Lobby (Room 0)
					state.autoMoveQueue.push({
						action: 'moveTo',
						pos: new THREE.Vector3(0, state.eyeHeight, 0),
						speedFactor: 1.5 // Walk back slightly faster
					});
					// Face Gallery (South/+Z)
					state.autoMoveQueue.push({
						action: 'rotate',
						a: Math.PI,
						duration: 1000
					});
				} else {
					console.log("Tour Loop: In Lobby (Wait State). Waiting then Restarting...");
					// Wait Phase
					state.autoMoveQueue.push({
						action: 'wait',
						duration: 3000 // 3 seconds wait in lobby
					});

					// Restart Phase
					state.autoMoveQueue.push({
						action: 'rotate', // Dummy action to trigger callback
						duration: 100,
						onComplete: () => {
							console.log("Auto Tour Restarting from Lobby...");
							// If Lobby (0) is empty, it might skip to 1, handled in generateTourPath
							generateTourPath(0);
							updateTourUI();
						}
					});
				}
			} else {
				// Manual Stop
				state.isAutoMoving = false;

				// Auto Tour Finished Specific Step?
				if (state.activeTourMode !== 'auto' && state.activeTourMode !== null) {
					state.activeTourMode = null; // Reset step mode when done
				}
				updateTourUI();
			}

			return;
		}
	}

	const cmd = state.currentCommand;
	let finished = false;

	// 2. Execute Command (Dynamic Logic)
	// Priority: Wait > Rotate > Move

	if (cmd.action === 'wait') {
		state.commandState.timer += deltaTime * 1000;
		// Determine Base Duration
		let baseDelay = 1000;
		if (cmd.useViewTime) {
			baseDelay = (state.tourViewTime || 5.0) * 1000;
		} else {
			baseDelay = (state.tourWaitTime || 1.0) * 1000;
		}

		// Factor still applies if needed (default 1.0)
		const targetDuration = cmd.duration ? cmd.duration : (baseDelay * (cmd.waitFactor || 1.0));

		if (state.commandState.timer >= targetDuration) finished = true;
	}
	else if (cmd.action === 'rotate') {
		// Dynamic Rotation
		// 실시간 모드 판단: 현재 위치와 큐의 다음 이동 명령을 기반으로 명확하게 구분
		const currentZ = state.position.z;
		const isOutdoor = currentZ < -10; // 정원 영역: Z < -10

		// 방 이동 중인지 확인: 큐에 방 간 이동 명령이 있는지 또는 현재 실행 중인 이동이 방 간 이동인지
		let isRoomPass = false;
		if (state.currentCommand && state.currentCommand.action === 'moveTo' && state.currentCommand.pos) {
			const moveDist = Math.abs(state.currentCommand.pos.z - currentZ);
			isRoomPass = moveDist > (ROOM_SIZE + CORRIDOR_LENGTH) * 0.5;
		}
		if (!isRoomPass && state.autoMoveQueue.length > 0) {
			const nextMove = state.autoMoveQueue.find(c => c.action === 'moveTo' && c.pos);
			if (nextMove) {
				const moveDist = Math.abs(nextMove.pos.z - currentZ);
				isRoomPass = moveDist > (ROOM_SIZE + CORRIDOR_LENGTH) * 0.5;
			}
		}

		// cmd.turnFactor는 유지하되, 모드별 배속만 실시간 적용
		let speedMultiplier = 1.0;
		if (isOutdoor) {
			// 외부(정원) 모드: outdoorSpeed 적용
			speedMultiplier = state.outdoorSpeed || 1;
		} else if (isRoomPass) {
			// 방 이동 모드: passSpeed 적용
			speedMultiplier = state.passSpeed || 1;
		}
		// 관람 모드: 배속 없음 (speedMultiplier = 1.0)

		// 1. Determine Target Angle (On Start)
		if (state.commandState.phase === 'start') {
			if (cmd.a !== undefined) {
				state.commandState.targetRotY = cmd.a;
			} else if (cmd.da !== undefined) {
				state.commandState.targetRotY = state.rotation.y + cmd.da;
			} else {
				state.commandState.targetRotY = state.rotation.y;
			}
			state.commandState.phase = 'executing';
		}

		const targetY = state.commandState.targetRotY;

		// 2. Calculate Speed (apply dynamic multipliers - 실시간 state 값 사용)
		const baseTurnSpeed = Math.PI / 2;
		const finalTurnFactor = (cmd.turnFactor || 1.0) * speedMultiplier; // 배속 적용
		const turnSpeed = baseTurnSpeed * (state.tourTurnSpeed || 1.0) * finalTurnFactor;
		const step = turnSpeed * deltaTime;

		// 3. Apply Rotation
		let diff = targetY - state.rotation.y;
		// Normalize diff
		while (diff > Math.PI) diff -= Math.PI * 2;
		while (diff < -Math.PI) diff += Math.PI * 2;

		if (Math.abs(diff) < step) {
			state.rotation.y = targetY; // Snap
			finished = true;
		} else {
			state.rotation.y += Math.sign(diff) * step;
		}

		// Height/Pitch interpolation if needed (simplified)
		if (cmd.h !== undefined && Math.abs(state.position.y - cmd.h) > 0.01) {
			const heightStep = 1.0 * deltaTime; // 1m/s vertical
			const hDiff = cmd.h - state.position.y;
			if (Math.abs(hDiff) < heightStep) state.position.y = cmd.h;
			else state.position.y += Math.sign(hDiff) * heightStep;
		}
	}
	else if (cmd.action === 'moveTo') {
		// Dynamic Move (Pos + Rot + Height)
		// 실시간 모드 판단: 현재 위치와 목표 위치를 기반으로 명확하게 구분
		const currentZ = state.position.z;
		const targetZ = cmd.pos ? cmd.pos.z : currentZ;

		// Update Global Flags
		state.isGarden = currentZ < -10 || targetZ < -10;
		const isLongDistance = Math.abs(targetZ - currentZ) > (ROOM_SIZE + CORRIDOR_LENGTH) * 0.5;

		// Pass Mode is ONLY when moving long distance AND NOT in Tour Mode (User Requirement)
		state.isPassMode = isLongDistance && !state.isTourActive;

		// cmd.speedFactor 무시하고 항상 현재 state 값 사용 (모드 전환 시 즉시 반영)
		let baseSpeedFactor = 1.0; // 기본 배속

		if (state.isGarden) {
			// 외부(정원) 모드: outdoorSpeed 적용
			baseSpeedFactor = state.outdoorSpeed || 1;
		} else if (state.isPassMode) {
			// 방 이동 모드 (미니맵 이동 등): passSpeed 적용
			// 투어 중일 때는 isPassMode가 false이므로 여기 안 걸림 -> 자연스러운 속도 1.0 유지
			baseSpeedFactor = state.passSpeed || 1;
		}
		// 관람 모드 (Tour Active): 기본 속도 (1.0)유지

		// 관람 모드: 배속 없음 (baseSpeedFactor = 1.0)

		const moveSpeedMps = ((state.cameraSpeed || 4.0) / 3.6) * baseSpeedFactor;
		const distStep = moveSpeedMps * deltaTime;

		let posDone = true;
		let rotDone = true;

		// 1. Move Position (XZ) & Height (Y)
		if (cmd.pos) {
			const targetPos = cmd.pos; // Vector3

			const dx = targetPos.x - state.position.x;
			const dy = (targetPos.y !== undefined ? targetPos.y : state.position.y) - state.position.y;
			const dz = targetPos.z - state.position.z;
			const distSq = dx * dx + dy * dy + dz * dz;
			const dist = Math.sqrt(distSq);

			// ** Auto-Look Forward Logic **
			// 명시적인 회전 명령(cmd.a/da)이 없고, 이동 거리가 충분할 때 이동 방향을 바라봄
			if (cmd.a === undefined && cmd.da === undefined && (dx * dx + dz * dz) > 0.01) {
				const targetAngle = Math.atan2(dx, dz) + Math.PI; // Three.js Z-forward fix might need offset? 
				// atan2(x, z) gives angle from Z axis. 
				// Our char model faces specific way? usually atan2(x, z). Let's test.
				// Assuming standard: 0 = +Z (South), PI = -Z (North).
				// If moving North (neg Z): atan2(0, -1) = PI or -PI.
				// If moving East (pos X): atan2(1, 0) = PI/2.
				// state.rotation.y = 0 implies South? Let's check init.
				// INITIAL_ROTATION.y = Math.PI (North).
				// So if atan2(0, -1) returns -PI/PI, that matches.
				// Smooth Rotate
				let diff = targetAngle - state.rotation.y;
				while (diff > Math.PI) diff -= Math.PI * 2;
				while (diff < -Math.PI) diff += Math.PI * 2;

				// Apply speed multipliers for auto-look rotation (실시간 모드 판단)
				const currentZ = state.position.z;
				const targetZ = cmd.pos ? cmd.pos.z : currentZ;
				const isOutdoor = currentZ < -10 || targetZ < -10;
				const isRoomPass = cmd.pos && Math.abs(targetZ - currentZ) > (ROOM_SIZE + CORRIDOR_LENGTH) * 0.5;
				let lookSpeedMultiplier = 1.0;
				if (isOutdoor) {
					lookSpeedMultiplier = state.outdoorSpeed || 1; // 외부 모드
				} else if (isRoomPass) {
					lookSpeedMultiplier = state.passSpeed || 1; // 방 이동 모드
				}
				// 관람 모드: lookSpeedMultiplier = 1.0
				const lookSpeed = (state.tourTurnSpeed || 1.0) * deltaTime * 2.0 * lookSpeedMultiplier;
				if (Math.abs(diff) > 0.01) {
					state.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), lookSpeed);
				}
			}

			if (dist < distStep) {
				state.position.x = targetPos.x;
				state.position.z = targetPos.z;
				if (targetPos.y !== undefined) state.position.y = targetPos.y;
				posDone = true;
			} else {
				// Move towards target: Normalized Dir * Step
				state.position.x += (dx / dist) * distStep;
				state.position.z += (dz / dist) * distStep;
				state.position.y += (dy / dist) * distStep;
				posDone = false;
			}
		}

		// 2. Rotate (if requested)
		if (cmd.a !== undefined || cmd.da !== undefined) {
			if (state.commandState.phase === 'start') {
				if (cmd.a !== undefined) state.commandState.targetRotY = cmd.a;
				else if (cmd.da !== undefined) state.commandState.targetRotY = state.rotation.y + cmd.da;
				state.commandState.phase = 'executing';
			}

			const targetY = state.commandState.targetRotY;

			const baseTurnSpeed = Math.PI / 2;
			const turnSpeed = baseTurnSpeed * (state.tourTurnSpeed || 1.0) * (cmd.turnFactor || 1.0);
			const rotStep = turnSpeed * deltaTime;

			let diff = targetY - state.rotation.y;
			while (diff > Math.PI) diff -= Math.PI * 2;
			while (diff < -Math.PI) diff += Math.PI * 2;

			if (Math.abs(diff) < rotStep) {
				state.rotation.y = targetY;
				rotDone = true;
			} else {
				state.rotation.y += Math.sign(diff) * rotStep;
				rotDone = false;
			}
		}

		if (posDone && rotDone) finished = true;
	}
	else {
		// Fallback
		finished = true;
	}

	if (finished) {
		if (cmd.onComplete) cmd.onComplete();
		state.currentCommand = null;
		state.commandState = null;
	}
}

// Normalize commands to { action: 'moveTo'|'rotate'|'wait', factors... }
function normalizeCommand(raw) {
	const cmd = { ...raw }; // Clone

	// 1. Wait
	if (cmd.action === 'wait') {
		return cmd;
	}

	// 2. Show/Hide Photo Date (Instant Actions)
	if (cmd.action === 'showPhotoDate') {
		const tourInfo = document.getElementById('tour-info');
		const timeVal = tourInfo ? tourInfo.querySelector('.time-val') : null;

		if (tourInfo && timeVal && cmd.photoData) {
			// Extract date from file object or metadata
			let dateStr = 'Unknown Date';

			if (cmd.photoData.file && cmd.photoData.file.lastModified) {
				const date = new Date(cmd.photoData.file.lastModified);
				dateStr = date.toLocaleDateString('ko-KR', {
					year: 'numeric',
					month: '2-digit',
					day: '2-digit'
				});
			} else if (cmd.photoData.file && cmd.photoData.file.name) {
				// Try to extract date from filename (common patterns)
				const match = cmd.photoData.file.name.match(/(\d{4})[-_]?(\d{2})[-_]?(\d{2})/);
				if (match) {
					dateStr = `${match[1]}.${match[2]}.${match[3]}`;
				}
			}

			timeVal.textContent = dateStr;
			timeVal.classList.add('photo-date');
			tourInfo.classList.add('visible');
		}

		return null; // Instant action, no processing needed
	}

	if (cmd.action === 'hidePhotoDate') {
		const tourInfo = document.getElementById('tour-info');
		const timeVal = tourInfo ? tourInfo.querySelector('.time-val') : null;

		if (timeVal) {
			timeVal.classList.remove('photo-date');
			// Restore appropriate display based on tour state
			if (state.isTourActive) {
				// Will be updated by animation loop
			} else {
				// Show current time
				const now = new Date();
				const timeStr = now.toLocaleTimeString('ko-KR', {
					hour: '2-digit',
					minute: '2-digit',
					second: '2-digit'
				});
				timeVal.textContent = timeStr;
			}
		}
		return null; // Instant action
	}

	// 3. Rotate
	if (cmd.action === 'rotate' || (!cmd.pos && (cmd.a !== undefined || cmd.da !== undefined))) {
		cmd.action = 'rotate';
		if (cmd.turnFactor === undefined) cmd.turnFactor = 1.0;
		return cmd;
	}

	// 3. MoveTo (or legacy 'move', 'slide', 'peek' logic converted)
	if (cmd.action === 'move' || cmd.action === 'slide' || cmd.action === 'moveTo' || cmd.pos) {
		cmd.action = 'moveTo';
		if (cmd.speedFactor === undefined) cmd.speedFactor = 1.0;

		// Legacy conversions
		if (raw.targetRotY !== undefined) cmd.a = raw.targetRotY;
		if (raw.targetHeight !== undefined) {
			if (!cmd.pos) cmd.pos = state.position.clone();
			cmd.pos.y = raw.targetHeight;
		}

		return cmd;
	}

	// Legacy 'adjustEyeHeight'
	if (cmd.action === 'adjustEyeHeight') {
		cmd.action = 'moveTo';
		cmd.pos = state.position.clone();
		cmd.pos.y = raw.targetHeight;
		cmd.speedFactor = 1.0;
		return cmd;
	}

	return cmd;
}



function animate() {
	requestAnimationFrame(animate);

	// Time delta for smooth animation independent of framerate
	const now = performance.now();
	let deltaTime = (now - (state.lastFrameTime || now)) / 1000;
	state.lastFrameTime = now;

	// USER REQUEST: Prioritize smoothness over real-time synchronization.
	// If the system is slow, we slow down the simulation instead of skipping/jumping.
	// Clamp max delta to ~20FPS (0.05s).
	const MAX_DELTA = 0.05;
	if (deltaTime > MAX_DELTA) {
		deltaTime = MAX_DELTA;
	}

	// Sub-stepping for Physics/Movement
	const samplingRate = state.subSteps || 32;
	const updateRate = state.updateSteps || 32;

	// Master loop runs at Sampling Rate
	const loops = samplingRate;

	// Logic runs at Update Rate (distributed within loops)
	// If Update > Sampling, it clamps to Sampling (1 update per loop max)
	const effectiveUpdates = Math.min(updateRate, samplingRate);
	const updateInterval = loops / effectiveUpdates;
	let nextUpdateThreshold = 0;

	// Delta for each UPDATE step (not loop step)
	const subDelta = deltaTime / effectiveUpdates;

	for (let i = 0; i < loops; i++) {
		// 1. Sampling (Always runs: Collision/Sensor Check)
		// This creates CPU load proportional to sampling rate
		checkCollision(state.position);

		// 2. Update (Runs selectively)
		if (i >= nextUpdateThreshold) {
			nextUpdateThreshold += updateInterval;

			// Actual Physics/Logic Update
			// 자동 이동 처리 (투어 또는 방 이동)
			if (state.isAutoMoving) {
				processCommand(subDelta);
				state.gardenBaseRotation = undefined;
			} else if (state.isGardenPaused) {
				// Garden Pause: Head Tracking towards mouse
				if (state.gardenBaseRotation === undefined) state.gardenBaseRotation = state.rotation.y;

				// gardenMouseX: +1 (Left) to -1 (Right)
				// Rotation Y: + is Left
				const targetRot = state.gardenBaseRotation + (state.gardenMouseX || 0) * (Math.PI / 3);

				// Smooth Lerp
				const lerpFactor = 5.0 * subDelta;
				state.rotation.y += (targetRot - state.rotation.y) * lerpFactor;
			} else {
				// Manual Control
				// Turn Speed: Base 90 deg/sec (PI/2) * factor
				const rotSpeed = (Math.PI / 2) * (state.tourTurnSpeed || 1.0) * subDelta;

				// 화살표 키 회전
				if (state.rotateLeft) state.rotation.y += rotSpeed;
				if (state.rotateRight) state.rotation.y -= rotSpeed;
				if (state.rotateUp) state.rotation.x = Math.min(state.rotation.x + rotSpeed, MAX_VIEW_ANGLE);
				if (state.rotateDown) state.rotation.x = Math.max(state.rotation.x - rotSpeed, -MAX_VIEW_ANGLE);

				const direction = new THREE.Vector3();
				// Camera Speed: km/h -> m/s ( / 3.6 )
				const moveSpeed = ((state.cameraSpeed || 4.0) / 3.6) * subDelta;

				let isAligning = false;
				// Corridors/Entrances Auto-Align (Using Step Modules)
				if (Math.abs(state.position.x) < 1.8 && (state.moveForward || state.moveBackward)) {
					let y = state.rotation.y;
					const target = Math.round(y / Math.PI) * Math.PI;

					if (Math.abs(target - y) > 0.05) {
						// Trigger 'Rotate' Step Module for consistency
						state.autoMoveQueue = [];
						state.autoMoveQueue.push({
							action: 'rotate',
							a: target,
							turnFactor: 5.0
						});
						state.isAutoMoving = true; // Handover to processCommand
						isAligning = true; // Skip manual move this frame
					} else {
						state.rotation.y = target; // Micro-snap for perfect rail
					}
				}

				// Only move if not currently aligning
				if (!isAligning) {
					if (state.moveLeft) direction.set(-1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.rotation.y);
					if (state.moveRight) direction.set(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.rotation.y);
					if (state.moveForward) {
						const fwd = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.rotation.y);
						direction.add(fwd);
					}
					if (state.moveBackward) {
						const back = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.rotation.y);
						direction.add(back);
					}
				}

				if (state.moveLeft || state.moveRight || state.moveForward || state.moveBackward) {
					direction.normalize();

					const moveStep = direction.multiplyScalar(moveSpeed);
					const nextPos = state.position.clone().add(moveStep);

					// Collision Handling with Sliding
					if (!checkCollision(nextPos)) {
						state.position.copy(nextPos);
					} else {
						// Sliding: Try moving along X only
						const nextPosX = state.position.clone().add(new THREE.Vector3(moveStep.x, 0, 0));
						if (Math.abs(moveStep.x) > 0.001 && !checkCollision(nextPosX)) {
							state.position.copy(nextPosX);
						} else {
							// Try moving along Z only
							const nextPosZ = state.position.clone().add(new THREE.Vector3(0, 0, moveStep.z));
							if (Math.abs(moveStep.z) > 0.001 && !checkCollision(nextPosZ)) {
								state.position.copy(nextPosZ);
							}
						}
					}
				}
			}
		}
	}

	// Camera Follow - Direct Sync to fix jitter/stutter
	camera.position.copy(state.position);

	camera.rotation.y = state.rotation.y;
	camera.rotation.x = state.rotation.x;

	// Lazy Loading Update
	updateTextureLoading();
	processLoadQueue();

	// 파티클 애니메이션 업데이트
	const time = performance.now() * 0.001; // 밀리초를 초로 변환
	updateStarTexture(time); // 실내 천정 텍스처 업데이트
	updateGardenSkyTexture(time); // 정원 하늘 텍스처 업데이트

	updateVisibleRooms();
	updateMinimap(); // Draw Minimap
	updateRadar(); // Draw Radar

	// Blinking Door Signs during loading
	if (state.isProcessing) {
		const blink = 0.5 + 0.5 * Math.sin(Date.now() * 0.01); // 0 to 1
		roomGroups.forEach(group => {
			group.children.forEach(child => {
				if (child.userData && child.userData.type === 'door-sign') {
					child.material.opacity = blink;
				}
			});
		});
	} else {
		// Restore opacity to fully visible when not processing
		roomGroups.forEach(group => {
			group.children.forEach(child => {
				if (child.userData && child.userData.type === 'door-sign') {
					if (child.material.opacity < 1) child.material.opacity = 1;
				}
			});
		});
	}

	// Door Animation Logic
	if (!state.isProcessing && doors.length > 0) {
		const pZ = state.position.z;
		const openDist = 3.5; // Open when 3.5m away

		doors.forEach(door => {
			const dist = Math.abs(door.absoluteZ - pZ);
			const targetOpen = (dist < openDist);

			// Lerp Logic
			const speed = deltaTime * 2.0;
			const limit = door.width * 0.9; // Open width (slightly visible edge)

			const currentX = Math.abs(door.leftPanel.position.x); // Assuming symmetrical
			const closedX = door.width / 2;
			const openedX = door.width / 2 + limit;

			let targetX = targetOpen ? openedX : closedX;

			// Left Panel (Moves Negative)
			// Closed: -doorW/2. Open: -doorW/2 - limit
			const targetLeft = targetOpen ? (-door.width / 2 - limit) : (-door.width / 2);
			door.leftPanel.position.x += (targetLeft - door.leftPanel.position.x) * speed;

			// Right Panel (Moves Positive)
			const targetRight = targetOpen ? (door.width / 2 + limit) : (door.width / 2);
			door.rightPanel.position.x += (targetRight - door.rightPanel.position.x) * speed;
		});
	}

	// Update Tour Elapsed Time Display
	const tourInfo = document.getElementById('tour-info');
	const elapsedTimeEl = tourInfo ? tourInfo.querySelector('.time-val') : null;

	if (elapsedTimeEl && !elapsedTimeEl.classList.contains('photo-date')) {
		if (state.isTourActive && state.tourStartTime) {
			// Tour Mode: Show elapsed time
			const elapsedMs = Date.now() - state.tourStartTime;
			const elapsedSec = Math.floor(elapsedMs / 1000);
			const minutes = Math.floor(elapsedSec / 60);
			const seconds = elapsedSec % 60;
			const timeStr = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
			elapsedTimeEl.textContent = timeStr;
		} else if (!state.isTourActive && tourInfo && tourInfo.classList.contains('visible')) {
			// Non-Tour Mode: Show current time
			const now = new Date();
			const timeStr = now.toLocaleTimeString('ko-KR', {
				hour: '2-digit',
				minute: '2-digit',
				second: '2-digit'
			});
			elapsedTimeEl.textContent = timeStr;
		}
	}

	// Update Garden Minimap
	if (typeof GardenModule !== 'undefined' && GardenModule.update) {
		GardenModule.update(deltaTime, state.position);
	}

	renderer.render(scene, camera);
}

animate();

// --- UI Logic ---
const settingsPanel = document.getElementById('settings-panel');
const interiorPanel = document.getElementById('interior-panel');
const btnSettings = document.getElementById('btn-settings');
const btnCloseSettings = document.getElementById('btn-close-settings');
const btnCloseInterior = document.getElementById('btn-close-interior');
const btnTour = document.getElementById('btn-tour');
const btnFolder = document.getElementById('btn-folder');

const inputs = {
	scale: document.getElementById('set-scale'),
	height: document.getElementById('set-height'),
	tour: document.getElementById('set-tour'),
	cameraSpeed: document.getElementById('set-camera-speed'),
	turnSpeed: document.getElementById('set-turn-speed'),
	tour: document.getElementById('set-tour'),
	cameraSpeed: document.getElementById('set-camera-speed'),
	turnSpeed: document.getElementById('set-turn-speed'),
	// time removed
	waitTime: document.getElementById('set-wait-time'),
	viewTime: document.getElementById('set-view-time'),

	// Content settings
	dist: document.getElementById('set-dist'),
	closeupFreq: document.getElementById('set-closeup-freq'),
	subSteps: document.getElementById('set-substeps'),
	updateSteps: document.getElementById('set-updates'),
	lockRate: document.getElementById('check-lock-rate'),
	wallDesign: document.getElementById('set-wall-design'),
	wallType: document.getElementById('set-wall-type'),
	floorType: document.getElementById('set-floor-type'),
	ceilingType: document.getElementById('set-ceiling-type')
};
const displays = {
	scale: document.getElementById('val-scale'),
	// move/look removed
	height: document.getElementById('val-height'),
	tour: document.getElementById('val-tour'),

	// New Consolidates
	walkSpeed: document.getElementById('val-walk-speed'),
	turnSpeed: document.getElementById('val-turn-speed'),
	turnSpeed: document.getElementById('val-turn-speed'),
	// time removed
	waitTime: document.getElementById('val-wait-time'),
	viewTime: document.getElementById('val-view-time'),

	dist: document.getElementById('val-dist'),
	closeupFreq: document.getElementById('val-closeup-freq'),
	subSteps: document.getElementById('val-substeps'),
	updateSteps: document.getElementById('val-updates')
};

// Settings Panel Drag Functionality
let isDraggingPanel = false;
let panelDragOffset = { x: 0, y: 0 };

const panelHeader = settingsPanel.querySelector('.panel-header');

// 패널 열 때 중앙에 위치하도록 초기화
function centerSettingsPanel() {
	settingsPanel.style.left = '50%';
	settingsPanel.style.top = '50%';
	settingsPanel.style.transform = 'translate(-50%, -50%)';
}

function centerInteriorPanel() {
	if (!interiorPanel) return;
	interiorPanel.style.left = '50%';
	interiorPanel.style.top = '50%';
	interiorPanel.style.transform = 'translate(-50%, -50%)';
}

panelHeader.addEventListener('mousedown', (e) => {
	// 닫기 버튼 클릭은 드래그로 처리하지 않음
	if (e.target.id === 'btn-close-settings' || e.target.closest('#btn-close-settings')) {
		return;
	}

	isDraggingPanel = true;
	const rect = settingsPanel.getBoundingClientRect();
	panelDragOffset.x = e.clientX - rect.left - rect.width / 2;
	panelDragOffset.y = e.clientY - rect.top - rect.height / 2;
	e.preventDefault();
	e.stopPropagation();
});

window.addEventListener('mousemove', (e) => {
	if (isDraggingPanel) {
		const x = e.clientX - panelDragOffset.x;
		const y = e.clientY - panelDragOffset.y;
		settingsPanel.style.left = x + 'px';
		settingsPanel.style.top = y + 'px';
		settingsPanel.style.transform = 'translate(-50%, -50%)';
	}
});

window.addEventListener('mouseup', () => {
	isDraggingPanel = false;
});

// Interior Panel Drag Functionality
let isDraggingInteriorPanel = false;
let interiorPanelDragOffset = { x: 0, y: 0 };
const interiorPanelHeader = interiorPanel ? interiorPanel.querySelector('.panel-header') : null;

if (interiorPanelHeader) {
	interiorPanelHeader.addEventListener('mousedown', (e) => {
		if (e.target.id === 'btn-close-interior' || e.target.closest('#btn-close-interior')) return;
		isDraggingInteriorPanel = true;
		const rect = interiorPanel.getBoundingClientRect();
		interiorPanelDragOffset.x = e.clientX - rect.left - rect.width / 2;
		interiorPanelDragOffset.y = e.clientY - rect.top - rect.height / 2;
		e.preventDefault();
		e.stopPropagation();
	});
}

window.addEventListener('mousemove', (e) => {
	if (isDraggingInteriorPanel && interiorPanel) {
		const x = e.clientX - interiorPanelDragOffset.x;
		const y = e.clientY - interiorPanelDragOffset.y;
		interiorPanel.style.left = x + 'px';
		interiorPanel.style.top = y + 'px';
		interiorPanel.style.transform = 'translate(-50%, -50%)';
	}
});

window.addEventListener('mouseup', () => {
	isDraggingInteriorPanel = false;
});

// Settings Toggle
if (btnSettings) {
	btnSettings.addEventListener('click', () => {
		settingsPanel.classList.toggle('hidden');
		state.isSettingsOpen = !settingsPanel.classList.contains('hidden'); // Update Global Flag
		if (!settingsPanel.classList.contains('hidden')) {
			centerSettingsPanel();
		}
	});
}

if (btnCloseSettings) {
	btnCloseSettings.addEventListener('click', () => {
		settingsPanel.classList.add('hidden');
		state.isSettingsOpen = false; // Update Global Flag
	});
}

if (btnCloseInterior && interiorPanel) {
	btnCloseInterior.addEventListener('click', () => {
		interiorPanel.classList.add('hidden');
	});
}

// Particle Toggle Button
const btnParticleToggle = document.getElementById('btn-particle-toggle');
if (btnParticleToggle) {
	// localStorage에서 상태 불러오기
	const savedParticleState = localStorage.getItem('particleEnabled');
	if (savedParticleState !== null) {
		particleEnabled = savedParticleState === 'true';
	}
	updateParticleButton();

	btnParticleToggle.addEventListener('click', () => {
		particleEnabled = !particleEnabled;
		localStorage.setItem('particleEnabled', particleEnabled.toString());
		updateParticleButton();
		// 파티클 상태 변경 시 텍스처 업데이트
		updateStarTexture(0);
	});
}

function updateParticleButton() {
	if (btnParticleToggle) {
		if (particleEnabled) {
			btnParticleToggle.textContent = 'Particle ON';
			btnParticleToggle.classList.remove('particle-off');
		} else {
			btnParticleToggle.textContent = 'Particle OFF';
			btnParticleToggle.classList.add('particle-off');
		}
	}
}

// Tour Toggle
if (btnTour) {
	btnTour.addEventListener('click', (e) => {
		e.stopPropagation();
		e.preventDefault();
		toggleTour();
	});
}

// Folder Button - Open folder selection dialog
if (btnFolder && folderInput) {
	btnFolder.addEventListener('click', (e) => {
		e.stopPropagation();
		e.preventDefault();
		console.log('Folder button clicked');
		folderInput.click();
	});
} else {
	// console.error('Folder button or input not found!', { btnFolder, folderInput });
}

// Close settings when clicking outside
// Close settings when clicking outside
window.addEventListener('mousedown', (e) => {
	if (settingsPanel && !settingsPanel.classList.contains('hidden') &&
		!settingsPanel.contains(e.target) &&
		btnSettings && !btnSettings.contains(e.target)) {
		settingsPanel.classList.add('hidden');
	}

	if (interiorPanel && !interiorPanel.classList.contains('hidden') &&
		!interiorPanel.contains(e.target) &&
		!e.target.closest('#ctx-interior')) {
		interiorPanel.classList.add('hidden');
	}
});



if (inputs.scale) {
	// Initialize UI inputs with saved values
	inputs.scale.value = state.photoScale;
	displays.scale.textContent = state.photoScale.toFixed(1);

	inputs.scale.addEventListener('input', (e) => {
		const val = parseFloat(e.target.value);
		state.photoScale = val;
		localStorage.setItem('photoScale', val);
		displays.scale.textContent = val.toFixed(1);
		updatePhotoScale();
	});
}

if (inputs.subSteps) {
	// Initialize Values
	inputs.subSteps.value = state.subSteps;
	if (displays.subSteps) displays.subSteps.textContent = state.subSteps;

	if (inputs.updateSteps) {
		inputs.updateSteps.value = state.updateSteps;
		if (displays.updateSteps) displays.updateSteps.textContent = state.updateSteps;
	}
	if (inputs.lockRate) {
		inputs.lockRate.checked = state.lockRate;
	}

	// Sampling Slider
	inputs.subSteps.addEventListener('input', (e) => {
		const val = parseInt(e.target.value);
		state.subSteps = val;
		if (displays.subSteps) displays.subSteps.textContent = val;

		// Lock Logic
		if (inputs.lockRate && inputs.lockRate.checked && inputs.updateSteps) {
			state.updateSteps = val;
			inputs.updateSteps.value = val;
			if (displays.updateSteps) displays.updateSteps.textContent = val;
		}
	});

	// Update Slider
	if (inputs.updateSteps) {
		inputs.updateSteps.addEventListener('input', (e) => {
			const val = parseInt(e.target.value);
			state.updateSteps = val;
			if (displays.updateSteps) displays.updateSteps.textContent = val;

			// Lock Logic
			if (inputs.lockRate && inputs.lockRate.checked) {
				state.subSteps = val;
				inputs.subSteps.value = val;
				if (displays.subSteps) displays.subSteps.textContent = val;
			}
		});
	}

	// Lock Checkbox
	if (inputs.lockRate) {
		inputs.lockRate.addEventListener('change', (e) => {
			state.lockRate = e.target.checked;
			// Sync on check? Optional. User didn't specify. 
			// Usually syncing to Sampling is safer.
			if (state.lockRate) {
				state.updateSteps = state.subSteps;
				if (inputs.updateSteps) inputs.updateSteps.value = state.subSteps;
				if (displays.updateSteps) displays.updateSteps.textContent = state.subSteps;
			}
		});
	}
}

// --- Safe Event Listener Setup ---
// setupEventListeners definition removed (Migrated to settings.js)
// setupEventListeners removed - logic migrated to settings.js

function updateFloors() {
	if (roomGroups.length === 0) return;
	console.log(`[UpdateFloors] Applying floor type: ${state.floorType}`);

	// 1. Create PREPARED Material Instances (Reuse to avoid 100s of clones)
	// getFloorMaterial() applies correct repeat (1x1 or 4x4)
	const sharedRoomMat = getFloorMaterial();
	const sharedCorridorMat = getCorridorFloorMaterial();

	// 2. Traverse Scene to find ALL floors (Lobby, Rooms, Corridors)
	// Using traverse guarantees we don't miss anything outside roomGroups
	scene.traverse((child) => {
		if (child.isMesh && child.userData) {
			if (child.userData.type === 'floor') {
				child.material = sharedRoomMat;
				child.material.needsUpdate = true;
			}
			else if (child.userData.type === 'corridor-floor') {
				child.material = sharedCorridorMat;
				child.material.needsUpdate = true;
			}
		}
	});
}

// Wall Update Function (Restored)
function updateWalls() {
	if (roomGroups.length === 0) return;
	console.log('updateWalls called - Wall Design:', state.wallDesignEnabled, 'Wall Type:', state.wallType);

	// Stop Tour
	stopTour();

	// Remove existing walls (Keep floor, ceiling, photos)
	roomGroups.forEach((roomGroup, roomIndex) => {
		const toRemove = [];
		roomGroup.children.forEach(child => {
			if (child.userData && child.userData.type === 'wall') {
				toRemove.push(child);
			}
		});
		toRemove.forEach(child => {
			if (child.material) child.material.dispose();
			roomGroup.remove(child);
		});
	});

	// Reset Colliders
	wallColliders = [];

	// Recreate Walls
	const roomOffsetZ = ROOM_SIZE + CORRIDOR_LENGTH;
	roomGroups.forEach((roomGroup, roomIndex) => {
		// N/S Walls (Doorways logic)
		createWallWithDoor(roomGroup, 0, -ROOM_SIZE / 2, 'N', roomIndex > 0, roomIndex * roomOffsetZ, roomIndex);
		createWallWithDoor(roomGroup, 0, ROOM_SIZE / 2, 'S', roomIndex < roomGroups.length - 1, roomIndex * roomOffsetZ, roomIndex + 1);

		// East Wall
		const wallEMaterial = getWallMaterial();
		const wallE = new THREE.Mesh(sharedPlaneGeo, wallEMaterial);
		wallE.position.set(ROOM_SIZE / 2, ROOM_HEIGHT / 2, 0);
		wallE.rotation.y = -Math.PI / 2;
		wallE.scale.set(ROOM_SIZE, ROOM_HEIGHT, 1);
		wallE.userData = { type: 'wall', dir: 'E' };
		roomGroup.add(wallE);
		wallColliders.push({ x: ROOM_SIZE / 2, z: roomIndex * roomOffsetZ, width: 0.1, depth: ROOM_SIZE });

		// West Wall
		const wallWMaterial = getWallMaterial();
		const wallW = new THREE.Mesh(sharedPlaneGeo, wallWMaterial);
		wallW.position.set(-ROOM_SIZE / 2, ROOM_HEIGHT / 2, 0);
		wallW.rotation.y = Math.PI / 2;
		wallW.scale.set(ROOM_SIZE, ROOM_HEIGHT, 1);
		wallW.userData = { type: 'wall', dir: 'W' };
		roomGroup.add(wallW);
		wallColliders.push({ x: -ROOM_SIZE / 2, z: roomIndex * roomOffsetZ, width: 0.1, depth: ROOM_SIZE });
	});
}


// 벽만 재생성하는 함수
// updateWalls removed - logic migrated/handled via global functions or settings.js triggers

async function updatePhotoScale() {
	// 원본 정보가 없으면 업데이트 불가
	if (!savedImageSpecs) {
		return;
	}

	// 투어 중지
	stopTour();

	// 기존 사진들 제거 (프레임과 메시만)
	roomGroups.forEach(group => {
		const toRemove = [];
		group.children.forEach(child => {
			if (child.userData && (child.userData.type === 'photo' || child.userData.type === 'frame')) {
				toRemove.push(child);
			}
		});
		toRemove.forEach(child => {
			// 텍스처 정리
			if (child.material && child.material.map) {
				child.material.map.dispose();
			}
			if (child.material) {
				child.material.dispose();
			}
			group.remove(child);
		});
	});

	// 새로운 레이아웃 계산
	const newLayout = calculateLayout(savedImageSpecs);
	savedLayout = newLayout;

	// 룸 개수가 변경되었으면 갤러리 재구성
	const currentNumRooms = roomGroups.length;
	if (newLayout.numRooms !== currentNumRooms) {
		buildGallery(newLayout.numRooms);
		createRoomNavigation(newLayout.numRooms);
	}

	// 새로운 배치로 렌더링
	await renderGallery(newLayout.placements);
}

function walkToRoom(targetRoomIndex) {
	const targetZ = targetRoomIndex * (ROOM_SIZE + CORRIDOR_LENGTH);
	moveToRoom(targetZ);
}




function createCarpet(group, x, z) {
	// Add a decorative carpet in the center
	const geo = new THREE.PlaneGeometry(ROOM_SIZE * 0.6, ROOM_SIZE * 0.6);
	const mesh = new THREE.Mesh(geo, carpetMaterial);
	mesh.rotation.x = -Math.PI / 2;
	mesh.position.set(x, 0.02, z); // Slightly above floor
	mesh.userData = { type: 'floor_decor' };
	group.add(mesh);
}

function initAppDirectly() {
	console.log("Initializing App Directly...");

	// 1. Reset State - Start 16m Behind (Outside)
	state.position.set(0, 1.6, -16);
	state.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');
	camera.position.copy(state.position);
	camera.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');

	// 2. Build Default Gallery (Empty)
	roomPlacements = [];
	const defaultRooms = 100; // Always 100 rooms
	for (let i = 0; i < defaultRooms; i++) {
		roomPlacements[i] = [];
	}

	buildGallery(defaultRooms);
	createRoomNavigation(defaultRooms);

	// 5. Auto Walk-In Setup
	const initialWalkSpeed = state.cameraSpeed || 4.0; // Use raw setting value (m/s effective)
	state.autoMoveQueue = [{
		action: 'slide',
		pos: { x: 0, z: 0 }, // Walk to Center of Room 0
		speed: initialWalkSpeed
	}];
	state.isAutoMoving = true;

	// --- MINIMAP NAVIGATION ---
	// Removed from here to global scope setup below


	// 3. UI Management - SKIP MODAL
	const ui = document.getElementById('ui-container');
	if (ui) {
		ui.classList.add('hidden');
		ui.style.display = 'none'; // Force Hide via Style
	}

	const loader = document.getElementById('loading-overlay');
	if (loader) {
		loader.classList.add('hidden');
		loader.style.display = 'none';
	}

	const bottomBar = document.getElementById('bottom-bar');
	if (bottomBar) {
		bottomBar.style.opacity = '1';
		bottomBar.style.pointerEvents = 'auto';
		state.uiVisible = true;
	}

	// 4. Update Initial Render
	// Ensure materials are ready synchronously
	initFloorMaterials();

	// Sync UI inputs again just to be safe
	if (inputs.floorType) inputs.floorType.value = state.floorType;
	if (inputs.wallType) inputs.wallType.value = state.wallType;

	if (state.wallDesignEnabled) updateWalls();
	updateFloors();

	setupTourMenuListeners();

	// Auto-load Config (Music & Images)
	autoLoadGalleryConfig();
}

// --- Minimap Implementation (HTML Grid Overlay) ---
window.addEventListener('DOMContentLoaded', () => {
	renderMinimapGrid();
});

// Renamed from initMinimapGrid to renderMinimapGrid
function renderMinimapGrid() {
	const overlay = document.getElementById('minimap-overlay');
	if (!overlay) return;

	console.log("Rendering Active-Only Minimap Grid...");
	overlay.innerHTML = '';

	// Determine active rooms (Rooms with photos)
	const validRooms = new Set();
	// Always include Room 0 (Lobby/Start)
	validRooms.add(0);

	if (typeof roomPlacements !== 'undefined' && Array.isArray(roomPlacements)) {
		roomPlacements.forEach((room, idx) => {
			if (room && room.length > 0) validRooms.add(idx);
		});
	}

	// Force pointer events on container to ensure it catches clicks
	const container = document.getElementById('minimap-container');
	if (container) {
		container.style.pointerEvents = 'auto'; // CRITICAL Fix
		container.style.zIndex = '1000'; // Ensure high z-index
	}

	// Create 10x10 Grid (100 Cells)
	for (let i = 0; i < 100; i++) {
		// User Request Mapping: Column-Major, Bottom-Up
		// [ 9] [19] ...
		// [ .]
		// [ 1] [11]
		// [ 0] [10] [20] ...

		const visualCol = i % 10;
		const visualRow = Math.floor(i / 10);

		// Map: 
		// rowFromBottom 0 (vRow 9) -> Index depends on Col
		// Col 0 -> 0..9
		// Col 1 -> 10..19

		const rowFromBottom = 9 - visualRow;
		const roomIndex = (visualCol * 10) + rowFromBottom;

		const isActive = validRooms.has(roomIndex);

		const cell = document.createElement('button');
		cell.type = 'button';

		// Base Styles (Universal)
		Object.assign(cell.style, {
			width: '100%',
			height: '100%',
			padding: '0',
			margin: '0',
			display: 'block',
			position: 'relative',
			pointerEvents: 'auto', // CRITICAL: Stop interactions even on empty cells
			zIndex: '1000'
		});

		if (isActive) {
			// Active Styles (High Contrast)
			cell.style.cursor = 'pointer';
			cell.style.border = '1px solid rgba(0, 255, 0, 0.8)'; // Bright Green Border
			cell.style.backgroundColor = 'rgba(0, 255, 0, 0.2)'; // Greenish Tint
			cell.title = `Move to Room ${roomIndex}`;
			cell.innerText = 'O'; // Mark with "O"
			cell.style.color = '#fff';
			cell.style.fontSize = '12px';
			cell.style.fontWeight = 'bold';
			cell.style.display = 'flex'; // Center align
			cell.style.alignItems = 'center';
			cell.style.justifyContent = 'center';

			// Hover
			cell.onmouseenter = () => { cell.style.backgroundColor = 'rgba(0, 255, 0, 0.5)'; };
			cell.onmouseleave = () => { cell.style.backgroundColor = 'rgba(0, 255, 0, 0.2)'; };

			// Click Handler
			cell.addEventListener('click', (e) => {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();

				// Visual Feedback
				const originalBg = 'rgba(0, 255, 0, 0.5)';
				cell.style.backgroundColor = 'rgba(255, 0, 0, 1.0)';
				setTimeout(() => { cell.style.backgroundColor = originalBg; }, 200);

				// Action: Move directly (Simple Force Move)
				forceMoveToRoom(roomIndex);
			});
		} else {
			// Inactive Styles (Clean Dark)
			cell.style.cursor = 'pointer'; // Allow clicking
			cell.style.border = '1px solid rgba(255, 255, 255, 0.05)';
			cell.style.backgroundColor = 'transparent';

			cell.innerText = '';

			// Click Handler (Direct Force Move)
			cell.addEventListener('click', (e) => {
				e.preventDefault();
				e.stopPropagation();
				e.stopImmediatePropagation();

				console.log(`[Minimap] Force jump to empty room ${roomIndex}`);

				// Visual Feedback
				const originalBg = 'transparent';
				cell.style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
				setTimeout(() => { cell.style.backgroundColor = originalBg; }, 200);

				// Action: Move directly
				forceMoveToRoom(roomIndex);
			});
		}

		// Block mousedown/up/dblclick globally on the grid
		cell.addEventListener('mousedown', (e) => e.stopPropagation());
		cell.addEventListener('mouseup', (e) => e.stopPropagation());
		cell.addEventListener('dblclick', (e) => {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
		});

		overlay.appendChild(cell);
	}
	console.log(`Minimap Rendered: ${validRooms.size} active rooms.`);
}

// User Requested: "Natural Movement like Tour, but just move"
function forceMoveToRoom(roomIndex) {
	// 1. Cancel All Schedules & Timers
	// We want to stop the "Tour Loop", but we WILL start an "Auto Move" (Walking)
	if (typeof tourResumeTimeout !== 'undefined' && tourResumeTimeout) {
		clearTimeout(tourResumeTimeout);
		tourResumeTimeout = null;
	}

	// Ensure Tour Mode is OFF so it doesn't loop after arriving
	state.isTourActive = false;
	state.activeTourMode = 'manual';

	// 2. Calculate Target Z
	const targetZ = roomIndex * (ROOM_SIZE + CORRIDOR_LENGTH);

	// 3. Use Natural Walking Animation (moveToRoom)
	// moveToRoom internally calls stopTour(), calls stop(), and sets isAutoMoving=true
	// This provides the "Walk" effect the user wants.
	moveToRoom(targetZ);

	// 4. Update UI State immediately (Minimap highlight update)
	state.currentRoomIndex = roomIndex;
	updateMinimap();

	console.log(`[ForceMove] Walking naturally to Room ${roomIndex}`);
}

// Legacy function kept for compatibility if needed, but unused by Minimap now
function handleMinimapClick(targetRoomIndex) {
	forceMoveToRoom(targetRoomIndex);
}

// Instant teleport to Any Room
function teleportToRoom(roomIndex) {
	stopTour(); // Stop current movement
	state.autoMoveQueue = [];
	state.isAutoMoving = false;

	const targetZ = roomIndex * (ROOM_SIZE + CORRIDOR_LENGTH);

	// Teleport to room center
	state.position.set(0, state.eyeHeight, targetZ);

	// Face Forward (South/+Z) to continue exploration
	// INITIAL_ROTATION.y is Math.PI which is +Z direction in this setup
	state.rotation.set(0, Math.PI, 0);

	camera.position.copy(state.position);
	camera.rotation.set(0, Math.PI, 0);

	state.currentRoomIndex = roomIndex; // Sync State
	console.log(`Teleported to Room ${roomIndex}`);
	updateMinimap();
}

// Instant teleport to lobby start position (Wrapper/Specific case)
function teleportToLobby() {
	// User Request: Go to Waiting Point (Z=-4) not Center
	if (typeof INITIAL_POSITION !== 'undefined') {
		state.position.copy(INITIAL_POSITION);

		// Use INITIAL_ROTATION to match Entry Sequence (Face Gallery)
		if (typeof INITIAL_ROTATION !== 'undefined') {
			state.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z);
		} else {
			state.rotation.set(0, Math.PI, 0); // Fallback: Face South
		}

		if (camera) {
			camera.position.copy(state.position);
			camera.rotation.copy(state.rotation);
		}

		state.autoMoveQueue = [];
		state.isAutoMoving = false;

		// Force Finish Garden Tour Status
		state.isIntroActive = false;
		state.isGardenPaused = false;

		console.log("Teleported to Lobby Waiting Point. Garden Tour Ended.");
	} else {
		teleportToRoom(0);
	}
}

// ESC key handler removed (Redundant, handled in main listener)

function updateMinimap() {
	if (!minimapCtx || !minimapCanvas) return;
	minimapCtx.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);

	const cellSize = minimapCanvas.width / 10;

	// Draw Grid 10x10 (Room 0 to 99)
	for (let i = 0; i < 100; i++) {
		// Mapping: Room Index -> Grid (Col, Row)
		// Room 0 = (0,0), Room 9 = (0,9), Room 10 = (1,0)
		const col = Math.floor(i / 10);
		const row = i % 10;

		// Drawing Coords (Visual)
		// Visual X = col * cell
		// Visual Y = (9 - row) * cell (Since row 0 is at bottom)
		const drawX = col * cellSize;
		const drawY = (9 - row) * cellSize;


		// Current Room?
		const currentRoom = Math.max(0, Math.round(state.position.z / (ROOM_SIZE + CORRIDOR_LENGTH)));

		// Always draw grid info/border
		minimapCtx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
		minimapCtx.lineWidth = 1;
		minimapCtx.strokeRect(drawX, drawY, cellSize, cellSize);

		let text = '';
		let textColor = '';

		// Check Content
		if (i < roomPlacements.length && roomPlacements[i] && roomPlacements[i].length > 0) {
			text = 'O';
			textColor = '#aaaaaa'; // Gray
		} else if (i < roomGroups.length) {
			text = 'X';
			textColor = '#444444'; // Dark Gray
		}

		if (text) {
			minimapCtx.fillStyle = textColor;
			minimapCtx.font = '10px Arial';
			minimapCtx.textAlign = 'center';
			minimapCtx.textBaseline = 'middle';
			minimapCtx.fillText(text, drawX + cellSize / 2, drawY + cellSize / 2);
		}

		// Current Room Marker (Person Icon)
		if (i === currentRoom) {
			const cx = drawX + cellSize / 2;
			const cy = drawY + cellSize / 2;

			// Player Icon Color: Red if Tour ON, Green if Tour OFF
			minimapCtx.fillStyle = state.isTourActive ? '#ff3333' : '#33ff33';

			// Head
			minimapCtx.beginPath();
			minimapCtx.arc(cx, cy - 3, 3, 0, Math.PI * 2);
			minimapCtx.fill();
			// Body
			minimapCtx.beginPath();
			minimapCtx.moveTo(cx - 4, cy);
			minimapCtx.quadraticCurveTo(cx, cy - 2, cx + 4, cy);
			minimapCtx.lineTo(cx + 4, cy + 6);
			minimapCtx.lineTo(cx - 4, cy + 6);
			minimapCtx.fill();
		}
	}
}

function updateRadar() {
	if (!radarCtx || !radarCanvas) return;
	const width = radarCanvas.width;
	const height = radarCanvas.height;
	const cx = width / 2;
	const cy = height / 2;

	radarCtx.clearRect(0, 0, width, height);

	// 1. Calculate Room Context
	// Room Z center
	const currentRoomIdx = Math.max(0, Math.round(state.position.z / (ROOM_SIZE + CORRIDOR_LENGTH)));
	const roomCenterZ = currentRoomIdx * (ROOM_SIZE + CORRIDOR_LENGTH);

	// Relative Position in Room (X is already local-ish since room is at X=0, but check width)
	// Player X: -4 to 4 (approx for 8m room)
	// Player Rel Z: state.pos.z - roomCenterZ. Range approx -4 to 4.

	// Map Scale: Room (8m) -> Canvas (e.g. 80% of width)
	// Let's say usable width is 140px for 8m room -> 17.5 px/m
	const mapScale = (width * 0.7) / ROOM_SIZE;

	// ROTATION 180 correction: Negate Relative Coords
	// User Interpretation Change: INVERT Left/Right on Map too.
	// Map +Z -> -Y (InvertedZ) (Up)
	// Map +X -> -X (InvertedX) (Left)

	// User Request: "Reverse Minimap Direction" logic.
	// Config to fix "Left goes Right" when facing South (+Z):
	// Map Up = North (-Z). (relZ positive proportional to Z).
	// Map Right = West (-X). (relX negative proportional to X).

	const relX = -state.position.x;
	const relZ = -(state.position.z - roomCenterZ);

	// Player on Canvas
	const px = cx + relX * mapScale;
	const py = cy + relZ * mapScale;

	// 2. Draw Room Boundary (Rectangle)
	const roomDrawSize = ROOM_SIZE * mapScale;
	const roomLeft = cx - roomDrawSize / 2;
	const roomTop = cy - roomDrawSize / 2;

	radarCtx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
	radarCtx.lineWidth = 2;
	radarCtx.strokeRect(roomLeft, roomTop, roomDrawSize, roomDrawSize);

	// 3. Draw Player
	radarCtx.fillStyle = '#00ffcc';
	radarCtx.beginPath();
	radarCtx.arc(px, py, 4, 0, Math.PI * 2);
	radarCtx.fill();

	// 4. Draw Gaze Angle (View Cone)
	const dir = new THREE.Vector3();
	camera.getWorldDirection(dir);

	// Map Direction:
	// mapDX = -dir.x
	// mapDY = -dir.z (Invert Z so +Z points UP)
	const gazeAngle = Math.atan2(-dir.z, -dir.x);

	// Draw Cone
	const coneLen = 20;
	const fovHalf = (camera.fov * Math.PI / 180) / 2; // approx 45 deg -> 0.4 rad

	radarCtx.fillStyle = 'rgba(0, 255, 204, 0.3)';
	radarCtx.beginPath();
	radarCtx.moveTo(px, py);
	radarCtx.arc(px, py, coneLen, gazeAngle - fovHalf, gazeAngle + fovHalf);
	radarCtx.lineTo(px, py);
	radarCtx.fill();
}

// Init logic handled at end of file
// if (document.readyState === 'loading') ... removed to avoid double init



// --- Tour Logic ---
// --- Tour Logic ---
function toggleTourBehavior() {
	if (state.isTourActive) {
		stopTour();
		console.log('Tour stopped by toggle');
	} else {
		if (!state.isGalleryReady) {
			// alert('먼저 폴더를 선택하여 이미지를 불러와주세요.'); // Removed as per request
			console.log('Not ready - Opening folder for selection...');
			const folderInput = document.getElementById('folder-input');
			if (folderInput) {
				folderInput.click();
				// The existing interruptHandler or onFocus logic elsewhere will handle the resume/load flow
			}
			return;
		}

		state.isTourActive = true;
		state.activeTourMode = 'auto'; // Set mode to auto
		state.isAutoMoving = true;
		state.tourStartTime = Date.now(); // Record start time for elapsed display

		// Determine start room
		let startRoom = state.currentRoomIndex || 0;
		if (state.currentRoomIndex === 0 && (!roomPlacements[0] || roomPlacements[0].length === 0)) {
			// If allowed to skip empty lobby
			startRoom = 1;
		}

		console.log(`Starting Tour from Room ${startRoom}`);
		generateTourPath(startRoom);
		updateTourUI();
	}
}

// Alias for compatibility if needed
const toggleTour = toggleTourBehavior;



// --- Tour Menu Logic ---
function setupTourMenuListeners() {
	const actions = {
		'tbtn-folder': 'folder',
		'tbtn-enter': 'enter',
		'tbtn-overview': 'overview',
		'tbtn-wall': 'wall',
		'tbtn-focus': 'focus',
		'tbtn-exit': 'exit',
		'tbtn-close': 'close',
		'tbtn-auto': 'auto'
	};

	Object.keys(actions).forEach(id => {
		const btn = document.getElementById(id);
		if (btn) {
			btn.addEventListener('click', (e) => {
				e.stopPropagation();
				performTourAction(actions[id]);
			});
		}
	});
}

// Centralized UI Update Function
function updateTourUI() {
	const uiBtns = document.querySelectorAll('.tour-btn');
	const tourInfo = document.getElementById('tour-info');

	uiBtns.forEach(b => {
		b.classList.remove('active-mode');
		b.classList.remove('tour-active-blink');
	});
	if (tourInfo) {
		tourInfo.classList.remove('visible');
		tourInfo.classList.remove('tour-active-blink');
	}

	// Check if gallery has any photos loaded
	const hasPhotos = roomPlacements && roomPlacements.some(room => room && room.length > 0);

	// Disable buttons if no photos loaded (except folder and close)
	const btnAuto = document.getElementById('tbtn-auto');
	const btnEnter = document.getElementById('tbtn-enter');
	const btnExit = document.getElementById('tbtn-exit');
	const btnOverview = document.getElementById('tbtn-overview');
	const btnWall = document.getElementById('tbtn-wall');
	const btnFocus = document.getElementById('tbtn-focus');

	if (!hasPhotos) {
		// Disable tour buttons when no photos
		if (btnAuto) {
			btnAuto.disabled = true;
			btnAuto.style.opacity = '0.3';
			btnAuto.style.cursor = 'not-allowed';
		}
		if (btnEnter) {
			btnEnter.disabled = true;
			btnEnter.style.opacity = '0.3';
			btnEnter.style.cursor = 'not-allowed';
		}
		if (btnExit) {
			btnExit.disabled = true;
			btnExit.style.opacity = '0.3';
			btnExit.style.cursor = 'not-allowed';
		}
		if (btnOverview) {
			btnOverview.disabled = true;
			btnOverview.style.opacity = '0.3';
			btnOverview.style.cursor = 'not-allowed';
		}
		if (btnWall) {
			btnWall.disabled = true;
			btnWall.style.opacity = '0.3';
			btnWall.style.cursor = 'not-allowed';
		}
		if (btnFocus) {
			btnFocus.disabled = true;
			btnFocus.style.opacity = '0.3';
			btnFocus.style.cursor = 'not-allowed';
		}
	} else {
		// Enable tour buttons when photos exist
		if (btnAuto) {
			btnAuto.disabled = false;
			btnAuto.style.opacity = '1';
			btnAuto.style.cursor = 'pointer';
		}
		if (btnEnter) {
			btnEnter.disabled = false;
			btnEnter.style.opacity = '1';
			btnEnter.style.cursor = 'pointer';
		}
		if (btnExit) {
			btnExit.disabled = false;
			btnExit.style.opacity = '1';
			btnExit.style.cursor = 'pointer';
		}
		if (btnOverview) {
			btnOverview.disabled = false;
			btnOverview.style.opacity = '1';
			btnOverview.style.cursor = 'pointer';
		}
		if (btnWall) {
			btnWall.disabled = false;
			btnWall.style.opacity = '1';
			btnWall.style.cursor = 'pointer';
		}
		if (btnFocus) {
			btnFocus.disabled = false;
			btnFocus.style.opacity = '1';
			btnFocus.style.cursor = 'pointer';
		}
	}

	// 1. Check Gallery Ready
	if (state.isGalleryReady) {
		const btnFolder = document.getElementById('tbtn-folder');
		if (btnFolder) btnFolder.classList.add('active-mode');
	}

	// 2. Check Tour Active (Auto Mode)
	if (state.isTourActive) {
		if (btnAuto) {
			btnAuto.classList.add('active-mode');
			btnAuto.classList.add('tour-active-blink');
		}

		if (tourInfo) {
			tourInfo.classList.add('visible');
			tourInfo.classList.add('tour-active-blink');
			const valDiv = tourInfo.querySelector('.time-val');
			if (valDiv) valDiv.textContent = "AUTO TOUR ON";
		}
	}

	// 3. Check Specific Mode (Manual Actions)
	if (state.activeTourMode && state.activeTourMode !== 'auto') {
		const btnMode = document.getElementById(`tbtn-${state.activeTourMode}`);
		if (btnMode) btnMode.classList.add('active-mode');

		if (tourInfo) {
			tourInfo.classList.add('visible');
			// No blink for manual mode, just show status
			const valDiv = tourInfo.querySelector('.time-val');
			if (valDiv) valDiv.textContent = state.activeTourMode.toUpperCase();
		}
	}
}

function performTourAction(action) {
	// Handle Special Actions First
	if (action === 'auto') {
		toggleTourBehavior();
		updateTourUI();
		return;
	}

	if (action === 'folder') {
		stopTour();
		console.log("Manual Folder Request");
		const folderInput = document.getElementById('folder-input');
		if (folderInput) {
			// Prevent double triggering if clicked manually vs programmatically
			// But here we are performing an action, likely from button click
			folderInput.click();
		}
		updateTourUI();
		return;
	}

	if (action === 'close') {
		if (confirm('정말로 종료하시겠습니까? (Exit Program?)')) {
			window.close();
			if (!window.closed) {
				alert('브라우저 보안 설정으로 인해 창을 닫을 수 없습니다. 수동으로 닫아주세요.');
			}
		}
		return;
	}

	// For Manual Actions (Enter, Overview, etc.):
	// Stop Auto Tour Mode (User Request: "Auto OFF ... Manual Step Execution")
	if (state.isTourActive) {
		state.isTourActive = false;
		state.activeTourMode = null; // Clear auto mode
		const tourInfo = document.getElementById('tour-info');
		if (tourInfo) tourInfo.classList.remove('visible');
	}

	// Set New Mode
	state.activeTourMode = action;
	updateTourUI();

	// Determine Reference Position
	let referenceZ = state.position.z;

	// INTERRUPT & RESET
	state.autoMoveQueue = [];
	state.currentCommand = null;
	state.isAutoMoving = true;
	referenceZ = state.position.z;

	// Calculate Target Room Index
	let roomIndex = Math.max(0, Math.round(referenceZ / (ROOM_SIZE + CORRIDOR_LENGTH)));

	// SMART SAFETY: If targeting Lobby (0) but empty, find first content
	// BUT: Skip this for 'enter' and 'exit' actions - they have their own logic
	if (action !== 'enter' && action !== 'exit') {
		if (roomIndex === 0 && (!roomPlacements[0] || roomPlacements[0].length === 0)) {
			for (let i = 0; i < roomPlacements.length; i++) {
				if (roomPlacements[i] && roomPlacements[i].length > 0) {
					roomIndex = i;
					break;
				}
			}
		}
	}

	const roomZ = roomIndex * (ROOM_SIZE + CORRIDOR_LENGTH);
	const center = { x: 0, y: state.eyeHeight, z: roomZ };

	switch (action) {
		case 'enter':
			// Find NEXT room with content (다음 전시실 찾기)
			let targetEnterIndex = -1;

			// Search forward from NEXT room (not current)
			for (let i = roomIndex + 1; i < roomPlacements.length; i++) {
				if (roomPlacements[i] && roomPlacements[i].length > 0) {
					targetEnterIndex = i;
					break;
				}
			}

			// If no next room found, silently stop
			if (targetEnterIndex === -1) {
				state.isAutoMoving = false;
				state.activeTourMode = null;
				updateTourUI();
				console.log('입장: 다음 전시실이 없습니다.');
				return;
			}

			const enterZ = targetEnterIndex * (ROOM_SIZE + CORRIDOR_LENGTH);
			const enterCenter = new THREE.Vector3(0, center.y, enterZ);

			// Move to next room center (corridor centerline: X=0)
			state.autoMoveQueue.push({
				action: 'moveTo',
				pos: enterCenter,
				speedFactor: 1.0
			});

			// Snap Rotation to nearest 90 degrees
			const currentRot = state.rotation.y;
			const snapRot = Math.round(currentRot / (Math.PI / 2)) * (Math.PI / 2);

			if (Math.abs(snapRot - currentRot) > 0.01) {
				state.autoMoveQueue.push({
					action: 'rotate',
					a: snapRot,
					turnFactor: 1.0
				});
			}

			console.log(`입장: 방 ${roomIndex} → 방 ${targetEnterIndex}`);
			break;

		case 'overview':
			// Check if current room has photos
			const overviewPhotos = roomPlacements[roomIndex] || [];
			if (overviewPhotos.length === 0) {
				alert('현재 전시실에 전시물이 없습니다. 먼저 [입장] 버튼으로 전시물이 있는 방으로 이동하세요.');
				state.isAutoMoving = false;
				state.activeTourMode = null;
				updateTourUI();
				return;
			}

			// 1. Move to Center (if needed)
			const distOv = state.position.distanceTo(center);
			if (distOv > 0.1) {
				state.autoMoveQueue.push({
					action: 'moveTo',
					pos: new THREE.Vector3(center.x, center.y, center.z),
					speedFactor: 1.0
				});
			}

			// 2. Rotate 360 Random Direction
			// 'da' of 2*PI normalizes to 0 in processCommand, causing instant finish.
			// We split into 4 x 90 degrees or 2 x 180 to ensure direction.
			const dir = Math.random() > 0.5 ? 1 : -1;
			const steps = 4; // 4 steps of 90 degrees = 360
			const angleStep = (Math.PI / 2) * dir;

			// Forward Rotation (360)
			for (let i = 0; i < steps; i++) {
				state.autoMoveQueue.push({
					action: 'rotate',
					da: angleStep,
					turnFactor: 0.5
				});
			}

			// 3. Pause
			state.autoMoveQueue.push({ action: 'wait', duration: 1000 });

			// 4. Reverse Rotation (360 back)
			for (let i = 0; i < steps; i++) {
				state.autoMoveQueue.push({
					action: 'rotate',
					da: -angleStep,
					turnFactor: 0.5
				});
			}

			// 5. Final Pause
			state.autoMoveQueue.push({ action: 'wait', duration: 1000 });
			break;

		case 'wall':
			// Check if current room has photos
			const wallPhotos = roomPlacements[roomIndex] || [];
			if (wallPhotos.length === 0) {
				alert('현재 전시실에 전시물이 없습니다. 먼저 [입장] 버튼으로 전시물이 있는 방으로 이동하세요.');
				state.isAutoMoving = false;
				state.activeTourMode = null;
				updateTourUI();
				return;
			}

			// Use configured View Distance
			const halfSize = ROOM_SIZE / 2;
			const wallDist = state.tourViewDist || 2.0;
			// Calculate position: (Center to Wall) - (View Dist)
			// e.g. 4m - 1.5m = 2.5m from center
			const safe = Math.max(0.5, halfSize - wallDist);

			// 1. Move Center (if needed)
			const distWall = state.position.distanceTo(center);
			if (distWall > 0.1) {
				state.autoMoveQueue.push({ action: 'moveTo', pos: new THREE.Vector3(0, center.y, roomZ), speedFactor: 1.0 });
			}

			// 2. Visit Corners with Heading (Random Start)
			const corners = [
				{ x: -safe, z: roomZ - safe, a: 0 },          // NW -> Face North
				{ x: safe, z: roomZ - safe, a: -Math.PI / 2 },  // NE -> Face East
				{ x: safe, z: roomZ + safe, a: Math.PI },     // SE -> Face South
				{ x: -safe, z: roomZ + safe, a: Math.PI / 2 }   // SW -> Face West
			];

			// Randomize Start Index (0-3)
			const startIndex = Math.floor(Math.random() * 4);

			for (let i = 0; i < 4; i++) {
				// Calculate actual index wrapping around
				const idx = (startIndex + i) % 4;
				const c = corners[idx];

				state.autoMoveQueue.push({ action: 'moveTo', pos: new THREE.Vector3(c.x, center.y, c.z), speedFactor: 0.5 });
				state.autoMoveQueue.push({ action: 'rotate', a: c.a, turnFactor: 1.0 });
				state.autoMoveQueue.push({ action: 'wait', duration: 1000 });
			}

			// 3. Return Center
			state.autoMoveQueue.push({ action: 'moveTo', pos: new THREE.Vector3(0, center.y, roomZ), speedFactor: 1.0 });
			break;

		case 'focus':
			const photos = roomPlacements[roomIndex] || [];
			if (photos.length === 0) {
				alert('현재 전시실에 전시물이 없습니다. 먼저 [입장] 버튼으로 전시물이 있는 방으로 이동하세요.');
				state.isAutoMoving = false;
				state.activeTourMode = null;
				updateTourUI();
				return;
			}

			const focusZ = roomZ;

			// 1. Move Center First (Safety)
			state.autoMoveQueue.push({
				action: 'moveTo',
				pos: new THREE.Vector3(0, center.y, focusZ),
				speedFactor: 1.0
			});

			// 2. Select Photos based on Frequency
			const freq = (state.closeupFrequency !== undefined) ? state.closeupFrequency : 30; // %
			const targetCount = Math.max(1, Math.round(photos.length * (freq / 100)));

			// Shuffle and Slice
			const shuffled = [...photos].sort(() => Math.random() - 0.5);
			const selectedPhotos = shuffled.slice(0, targetCount);

			console.log(`[Focus] Selected ${targetCount} / ${photos.length} photos (Freq: ${freq}%)`);

			// 3. Queue Actions for each photo
			selectedPhotos.forEach(targetPhoto => {
				if (!targetPhoto || !targetPhoto.pos) return;

				// Force numerical values from Vector3 pos
				let pX = parseFloat(targetPhoto.pos.x);
				let pY = targetPhoto.pos.y; // Photo center Y
				let pZ = parseFloat(targetPhoto.pos.z);
				let pWidth = targetPhoto.width || 1.0;
				let pHeight = targetPhoto.height || 1.0;

				// Calculate Optimal View Distance for Full Screen (90% fill)
				const fovRad = camera.fov * (Math.PI / 180);
				const aspect = window.innerWidth / window.innerHeight;
				const margin = 0.9;
				const minDistance = Math.max(
					pHeight / (Math.tan(fovRad / 2) * 2 * margin),
					pWidth / (Math.tan(fovRad / 2) * 2 * aspect * margin)
				);
				const viewDist = Math.max(minDistance, 0.5);

				let tx = pX;
				let ty = pY;
				let tz = pZ + focusZ;
				let lookDir = 0;

				// Corrected Rotations
				if (targetPhoto.wall === 'N') {
					tz = (focusZ + pZ) + viewDist;
					tx = pX;
					lookDir = 0;
				} else if (targetPhoto.wall === 'S') {
					tz = (focusZ + pZ) - viewDist;
					tx = pX;
					lookDir = Math.PI;
				} else if (targetPhoto.wall === 'E') {
					tx = pX - viewDist;
					tz = focusZ + pZ;
					lookDir = -Math.PI / 2;
				} else if (targetPhoto.wall === 'W') {
					tx = pX + viewDist;
					tz = focusZ + pZ;
					lookDir = Math.PI / 2;
				}

				// Move to Photo
				state.autoMoveQueue.push({
					action: 'moveTo',
					pos: new THREE.Vector3(tx, ty, tz),
					speedFactor: 0.5
				});

				// Face the Artwork
				state.autoMoveQueue.push({
					action: 'rotate',
					a: lookDir,
					h: ty,
					turnFactor: 0.5
				});

				// Admire (Use configured View Time)
				const waitTime = (state.tourViewTime || 5.0) * 1000;
				state.autoMoveQueue.push({ action: 'wait', duration: waitTime });

				// Return to Center (Prepare for next)
				state.autoMoveQueue.push({
					action: 'moveTo',
					pos: new THREE.Vector3(0, center.y, focusZ),
					speedFactor: 1.0
				});
			});
			break;

		case 'exit':
			// If already in lobby (room 0), just turn to face corridor (North)
			if (roomIndex === 0) {
				const corridorDirection = 0; // North (facing corridor/entrance)

				// Always add rotation command to ensure it executes
				state.autoMoveQueue.push({
					action: 'rotate',
					a: corridorDirection,
					turnFactor: 1.0
				});

				console.log('퇴장: 로비에서 북쪽(복도 방향)으로 회전합니다.');
				break;
			}

			// Find PREVIOUS room (이전 전시실)
			let prevIndex = roomIndex - 1;
			let foundPrev = false;

			// Search backward (including lobby/room 0)
			for (let i = prevIndex; i >= 0; i--) {
				// Accept any room (even empty ones like lobby)
				prevIndex = i;
				foundPrev = true;
				break;
			}

			// If no previous room found (shouldn't happen if roomIndex > 0)
			if (!foundPrev || prevIndex < 0) {
				console.log('퇴장: 이전 방을 찾을 수 없습니다.');
				state.isAutoMoving = false;
				state.activeTourMode = null;
				updateTourUI();
				break;
			}

			// Move to previous room center (corridor centerline: X=0)
			const prevZ = prevIndex * (ROOM_SIZE + CORRIDOR_LENGTH);
			const prevCenter = new THREE.Vector3(0, center.y, prevZ);

			state.autoMoveQueue.push({
				action: 'moveTo',
				pos: prevCenter,
				speedFactor: 1.0
			});

			// If arriving at lobby (room 0), move to waiting position with waiting pose
			// Otherwise, snap to nearest 90 degrees
			if (prevIndex === 0) {
				// Arriving at lobby - move to waiting position, then face South (waiting pose)
				// First move to lobby center (already added above)
				// Then move to waiting position (INITIAL_POSITION)
				state.autoMoveQueue.push({
					action: 'moveTo',
					pos: INITIAL_POSITION.clone(),
					speedFactor: 1.0
				});
				// Finally, face South (waiting pose = INITIAL_ROTATION = 180 degrees)
				state.autoMoveQueue.push({
					action: 'rotate',
					a: Math.PI, // South (180 degrees) - waiting pose
					turnFactor: 1.0
				});
				console.log(`퇴장: 방 ${roomIndex} → 로비 → 관람대기자리 (남쪽 180도 관람대기 자세)`);
			} else {
				// Normal room - snap to nearest 90 degrees
				const currentRotPrev = state.rotation.y;
				const snapRotPrev = Math.round(currentRotPrev / (Math.PI / 2)) * (Math.PI / 2);

				if (Math.abs(snapRotPrev - currentRotPrev) > 0.01) {
					state.autoMoveQueue.push({
						action: 'rotate',
						a: snapRotPrev,
						turnFactor: 1.0
					});
				}
				console.log(`퇴장: 방 ${roomIndex} → 방 ${prevIndex}`);
			}
			break;

		case 'auto':
			toggleTour();
			break;

		case 'close':
			if (confirm('정말로 종료하시겠습니까? (Exit Program?)')) {
				window.close();
				if (!window.closed) {
					alert('브라우저 보안 설정으로 인해 창을 닫을 수 없습니다. 수동으로 닫아주세요.');
				}
			}
			break;
	}
}


function createGrandEntrance() {
	// Remove old facade if exists
	const oldFacade = scene.getObjectByName('grandFacade');
	if (oldFacade) scene.remove(oldFacade);

	const facadeGroup = new THREE.Group();
	facadeGroup.name = 'grandFacade';
	facadeGroup.position.set(0, 0, -4.02); // Entrance Gate slightly offset to avoid Z-fighting with Room 0 wall
	scene.add(facadeGroup);

	// --- 1. Luxurious Bright Floor ---
	// Reflective marble-like floor
	const floorGeo = new THREE.PlaneGeometry(12, 24); // Wider and longer
	const floorMat = new THREE.MeshPhysicalMaterial({
		color: 0xffffff,
		metalness: 0.1,
		roughness: 0.05, // Very smooth/shiny
		clearcoat: 1.0,
		clearcoatRoughness: 0.1,
		side: THREE.DoubleSide
	});
	const floor = new THREE.Mesh(floorGeo, floorMat);
	floor.rotation.x = -Math.PI / 2;
	floor.position.set(0, -0.05, -10); // Center z=-10. Lowered Y to -0.05 to avoid Z-fighting with Lobby Floor
	facadeGroup.add(floor);

	// Floor decorative strip (center path)
	const pathGeo = new THREE.PlaneGeometry(4, 24);
	const pathMat = new THREE.MeshBasicMaterial({
		color: 0xffd700, // Gold
		transparent: true,
		opacity: 0.2
	});
	const path = new THREE.Mesh(pathGeo, pathMat);
	path.rotation.x = -Math.PI / 2;
	path.position.set(0, 0.01, -10);
	facadeGroup.add(path);


	// --- 2. Illuminated Column Colonnade ---
	// Columns along the path (-18 to -6)
	const colGeo = new THREE.CylinderGeometry(0.4, 0.4, 5, 32);
	const colMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.5 });
	const neonMat = new THREE.MeshBasicMaterial({ color: 0x00ffff }); // Cyan neon bands

	for (let z = -6; z >= -18; z -= 4) {
		// Left Column
		const cL = new THREE.Mesh(colGeo, colMat);
		cL.position.set(-3, 2.5, z);
		facadeGroup.add(cL);

		// Right Column
		const cR = new THREE.Mesh(colGeo, colMat);
		cR.position.set(3, 2.5, z);
		facadeGroup.add(cR);

		// Neon Rings on Columns
		const ring = new THREE.TorusGeometry(0.45, 0.05, 8, 32);
		const rL = new THREE.Mesh(ring, neonMat);
		rL.rotation.x = Math.PI / 2;
		rL.position.set(-3, 4, z);
		facadeGroup.add(rL);

		const rR = new THREE.Mesh(ring, neonMat);
		rR.rotation.x = Math.PI / 2;
		rR.position.set(3, 4, z);
		facadeGroup.add(rR);

		// Ceiling Arches connecting columns
		const archCurve = new THREE.CatmullRomCurve3([
			new THREE.Vector3(-3, 5, z),
			new THREE.Vector3(0, 7, z),
			new THREE.Vector3(3, 5, z)
		]);
		const archGeo = new THREE.TubeGeometry(archCurve, 20, 0.2, 8, false);
		const archMat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.8, roughness: 0.2 });
		const arch = new THREE.Mesh(archGeo, archMat);
		facadeGroup.add(arch);

		// Point Lights at each arch
		const pLight = new THREE.PointLight(0xffaa00, 2, 8);
		pLight.position.set(0, 6, z);
		facadeGroup.add(pLight);
	}


	// --- 3. Grand Gate Structure (at z=0 relative to group) ---
	// Main Frame
	const gateGeo = new THREE.BoxGeometry(10, 8, 1);

	// User Request: Dark Gray Marble
	const marbleTex = createMarbleTexture();
	const gateMat = new THREE.MeshStandardMaterial({
		map: marbleTex,
		color: 0x444444, // Dark Base
		roughness: 0.2, // Polished
		metalness: 0.1
	});

	// Create a hole for the door (using separate pieces since boolean is hard)
	// Left Pillar
	const gLeft = new THREE.Mesh(new THREE.BoxGeometry(3, 8, 1), gateMat);
	gLeft.position.set(-3.5, 4, 0);
	facadeGroup.add(gLeft);

	// Right Pillar
	const gRight = new THREE.Mesh(new THREE.BoxGeometry(3, 8, 1), gateMat);
	gRight.position.set(3.5, 4, 0);
	facadeGroup.add(gRight);

	// Top Lintel
	const gTop = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 1), gateMat);
	gTop.position.set(0, 6.5, 0); // 5 to 8
	facadeGroup.add(gTop);

	// Gate Signage (Removed as per request)
	// Facade simplified


	// 4. Sliding Doors
	// Corridor Width is 4m. Door should be 4m total.
	const doorGeo = new THREE.PlaneGeometry(2.0, 5); // 2 doors, width 2.0 each = 4m opening (Matches Corridor)

	// User Request: Brass/Gold Coated Door
	const doorMat = new THREE.MeshPhysicalMaterial({
		color: 0xd4af37, // Brass/Gold
		metalness: 0.9,
		roughness: 0.2,
		clearcoat: 0.5,
		clearcoatRoughness: 0.1,
		side: THREE.DoubleSide
	});

	const doorL = new THREE.Mesh(doorGeo, doorMat);
	doorL.position.set(-1.0, 2.5, 0); // Center at -1.0 

	const doorR = new THREE.Mesh(doorGeo, doorMat);
	doorR.position.set(1.0, 2.5, 0); // Center at 1.0 

	// Add metal frames to doors for detail (The door panel borders)
	const borderMat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.8, roughness: 0.5 });
	const borderL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 5, 0.15), borderMat);
	borderL.position.set(-0.95, 0, 0);
	doorL.add(borderL);

	const borderR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 5, 0.15), borderMat);
	borderR.position.set(0.95, 0, 0);
	doorR.add(borderR);


	// --- Surrounding Door Frame (On the Wall) ---
	// Framing the 4m x 5m opening
	// Fix Z-Fighting: Move frame FORWARD by significant amount so it sits ON TOP of the wall, not inside.
	// Wall is depth 1.0 (from -0.5 to +0.5). Front face is at +0.5.
	// Frame should start at +0.5.
	const frameThick = 0.3;
	const frameDepth = 0.4; // Protrudes 0.4m
	const wallFrameMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.6, roughness: 0.4 }); // Dark Iron

	// Top Frame
	const fTop = new THREE.Mesh(new THREE.BoxGeometry(4 + frameThick * 2, frameThick, frameDepth), wallFrameMat);
	fTop.position.set(0, 5 + frameThick / 2, 0.5 + frameDepth / 2); // Z = 0.5 (Wall Face) + Half Frame Depth
	facadeGroup.add(fTop);

	// Left Frame
	const fLeft = new THREE.Mesh(new THREE.BoxGeometry(frameThick, 5, frameDepth), wallFrameMat);
	fLeft.position.set(-(2 + frameThick / 2), 2.5, 0.5 + frameDepth / 2);
	facadeGroup.add(fLeft);

	// Right Frame
	const fRight = new THREE.Mesh(new THREE.BoxGeometry(frameThick, 5, frameDepth), wallFrameMat);
	fRight.position.set(+(2 + frameThick / 2), 2.5, 0.5 + frameDepth / 2);
	facadeGroup.add(fRight);


	facadeGroup.add(doorL);
	facadeGroup.add(doorR);

	// Store for animation
	// Note: We need to make sure 'doorL' and 'doorR' are accessible if we animate them. 
	// The existing code likely accesses them by name or traverses.
	doorL.name = 'doorLeft';
	doorR.name = 'doorRight';

	// Expose for control
	grandEntranceDoors = { left: doorL, right: doorR, isOpen: false };

	function createMarbleTexture() {
		const canvas = document.createElement('canvas');
		canvas.width = 512;
		canvas.height = 512;
		const ctx = canvas.getContext('2d');

		// Dark Base
		ctx.fillStyle = '#333333';
		ctx.fillRect(0, 0, 512, 512);

		// White/Grey Veins
		ctx.strokeStyle = '#666666';
		ctx.lineWidth = 2;

		for (let i = 0; i < 20; i++) {
			ctx.beginPath();
			let x = Math.random() * 512;
			let y = Math.random() * 512;
			ctx.moveTo(x, y);
			for (let j = 0; j < 10; j++) {
				x += (Math.random() - 0.5) * 100;
				y += (Math.random() - 0.5) * 100;
				ctx.lineTo(x, y);
			}
			ctx.stroke();
		}

		// Noise
		const idata = ctx.getImageData(0, 0, 512, 512);
		const data = idata.data;
		for (let i = 0; i < data.length; i += 4) {
			const noise = (Math.random() - 0.5) * 20;
			data[i] += noise;
			data[i + 1] += noise;
			data[i + 2] += noise;
		}
		ctx.putImageData(idata, 0, 0);

		const tex = new THREE.CanvasTexture(canvas);
		tex.colorSpace = THREE.SRGBColorSpace;
		return tex;
	}

	// Animation: Slide Open Smoothly - REMOVED (Controlled by script later)
	// openGrandEntrance();
}

let grandEntranceDoors = null;

function openGrandEntrance() {
	if (!grandEntranceDoors) return;
	grandEntranceDoors.isOpen = true;
	const doorL = grandEntranceDoors.left;
	const doorR = grandEntranceDoors.right;

	const startTime = performance.now();
	const duration = 2500; // 2.5s

	const animate = () => {
		const now = performance.now();
		const t = Math.min((now - startTime) / duration, 1);
		// Ease Out Quad
		const ease = 1 - (1 - t) * (1 - t);

		// Slide Out (Open)
		// Closed: -1.0, 1.0
		// Need to clear 2m each side. Target: -3.0, 3.0. Move: 2.0
		doorL.position.x = -1.0 - (ease * 2.0);
		doorR.position.x = 1.0 + (ease * 2.0);

		if (t < 1) requestAnimationFrame(animate);
	};
	animate();
}

function closeGrandEntrance() {
	if (!grandEntranceDoors || !grandEntranceDoors.isOpen) return;
	console.log("Closing Grand Entrance Doors...");
	grandEntranceDoors.isOpen = false;
	const doorL = grandEntranceDoors.left;
	const doorR = grandEntranceDoors.right;

	const startTime = performance.now();
	const duration = 2000; // 2s

	const animate = () => {
		const now = performance.now();
		const t = Math.min((now - startTime) / duration, 1);
		// Ease Out Quad
		const ease = 1 - (1 - t) * (1 - t);

		// Slide In (Close)
		// Open: -3.0, 3.0. Target: -1.0, 1.0
		doorL.position.x = -3.0 + (ease * 2.0);
		doorR.position.x = 3.0 - (ease * 2.0);

		if (t < 1) requestAnimationFrame(animate);
	};
	animate();
}

// --- Google Gemini API Integration ---

document.getElementById('btn-test-api')?.addEventListener('click', async () => {
	if (typeof GEMINI_API_KEY === 'undefined' || GEMINI_API_KEY.includes('여기에')) {
		alert('config.js 파일에 올바른 API 키를 입력해주세요!');
		return;
	}

	const button = document.getElementById('btn-test-api');
	const originalText = button.innerText;
	button.innerText = 'Testing...';
	button.disabled = true;

	try {
		const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=' + GEMINI_API_KEY, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				contents: [{
					parts: [{
						text: '예술 갤러리에 온 것을 환영한다는 짧은 인사말을 한국어로 해줘.'
					}]
				}]
			})
		});



		const data = await response.json();

		if (data.error) {
			throw new Error(data.error.message);
		}

		const text = data.candidates[0].content.parts[0].text;
		alert('Gemini 응답:\n\n' + text);

	} catch (error) {
		console.error('Gemini API Error:', error);
		alert('API 테스트 실패:\n' + error.message);
	} finally {
		button.innerText = originalText;
		button.disabled = false;
	}
});

function autoLoadGalleryConfig() {
	if (!window.GALLERY_CONFIG) return;

	// 1. Images
	if (window.GALLERY_CONFIG.autoLoad && window.GALLERY_CONFIG.folders) {
		console.log("Auto-loading default gallery...");
		const flatFiles = [];
		try {
			// Flatten
			Object.keys(window.GALLERY_CONFIG.folders).forEach(folderName => {
				const paths = window.GALLERY_CONFIG.folders[folderName];
				if (Array.isArray(paths)) {
					paths.forEach(path => {
						flatFiles.push(path);
					});
				}
			});
		} catch (err) {
			console.warn("Error parsing GALLERY_CONFIG folders:", err);
		}

		if (flatFiles.length > 0) {
			analyzeImages(flatFiles).then(specs => {
				if (specs.length === 0) {
					console.warn("Auto-load: No valid images found.");
					return;
				}
				const layout = calculateLayout(specs);
				savedImageSpecs = specs;
				savedLayout = layout;

				if (layout.numRooms !== roomPlacements.length) {
					buildGallery(layout.numRooms);
					createRoomNavigation(layout.numRooms);
				}

				renderGallery(layout.placements).then(() => {
					state.isGalleryReady = true;
					updateTourUI();
					renderMinimapGrid();
					updateTextureLoading(true);
					console.log("Auto-load complete.");
				});
			});
		}
	}

	// 2. Music
	if (window.GALLERY_CONFIG.bgm && Array.isArray(window.GALLERY_CONFIG.bgm) && window.GALLERY_CONFIG.bgm.length > 0) {
		console.log("Auto-loading background music...");
		musicState.playlist = window.GALLERY_CONFIG.bgm;
		// Try to play (might be blocked by browser policy until user interacts)
		playTrack(0);
	}
}

function initAppDirectly() {
	console.log("Initializing App Directly...");
	state.isIntroActive = true; // Start Intro Mode (Blocks UI)

	// 1. Reset State - Start from South of Building Entrance (건물 입구 남쪽 멀리)
	state.position.set(0, 1.6, -50); // 건물 정면 남쪽 (-50)에서 시작
	state.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');
	camera.position.copy(state.position);
	camera.rotation.set(INITIAL_ROTATION.x, INITIAL_ROTATION.y, INITIAL_ROTATION.z, 'YXZ');

	// 2. Build Default Gallery (Empty)
	roomPlacements = [];
	const defaultRooms = 100; // Always 100 rooms
	for (let i = 0; i < defaultRooms; i++) {
		roomPlacements[i] = [];
	}

	buildGallery(defaultRooms);
	createRoomNavigation(defaultRooms);
	createGrandEntrance();

	// Initialize Garden Module
	if (typeof GardenModule !== 'undefined') {
		GardenModule.init(scene, 0); // centerZ = 0 (lobby position)
	}

	// Create Global Sky Dome (Visible from Garden)
	createGlobalSkyDome();
}

// 정원 하늘용 별도 텍스처 생성 함수
function createGardenSkyTexture() {
	gardenTextureCanvas = document.createElement('canvas');
	gardenTextureCanvas.width = 1024;
	gardenTextureCanvas.height = 1024;
	gardenTextureCtx = gardenTextureCanvas.getContext('2d');

	// 정원 하늘용 파티클 초기화 (실내의 1/2)
	gardenParticles = [];
	const count = 900; // 1800 / 2 = 900
	for (let i = 0; i < count; i++) {
		const x = Math.random() * 1024;
		const y = Math.random() * 1024;
		let baseSize = Math.random() * 0.15 + 0.05;
		let hue = Math.random() * 360;
		let sat = 100;
		let light = 60 + Math.random() * 10;
		let speed = 5.0 + Math.random() * 10.0;
		const shape = Math.random() < 0.1 ? 'sparkle' : 'circle';

		gardenParticles.push({
			x, y, baseSize, maxSize: baseSize * 3.0,
			hue, sat, light,
			phase: Math.random() * Math.PI * 2,
			speed,
			shape,
			isTwinkling: Math.random() < 0.012 // 반짝임 비율 1/5
		});
	}

	// 초기 렌더링
	updateGardenSkyTexture(0);

	gardenTexture = new THREE.CanvasTexture(gardenTextureCanvas);
	gardenTexture.wrapS = THREE.RepeatWrapping;
	gardenTexture.wrapT = THREE.RepeatWrapping;
	gardenTexture.repeat.set(10, 10); // 구체 크기에 맞춰 반복
	gardenTexture.needsUpdate = true;
	return gardenTexture;
}

// 정원 하늘용 텍스처 업데이트 함수
function updateGardenSkyTexture(time) {
	if (!gardenTextureCtx || !gardenTextureCanvas) return;

	const width = gardenTextureCanvas.width;
	const height = gardenTextureCanvas.height;

	// 배경 완전 투명 (하늘 배경이 보이도록)
	gardenTextureCtx.clearRect(0, 0, width, height);

	// 파티클 렌더링
	if (!particleEnabled) {
		// 파티클 비활성화
	} else {
		const strobeIndex = Math.floor(Math.random() * gardenParticles.length);

		gardenParticles.forEach((particle, index) => {
			// 정원 하늘 파티클 크기 (기본 크기의 2배)
			let currentSize = particle.baseSize * 3.0 * 2.0;

			// Pulse (Light Only)
			const maskWave = Math.sin(time * 0.5 + particle.phase * 7.0);
			const isTwinklingNow = maskWave > 0.9;
			const pulse = isTwinklingNow ? Math.sin(time * particle.speed + particle.phase) : 0;

			// 명도만 변경
			let currentLight = 60 + pulse * 10;
			currentSize = Math.max(0.2, currentSize);

			// 파티클 색상
			gardenTextureCtx.fillStyle = `hsla(${particle.hue}, ${particle.sat}%, ${currentLight}%, 1.0)`;
			gardenTextureCtx.beginPath();

			if (particle.shape === 'sparkle') {
				const r = currentSize * 2.5;
				const cx = particle.x;
				const cy = particle.y;
				gardenTextureCtx.moveTo(cx, cy - r);
				gardenTextureCtx.quadraticCurveTo(cx + r * 0.1, cy - r * 0.1, cx + r, cy);
				gardenTextureCtx.quadraticCurveTo(cx + r * 0.1, cy + r * 0.1, cx, cy + r);
				gardenTextureCtx.quadraticCurveTo(cx - r * 0.1, cy + r * 0.1, cx - r, cy);
				gardenTextureCtx.quadraticCurveTo(cx - r * 0.1, cy - r * 0.1, cx, cy - r);
				gardenTextureCtx.closePath();
			} else {
				gardenTextureCtx.arc(particle.x, particle.y, currentSize, 0, Math.PI * 2);
			}
			gardenTextureCtx.fill();

			// Glow
			gardenTextureCtx.shadowBlur = 8;
			gardenTextureCtx.shadowColor = `hsl(${particle.hue}, 100%, ${Math.min(100, currentLight + 20)}%)`;
			gardenTextureCtx.fill();
			gardenTextureCtx.shadowBlur = 0;
		});
	}

	if (gardenTexture) {
		gardenTexture.needsUpdate = true;
	}
}

function createGlobalSkyDome() {
	// Radius 500m Sphere
	const skyGeo = new THREE.SphereGeometry(500, 32, 32);

	// 정원 하늘용 별도 텍스처 생성
	const gardenSkyTexture = createGardenSkyTexture();

	const skyMat = new THREE.MeshBasicMaterial({
		map: gardenSkyTexture, // 정원 하늘용 별도 텍스처 사용
		transparent: true,
		opacity: 1.0,
		side: THREE.BackSide,
		fog: false,
		blending: THREE.AdditiveBlending
	});

	// 정원 하늘: 파티클이 보이도록 설정
	const sky = new THREE.Mesh(skyGeo, skyMat);
	sky.position.set(0, 0, 0);
	scene.add(sky);

	// 정원 하늘 업데이트 (파티클 애니메이션)
	window.globalSky = sky;
	window.globalSkyMaterial = skyMat;

	console.log("정원 하늘 생성 완료 - 별도 파티클 텍스처 적용됨, 파티클 수:", gardenParticles.length);



	const loader = document.getElementById('loading-overlay');
	if (loader) {
		loader.classList.add('hidden');
		loader.style.display = 'none';
	}

	showUI(); // Will be blocked by isIntroActive flag now

	// 4. Update Initial Render
	initFloorMaterials();

	if (inputs.floorType) inputs.floorType.value = state.floorType;
	if (inputs.wallType) inputs.wallType.value = state.wallType;

	// if (state.wallDesignEnabled) updateWalls();
	updateFloors();

	// Auto-load Config/Content
	setupTourMenuListeners();

	// Auto-load Config/Content
	// Auto-load Config/Content removed as per request
	// autoLoadGalleryConfig();

	// 5. Auto Walk-In Sequence with 3s Delay Logic

	// Hide Minimap/Audio/TourMenu/Radar initially
	const minimap = document.getElementById('minimap-container');
	const audioControls = document.getElementById('audio-controls');
	const tourMenu = document.getElementById('tour-menu-panel');
	const radar = document.getElementById('radar-container');
	const gardenMinimap = document.getElementById('garden-minimap-container');

	if (minimap) minimap.style.opacity = '0';
	if (audioControls) audioControls.style.opacity = '0';
	if (tourMenu) tourMenu.style.opacity = '0';
	if (radar) radar.style.opacity = '0';
	if (gardenMinimap) gardenMinimap.style.opacity = '0'; // 정원 미니맵도 초기 숨김

	// Wait State
	let isWaiting = false; // User Request: No wait on startup
	const waitDuration = 0; // Immediate entry

	// Sequence Function (Reusable)
	const runEntrySequence = () => {
		console.log("Running Entry Sequence...");

		// Ensure we are truly stopping any previous timers logic
		isWaiting = false;
		// clearTimeout(autoEntryTimer); // Removed as autoEntryTimer is no longer defined

		// Clean listeners
		window.removeEventListener('click', interruptHandler);
		window.removeEventListener('keydown', interruptHandler);

		// FORCE Reset Position for consistency if sequence restarts
		// But only if we are significantly far away (e.g. from file load reset)
		// Actually, let's trust we are at -16 or close, or just move from wherever?
		// Better to force reset to start if we want the full experience
		// state.position.set(0, 1.6, -16); 
		// camera.position.copy(state.position);


		// Phase 1: Walk straight North to Building (남쪽에서 북쪽으로 직진)
		state.autoMoveQueue = [];

		// Step 1: 북쪽(앞)으로 직진 - 건물 입구 앞까지
		state.autoMoveQueue.push({
			action: 'moveTo',
			pos: new THREE.Vector3(0, 1.6, -16), // 건물 입구 앞까지 직진
			speedFactor: 0.5,
			onComplete: () => {
				// Step 2: 건물 입구 가까이 이동
				state.autoMoveQueue.push({
					action: 'moveTo',
					pos: new THREE.Vector3(0, 1.6, -11),
					speedFactor: 0.6,
					onComplete: () => {
						openGrandEntrance(); // Phase 3: Open

						// Phase 4: Walk into Observation Waiting Point (Internal Observation Waiting Point)
						// 파일 로드 후 시작점과 동일한 위치(INITIAL_POSITION)로 이동
						state.autoMoveQueue.push({
							action: 'moveTo',
							pos: INITIAL_POSITION.clone(), // Z = -4
							speedFactor: 0.6,
							onComplete: () => {
								console.log("Arrived at Internal Observation Waiting Point (Z = -4)");
								closeGrandEntrance(); // 5. Close

								// 6. Reveal UI
								state.isIntroActive = false;
								if (minimap) { minimap.style.transition = 'opacity 1.5s'; minimap.style.opacity = '1'; }
								if (audioControls) { audioControls.style.transition = 'opacity 1.5s'; audioControls.style.opacity = '1'; }
								if (tourMenu) { tourMenu.style.transition = 'opacity 1.5s'; tourMenu.style.opacity = '1'; }
								if (radar) { radar.style.transition = 'opacity 1.5s'; radar.style.opacity = '0.8'; }

								showUI();

								// 7. Check Content & Auto Tour
								console.log("Entry Sequence Complete. Checking for auto-tour conditions...");

								// Only if files are loaded
								if (roomPlacements && roomPlacements.length > 1 && roomPlacements[1].length > 0) {
									console.log("Files detected. Preparing Auto-Tour...");
									// Ensure Tour IS OFF first to allow Toggle to turn it ON
									state.isTourActive = false;

									// Wait a moment then start
									setTimeout(() => {
										console.log("Auto-starting Tour now.");
										toggleTourBehavior();
									}, 1000);
								} else {
									console.log("No files loaded. Waiting in Lobby.");
								}
							}
						});
						state.isAutoMoving = true;
					}
				});
				state.isAutoMoving = true;
			}
		});
		state.isAutoMoving = true;
	};

	// Interrupt Handler
	const interruptHandler = () => {
		// New Logic: If user clicks and we are NOT ready with files, open dialog BUT keep moving.
		if (!state.isGalleryReady) {
			console.log("User Clicked: Triggering Background File Load...");

			const folderInput = document.getElementById('folder-input');
			if (folderInput) {
				folderInput.click();
				// Note: We do NOT stop the entry sequence.
				// The sequence continues (Walking into lobby).
				// When user selects files, 'change' event fires -> processGallery() runs in background.
				// processGallery checks isIntroActive and avoids resetting camera.
			}
		}
	};

	window.addEventListener('click', interruptHandler);
	window.addEventListener('keydown', interruptHandler);

	// Start Entry Immediately
	runEntrySequence();

	// Initialize Garden Tour Controls (Mouse Interaction) - via Module
	state.isGardenPaused = false;
	if (typeof GardenModule !== 'undefined' && GardenModule.initTourControls) {
		GardenModule.initTourControls(state, camera);
	}
}

// --- Garden Tour Interaction ---
// Moved to garden.js (GardenModule.initTourControls)



// Call Init
// Init call moved to end of file

// ==========================================================================
// 🎵 MUSIC PLAYER & VISUALIZER ENGINE
// ==========================================================================

const musicState = {
	audioCtx: null,
	analyser: null,
	source: null,
	audioElement: new Audio(),
	playlist: [],
	currentIndex: 0,
	isPlaying: false,
	dataArray: null,
	bufferLength: 0,
	visualizerCanvas: null,
	visualizerCtx: null,
	autoReplay: localStorage.getItem('autoReplayMusic') === 'true' // Auto replay 설정
};

// Initialize Music System
function initMusicSystem() {
	// Re-query Elements here to ensure they exist
	musicState.visualizerCanvas = document.getElementById('audio-visualizer');
	musicState.visualizerCtx = musicState.visualizerCanvas ? musicState.visualizerCanvas.getContext('2d') : null;

	// 1. Event Listeners for UI
	const musicInput = document.getElementById('music-folder-input');
	const mainFolderInput = document.getElementById('folder-input');
	const btnSelectMusic = document.getElementById('btn-select-music');
	const btnAudioToggle = document.getElementById('btn-audio-toggle');
	const ctxMusic = document.getElementById('ctx-music');

	// Settings Button
	if (btnSelectMusic && musicInput) {
		btnSelectMusic.addEventListener('click', () => {
			musicInput.click();
		});
	}

	// Context Menu Item
	if (ctxMusic && musicInput) {
		ctxMusic.addEventListener('click', () => {
			musicInput.click();
			document.getElementById('context-menu').classList.add('hidden'); // Close menu
		});
	}

	// Dedicated Music File Input Change
	if (musicInput) {
		musicInput.addEventListener('change', (e) => {
			handleMusicFiles(e.target.files, true); // Alert if empty
		});
	}

	// Main Gallery Folder Input Change (Dual Purpose)
	if (mainFolderInput) {
		mainFolderInput.addEventListener('change', (e) => {
			// Silently check for music and add to playlist if found
			handleMusicFiles(e.target.files, false);
		});
	}

	// Play/Pause Toggle
	if (btnAudioToggle) {
		btnAudioToggle.addEventListener('click', () => {
			toggleMusicPlayback();

			// 🎵 Play 버튼 클릭 시 Auto Replay 자동 활성화
			if (musicState.playlist.length > 0 && !musicState.audioElement.paused) {
				const checkAutoReplay = document.getElementById('check-auto-replay-music');
				if (checkAutoReplay && !checkAutoReplay.checked) {
					checkAutoReplay.checked = true;
					musicState.autoReplay = true;
					localStorage.setItem('autoReplayMusic', 'true');
					console.log('🎵 Auto Replay 자동 활성화');
				}
			}
		});
	}

	// Auto Replay Checkbox
	const checkAutoReplay = document.getElementById('check-auto-replay-music');
	if (checkAutoReplay) {
		// 초기값 설정
		checkAutoReplay.checked = musicState.autoReplay;

		// 변경 이벤트
		checkAutoReplay.addEventListener('change', (e) => {
			musicState.autoReplay = e.target.checked;
			localStorage.setItem('autoReplayMusic', e.target.checked);
			console.log(`🎵 Auto Replay: ${e.target.checked ? 'ON' : 'OFF'}`);
		});
	}

	// Audio Element Loading Events
	musicState.audioElement.addEventListener('ended', () => {
		// 한 곡만 있으면 무한 반복
		if (musicState.playlist.length === 1) {
			console.log('🔁 한 곡 무한 반복');
			playTrack(0);
		} else {
			playNextTrack();
		}
	});
	musicState.audioElement.addEventListener('play', () => updatePlayButtonState(true));
	musicState.audioElement.addEventListener('pause', () => updatePlayButtonState(false));

	// Start Visualizer Loop
	drawVisualizer();

	// 🎵 IndexedDB 초기화 및 자동 재생
	(async () => {
		try {
			await MusicStorage.init();

			// Auto Replay가 활성화되어 있으면 저장된 음악 로드
			if (musicState.autoReplay) {
				const savedMusic = await MusicStorage.loadMusic();

				if (savedMusic && savedMusic.file) {
					console.log('🎵 저장된 음악 자동 재생 시작...');

					// 단일 파일 플레이리스트 생성
					musicState.playlist = [savedMusic.file];
					musicState.currentIndex = 0;

					// 자동 재생
					setTimeout(() => {
						playTrack(0);

						const trackInfo = document.getElementById('current-music-track');
						if (trackInfo) {
							trackInfo.textContent = `Auto: ${savedMusic.fileName}`;
						}
					}, 1000); // 1초 후 재생 (UI 초기화 대기)
				} else {
					console.log('저장된 음악 없음 - 폴더 선택 필요');
				}
			}

			// 저장 공간 정보 출력
			const storageInfo = await MusicStorage.getStorageInfo();
			if (storageInfo.count > 0) {
				console.log(`💾 저장된 음악: ${storageInfo.count}곡, 총 ${storageInfo.totalSizeMB} MB`);
			}
		} catch (error) {
			console.error('MusicStorage 초기화 실패:', error);
		}
	})();
}

// --- Global Minimap Navigation Setup (IIFE) ---
(function setupMinimapNav() {
	return; // DISABLED due to duplication with line 4023 fix

	function attachMinimapListener() {
		const minimapCanvas = document.getElementById('minimap');
		if (!minimapCanvas) {
			console.log("Minimap canvas NOT found during attachment.");
			return;
		}

		console.log("Minimap Navigation Listener Attached (Global - Robust)");

		// Remove existing listener if any (to prevent duplicates if re-run) to be safe, though anonymous funcs can't be removed easily.
		// Since this is IIFE running once, it's fine.

		minimapCanvas.addEventListener('click', (e) => {
			// Get click coordinates relative to canvas
			const rect = minimapCanvas.getBoundingClientRect();
			const x = e.clientX - rect.left;
			const y = e.clientY - rect.top;

			if (!state || !roomPlacements) {
				console.warn("Minimap clicked but state or roomPlacements not ready.");
				return;
			}

			// Logic matches updateMinimap drawing logic
			const scaleX = minimapCanvas.width / rect.width;
			const scaleY = minimapCanvas.height / rect.height;

			const finalX = x * scaleX;
			const finalY = y * scaleY;

			const cellSize = minimapCanvas.width / 10;

			// Col = X / CellSize
			const col = Math.floor(finalX / cellSize);
			// Row (from bottom) = 9 - Math.floor(Y / cellSize)
			const visualRow = Math.floor(finalY / cellSize);
			const row = 9 - visualRow;

			if (col >= 0 && col < 10 && row >= 0 && row < 10) {
				const roomIndex = col * 10 + row;
				console.log(`Minimap Click: Cell(${col},${row}) -> Room ${roomIndex}`);

				// Check availability
				if (roomPlacements[roomIndex] && roomPlacements[roomIndex].length > 0) {
					// Teleport!
					const targetZ = roomIndex * (ROOM_SIZE + CORRIDOR_LENGTH);
					console.log(`Teleporting to Room ${roomIndex} (Z: ${targetZ})`);
					moveToRoom(targetZ);
				} else {
					console.log("Room empty or invalid, navigation ignored.");
				}
			}
		});
	}

	if (document.readyState === 'loading') {
		window.addEventListener('DOMContentLoaded', attachMinimapListener);
	} else {
		// DOM already ready
		attachMinimapListener();
	}
})();

function handleMusicFiles(fileList, alertIfEmpty = true) {
	const files = Array.from(fileList).filter(file => file.type.startsWith('audio/'));
	if (files.length === 0) {
		if (alertIfEmpty) alert("No audio files found in the selected folder.");
		return;
	}

	// Sort alphabetically
	files.sort((a, b) => a.name.localeCompare(b.name));

	musicState.playlist = files;
	musicState.currentIndex = 0;

	// Initial Play
	playTrack(0);

	// Update Settings UI Text
	const count = files.length;
	const currentTrackLabel = document.getElementById('current-music-track');
	if (currentTrackLabel) currentTrackLabel.textContent = `${count} tracks loaded. Playing: ${files[0].name}`;
}

function initAudioContext() {
	if (!musicState.audioCtx) {
		const AudioContext = window.AudioContext || window.webkitAudioContext;
		musicState.audioCtx = new AudioContext();
		musicState.analyser = musicState.audioCtx.createAnalyser();
		musicState.analyser.fftSize = 256; // Fast small buffer for smooth wave
		musicState.bufferLength = musicState.analyser.frequencyBinCount;
		musicState.dataArray = new Uint8Array(musicState.bufferLength);

		// Connect Audio Element to Analyser -> Destination
		try {
			musicState.source = musicState.audioCtx.createMediaElementSource(musicState.audioElement);
			musicState.source.connect(musicState.analyser);
			musicState.analyser.connect(musicState.audioCtx.destination);
		} catch (e) {
			console.warn("MediaElementSource connection failed (already connected?)", e);
		}
	} else if (musicState.audioCtx.state === 'suspended') {
		musicState.audioCtx.resume();
	}
}

function playTrack(index) {
	if (index < 0 || index >= musicState.playlist.length) {
		index = 0; // Loop back
	}

	musicState.currentIndex = index;
	const file = musicState.playlist[index];
	const fileURL = URL.createObjectURL(file);
	const displayName = file.name.replace(/\.[^/.]+$/, ''); // Remove extension

	// Stop current if playing
	if (!musicState.audioElement.paused) {
		musicState.audioElement.pause();
	}

	initAudioContext(); // Ensure Context is ready

	musicState.audioElement.src = fileURL;
	musicState.audioElement.play().catch(e => console.log("Auto-play blocked (interaction needed):", e));
	musicState.isPlaying = true;

	// Update UI Text
	const currentTrackLabel = document.getElementById('current-music-track');
	if (currentTrackLabel) currentTrackLabel.textContent = `Playing: ${displayName}`;

	// 🎵 Auto Replay: IndexedDB에 음악 파일 저장
	if (musicState.autoReplay) {
		(async () => {
			try {
				await MusicStorage.saveMusic(file, index);
				console.log(`💾 IndexedDB 저장 완료: ${displayName}`);
			} catch (error) {
				console.error('IndexedDB 저장 실패:', error);
			}
		})();

		// localStorage에도 메타데이터 저장 (호환성)
		const playlistNames = musicState.playlist.map(f => f.name);
		const saveData = {
			playlist: playlistNames,
			currentTrack: displayName,
			currentIndex: index,
			timestamp: Date.now()
		};
		localStorage.setItem('lastMusicPlaylist', JSON.stringify(saveData));
	}
}

function toggleMusicPlayback() {
	if (musicState.playlist.length === 0) {
		// 플레이리스트가 없으면 저장된 음악 로드 시도
		(async () => {
			try {
				const savedMusic = await MusicStorage.loadMusic();
				if (savedMusic && savedMusic.file) {
					musicState.playlist = [savedMusic.file];
					musicState.currentIndex = 0;
					playTrack(0);
				} else {
					console.log('재생할 음악이 없습니다.');
				}
			} catch (error) {
				console.error('음악 로드 실패:', error);
			}
		})();
		return;
	}

	initAudioContext();

	if (musicState.audioElement.paused) {
		musicState.audioElement.play();
		musicState.isPlaying = true;
	} else {
		musicState.audioElement.pause();
		musicState.isPlaying = false;
	}
}

function playNextTrack() {
	// 한 곡만 있으면 반복
	if (musicState.playlist.length === 1) {
		playTrack(0);
	} else {
		playTrack(musicState.currentIndex + 1);
	}
}

function updatePlayButtonState(isPlaying) {
	const btn = document.getElementById('btn-audio-toggle');
	if (!btn) return;

	if (isPlaying) {
		// Pause Icon
		btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;
		musicState.isPlaying = true;
	} else {
		// Play Icon
		btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
		musicState.isPlaying = false;
	}
}

function drawVisualizer() {
	requestAnimationFrame(drawVisualizer);

	const canvas = musicState.visualizerCanvas;
	const ctx = musicState.visualizerCtx;
	const analyser = musicState.analyser;

	if (!canvas || !ctx) return;

	const width = canvas.width;
	const height = canvas.height;

	// Clear
	ctx.clearRect(0, 0, width, height);

	if (!musicState.isPlaying || !analyser) {
		// Idle State (Small dots)
		ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
		for (let i = 0; i < width; i += 4) {
			ctx.fillRect(i, height - 2, 2, 2);
		}
		return;
	}

	// 1. Get Frequency Data for EQ
	analyser.getByteFrequencyData(musicState.dataArray);

	// 2. Configure Bars
	// Display 16 bars
	const barCount = 16;
	const gap = 2;
	const barWidth = (width - ((barCount - 1) * gap)) / barCount;

	// Use Full Spectrum (0 - 22kHz)
	// Evenly distribute the 128 data points across 16 bars (8 points per bar)
	const step = Math.floor(musicState.bufferLength / barCount);

	for (let i = 0; i < barCount; i++) {
		// Average the values in this frequency step
		let value = 0;
		for (let j = 0; j < step; j++) {
			value += musicState.dataArray[(i * step) + j];
		}
		value = value / step;

		// Logarithmic Boost for High Frequencies
		// Higher frequencies usually have lower amplitude in music, so we boost them visualy.
		// Boost ranges from 1.0 (Bass) to 2.5 (Highs)
		const boost = 1.0 + (i / barCount) * 1.5;
		const percent = Math.min((value / 255) * boost, 1.0);
		const barHeight = Math.max(percent * height, 2); // Min height 2px

		// Color: Gradient from Cyan to Purple based on height
		const hue = 180 + (percent * 60); // 180 (Cyan) -> 240 (Blue) -> Purple
		ctx.fillStyle = `hsla(${hue}, 100%, 65%, 0.9)`;

		// Draw Bar (Bottom Aligned)
		const x = i * (barWidth + gap);
		const y = height - barHeight;

		// Rounded top rect
		ctx.fillRect(x, y, barWidth, barHeight);
	}
}

// Call Init immediately
// Call Init immediately
initMusicSystem();

// Expose App to Window for Settings.js
window.GalleryApp = {
	state: state,
	camera: camera,
	scene: scene,
	updateWalls: () => {
		// Rebuild logic wrapper if needed, but buildGallery handles it. 
		// Actually updateWalls needs to just update materials or call buildGallery?
		// Existing code uses buildGallery(state.currNumRooms??) or just reload?
		// Let's refer to what settings.js expects: App.updateWalls()
		// In my memory, updateWalls just updates materials on existing meshes.
		// I will create simple wrappers if the functions don't exist globally with those names.
		// But wait, updateWalls was NOT defined in the snippet I saw?
		// I saw updateFloors and updateCorridorFloors.
		// Let's check if updateWalls exists.
		if (typeof updateWalls === 'function') updateWalls();
		else {
			// Fallback: reload materials manually (implementation below)
			roomGroups.forEach(g => {
				g.children.forEach(c => {
					if (c.userData.type === 'wall') {
						c.material = getWallMaterial();
					}
				});
				// Also update collider walls internal doors?
				// Just simple visual update
			});
		}
	},
	updateFloors: updateFloors,
	updateCorridorFloors: updateCorridorFloors,
	initCeilingParticles: initCeilingParticles,
	updateSky: updateSky,
	updatePhotoScale: () => {
		// Placeholder if not defined
	}
};

function createSlidingDoor(group, z) {
	// Sliding Door Group
	const doorGroup = new THREE.Group();
	doorGroup.position.set(0, 0, z);
	group.add(doorGroup);

	// Material: Dark Frosted Glass (Blocks View but looks premium)
	const doorMat = new THREE.MeshPhysicalMaterial({
		color: 0x111111,
		metalness: 0.9,
		roughness: 0.2,
		transmission: 0.2, // Low transparency to block view
		thickness: 0.1,
		clearcoat: 1.0
	});

	const doorW = CORRIDOR_WIDTH / 2;
	const doorH = ROOM_HEIGHT;
	const doorD = 0.05;

	// Left Panel
	const leftPanel = new THREE.Mesh(sharedBoxGeo, doorMat);
	leftPanel.scale.set(doorW, doorH, doorD);
	// Initial: Closed (x = -doorW/2)
	leftPanel.position.set(-doorW / 2, doorH / 2, 0);
	doorGroup.add(leftPanel);

	// Right Panel
	const rightPanel = new THREE.Mesh(sharedBoxGeo, doorMat);
	rightPanel.scale.set(doorW, doorH, doorD);
	// Initial: Closed (x = doorW/2)
	rightPanel.position.set(doorW / 2, doorH / 2, 0);
	doorGroup.add(rightPanel);

	// Add to update list
	doors.push({
		group: doorGroup,
		absoluteZ: group.position.z + z, // group.position.z is Room Offset. z is local centerZ.
		leftPanel: leftPanel,
		rightPanel: rightPanel,
		width: doorW,
		isOpen: false
	});
}



// Call Init
initAppDirectly();

// Tour Mode System Initialized
console.log('✅ Tour Mode System Initialized');
console.log('   - TOUR_MODE constants:', TOUR_MODE);
console.log('   - Current mode:', state.tourMode, '(정지)');
console.log('   - Legacy compatibility: enabled');
