# Tour Mode 시스템 구현 완료

## ✅ 완료된 작업

### 1. TOUR_MODE 상수 정의
```javascript
const TOUR_MODE = {
  STOP: 0,      // 정지 - 투어 비활성, 수동 조작
  STANDBY: 1,   // 대기 - 실내에서 대기 중
  GARDEN: 2,    // 정원 - 정원 투어 중
  VIEWING: 3,   // 관람 - 갤러리 관람 중
  PASS: 4       // 패스 - 방 간 이동 중
};
```

### 2. state.tourMode 추가
- 전역 변수로 현재 투어 모드 관리
- 자동 로깅 기능 (모드 변경 시 콘솔에 출력)
- 속도 정보도 함께 출력

### 3. 속도 자동 조정 헬퍼 함수
```javascript
getCurrentMoveSpeed()  // tourMode에 따른 이동 속도
getCurrentTurnSpeed()  // tourMode에 따른 회전 속도
```

**속도 매핑:**
- 정지/대기: `cameraSpeed` (기본 4.0 km/h)
- 정원: `cameraSpeed * outdoorSpeed` (배속 적용)
- 관람: `cameraSpeed` (기본 속도)
- 패스: `cameraSpeed * passSpeed` (배속 적용)

### 4. 기존 코드 호환성 유지
기존 변수들을 getter/setter로 구현하여 자동으로 tourMode와 연동:

- `state.isTourActive` ↔ `tourMode === VIEWING`
- `state.isAutoMoving` ↔ `tourMode !== STOP`
- `state.isGarden` ↔ `tourMode === GARDEN`
- `state.isPassMode` ↔ `tourMode === PASS`

**장점:** 기존 코드 수정 없이 그대로 작동!

### 5. 전역 노출
다른 파일에서도 사용 가능:
```javascript
window.TOUR_MODE
window.state
window.getCurrentMoveSpeed()
window.getCurrentTurnSpeed()
```

## 🎯 사용 방법

### 모드 변경
```javascript
// 정원 투어 시작
state.tourMode = TOUR_MODE.GARDEN;

// 관람 모드로 전환
state.tourMode = TOUR_MODE.VIEWING;

// 방 이동 시작
state.tourMode = TOUR_MODE.PASS;

// 투어 정지
state.tourMode = TOUR_MODE.STOP;
```

### 모드 확인
```javascript
// 현재 정원 모드인지?
if (state.tourMode === TOUR_MODE.GARDEN) { ... }

// 또는 기존 방식 (호환성)
if (state.isGarden) { ... }
```

### 속도 사용
```javascript
// 현재 모드에 맞는 속도 가져오기
const speed = getCurrentMoveSpeed();
const turnSpeed = getCurrentTurnSpeed();
```

## 🔍 디버깅

콘솔에서 모드 변경 시 자동으로 로그 출력:
```
🎯 Tour Mode: 정지(STOP) → 정원(GARDEN)
   ├─ Move Speed: 4.0 km/h
   └─ Turn Speed: 1.0x
```

## 📝 테스트 방법

1. 브라우저 콘솔 열기 (F12)
2. 다음 명령어로 테스트:

```javascript
// 초기 상태 확인
console.log('Current mode:', state.tourMode);

// 정원 모드로 변경
state.tourMode = TOUR_MODE.GARDEN;
console.log('Speed:', getCurrentMoveSpeed());

// 패스 모드로 변경
state.tourMode = TOUR_MODE.PASS;
console.log('Speed:', getCurrentMoveSpeed());

// 기존 방식도 작동 확인
state.isTourActive = true;
console.log('Mode after setting isTourActive:', state.tourMode); // 3 (VIEWING)
```

## 🎉 결과

- ✅ 투어 모드 통합 관리
- ✅ 속도 자동 조정
- ✅ 기존 코드 호환성 유지
- ✅ 디버깅 편의성 향상
- ✅ 코드 가독성 개선
