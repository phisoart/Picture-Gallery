/**
 * room-navigation.js
 * 방 이동 기능 및 투어 시퀀스 관리
 */

// 방 이동 상태
const RoomNavigation = {
	isMoving: false,
	targetRoomIndex: null,
	startPos: null,
	startRot: null,
	startTime: null,
	duration: 3000, // 3초 (기본값, 속도에 따라 조정)

	/**
	 * 지정된 방 번호로 이동
	 * @param {number} targetRoomIndex - 목표 방 번호 (0 = 로비, 1 = 첫 번째 갤러리...)
	 */
	moveToRoom(targetRoomIndex) {
		if (this.isMoving) {
			console.warn('Already moving to another room');
			return;
		}
		if (typeof window.state === 'undefined') return;

		// 목표 위치 계산 (Z축 기준 이동)
		const roomOffsetZ = window.ROOM_SIZE + window.CORRIDOR_LENGTH; // 정의되어 있다고 가정
		const targetZ = targetRoomIndex * roomOffsetZ;
		const targetPos = new THREE.Vector3(0, window.state.position.y, targetZ);

		// 이동 방향 (일반적으로 북쪽 = Math.PI, 하지만 상황에 따라 다를 수 있음)
		// 여기서는 단순히 위치 이동에 집중하고 회전은 고정합니다 (투어 중 회전은 별도 동작일 수 있음)
		// 관람실 이동 시 정면(북쪽)을 보게 설정
		const targetRot = { x: 0, y: Math.PI, z: 0 };

		// 시작 상태 저장
		this.isMoving = true;
		this.targetRoomIndex = targetRoomIndex;
		this.startPos = window.state.position.clone();
		this.startRot = window.state.rotation.clone();
		this.startTime = Date.now();

		// 거리에 따라 duration 조정 (속도 일정 유지)
		const distance = this.startPos.distanceTo(targetPos);
		const baseSpeed = window.state.cameraSpeed || 2.0;
		const passSpeedMultiplier = window.state.passSpeed || 1;
		const speed = baseSpeed * passSpeedMultiplier; // 방 이동 배속 적용
		this.duration = (distance / speed) * 1000; // ms

		console.log(`🚶 Moving to Room ${targetRoomIndex} (Dist: ${distance.toFixed(1)}m, Time: ${(this.duration / 1000).toFixed(1)}s)`);

		// 애니메이션 시작
		this.animate(targetPos, targetRot);
	},

	/**
	 * 이동 애니메이션 루프
	 */
	animate(targetPos, targetRot) {
		const elapsed = Date.now() - this.startTime;
		const progress = Math.min(elapsed / this.duration, 1.0);

		// Ease-in-out movement
		const eased = progress < 0.5
			? 2 * progress * progress
			: 1 - Math.pow(-2 * progress + 2, 2) / 2;

		// 위치 보간
		window.state.position.lerpVectors(this.startPos, targetPos, eased);
		if (window.camera) window.camera.position.copy(window.state.position);

		// 회전 보간 (부드러운 시선 처리)
		window.state.rotation.x = this.startRot.x + (targetRot.x - this.startRot.x) * eased;
		window.state.rotation.y = this.startRot.y + (targetRot.y - this.startRot.y) * eased;
		window.state.rotation.z = this.startRot.z + (targetRot.z - this.startRot.z) * eased;

		if (window.camera) {
			window.camera.rotation.set(window.state.rotation.x, window.state.rotation.y, window.state.rotation.z, 'YXZ');
		}

		if (progress < 1.0) {
			requestAnimationFrame(() => this.animate(targetPos, targetRot));
		} else {
			// 도착 완료
			this.isMoving = false;
			window.state.currentRoomIndex = this.targetRoomIndex;
			console.log(`✅ Arrived at Room ${this.targetRoomIndex}`);
		}
	},

	/**
	 * 다음 방으로 이동 (단발성)
	 */
	moveToNextRoom() {
		const nextRoom = (window.state.currentRoomIndex || 0) + 1;
		this.moveToRoom(nextRoom);
	},

	/**
	 * 이전 방으로 이동 (단발성)
	 */
	moveToPreviousRoom() {
		const prevRoom = Math.max((window.state.currentRoomIndex || 0) - 1, 0);
		this.moveToRoom(prevRoom);
	},

	/**
	 * 로비로 이동 (단발성)
	 */
	moveToLobby() {
		this.moveToRoom(0);
	},

	/**
	 * ----------------------------------------------------
	 * [전시 투어 전체 시퀀스]
	 * 1. 로비(N=0)에서 시작
	 * 2. 순차적으로 방 입장 -> 관람 -> 종료
	 * 3. 마지막 방 관람 후, 역순으로 관람 없이 이동하여 로비 복귀
	 * 4. 종료
	 * ----------------------------------------------------
	 */
	async startExhibitTour() {
		const state = window.state;
		// 전체 방 개수 파악 (NUM_ROOMS 혹은 state.totalRooms 등 사용)
		// 로비(0) 포함 여부에 따라 다르지만, 보통 NUM_ROOMS가 전시실 개수라면 +1 하거나 로직 조정 필요
		// 여기서는 로비(0) + 전시실(1..M) 구조로 가정하고 Max Index를 결정
		// NUM_ROOMS가 전시실 개수(예: 2)라면 인덱스는 0(로비), 1(방1), 2(방2) 라고 가정
		// 만약 NUM_ROOMS가 모든 방 개수라면 그대로 사용
		const totalRooms = (typeof window.NUM_ROOMS !== 'undefined') ? window.NUM_ROOMS : (state.totalRooms || 3);

		console.log(`🚀 전시 투어 시작 (Total Rooms Index Limit: ${totalRooms})`);
		state.isTourActive = true;

		// 1. 로비 : N=0 (이미 로비에 있다고 가정하거나 로비로 이동 후 시작)
		// 시퀀스 상 바로 1번 방으로 진입 시작
		let N = 1;

		// --- [상행] 관람 루프 ---
		while (N < totalRooms) {
			// 투어 중단 체크
			if (!state.isTourActive) { console.log('🛑 투어 중단됨'); return; }

			// 2. N 번방 입장
			this.moveToRoom(N);
			await this.waitForMove();

			// 3. N 번방 관람 (설정된 시간만큼 대기)
			const viewTime = (state.tourActionDelay || 3) * 1000;
			// console.log(`👀 ${N}번 방 관람 중 (${viewTime/1000}s)...`);
			await this.wait(viewTime);

			// 4. N 번방 종료 : N++
			N++;

			// 5. 마지막 방 확인 (loop condition N < totalRooms)
			// 만약 N이 totalRooms가 되면 루프 종료 -> 하행으로 전환
		}

		console.log('🔄 마지막 방 관람 종료 -> 복귀 시작');

		// --- [하행] 복귀 루프 ---
		// 현재 N은 totalRooms (배열 인덱스 범위를 벗어난 상태일 수 있음)
		// 바로 이전 방(마지막 방)부터 거꾸로 내려감
		// 로직: 6. N-- -> 5. 통과 -> 7. 로비 체크

		// 현재 N이 totalRooms (예: 3) 이라면, 
		// 6. N-- => 2 (마지막 방 이동할 필요 X, 이미 거기서 끝남? 아니면 관람 후 서있음)
		// 상행 루프 끝난 시점: 물리적으로 Room(totalRooms-1)에 위치.
		// N은 totalRooms.
		// 따라서 N-- 하면 we target Room(totalRooms-1).
		// 하지만 우리는 이미 거기에 있음.
		// 따라서 복귀는 그 전 방(totalRooms-2)부터 가야 함.
		// 즉, startExhibitTour 로직 상 "마지막 방 관람 후" -> "이전 방으로 이동" 이어야 함.

		N--; // 현재 위치 인덱스 맞춤 (마지막 방)

		while (N > 0) {
			if (!state.isTourActive) { console.log('🛑 투어 중단됨'); return; }

			// 6. N-- (다음 이동할 목표 방)
			N--;

			// 5. N 번방 통과 (관람 없음 -> 이동만 수행)
			this.moveToRoom(N);
			await this.waitForMove();

			// 7. 로비 이면 종료
			if (N === 0) {
				console.log('🏁 로비 도착 - 투어 종료');
				state.isTourActive = false;
				return;
			}
			// 아니면 6 반복
		}
	},

	// [Utils] 이동 완료 대기
	waitForMove() {
		return new Promise(resolve => {
			const check = setInterval(() => {
				if (!this.isMoving) {
					clearInterval(check);
					resolve();
				}
			}, 100);
		});
	},

	// [Utils] 시간 대기
	wait(ms) {
		return new Promise(resolve => setTimeout(resolve, ms));
	}
};

// 전역 노출
window.RoomNavigation = RoomNavigation;

// 단축키 (디버깅용)
document.addEventListener('keydown', (e) => {
	if (e.key === 'PageDown') RoomNavigation.moveToNextRoom();
	if (e.key === 'PageUp') RoomNavigation.moveToPreviousRoom();
	if (e.key === 'Home') RoomNavigation.moveToLobby();
});

console.log('🧭 Room Navigation Module Loaded (Updated Tour Sequence)');
