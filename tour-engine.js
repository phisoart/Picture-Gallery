/**
 * tour-engine.js
 * 투어 동작 엔진: 입장, 전체보기, 근접보기, 집중보기, 퇴장 등
 * 투어의 세부적인 움직임과 시나리오를 담당합니다.
 */

const TourEngine = {

	// 초기화
	init() {
		console.log('🚀 Tour Engine Initialized');
	},

	// 액션 수행 (메인 진입점)
	performAction(action) {
		console.log(`🎬 Tour Action: ${action}`);

		// 공통: 현재 투어 상태 정리 (수동 모드 진입 시)
		// 단, 'auto'는 토글 방식이므로 예외
		if (action !== 'auto' && window.state.tourMode === window.TOUR_MODE.VIEWING) {
			// 자동 투어 모드였다면 끄고 수동 모드로 전환
			window.state.tourMode = window.TOUR_MODE.STANDBY;
			window.state.activeTourMode = null;
			const tourInfo = document.getElementById('tour-info');
			if (tourInfo) tourInfo.classList.remove('visible');
		}

		// 공통: 현재 모드 설정
		if (action !== 'auto' && action !== 'close') {
			window.state.activeTourMode = action;
			window.updateTourUI(); // script.js의 UI 업데이트 호출

			// 큐 초기화
			window.state.autoMoveQueue = [];
			window.state.currentCommand = null;
			// tourMode는 각 액션에서 필요시 설정
		}

		// 현재 방 정보 계산
		const ROOM_SIZE = window.ROOM_SIZE;
		const CORRIDOR_LENGTH = window.CORRIDOR_LENGTH;

		// 현재 위치 기준 방 인덱스
		let roomIndex = Math.max(0, Math.round(window.state.position.z / (ROOM_SIZE + CORRIDOR_LENGTH)));

		// 0번 방(로비)이 비어있으면 1번 방으로 처리 (스마트 보정)
		if (roomIndex === 0 && (!window.roomPlacements[0] || window.roomPlacements[0].length === 0)) {
			// 컨텐츠가 있는 첫 번째 방 찾기
			for (let i = 0; i < window.roomPlacements.length; i++) {
				if (window.roomPlacements[i] && window.roomPlacements[i].length > 0) {
					roomIndex = i;
					break;
				}
			}
		}

		const roomZ = roomIndex * (ROOM_SIZE + CORRIDOR_LENGTH);
		const center = new THREE.Vector3(0, window.state.eyeHeight, roomZ);

		// 액션별 로직 실행
		switch (action) {
			case 'enter':
				this.doEnter(roomIndex, center);
				break;
			case 'overview':
				this.doOverview(center);
				break;
			case 'wall':
				this.doWallView(roomIndex, center, roomZ);
				break;
			case 'focus':
				this.doFocus(roomIndex, center, roomZ);
				break;
			case 'exit':
				this.doExit(roomIndex, center);
				break;
			case 'auto':
				// script.js의 toggleTourBehavior 호출 (호환성 유지)
				if (typeof toggleTourBehavior === 'function') {
					toggleTourBehavior();
				}
				break;
			case 'close':
				this.doClose();
				break;
		}
	},

	// [입장]: 방 중심으로 이동 (이동 방향 보기)
	doEnter(roomIndex, center) {
		// 1. 컨텐츠가 있는 방인지 확인
		let targetIndex = roomIndex;
		if (!window.roomPlacements[targetIndex] || window.roomPlacements[targetIndex].length === 0) {
			// 다음 방 검색
			for (let i = targetIndex + 1; i < window.roomPlacements.length; i++) {
				if (window.roomPlacements[i] && window.roomPlacements[i].length > 0) {
					targetIndex = i;
					break;
				}
			}
		}

		const targetZ = targetIndex * (window.ROOM_SIZE + window.CORRIDOR_LENGTH);
		const targetPos = new THREE.Vector3(0, center.y, targetZ);

		// 이미 중심에 있다면 무시
		if (window.state.position.distanceTo(targetPos) < 0.1) {
			console.log("Already at center.");
			return;
		}

		// 이동 명령 (자동으로 이동 방향 봄)
		window.state.autoMoveQueue.push({
			action: 'moveTo',
			pos: targetPos,
			speedFactor: 1.0
		});

		// *중요*: 도착 후 회전 없음 (이동 방향 유지)
	},

	// [전체보기]: 제자리 회전
	doOverview(center) {
		// 1. 중심으로 이동 (필요 시)
		if (window.state.position.distanceTo(center) > 0.1) {
			window.state.autoMoveQueue.push({
				action: 'moveTo',
				pos: center,
				speedFactor: 1.0
			});
		}

		// 2. 360도 회전 (90도씩 4번)
		// 방향 랜덤 (왼쪽 or 오른쪽)
		const dir = Math.random() > 0.5 ? 1 : -1;
		const steps = 4;
		const angleStep = (Math.PI / 2) * dir;

		// 회전
		for (let i = 0; i < steps; i++) {
			window.state.autoMoveQueue.push({
				action: 'rotate',
				da: angleStep,
				turnFactor: 0.5
			});
		}

		// 잠시 대기
		window.state.autoMoveQueue.push({ action: 'wait', duration: 1000 });

		// 반대로 회전 (원위치)
		for (let i = 0; i < steps; i++) {
			window.state.autoMoveQueue.push({
				action: 'rotate',
				da: -angleStep,
				turnFactor: 0.5
			});
		}
	},

	// [근접보기]: 벽 따라 이동 (이동 시 이동 방향 봄, 도착 시 벽 봄)
	doWallView(roomIndex, center, roomZ) {
		const ROOM_SIZE = window.ROOM_SIZE;
		const halfSize = ROOM_SIZE / 2;
		const wallDist = window.state.tourViewDist || 2.0;
		const safe = Math.max(0.5, halfSize - wallDist);

		// 1. 중심으로 이동 (필요 시)
		if (window.state.position.distanceTo(center) > 0.1) {
			window.state.autoMoveQueue.push({
				action: 'moveTo',
				pos: center,
				speedFactor: 1.0
			});
		}

		// 2. 코너 방문
		const corners = [
			{ x: -safe, z: roomZ - safe, a: 0 },          // NW -> 북쪽 벽 보기 (0)
			{ x: safe, z: roomZ - safe, a: -Math.PI / 2 },  // NE -> 동쪽 벽 보기 (-PI/2)
			{ x: safe, z: roomZ + safe, a: Math.PI },     // SE -> 남쪽 벽 보기 (PI)
			{ x: -safe, z: roomZ + safe, a: Math.PI / 2 }   // SW -> 서쪽 벽 보기 (PI/2)
		];

		// 랜덤 시작점
		const startIndex = Math.floor(Math.random() * 4);

		for (let i = 0; i < 4; i++) {
			const idx = (startIndex + i) % 4;
			const c = corners[idx];

			// (1) 코너로 이동 (회전 명령 없음 -> 이동 방향 봄)
			window.state.autoMoveQueue.push({
				action: 'moveTo',
				pos: new THREE.Vector3(c.x, center.y, c.z),
				speedFactor: 0.5
			});

			// (2) 도착 후 벽 방향 회전
			window.state.autoMoveQueue.push({
				action: 'rotate',
				a: c.a,
				turnFactor: 1.0
			});

			// (3) 대기 (감상)
			window.state.autoMoveQueue.push({ action: 'wait', duration: 1000 });
		}

		// 3. 중앙 복귀 (이동 방향 봄)
		window.state.autoMoveQueue.push({
			action: 'moveTo',
			pos: center,
			speedFactor: 1.0
		});
	},

	// [집중보기]: 작품 앞 이동 (이동 시 이동 방향 봄, 도착 시 작품 봄)
	doFocus(roomIndex, center, roomZ) {
		const photos = window.roomPlacements[roomIndex] || [];

		// 작품 없으면 다음 방으로
		if (photos.length === 0) {
			this.doExit(roomIndex, center); // 재활용
			return;
		}

		// 1. 중심으로 이동
		window.state.autoMoveQueue.push({
			action: 'moveTo',
			pos: center,
			speedFactor: 1.0
		});

		// 2. 작품 선택
		const freq = (window.state.closeupFrequency !== undefined) ? window.state.closeupFrequency : 30;
		const targetCount = Math.max(1, Math.round(photos.length * (freq / 100)));
		const shuffled = [...photos].sort(() => Math.random() - 0.5);
		const selectedPhotos = shuffled.slice(0, targetCount);

		console.log(`[Focus] Selected ${targetCount} / ${photos.length} photos`);

		selectedPhotos.forEach(targetPhoto => {
			if (!targetPhoto || !targetPhoto.pos) return;

			// 위치 및 시선 계산
			const pX = parseFloat(targetPhoto.pos.x);
			const pY = targetPhoto.pos.y;
			const pZ = parseFloat(targetPhoto.pos.z);

			// 시청 거리 계산 (화면 꽉 차게)
			const fovRad = window.camera.fov * (Math.PI / 180);
			const aspect = window.innerWidth / window.innerHeight;
			const margin = 0.9;
			const pWidth = targetPhoto.width || 1.0;
			const pHeight = targetPhoto.height || 1.0;

			const minDistance = Math.max(
				pHeight / (Math.tan(fovRad / 2) * 2 * margin),
				pWidth / (Math.tan(fovRad / 2) * 2 * aspect * margin)
			);
			const viewDist = Math.max(minDistance, 0.5);

			// 접근 위치 계산
			let tx = pX, ty = pY, tz = pZ + roomZ, lookDir = 0;

			if (targetPhoto.wall === 'N') { // 북쪽 벽 (Z-)
				tz = (roomZ + pZ) + viewDist;
				lookDir = 0; // 남쪽 벽을 봄? 아니 북쪽 벽을 봐야함 (PI?) -> ThreeJS 좌표계 확인 필요
				// 초기설정: North Wall is at -Size/2. Looking at it means looking North (-Z).
				// 로비에서 북쪽(+Z)은 갤러리 입구. 남쪽(-Z)은 뒤.
				// 이 프로젝트 좌표계: North = -Z?
				// setupWalls: createWallWithDoor(..., -ROOM_SIZE/2, 'N') -> Z값이 0보다 작음.
				// 따라서 북쪽 벽을 보려면 -Z 방향(PI)을 봐야 함.
				// 기존 코드: lookDir = 0. 0은 +Z(South). 북쪽 벽을 보는데 +Z를 보면 등지는 것 아닌가?
				// 아, N 벽은 -Z에 있으니까 +Z에서 -Z를 봐야 함. 
				// 만약 player가 0도(South)를 보고 있다면... 잠시,
				// INITIAL_ROTATION = Math.PI (North).
				// 코드상 0 = South, PI = North.
				// N 벽(-Z)을 보려면 PI(North)를 봐야 함. 
				// 기존 로직: lookDir = 0. -> 아마 벽이 N이면 카메라는 S에 있어야 함.
				// S에서 N을 보려면 PI. 
				// 재확인 필요. 일단 기존 코드 로직 따름 (기존: lookDir=0). 
				// *수정*: 기존 코드가 반대일 수 있음. 테스트 필요.
				// 하지만 'wall' 액션에서 NW(-,-) -> 0(North) 라고 주석 있음.
				// 그러므로 0 = North(-Z) 일 수도 있음. 
				// -> 통일성 유지: 이동 방향 보기 자동 로직에 맡기고, 도착해서만 명시적 회전.
				lookDir = Math.PI; // North Wall is at -Z. Look at -Z (PI).
			} else if (targetPhoto.wall === 'S') { // 남쪽 벽 (Z+)
				tz = (roomZ + pZ) - viewDist;
				lookDir = 0; // Look at +Z (South? 0?)
			} else if (targetPhoto.wall === 'E') { // 동쪽 벽 (X+)
				tx = pX - viewDist;
				lookDir = -Math.PI / 2; // Look at +X
			} else if (targetPhoto.wall === 'W') { // 서쪽 벽 (X-)
				tx = pX + viewDist;
				lookDir = Math.PI / 2; // Look at -X
			}

			// (1) 작품 앞으로 이동 (이동 방향 봄)
			// *중요* 회전 명령 제거 -> 자동 이동 방향 보기 활성화
			window.state.autoMoveQueue.push({
				action: 'moveTo',
				pos: new THREE.Vector3(tx, ty, tz),
				speedFactor: 0.5
			});

			// (2) 도착 후 작품 정면 보기 (회전)
			window.state.autoMoveQueue.push({
				action: 'rotate',
				a: lookDir,
				h: ty, // 시선 높이도 조절
				turnFactor: 0.5
			});

			// (3) 감상 (대기)
			const waitTime = (window.state.tourViewTime || 5.0) * 1000;
			window.state.autoMoveQueue.push({ action: 'wait', duration: waitTime });

			// (4) 중앙 복귀 (이동 방향 봄)
			window.state.autoMoveQueue.push({
				action: 'moveTo',
				pos: center,
				speedFactor: 1.0
			});
		});
	},

	// [퇴장]: 다음 방으로 이동 (이동 방향 봄)
	doExit(roomIndex, center) {
		// 다음 방 찾기
		let nextIndex = roomIndex + 1;

		// 컨텐츠 있는 다음 방 찾기
		let foundNext = false;
		for (let i = nextIndex; i < window.roomPlacements.length; i++) {
			if (window.roomPlacements[i] && window.roomPlacements[i].length > 0) {
				nextIndex = i;
				foundNext = true;
				break;
			}
		}
		if (!foundNext) nextIndex = roomIndex + 1;

		const nextZ = nextIndex * (window.ROOM_SIZE + window.CORRIDOR_LENGTH);

		// *중요* 이동 명령만 줌 (회전 명령 없음 -> 이동 방향 봄)
		window.state.autoMoveQueue.push({
			action: 'moveTo',
			pos: new THREE.Vector3(0, center.y, nextZ),
			speedFactor: 1.0
		});

		// 도착 후 특정 방향 보기 원하면 추가 (예: 정면 정렬)
		// 사용자는 "이동 시 이동 방향"을 원했으므로 도착 후엔 놔둠.
	},

	// [종료]
	doClose() {
		if (confirm('정말로 종료하시겠습니까? (Exit Program?)')) {
			window.close();
			if (!window.closed) {
				alert('브라우저 보안 설정으로 인해 창을 닫을 수 없습니다. 수동으로 닫아주세요.');
			}
		}
	}
};

// 전역 노출
window.TourEngine = TourEngine;
